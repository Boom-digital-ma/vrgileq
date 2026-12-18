'use server'

import Stripe from 'stripe'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { sendOutbidEmail } from '@/lib/emails'
import { calculateNextIncrement } from '@/lib/utils'
import { broadcastBidUpdate } from '@/lib/realtime'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-01-28.clover',
})

export async function placeBid({
  auctionId,
  amount,
  maxBidAmount,
  paymentMethodId, // Optionnel si déjà enregistré
}: {
  auctionId: string
  amount: number
  maxBidAmount?: number
  paymentMethodId?: string
}) {
  try {
    const supabase = await createClient()

    // ... (previous logic for user and auction details)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Unauthorized')

    const { data: auction } = await supabase
      .from('auctions')
      .select('title, status, image_url, winner_id, event_id, ends_at, current_price, min_increment, auction_events(start_at, status)')
      .eq('id', auctionId)
      .single()

    if (!auction) throw new Error('Auction not found')

    const now = new Date()
    const eventData = Array.isArray(auction.auction_events) ? auction.auction_events[0] : auction.auction_events
    if (auction.status !== 'live' || (eventData && eventData.status !== 'live')) {
      throw new Error('This auction is not currently open for bidding.')
    }
    const startAt = eventData?.start_at ? new Date(eventData.start_at) : null
    const endsAt = new Date(auction.ends_at)

    if (startAt && now < startAt) {
      throw new Error('Bidding has not started yet for this event.')
    }

    if (now > endsAt) {
      throw new Error('This auction has already ended.')
    }

    // RULE 2: Auto-Proxy Logic
    // Any amount above minRequiredBid is treated as a potential proxy/max bid by the SQL engine
    let referencePrice = Number(auction.current_price);
    if (auction.winner_id === user.id) {
        const { data: activeBid } = await supabase
            .from('bids')
            .select('max_amount')
            .eq('auction_id', auctionId)
            .eq('user_id', user.id)
            .eq('status', 'active')
            .maybeSingle();
            
        if (activeBid?.max_amount) {
            referencePrice = Number(activeBid.max_amount);
        }
    }

    const { data: siteSettings } = await supabase
      .from('site_settings')
      .select('min_bid_increment')
      .eq('id', 'global')
      .maybeSingle()

    const minBidIncrement = siteSettings?.min_bid_increment != null ? Number(siteSettings.min_bid_increment) : 0.50
    const dynamicIncrement = calculateNextIncrement(referencePrice, minBidIncrement);
    const minRequiredBid = Math.round((referencePrice + dynamicIncrement) * 100) / 100;
    
    if (auction.winner_id === user.id) {
        if (amount < Number(auction.current_price)) {
            throw new Error(`Your bid limit cannot be lower than the current price of $${Number(auction.current_price).toLocaleString()}`);
        }
    } else {
        if (amount < minRequiredBid) {
            throw new Error(`Minimum bid required is $${minRequiredBid.toLocaleString()}`);
        }
    }

    // We send the full amount as both the bid and the max_amount
    // The SQL RPC will determine the actual price jump needed
    const finalAmount = amount;
    const finalMaxBid = amount;

    let previousWinnerProfile = null
    let previousWinnerEmail = null

    // FETCH PREVIOUS WINNER INFO (Admin Bypass for RLS)
    if (auction?.winner_id && auction.winner_id !== user.id) {
      const adminSupabase = createAdminClient()
      
      // 1. Try to get profile info (name)
      const { data: profile } = await adminSupabase
          .from('profiles')
          .select('full_name, email, id')
          .eq('id', auction.winner_id)
          .single()
      
      if (profile) {
          previousWinnerProfile = profile
          previousWinnerEmail = profile.email
      }

      // 2. Fallback to Auth User if profile email is missing
      if (!previousWinnerEmail) {
          const { data: { user: authUser }, error: authError } = await adminSupabase.auth.admin.getUserById(auction.winner_id)
          
          if (authUser?.email) {
              previousWinnerEmail = authUser.email
              console.log(`[BID_PROTOCOL] Recovered email from Auth (Admin): ${previousWinnerEmail}`)
          } else {
              console.error(`[BID_PROTOCOL] Failed to recover email from Auth:`, authError)
          }
      }
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('stripe_customer_id, default_payment_method_id')
      .eq('id', user.id)
      .single()

    let finalPaymentMethodId = paymentMethodId || profile?.default_payment_method_id

    // FALLBACK: If missing in profile but we have a stripe customer, fetch from Stripe
    if (!finalPaymentMethodId && profile?.stripe_customer_id) {
      try {
          const customer = await stripe.customers.retrieve(profile.stripe_customer_id) as Stripe.Customer
          finalPaymentMethodId = customer.invoice_settings.default_payment_method as string
          
          // Auto-fix the profile for next time
          if (finalPaymentMethodId) {
              const adminSupabase = createAdminClient()
              await adminSupabase.from('profiles').update({ default_payment_method_id: finalPaymentMethodId }).eq('id', user.id)
          }
      } catch (e) {
          console.error("Failed to fetch fallback PM from Stripe", e)
      }
    }

    if (!finalPaymentMethodId) {
      throw new Error('No payment method found. Please add a card to your profile.')
    }

    // Call Supabase RPC with Max Bid support
    // We pass null for p_stripe_pi_id as we no longer hold funds per bid
    const { error: rpcError } = await supabase.rpc('place_bid_secure', {
      p_auction_id: auctionId,
      p_user_id: user.id,
      p_amount: finalAmount,
      p_stripe_pi_id: null,
      p_max_amount: finalMaxBid || null
    })

    if (rpcError) {
      console.error("[BID_ERROR] RPC Failed:", rpcError.message);
      throw new Error(rpcError.message)
    }

    // 4. Fetch updated auction state and broadcast
    const { data: updatedAuction } = await supabase
        .from('auctions')
        .select('winner_id, current_price, ends_at, status')
        .eq('id', auctionId)
        .single();

    // Fetch the newly created bid for broadcast payload
    const { data: latestBid } = await supabase
        .from('bids')
        .select('id, user_id, amount, max_amount, status, created_at, profiles(full_name)')
        .eq('auction_id', auctionId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

    // Broadcast via Realtime Broadcast (replaces postgres_changes for bids)
    if (updatedAuction && latestBid && auction?.event_id) {
      try {
        await broadcastBidUpdate({
          eventId: auction.event_id,
          auctionId,
          auction: {
            current_price: Number(updatedAuction.current_price),
            winner_id: updatedAuction.winner_id,
            ends_at: updatedAuction.ends_at,
            status: updatedAuction.status,
          },
          bid: {
            id: latestBid.id,
            user_id: latestBid.user_id,
            amount: Number(latestBid.amount),
            max_amount: latestBid.max_amount ? Number(latestBid.max_amount) : null,
            status: latestBid.status,
            created_at: latestBid.created_at,
            full_name: (latestBid.profiles as any)?.full_name || undefined,
          },
        })
      } catch (e) {
        console.error('[BROADCAST] Failed to broadcast bid update:', e)
      }
    }

    if (previousWinnerEmail && updatedAuction?.winner_id !== previousWinnerProfile?.id) {
        console.log(`[EMAIL_SERVICE] Winner changed! Sending outbid email to ${previousWinnerEmail}`);
        try {
            const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'
            await sendOutbidEmail({
                to: previousWinnerEmail,
                bidderName: previousWinnerProfile?.full_name || 'Bidder',
                auctionTitle: auction?.title || 'Industrial Item',
                newAmount: updatedAuction?.current_price || finalAmount,
                auctionUrl: `${siteUrl}/auctions/${auctionId}`,
                imageUrl: auction?.image_url
            });
            console.log(`[EMAIL_SERVICE] Outbid email dispatched to ${previousWinnerEmail}`);
        } catch (emailErr) {
            console.error(`[EMAIL_SERVICE] SMTP/API Error:`, emailErr);
        }
    }

    revalidatePath(`/auctions/${auctionId}`)
    if (auction?.event_id) {
        revalidatePath(`/events/${auction.event_id}`)
    }
    revalidatePath('/profile')
    return { success: true, winnerId: updatedAuction?.winner_id || null }

  } catch (error: any) {
    console.error('Bid error:', error)
    return { success: false, error: error.message }
  }
}

export async function adminCancelBid(bidId: string) {
  try {
    const supabase = await createClient()
    const adminSupabase = createAdminClient()

    // Verify admin
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Unauthorized')
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'admin') throw new Error('Admin only')

    // Get the bid & verify its auction + event are still live
    const { data: bid, error: bidError } = await adminSupabase
      .from('bids')
      .select('id, auction_id, user_id, amount, status')
      .eq('id', bidId)
      .single()

    if (bidError || !bid) throw new Error('Bid not found')
    if (bid.status === 'cancelled') throw new Error('Bid already cancelled')

    const { data: auction, error: auctionErr } = await adminSupabase
      .from('auctions')
      .select('id, start_price, winner_id, status, ends_at, event_id, auction_events(status)')
      .eq('id', bid.auction_id)
      .single()

    if (auctionErr || !auction) throw new Error('Auction not found')
    const parentEvent = Array.isArray(auction.auction_events) ? auction.auction_events[0] : auction.auction_events
    if (
      auction.status !== 'live' ||
      (parentEvent && parentEvent.status !== 'live') ||
      (auction.ends_at && new Date(auction.ends_at) <= new Date())
    ) {
      throw new Error('Cannot cancel a bid on a closed or ended auction.')
    }

    const wasActive = bid.status === 'active'

    // 1. Cancel the bid
    const { error: cancelErr } = await adminSupabase
      .from('bids')
      .update({ status: 'cancelled' })
      .eq('id', bidId)
    if (cancelErr) throw cancelErr

    // 2. If it was the winning (active) bid, promote the highest remaining valid bid (active or outbid)
    if (wasActive && auction.winner_id === bid.user_id) {
      const { data: nextBid } = await adminSupabase
        .from('bids')
        .select('id, user_id, amount')
        .eq('auction_id', bid.auction_id)
        .in('status', ['active', 'outbid'])
        .neq('id', bidId)
        .order('amount', { ascending: false })
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle()

      if (nextBid) {
        // Promote runner-up bid back to active winner
        await adminSupabase
          .from('bids')
          .update({ status: 'active' })
          .eq('id', nextBid.id)

        await adminSupabase.from('auctions').update({
          current_price: nextBid.amount,
          winner_id: nextBid.user_id,
        }).eq('id', bid.auction_id)
      } else {
        // No valid bids left — reset to start price
        await adminSupabase.from('auctions').update({
          current_price: auction.start_price || 0,
          winner_id: null,
        }).eq('id', bid.auction_id)
      }
    }

    revalidatePath('/admin/bids')
    if (auction.event_id) revalidatePath(`/events/${auction.event_id}`)
    revalidatePath(`/auctions/${bid.auction_id}`)
    return { success: true }
  } catch (err: any) {
    console.error('Cancel bid error:', err.message)
    return { success: false, error: err.message }
  }
}

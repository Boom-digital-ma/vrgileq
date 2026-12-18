'use server'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

export async function duplicateLot(lotId: string) {
  try {
    const adminSupabase = createAdminClient()

    // 1. Fetch original lot
    const { data: original, error: fetchError } = await adminSupabase
      .from('auctions')
      .select('*, auction_images(url, is_main)')
      .eq('id', lotId)
      .single()

    if (fetchError) throw fetchError

    // 2. Prepare new lot payload (cloning relevant fields)
    const { 
        id: _, 
        slug: _slug,
        created_at: __, 
        updated_at: ___, 
        winner_id: ____, 
        winning_notified: _____, 
        status: ______, 
        current_price: _______, 
        bid_count: ________,
        auction_images: originalImages,
        ...clonedData 
    } = original

    const newLotPayload = {
      ...clonedData,
      title: `${original.title} (COPY)`,
      status: 'draft',
      lot_number: null, // Reset lot number to avoid unique constraint conflict
      current_price: original.start_price || 0, // Reset to start price
      ends_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // Default 7 days
    }

    // 3. Insert new lot
    const { data: newLot, error: insertError } = await adminSupabase
      .from('auctions')
      .insert(newLotPayload)
      .select()
      .single()

    if (insertError) throw insertError

    // 4. Clone Images
    if (originalImages && originalImages.length > 0) {
      const imagesToInsert = originalImages.map((img: any) => ({
        auction_id: newLot.id,
        url: img.url,
        is_main: img.is_main
      }))
      await adminSupabase.from('auction_images').insert(imagesToInsert)
    }

    revalidatePath('/admin/auctions')
    return { success: true, id: newLot.id }
  } catch (err: any) {
    console.error("DUPLICATION ERROR:", err)
    return { error: err.message || "Failed to duplicate lot" }
  }
}

export async function adminUpsertLot(data: any, lotId?: string) {
  try {
    const adminSupabase = createAdminClient()
    const { images, ...lotData } = data

    // 1. Préparation du payload
    const mainImageUrl = images && images.length > 0 ? images[0] : null
    
    const lotPayload: any = {
      title: lotData.title,
      description: lotData.description || '',
      image_url: mainImageUrl,
      category_id: lotData.category_id && lotData.category_id !== "" ? lotData.category_id : null,
      event_id: lotData.event_id || null,
      lot_number: lotData.lot_number ? Number(lotData.lot_number) : null,
    }

    // Gestion sécurisée des nombres
    if (lotData.start_price !== undefined) lotPayload.start_price = Number(lotData.start_price)
    if (lotData.current_price !== undefined) lotPayload.current_price = Number(lotData.current_price)
    if (lotData.min_increment !== undefined) lotPayload.min_increment = Number(lotData.min_increment)

    let finalLotId = lotId

    if (lotId) {
      // UPDATE
      const { error: updateError } = await adminSupabase
        .from('auctions')
        .update(lotPayload)
        .eq('id', lotId)
      
      if (updateError) throw updateError
    } else {
      // CREATE
      if (!lotPayload.ends_at) {
          lotPayload.ends_at = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
      }

      const { data: newLot, error: insertError } = await adminSupabase
        .from('auctions')
        .insert(lotPayload)
        .select()
        .single()
      
      if (insertError) throw insertError
      finalLotId = newLot.id
    }

    // 2. Gérer la galerie d'images
    if (finalLotId && images) {
      await adminSupabase.from('auction_images').delete().eq('auction_id', finalLotId)
      
      const imagesToInsert = images.map((url: string, index: number) => ({
        auction_id: finalLotId,
        url: url,
        is_main: index === 0
      }))

      if (imagesToInsert.length > 0) {
        const { error: imgError } = await adminSupabase.from('auction_images').insert(imagesToInsert)
        if (imgError) throw imgError
      }
    }

    revalidatePath('/admin/events')
    return { success: true, id: finalLotId }

  } catch (err: any) {
    console.error("CRITICAL UPSERT ERROR:", err)
    return { error: err.message || "Unknown server error during lot upsert" }
  }
}

export async function importLots(eventId: string, lots: any[]) {
  try {
    const adminSupabase = createAdminClient()
    
    // Fetch event ends_at and global bidding defaults
    const [{ data: event }, { data: siteSettings }] = await Promise.all([
      adminSupabase.from('auction_events').select('ends_at').eq('id', eventId).single(),
      adminSupabase.from('site_settings').select('default_starting_bid, min_bid_increment').eq('id', 'global').maybeSingle(),
    ])
    const baseEndsAt = event?.ends_at ? new Date(event.ends_at) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const defaultStartingBid = siteSettings?.default_starting_bid != null ? Number(siteSettings.default_starting_bid) : 0.50;
    const defaultMinIncrement = siteSettings?.min_bid_increment != null ? Number(siteSettings.min_bid_increment) : 0.50;

    // Preserve the exact sequence passed by the loader (Smart Mix, custom drag/drop, or original order)
    const formattedLots = lots.map((lot, index) => {
      // STAGGERED CLOSING: Group by 2 items every 2 minutes following the chosen sequence
      // Index 0, 1 -> +0 min; Index 2, 3 -> +2 min; Index 4, 5 -> +4 min
      const staggerMinutes = Math.floor(index / 2) * 2;
      const staggeredEndsAt = new Date(baseEndsAt.getTime() + (staggerMinutes * 60 * 1000)).toISOString();
      const startPrice = lot.start_price != null && Number.isFinite(Number(lot.start_price)) && Number(lot.start_price) > 0
        ? Number(lot.start_price)
        : defaultStartingBid;

      return {
        event_id: eventId,
        lot_number: lot.lot_number ? Number(lot.lot_number) : null,
        display_order: lot.display_order != null ? Number(lot.display_order) : index + 1,
        title: lot.title || 'Untitled Lot',
        description: lot.description || '',
        start_price: startPrice,
        current_price: startPrice,
        min_increment: Number(lot.min_increment) || defaultMinIncrement,
        status: 'live',
        image_url: lot.image_url || null,
        manufacturer: lot.manufacturer || null,
        model: lot.model || null,
        metadata: lot.metadata || {},
        ends_at: staggeredEndsAt,
      };
    })

    const { data: createdLots, error } = await adminSupabase
      .from('auctions')
      .upsert(formattedLots, { onConflict: 'event_id, lot_number' })
      .select()

    if (error) throw error

    // 2. Insert Images for each lot
    if (createdLots) {
        const imagesToInsert: any[] = []
        
        createdLots.forEach(newLot => {
            // Find corresponding images from the original import data using lot_number
            const originalLot = lots.find(l => Number(l.lot_number) === Number(newLot.lot_number))
            if (originalLot && originalLot.all_images) {
                originalLot.all_images.forEach((url: string, index: number) => {
                    imagesToInsert.push({
                        auction_id: newLot.id,
                        url: url,
                        is_main: index === 0
                    })
                })
            }
        })

        if (imagesToInsert.length > 0) {
            const { error: imgError } = await adminSupabase.from('auction_images').insert(imagesToInsert)
            if (imgError) console.error("Error inserting imported images:", imgError.message)
        }
    }

    revalidatePath(`/admin/events/${eventId}`)
    revalidatePath(`/events/${eventId}`)
    return { success: true, count: createdLots?.length || 0 }
  } catch (error: any) {
    console.error("IMPORT ERROR:", error.message)
    return { success: false, error: error.message }
  }
}

export async function reorderEventLots(
  eventId: string,
  orderedLotIds: string[],
  recalculateStaggeredClosing: boolean = true
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, error: 'Unauthorized' }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return { success: false, error: 'Forbidden: admin access required' }
    }

    const adminSupabase = createAdminClient()

    let baseEndsAt: Date | null = null
    if (recalculateStaggeredClosing) {
      const { data: event } = await adminSupabase
        .from('auction_events')
        .select('ends_at')
        .eq('id', eventId)
        .single()
      if (event?.ends_at) {
        baseEndsAt = new Date(event.ends_at)
      }
    }

    // Update in small concurrent chunks to avoid connection saturation
    const CHUNK_SIZE = 25
    for (let i = 0; i < orderedLotIds.length; i += CHUNK_SIZE) {
      const chunk = orderedLotIds.slice(i, i + CHUNK_SIZE)
      const results = await Promise.all(
        chunk.map((lotId, offset) => {
          const index = i + offset
          const payload: Record<string, any> = {
            display_order: index + 1,
          }
          if (baseEndsAt) {
            const staggerMinutes = Math.floor(index / 2) * 2
            payload.ends_at = new Date(baseEndsAt.getTime() + staggerMinutes * 60 * 1000).toISOString()
          }
          return adminSupabase
            .from('auctions')
            .update(payload)
            .eq('id', lotId)
            .eq('event_id', eventId)
        })
      )
      const failed = results.find((r) => r.error)
      if (failed?.error) throw failed.error
    }

    revalidatePath(`/admin/events/${eventId}`)
    revalidatePath(`/events/${eventId}`)
    return { success: true, count: orderedLotIds.length }
  } catch (error: any) {
    console.error("REORDER LOTS ERROR:", error.message)
    return { success: false, error: error.message || 'Failed to reorder lots' }
  }
}

export async function fetchLots({ 
    eventId, 
    categoryId, 
    searchQuery, 
    page = 1, 
    pageSize = 12,
    status = 'live'
}: { 
    eventId?: string, 
    categoryId?: string, 
    searchQuery?: string, 
    page?: number, 
    pageSize?: number,
    status?: string | string[] | null
}) {
    try {
        const supabase = await createClient()
        const { data: { user } } = await supabase.auth.getUser()
        let isAdmin = false
        if (user) {
            const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
            isAdmin = profile?.role === 'admin'
        }

        const fetchClient = isAdmin ? createAdminClient() : supabase

        const eventJoin = isAdmin
            ? 'auction_events(id, location, ends_at, start_at, status)'
            : 'auction_events!inner(id, location, ends_at, start_at, status)'

        let query = fetchClient
            .from('auctions')
            .select(`
                *,
                categories(name),
                auction_images(url),
                ${eventJoin},
                bids(count)
            `, { count: 'exact' })

        if (!isAdmin) {
            query = query.neq('auction_events.status', 'draft')
        }

        if (eventId) query = query.eq('event_id', eventId)
        if (categoryId) query = query.eq('category_id', categoryId)
        if (searchQuery) {
            const safeQuery = searchQuery.trim().replace(/[,()"']/g, ' ').replace(/\s+/g, ' ').trim()
            if (safeQuery) {
                const isNumeric = /^\d+$/.test(safeQuery)
                const lotNumberCondition = isNumeric ? `,lot_number.eq.${safeQuery}` : ''
                query = query.or(`title.ilike.%${safeQuery}%,description.ilike.%${safeQuery}%${lotNumberCondition}`)
            }
        }
        
        // Admin sees everything by default. Normal users should not see drafts.
        if (status && !isAdmin) {
            // Filter out event-only statuses ('scheduled', 'coming_soon') not in auctions.status enum
            const invalidLotStatuses = new Set(['scheduled', 'coming_soon'])
            let safeStatus = Array.isArray(status)
                ? status.filter(s => !invalidLotStatuses.has(s))
                : (invalidLotStatuses.has(status) ? null : status);
            if (safeStatus) {
                if (Array.isArray(safeStatus) && safeStatus.length > 0) query = query.in('status', safeStatus)
                else if (!Array.isArray(safeStatus)) query = query.eq('status', safeStatus)
            } else {
                query = query.neq('status', 'draft')
            }
        } else if (!status && !isAdmin) {
            query = query.neq('status', 'draft')
        }

        const from = (page - 1) * pageSize
        const to = from + pageSize - 1

        const { data: lots, count, error } = await query
            .order('display_order', { ascending: true, nullsFirst: false })
            .order('lot_number', { ascending: true })
            .range(from, to)

        if (error) throw error

        // Fetch User Bids for these lots
        let userBidsMap = new Map()
        if (user && lots && lots.length > 0) {
            const lotIds = lots.map(l => l.id)
            const { data: userBids } = await supabase
                .from('bids')
                .select('auction_id, max_amount, amount')
                .eq('user_id', user.id)
                .in('auction_id', lotIds)
            
            userBids?.forEach((b: any) => {
                const existing = userBidsMap.get(b.auction_id);
                // On garde toujours l'enchère avec le max_amount le plus élevé
                if (!existing || (b.max_amount > (existing.max_amount || 0))) {
                    userBidsMap.set(b.auction_id, b);
                }
            })
        }

        const mappedLots = lots?.map(lot => {
            const userBid = userBidsMap.get(lot.id)
            
            const sortedGallery = (lot.auction_images?.map((i: any) => i.url) || [])
                .sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true }));
            
            const allImages = [
                ...(lot.image_url ? [lot.image_url] : []),
                ...sortedGallery
            ].filter((v, i, a) => a.indexOf(v) === i);

            return {
                id: lot.id,
                slug: lot.slug,
                event_id: lot.event_id,
                lotNumber: lot.lot_number,
                title: lot.title,
                supplier: lot.categories?.name || null,
                price: Number(lot.current_price),
                endsAt: lot.ends_at || lot.auction_events?.ends_at,
                startAt: lot.auction_events?.start_at,
                image: allImages[0] || "/images/placeholder.jpg",
                images: allImages,
                bidCount: lot.bids?.[0]?.count || 0,
                pickupLocation: lot.auction_events?.location,
                description: lot.description,
                minIncrement: Number(lot.min_increment),
                userMaxBid: userBid?.max_amount,
                userCurrentBid: userBid?.amount,
                manufacturer: lot.manufacturer,
                model: lot.model,
                status: lot.status,
                eventStatus: lot.auction_events?.status,
                winner_id: lot.winner_id
            }
        }) || []

    return { 
        lots: mappedLots, 
        totalCount: count || 0,
        hasMore: (count || 0) > (page * pageSize)
    }
    } catch (err: any) {
        console.error("Fetch Lots Error:", err.message)
        return { lots: [], totalCount: 0, hasMore: false, error: err.message }
    }
}

export async function applyBiddingDefaultsToUnbidLots(startingBid?: number, minIncrement?: number) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { success: false, error: 'Unauthorized' }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return { success: false, error: 'Forbidden: admin access required' }
    }

    const adminSupabase = createAdminClient()

    const { data: settings } = await adminSupabase
      .from('site_settings')
      .select('default_starting_bid, min_bid_increment')
      .eq('id', 'global')
      .maybeSingle()

    const targetStart =
      startingBid != null && Number.isFinite(startingBid) && startingBid >= 0
        ? Math.round(startingBid * 100) / 100
        : Number(settings?.default_starting_bid ?? 0.50)

    const targetMinInc =
      minIncrement != null && Number.isFinite(minIncrement) && minIncrement > 0
        ? Math.round(minIncrement * 100) / 100
        : Number(settings?.min_bid_increment ?? 0.50)

    // Find all non-closed events
    const { data: openEvents, error: eventsErr } = await adminSupabase
      .from('auction_events')
      .select('id')
      .in('status', ['draft', 'coming_soon', 'scheduled', 'live'])

    if (eventsErr) throw eventsErr
    const openEventIds = (openEvents || []).map((e) => e.id)
    if (openEventIds.length === 0) {
      return { success: true, updatedCount: 0 }
    }

    // Fetch unbid lots in those events
    const { data: candidateLots, error: lotsErr } = await adminSupabase
      .from('auctions')
      .select('id, bids(count)')
      .in('event_id', openEventIds)
      .in('status', ['draft', 'live'])
      .is('winner_id', null)

    if (lotsErr) throw lotsErr

    const unbidLotIds = (candidateLots || [])
      .filter((l: any) => (l.bids?.[0]?.count ?? 0) === 0)
      .map((l: any) => l.id)

    if (unbidLotIds.length === 0) {
      return { success: true, updatedCount: 0 }
    }

    const CHUNK = 100
    for (let i = 0; i < unbidLotIds.length; i += CHUNK) {
      const { error: updErr } = await adminSupabase
        .from('auctions')
        .update({
          start_price: targetStart,
          current_price: targetStart,
          min_increment: targetMinInc,
        })
        .in('id', unbidLotIds.slice(i, i + CHUNK))
      if (updErr) throw updErr
    }

    revalidatePath('/admin/events')
    revalidatePath('/admin/auctions')
    revalidatePath('/')

    return { success: true, updatedCount: unbidLotIds.length, startingBid: targetStart, minIncrement: targetMinInc }
  } catch (err: any) {
    console.error('APPLY BIDDING DEFAULTS ERROR:', err)
    return { success: false, error: err.message || 'Failed to update unbid lots' }
  }
}

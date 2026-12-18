'use server'

import Stripe from 'stripe'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-01-28.clover',
})

export async function savePaymentMethod(paymentMethodId: string) {
  try {
    const supabase = await createClient()
    const adminSupabase = createAdminClient()
    
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Unauthorized')

    const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    let customerId = profile?.stripe_customer_id

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email!,
        name: profile?.full_name || user.email,
      })
      customerId = customer.id
      await adminSupabase.from('profiles').update({ stripe_customer_id: customerId }).eq('id', user.id)
    }

    // 1. Attach
    await stripe.paymentMethods.attach(paymentMethodId, { customer: customerId })

    // 2. Hold 1$ to verify
    const intent = await stripe.paymentIntents.create({
      amount: 100,
      currency: 'usd',
      customer: customerId,
      payment_method: paymentMethodId,
      confirm: true,
      off_session: true,
      capture_method: 'manual',
      payment_method_types: ['card'],
    })
    await stripe.paymentIntents.cancel(intent.id)

    // 3. Set Default in Stripe and Supabase
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    })

    await adminSupabase.from('profiles').update({ 
        is_verified: true,
        default_payment_method_id: paymentMethodId 
    }).eq('id', user.id)
    
    revalidatePath('/profile')
    return { success: true }

  } catch (error: any) {
    console.error("Payment method error:", error.message)
    return { success: false, error: error.message }
  }
}

export async function deletePaymentMethod(paymentMethodId: string) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Unauthorized')

    const { data: profile } = await supabase.from('profiles').select('stripe_customer_id, default_payment_method_id').eq('id', user.id).single()
    if (!profile?.stripe_customer_id) throw new Error('No Stripe customer found')

    // 1. Get all payment methods to ensure they aren't deleting their last one
    const methods = await stripe.paymentMethods.list({
      customer: profile.stripe_customer_id,
      type: 'card',
    })

    if (methods.data.length <= 1) {
      throw new Error('You must maintain at least one verified payment method on file for active bidding authorizations. Please add a new card before removing this one.')
    }

    // 2. Detach the payment method from the customer in Stripe
    await stripe.paymentMethods.detach(paymentMethodId)
    
    // 3. If they deleted their default card, set the next available one as default
    if (profile.default_payment_method_id === paymentMethodId) {
      const remainingMethods = methods.data.filter(m => m.id !== paymentMethodId)
      if (remainingMethods.length > 0) {
        const nextDefault = remainingMethods[0].id
        await stripe.customers.update(profile.stripe_customer_id, {
          invoice_settings: { default_payment_method: nextDefault },
        })
        const adminSupabase = createAdminClient()
        await adminSupabase.from('profiles').update({ default_payment_method_id: nextDefault }).eq('id', user.id)
      }
    }
    
    revalidatePath('/profile')
    return { success: true }
  } catch (error: any) {
    console.error("Delete card error:", error.message)
    return { success: false, error: error.message }
  }
}

export async function setDefaultPaymentMethod(paymentMethodId: string) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Unauthorized')

    const { data: profile } = await supabase.from('profiles').select('stripe_customer_id').eq('id', user.id).single()
    if (!profile?.stripe_customer_id) throw new Error('No Stripe customer found')

    // 1. Update Stripe Customer default
    await stripe.customers.update(profile.stripe_customer_id, {
      invoice_settings: { default_payment_method: paymentMethodId },
    })

    // 2. Update Supabase Profile for quick access
    const adminSupabase = createAdminClient()
    await adminSupabase
        .from('profiles')
        .update({ default_payment_method_id: paymentMethodId })
        .eq('id', user.id)

    revalidatePath('/profile')
    return { success: true }
  } catch (error: any) {
    console.error("Set default card error:", error.message)
    return { success: false, error: error.message }
  }
}

async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (profile?.role !== 'admin') return { error: 'Forbidden: admin access required' }
  return { user }
}

async function cancelHoldSafely(paymentIntentId: string): Promise<'released' | 'captured'> {
  const existing = await stripe.paymentIntents.retrieve(paymentIntentId)
  if (existing.status === 'canceled') return 'released'
  if (existing.status === 'succeeded') return 'captured'
  await stripe.paymentIntents.cancel(paymentIntentId)
  return 'released'
}

export async function releaseEventDeposits(eventId: string, _skipAuth = false) {
  try {
    if (!_skipAuth) {
      const auth = await requireAdmin()
      if (auth.error) return { success: false, error: auth.error }
    }

    const adminSupabase = createAdminClient()

    // Protect holds belonging to winners whose invoice is still unpaid (pending)
    const { data: pendingSales } = await adminSupabase
      .from('sales')
      .select('winner_id')
      .eq('event_id', eventId)
      .eq('status', 'pending')

    const pendingWinnerIds = new Set((pendingSales || []).map((s: any) => s.winner_id))

    // 1. Get all registrations for this event that are still authorized and uncaptured
    const { data: registrations, error } = await adminSupabase
      .from('event_registrations')
      .select('*')
      .eq('event_id', eventId)
      .eq('status', 'authorized')
      .eq('deposit_captured', false)

    if (error) throw error
    if (!registrations || registrations.length === 0) {
      return { success: true, count: 0, errors: 0, message: "No active holds to release" }
    }

    let releaseCount = 0
    let errorCount = 0

    // 2. Cancel each non-pending PaymentIntent in Stripe (or sync status if already canceled/captured)
    for (const reg of registrations) {
      if (pendingWinnerIds.has(reg.user_id)) {
        continue
      }
      try {
        let nextStatus: 'released' | 'captured' = 'released'
        if (reg.stripe_payment_intent_id) {
          nextStatus = await cancelHoldSafely(reg.stripe_payment_intent_id)
        }

        const { error: regUpdErr } = await adminSupabase
          .from('event_registrations')
          .update({
            status: nextStatus,
            ...(nextStatus === 'captured' ? { deposit_captured: true } : {}),
          })
          .eq('id', reg.id)
        if (regUpdErr) throw regUpdErr

        releaseCount++
      } catch (stripeErr: any) {
        console.error(`Failed to release deposit for reg ${reg.id}:`, stripeErr.message)
        errorCount++
      }
    }

    revalidatePath(`/admin/events/${eventId}`)
    revalidatePath('/admin')
    return {
      success: true,
      count: releaseCount,
      errors: errorCount,
      message:
        releaseCount === 0 && errorCount === 0
          ? "No releasable holds remaining"
          : `Released ${releaseCount} hold(s)${errorCount > 0 ? ` (${errorCount} error(s))` : ""}`,
    }
  } catch (error: any) {
    console.error("Release deposits error:", error.message)
    return { success: false, error: error.message }
  }
}

export async function processEventPayments(eventId: string) {
  try {
    const auth = await requireAdmin()
    if (auth.error) return { success: false, error: auth.error }

    const adminSupabase = createAdminClient()

    // 1. Fetch all pending sales for this event with winner profile info
    const { data: sales, error: salesError } = await adminSupabase
      .from('sales')
      .select('*, profiles!winner_id(*)')
      .eq('event_id', eventId)
      .eq('status', 'pending')

    if (salesError) throw salesError
    if (!sales || sales.length === 0) {
      const releaseRes = await releaseEventDeposits(eventId, true)
      return {
        success: true,
        count: 0,
        released: releaseRes.count || 0,
        message: releaseRes.count
          ? `No pending invoices. Released ${releaseRes.count} hold(s).`
          : "No pending sales to process",
      }
    }

    let successCount = 0
    let errorCount = 0

    for (const sale of sales) {
      try {
        const winnerProfile = sale.profiles
        if (!winnerProfile?.stripe_customer_id || !winnerProfile?.default_payment_method_id) {
          throw new Error(`Winner ${sale.winner_id} missing payment method`)
        }

        const totalInvoiceCents = Math.max(0, Math.round(Number(sale.total_amount) * 100))
        let remainingToChargeCents = totalInvoiceCents
        let finalChargeId: string | null = null

        // 2. Inspect winner's deposit hold registration (if any)
        const { data: registration } = await adminSupabase
          .from('event_registrations')
          .select('id, stripe_payment_intent_id, deposit_captured, status')
          .eq('event_id', eventId)
          .eq('user_id', sale.winner_id)
          .maybeSingle()

        let holdIntent: Stripe.PaymentIntent | null = null
        if (registration?.stripe_payment_intent_id) {
          try {
            holdIntent = await stripe.paymentIntents.retrieve(registration.stripe_payment_intent_id)
          } catch (retrieveErr: any) {
            console.warn(`Could not retrieve hold PI for sale ${sale.id}:`, retrieveErr.message)
          }
        }

        // Guard against double-charging if hold was ALREADY captured on a prior retry
        if (holdIntent && holdIntent.status === 'succeeded') {
          const alreadyCapturedCents = holdIntent.amount_received || 0
          remainingToChargeCents = Math.max(0, totalInvoiceCents - alreadyCapturedCents)
          finalChargeId = holdIntent.id

          if (!registration?.deposit_captured || registration?.status !== 'captured') {
            await adminSupabase
              .from('event_registrations')
              .update({
                deposit_captured: true,
                status: 'captured',
              })
              .eq('id', registration!.id)
          }
        }

        // 3. Charge the invoice cleanly:
        // Prefer ONE single full-amount PaymentIntent and immediately cancel/release the hold on success.
        // This avoids Stripe's $0.50 minimum charge error on small remainders and guarantees clean single-PI refunds.
        if (remainingToChargeCents >= 50) {
          const paymentIntent = await stripe.paymentIntents.create(
            {
              amount: remainingToChargeCents,
              currency: 'usd',
              customer: winnerProfile.stripe_customer_id,
              payment_method: winnerProfile.default_payment_method_id,
              payment_method_types: ['card'],
              off_session: true,
              confirm: true,
              description: `Event Invoicing: ${sale.invoice_number}`,
              metadata: { sale_id: sale.id, event_id: eventId, invoice: sale.invoice_number },
            },
            {
              idempotencyKey: `sale_pay_${sale.id}_${remainingToChargeCents}`,
            }
          )

          if (paymentIntent.status !== 'succeeded') {
            throw new Error(`Payment failed: ${paymentIntent.status}`)
          }
          finalChargeId = paymentIntent.id

          // Payment succeeded -> immediately release/cancel the winner's uncaptured hold
          if (registration && (!holdIntent || holdIntent.status !== 'succeeded')) {
            try {
              const nextStatus = registration.stripe_payment_intent_id
                ? await cancelHoldSafely(registration.stripe_payment_intent_id)
                : 'released'
              await adminSupabase
                .from('event_registrations')
                .update({
                  status: nextStatus,
                  ...(nextStatus === 'captured' ? { deposit_captured: true } : {}),
                })
                .eq('id', registration.id)
            } catch (cancelErr: any) {
              console.warn(`Hold release warning after payment for sale ${sale.id}:`, cancelErr.message)
            }
          }
        } else if (remainingToChargeCents > 0 && remainingToChargeCents < 50) {
          // Invoice total (or remaining balance) is under Stripe's $0.50 minimum charge:
          // Capture the exact amount from the existing hold if capturable.
          if (holdIntent && holdIntent.status === 'requires_capture' && holdIntent.amount_capturable >= remainingToChargeCents) {
            const captured = await stripe.paymentIntents.capture(holdIntent.id, {
              amount_to_capture: remainingToChargeCents,
            })
            if (captured.status !== 'succeeded') {
              throw new Error(`Hold capture failed: ${captured.status}`)
            }
            finalChargeId = captured.id
            await adminSupabase
              .from('event_registrations')
              .update({
                deposit_captured: true,
                status: 'captured',
              })
              .eq('id', registration!.id)
          } else {
            throw new Error(
              `Remaining balance ($${(remainingToChargeCents / 100).toFixed(2)}) is below Stripe's $0.50 minimum charge.`
            )
          }
        } else if (registration && (!holdIntent || holdIntent.status !== 'succeeded')) {
          // $0 invoice -> release hold immediately
          const nextStatus = registration.stripe_payment_intent_id
            ? await cancelHoldSafely(registration.stripe_payment_intent_id)
            : 'released'
          await adminSupabase
            .from('event_registrations')
            .update({
              status: nextStatus,
            })
            .eq('id', registration.id)
        }

        // 4. Mark Sale as Paid
        await adminSupabase
          .from('sales')
          .update({
            status: 'paid',
            stripe_payment_intent_id: finalChargeId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', sale.id)

        successCount++
      } catch (err: any) {
        console.error(`Error processing sale ${sale.id}:`, err.message)
        errorCount++
      }
    }

    // 5. Automatically release all non-winner holds (pending-invoice winners remain protected)
    const releaseRes = await releaseEventDeposits(eventId, true)
    const releasedCount = releaseRes.count || 0

    revalidatePath(`/admin/events/${eventId}`)
    revalidatePath('/admin/sales')
    revalidatePath('/admin')
    return {
      success: true,
      count: successCount,
      errors: errorCount,
      released: releasedCount,
      message: `Processed ${successCount} payment(s)${releasedCount > 0 ? ` & released ${releasedCount} hold(s)` : ""}${errorCount > 0 ? ` (${errorCount} error(s))` : ""}`,
    }
  } catch (error: any) {
    console.error("Event payments error:", error.message)
    return { success: false, error: error.message }
  }
}

export async function getPaymentMethods() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []

    const { data: profile } = await supabase.from('profiles').select('stripe_customer_id').eq('id', user.id).single()
    if (!profile?.stripe_customer_id) return []

    const methods = await stripe.paymentMethods.list({
      customer: profile.stripe_customer_id,
      type: 'card',
    })

    return methods.data.map(m => ({
      id: m.id,
      brand: m.card?.brand,
      last4: m.card?.last4,
      exp_month: m.card?.exp_month,
      exp_year: m.card?.exp_year,
    }))
  } catch (e) {
    console.error('getPaymentMethods error:', e)
    return []
  }
}

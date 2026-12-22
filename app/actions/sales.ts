'use server'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { sendInvoiceEmail } from '@/lib/emails'

export async function bookPickupSlot(saleId: string, slotId: string) {
  const supabase = await createClient()
  
  const { error } = await supabase.rpc('book_pickup_slot', {
    p_sale_id: saleId,
    p_slot_id: slotId
  })

  if (error) {
    console.error('Booking error:', error)
    return { error: error.message }
  }

  revalidatePath(`/invoices/${saleId}`)
  revalidatePath('/profile')
  return { success: true }
}

async function verifyStaffUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin' && profile?.role !== 'logistics') {
    return { error: 'Forbidden: staff access required' }
  }
  return { user, role: profile.role }
}

export async function updateSaleStatus(saleId: string, status: 'pending' | 'paid' | 'cancelled' | 'refunded') {
  const authCheck = await verifyAdminUser()
  if (authCheck.error) return { error: authCheck.error }

  const supabase = createAdminClient()
  const shouldReleaseSlot = status === 'cancelled' || status === 'refunded'
  const { error } = await supabase
    .from('sales')
    .update({
      status,
      ...(shouldReleaseSlot ? { pickup_slot_id: null } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', saleId)
  
  if (error) return { error: error.message }
  
  revalidatePath(`/admin/sales/${saleId}`)
  revalidatePath('/admin/sales')
  revalidatePath('/admin/logistics')
  revalidatePath(`/invoices/${saleId}`)
  revalidatePath(`/gate-pass/${saleId}`)
  revalidatePath(`/gate-pass/${saleId}/verify`)
  return { success: true }
}

export async function markAsCollected(saleId: string) {
  const authCheck = await verifyStaffUser()
  if (authCheck.error) return { error: authCheck.error }

  const supabase = createAdminClient()
  const { data: existingSale, error: fetchErr } = await supabase
    .from('sales')
    .select('status')
    .eq('id', saleId)
    .single()

  if (fetchErr || !existingSale) return { error: 'Invoice not found' }
  if (existingSale.status !== 'paid') {
    return { error: `Cannot release order with status "${existingSale.status}". Invoice must be paid.` }
  }

  const { error } = await supabase.from('sales').update({ 
    collected_at: new Date().toISOString(),
    updated_at: new Date().toISOString() 
  }).eq('id', saleId)

  if (error) return { error: error.message }
  
  revalidatePath(`/admin/sales/${saleId}`)
  revalidatePath('/admin/logistics')
  revalidatePath(`/invoices/${saleId}`)
  revalidatePath(`/gate-pass/${saleId}`)
  revalidatePath(`/gate-pass/${saleId}/verify`)
  return { success: true }
}

export async function generateEventInvoicesAction(eventId: string) {
    try {
        const authCheck = await verifyAdminUser()
        if (authCheck.error) return { error: authCheck.error }

        const supabase = createAdminClient()
        const { data, error } = await supabase.rpc('generate_event_invoices', {
            p_event_id: eventId
        })

        if (error) throw error

        revalidatePath(`/admin/events/${eventId}`)
        revalidatePath('/admin/sales')
        
        const count = Array.isArray(data) ? data.length : 0;
        return { success: true, count }
    } catch (err: any) {
        console.error("Invoicing Error:", err.message)
        return { error: err.message }
    }
}

async function verifyAdminUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') return { error: 'Admin only' }
  return { user }
}

async function refundAcrossSalePaymentIntents(
  adminSupabase: ReturnType<typeof createAdminClient>,
  sale: {
    id?: string
    event_id?: string | null
    winner_id?: string | null
    stripe_payment_intent_id?: string | null
    invoice_number?: string | null
  },
  amountCents: number,
  metadata?: Record<string, string>
) {
  if (amountCents <= 0) return

  const Stripe = (await import('stripe')).default
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-01-28.clover',
  })

  const candidatePiIds: string[] = []
  if (sale.stripe_payment_intent_id) {
    candidatePiIds.push(sale.stripe_payment_intent_id)
  }

  // Also include any separately captured deposit hold PaymentIntent for this event/winner
  let capturedHoldRegId: string | null = null
  if (sale.event_id && sale.winner_id) {
    const { data: reg } = await adminSupabase
      .from('event_registrations')
      .select('id, stripe_payment_intent_id, deposit_captured')
      .eq('event_id', sale.event_id)
      .eq('user_id', sale.winner_id)
      .maybeSingle()

    if (reg?.stripe_payment_intent_id && reg.deposit_captured) {
      capturedHoldRegId = reg.id
      if (!candidatePiIds.includes(reg.stripe_payment_intent_id)) {
        candidatePiIds.push(reg.stripe_payment_intent_id)
      }
    }
  }

  if (candidatePiIds.length === 0) {
    throw new Error('No Stripe transaction linked to this sale')
  }

  let leftCents = amountCents
  let refundedHoldFully = false

  for (const piId of candidatePiIds) {
    if (leftCents <= 0) break

    const pi = await stripe.paymentIntents.retrieve(piId, { expand: ['latest_charge'] })
    const latestCharge = pi.latest_charge && typeof pi.latest_charge !== 'string' ? pi.latest_charge : null
    const refundableCents = latestCharge
      ? Math.max(0, (latestCharge.amount || 0) - (latestCharge.amount_refunded || 0))
      : Math.max(0, pi.amount_received || 0)

    if (refundableCents <= 0) continue

    const toRefund = Math.min(leftCents, refundableCents)
    await stripe.refunds.create({
      payment_intent: piId,
      amount: toRefund,
      reason: 'requested_by_customer',
      ...(metadata ? { metadata } : {}),
    })

    if (capturedHoldRegId && piId !== sale.stripe_payment_intent_id && toRefund >= refundableCents) {
      refundedHoldFully = true
    }

    leftCents -= toRefund
  }

  if (refundedHoldFully && capturedHoldRegId) {
    await adminSupabase
      .from('event_registrations')
      .update({ status: 'refunded' })
      .eq('id', capturedHoldRegId)
  }

  if (leftCents > 0) {
    throw new Error(
      `Stripe refundable balance was $${((amountCents - leftCents) / 100).toFixed(2)}, short by $${(leftCents / 100).toFixed(2)}.`
    )
  }
}

export async function refundSale(saleId: string) {
  try {
    const authCheck = await verifyAdminUser()
    if (authCheck.error) throw new Error(authCheck.error)

    const supabase = createAdminClient()

    // 1. Atomically claim the sale for refund (prevents double-refund)
    const { data: sale, error: claimError } = await supabase
        .from('sales')
        .update({ status: 'refunding', updated_at: new Date().toISOString() })
        .eq('id', saleId)
        .eq('status', 'paid')
        .select('id, event_id, winner_id, invoice_number, stripe_payment_intent_id, total_amount, refunded_amount')
        .single()

    if (claimError || !sale) {
      throw new Error(claimError?.message || "Sale not found or not in paid status")
    }
    if (!sale.stripe_payment_intent_id) {
      await supabase.from('sales').update({ status: 'paid' }).eq('id', saleId)
      throw new Error("No Stripe transaction linked to this sale")
    }

    const totalAmount = Number(sale.total_amount || 0)
    const alreadyRefunded = Number(sale.refunded_amount || 0)
    const remainingCents = Math.max(0, Math.round((totalAmount - alreadyRefunded) * 100))

    // 2. Refund remaining balance across the sale PaymentIntent (and any captured deposit hold)
    if (remainingCents > 0) {
      try {
        await refundAcrossSalePaymentIntents(supabase, sale, remainingCents, {
          sale_id: saleId,
          invoice: sale.invoice_number || '',
        })
      } catch (stripeErr: any) {
        // Stripe failed — revert status
        await supabase.from('sales').update({ status: 'paid' }).eq('id', saleId)
        throw stripeErr
      }
    }

    // 4. Finalize in Database (mark sale + any remaining items as refunded)
    const { error: itemsErr } = await supabase
        .from('sale_items')
        .update({ status: 'refunded' })
        .eq('sale_id', saleId)
        .neq('status', 'refunded')
    if (itemsErr) throw itemsErr

    const { error: saleErr } = await supabase
        .from('sales')
        .update({
          status: 'refunded',
          refunded_amount: totalAmount,
          pickup_slot_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', saleId)
    if (saleErr) throw saleErr

    revalidatePath(`/admin/sales/${saleId}`)
    revalidatePath('/admin/sales')
    revalidatePath('/admin/logistics')
    revalidatePath(`/invoices/${saleId}`)
    return { success: true }

  } catch (err: any) {
    console.error("Refund error:", err.message)
    return { error: err.message }
  }
}

export async function refundSaleItem(saleItemId: string) {
  try {
    const authCheck = await verifyAdminUser()
    if (authCheck.error) throw new Error(authCheck.error)

    const supabase = createAdminClient()

    // 1. Atomically claim the item for refund (prevents double-refund race condition)
    const { data: claimed, error: claimError } = await supabase
        .from('sale_items')
        .update({ status: 'refunding' })
        .eq('id', saleItemId)
        .neq('status', 'refunded')
        .neq('status', 'refunding')
        .select('*, sales(*)')
        .single()

    if (claimError || !claimed) {
      throw new Error(claimError?.message || "Item already refunded or not found")
    }

    const sale = claimed.sales
    if (sale.status !== 'paid') {
      // Revert claim
      await supabase.from('sale_items').update({ status: 'active' }).eq('id', saleItemId)
      throw new Error("Parent sale must be paid to refund items")
    }
    if (!sale.stripe_payment_intent_id) {
      await supabase.from('sale_items').update({ status: 'active' }).eq('id', saleItemId)
      throw new Error("No Stripe transaction linked to this sale")
    }

    // 2. Calculate refund amount with line-by-line cent rounding (matching generate_event_invoices)
    const hammer = Math.round(Number(claimed.hammer_price) * 100) / 100
    const bpRate = Number(sale.buyers_premium_rate) / 100
    const taxRate = Number(sale.tax_rate) / 100

    const bpAmount = Math.round(hammer * bpRate * 100) / 100
    const taxAmount = Math.round((hammer + bpAmount) * taxRate * 100) / 100
    const totalRefundCents = Math.round((hammer + bpAmount + taxAmount) * 100)

    // 3. Refund across sale PaymentIntent (and any captured deposit hold if needed)
    try {
      await refundAcrossSalePaymentIntents(supabase, sale, totalRefundCents, {
        sale_item_id: saleItemId,
        invoice: sale.invoice_number || '',
      })
    } catch (stripeErr: any) {
      // Stripe failed — revert the claim
      await supabase.from('sale_items').update({ status: 'active' }).eq('id', saleItemId)
      throw stripeErr
    }

    // 5. Finalize in Database
    const { error: itemFinalErr } = await supabase
      .from('sale_items')
      .update({ status: 'refunded' })
      .eq('id', saleItemId)
    if (itemFinalErr) throw itemFinalErr

    const newRefundTotal = Math.round((Number(sale.refunded_amount || 0) + (totalRefundCents / 100)) * 100) / 100
    const { count: remainingActiveItems } = await supabase
      .from('sale_items')
      .select('id', { count: 'exact', head: true })
      .eq('sale_id', sale.id)
      .neq('status', 'refunded')

    const totalSaleAmount = Number(sale.total_amount || 0)
    const isFullyRefunded = (remainingActiveItems ?? 0) === 0 || newRefundTotal >= totalSaleAmount - 0.005

    const { error: saleFinalErr } = await supabase
      .from('sales')
      .update({
        refunded_amount: isFullyRefunded ? totalSaleAmount : newRefundTotal,
        ...(isFullyRefunded ? { status: 'refunded', pickup_slot_id: null } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', sale.id)
    if (saleFinalErr) throw saleFinalErr

    revalidatePath(`/admin/sales/${sale.id}`)
    revalidatePath('/admin/sales')
    revalidatePath('/admin/logistics')
    revalidatePath(`/invoices/${sale.id}`)
    return { success: true, amount: totalRefundCents / 100, fullyRefunded: isFullyRefunded }

  } catch (err: any) {
    console.error("Partial refund error:", err.message)
    return { error: err.message }
  }
}

export async function sendInvoiceEmailAction(saleId: string) {
  try {
    const supabase = await createClient()
    const adminSupabase = createAdminClient()

    // Verify admin
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Unauthorized')
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'admin') throw new Error('Admin only')

    // Get sale with items and winner
    const { data: sale, error } = await adminSupabase
      .from('sales')
      .select('*, sale_items(*, auction:auctions(title, lot_number)), winner:profiles(full_name, email)')
      .eq('id', saleId)
      .single()

    if (error || !sale) throw new Error('Sale not found')

    let recipientEmail = sale.winner?.email
    if (!recipientEmail) {
      const { data: { user: authUser } } = await adminSupabase.auth.admin.getUserById(sale.winner_id)
      recipientEmail = authUser?.email
    }
    if (!recipientEmail) throw new Error('No email found for this customer')

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'

    const items = (sale.sale_items || [])
      .filter((i: any) => i.status !== 'refunded')
      .map((i: any) => ({
        title: i.auction?.title || 'Item',
        lotNumber: i.auction?.lot_number,
        price: Number(i.hammer_price),
      }))

    await sendInvoiceEmail({
      to: recipientEmail,
      customerName: sale.winner?.full_name || 'Customer',
      invoiceNumber: sale.invoice_number,
      items,
      hammerTotal: Number(sale.hammer_price),
      buyersPremium: Number(sale.buyers_premium_amount),
      tax: Number(sale.tax_amount),
      totalAmount: Number(sale.total_amount),
      invoiceUrl: `${siteUrl}/invoices/${saleId}`,
    })

    return { success: true, email: recipientEmail }
  } catch (err: any) {
    console.error('Send invoice email error:', err.message)
    return { error: err.message }
  }
}

export interface SaleStripeTransactionItem {
  id: string
  role: 'invoice' | 'hold'
  status: string
  amountAuthorized: number
  amountCharged: number
  amountRefunded: number
  netOnStripe: number
  cardBrand: string | null
  cardLast4: string | null
  createdAt: string
  description: string | null
  dashboardUrl: string
  refunds: Array<{
    id: string
    amount: number
    status: string | null
    createdAt: string
  }>
}

export interface SaleStripeLedger {
  isTestMode: boolean
  transactions: SaleStripeTransactionItem[]
  totals: {
    totalCharged: number
    totalRefunded: number
    netOnStripe: number
  }
}

export async function getSaleStripeLedger(saleId: string): Promise<{ data?: SaleStripeLedger; error?: string }> {
  try {
    const authCheck = await verifyAdminUser()
    if (authCheck.error) return { error: authCheck.error }

    const adminSupabase = createAdminClient()

    const { data: sale, error: saleErr } = await adminSupabase
      .from('sales')
      .select('id, event_id, winner_id, stripe_payment_intent_id')
      .eq('id', saleId)
      .single()

    if (saleErr || !sale) return { error: 'Sale not found' }

    const piEntries: Array<{ id: string; role: 'invoice' | 'hold' }> = []
    if (sale.stripe_payment_intent_id) {
      piEntries.push({ id: sale.stripe_payment_intent_id, role: 'invoice' })
    }

    if (sale.event_id && sale.winner_id) {
      const { data: reg } = await adminSupabase
        .from('event_registrations')
        .select('stripe_payment_intent_id')
        .eq('event_id', sale.event_id)
        .eq('user_id', sale.winner_id)
        .maybeSingle()

      if (reg?.stripe_payment_intent_id && !piEntries.some((p) => p.id === reg.stripe_payment_intent_id)) {
        piEntries.push({ id: reg.stripe_payment_intent_id, role: 'hold' })
      }
    }

    const isTestMode = Boolean(process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_'))
    const dashboardBase = isTestMode
      ? 'https://dashboard.stripe.com/test/payments'
      : 'https://dashboard.stripe.com/payments'

    if (piEntries.length === 0) {
      return {
        data: {
          isTestMode,
          transactions: [],
          totals: { totalCharged: 0, totalRefunded: 0, netOnStripe: 0 },
        },
      }
    }

    const Stripe = (await import('stripe')).default
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2026-01-28.clover',
    })

    const transactions: SaleStripeTransactionItem[] = []

    for (const entry of piEntries) {
      try {
        const [pi, refundsList] = await Promise.all([
          stripe.paymentIntents.retrieve(entry.id, {
            expand: ['latest_charge', 'payment_method'],
          }),
          stripe.refunds.list({ payment_intent: entry.id, limit: 20 }),
        ])

        const latestCharge =
          pi.latest_charge && typeof pi.latest_charge !== 'string' ? pi.latest_charge : null
        const pm =
          pi.payment_method && typeof pi.payment_method !== 'string' ? pi.payment_method : null

        const amountAuthorized = Math.round(pi.amount || 0) / 100
        const amountCharged = Math.round(pi.amount_received || 0) / 100
        const amountRefunded = Math.round(latestCharge?.amount_refunded || 0) / 100
        const netOnStripe = Math.max(0, Math.round((amountCharged - amountRefunded) * 100) / 100)

        const cardBrand =
          latestCharge?.payment_method_details?.card?.brand || pm?.card?.brand || null
        const cardLast4 =
          latestCharge?.payment_method_details?.card?.last4 || pm?.card?.last4 || null

        transactions.push({
          id: pi.id,
          role: entry.role,
          status: pi.status,
          amountAuthorized,
          amountCharged,
          amountRefunded,
          netOnStripe,
          cardBrand,
          cardLast4,
          createdAt: new Date(pi.created * 1000).toISOString(),
          description: pi.description || null,
          dashboardUrl: `${dashboardBase}/${pi.id}`,
          refunds: (refundsList.data || []).map((r) => ({
            id: r.id,
            amount: Math.round(r.amount || 0) / 100,
            status: r.status || null,
            createdAt: new Date(r.created * 1000).toISOString(),
          })),
        })
      } catch (piErr: any) {
        console.warn(`Could not fetch Stripe PI ${entry.id}:`, piErr?.message)
      }
    }

    const totalCharged =
      Math.round(transactions.reduce((acc, t) => acc + t.amountCharged, 0) * 100) / 100
    const totalRefunded =
      Math.round(transactions.reduce((acc, t) => acc + t.amountRefunded, 0) * 100) / 100
    const netOnStripe =
      Math.round(transactions.reduce((acc, t) => acc + t.netOnStripe, 0) * 100) / 100

    return {
      data: {
        isTestMode,
        transactions,
        totals: { totalCharged, totalRefunded, netOnStripe },
      },
    }
  } catch (err: any) {
    console.error('STRIPE LEDGER ERROR:', err?.message || err)
    return { error: err?.message || 'Failed to load Stripe transactions' }
  }
}

function escapeCsvCell(val: unknown): string {
  const str = val == null ? '' : String(val)
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export async function exportSalesCsvAction(
  statusFilter?: string,
  options?: { eventId?: string; bidderId?: string }
) {
  try {
    const authCheck = await verifyAdminUser()
    if (authCheck.error) return { error: authCheck.error }

    const adminSupabase = createAdminClient()

    let query = adminSupabase
      .from('sales')
      .select(`
        id,
        invoice_number,
        created_at,
        status,
        hammer_price,
        buyers_premium_rate,
        buyers_premium_amount,
        tax_rate,
        tax_amount,
        total_amount,
        refunded_amount,
        collected_at,
        stripe_payment_intent_id,
        winner:profiles(full_name, email),
        event:auction_events(title),
        sale_items(id, status)
      `)
      .order('created_at', { ascending: false })

    if (statusFilter && statusFilter !== 'all') {
      query = query.eq('status', statusFilter)
    }
    if (options?.eventId) {
      query = query.eq('event_id', options.eventId)
    }
    if (options?.bidderId) {
      query = query.eq('winner_id', options.bidderId)
    }

    const { data: rows, error } = await query
    if (error) throw error

    const headers = [
      'Invoice #',
      'Date (UTC)',
      'Event',
      'Customer',
      'Email',
      'Status',
      'Active Items',
      'Hammer Price ($)',
      'BP Rate (%)',
      'Buyer Premium ($)',
      'Tax Rate (%)',
      'Sales Tax ($)',
      'Invoice Total ($)',
      'Refunded ($)',
      'Net Collected ($)',
      'Collected At',
      'Stripe PaymentIntent',
    ]

    let sumHammer = 0
    let sumBp = 0
    let sumTax = 0
    let sumTotal = 0
    let sumRefunded = 0
    let sumNet = 0

    const csvLines = [headers.map(escapeCsvCell).join(',')]

    for (const s of rows || []) {
      const hammer = Number(s.hammer_price || 0)
      const bp = Number(s.buyers_premium_amount || 0)
      const tax = Number(s.tax_amount || 0)
      const total = Number(s.total_amount || 0)
      const refunded = Number(s.refunded_amount || 0)
      const isVoid = s.status === 'cancelled' || s.status === 'refunded'
      const net = isVoid ? 0 : Math.max(0, Math.round((total - refunded) * 100) / 100)

      if (s.status === 'paid') {
        sumHammer += hammer
        sumBp += bp
        sumTax += tax
        sumTotal += total
        sumRefunded += refunded
        sumNet += net
      }

      const winner = Array.isArray(s.winner) ? s.winner[0] : s.winner
      const event = Array.isArray(s.event) ? s.event[0] : s.event
      const activeItemsCount = (s.sale_items || []).filter((i: any) => i.status !== 'refunded').length

      csvLines.push(
        [
          s.invoice_number || s.id.slice(0, 8),
          s.created_at ? new Date(s.created_at).toISOString() : '',
          event?.title || '',
          winner?.full_name || '',
          winner?.email || '',
          s.status || '',
          activeItemsCount,
          hammer.toFixed(2),
          Number(s.buyers_premium_rate || 0).toFixed(2),
          bp.toFixed(2),
          Number(s.tax_rate || 0).toFixed(2),
          tax.toFixed(2),
          total.toFixed(2),
          refunded.toFixed(2),
          net.toFixed(2),
          s.collected_at ? new Date(s.collected_at).toISOString() : '',
          s.stripe_payment_intent_id || '',
        ]
          .map(escapeCsvCell)
          .join(',')
      )
    }

    // Add summary row for paid invoices (ready for accounting / tax filing)
    csvLines.push(
      [
        'TOTALS (PAID ONLY)',
        '',
        '',
        '',
        '',
        '',
        '',
        sumHammer.toFixed(2),
        '',
        sumBp.toFixed(2),
        '',
        sumTax.toFixed(2),
        sumTotal.toFixed(2),
        sumRefunded.toFixed(2),
        sumNet.toFixed(2),
        '',
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    )

    return {
      success: true,
      csv: csvLines.join('\n'),
      count: rows?.length || 0,
      filename: `virginia-sales-${statusFilter && statusFilter !== 'all' ? statusFilter : 'all'}-${new Date().toISOString().slice(0, 10)}.csv`,
    }
  } catch (err: any) {
    console.error('EXPORT SALES CSV ERROR:', err?.message || err)
    return { error: err?.message || 'Failed to export CSV' }
  }
}

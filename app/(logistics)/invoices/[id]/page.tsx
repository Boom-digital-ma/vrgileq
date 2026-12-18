import { createClient } from '@/lib/supabase/server'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { cn, formatEventDate } from '@/lib/utils'
import PrintInvoiceButton from '@/components/auction/PrintInvoiceButton'
import PickupScheduler from '@/components/auction/PickupScheduler'
import { Truck, ShieldCheck } from 'lucide-react'

export const dynamic = 'force-dynamic'

interface InvoicePageProps {
  params: Promise<{ id: string }>
}

export default async function InvoicePage({ params }: InvoicePageProps) {
  const { id } = await params
  const supabase = await createClient()

  // 1. Fetch User Session
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/signin')

  // 2. Fetch Sale/Invoice Data with related info
  const { data: sale, error } = await supabase
    .from('sales')
    .select(`
      *,
      sale_items (
        id,
        hammer_price,
        auction:auctions (
            title,
            lot_number,
            description
        )
      ),
      winner:profiles (
        full_name,
        email,
        phone,
        address_line,
        city,
        state,
        zip_code,
        country
      ),
      event:auction_events (
        title,
        location
      )
    `)
    .eq('id', id)
    .single()

  if (error || !sale) {
    console.error('Invoice fetch error:', error)
    return notFound()
  }

  // 4. Fetch available pickup slots for this event
  const { data: slots } = await supabase
    .from('pickup_slots_with_counts')
    .select('*')
    .eq('event_id', sale.event_id)
    .order('start_at', { ascending: true })

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  const isAdmin = profile?.role === 'admin'
  if (sale.winner_id !== user.id && !isAdmin) {
    return redirect('/profile')
  }

  return (
    <div className="min-h-screen bg-zinc-50 px-4 py-8 font-sans antialiased text-secondary sm:px-6 lg:px-8 print:bg-white print:py-0 print:px-0">
      {/* Admin Indicator for Invoices */}
      {isAdmin && sale.winner_id !== user.id && (
        <div className="max-w-4xl mx-auto mb-5 bg-secondary text-white py-2.5 px-5 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2.5 print:hidden">
          <ShieldCheck size={15} className="text-primary" /> Administrative View: Customer Invoice ({(sale.winner as any)?.full_name})
        </div>
      )}

      <div className="max-w-4xl mx-auto print:max-w-none">
        {/* Actions - Hidden on print */}
        <div className="mb-5 flex items-center justify-between print:hidden">
          <h1 className="text-2xl font-bold text-secondary font-display">Invoice Details</h1>
          <div className="flex gap-3">
            {sale.status === 'paid' && (Number(sale.total_amount || 0) - Number(sale.refunded_amount || 0)) > 0 && (
              <Link 
                href={`/gate-pass/${sale.id}`}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors shadow-xs text-xs font-bold"
              >
                <Truck size={16} />
                Gate Pass
              </Link>
            )}
            <PrintInvoiceButton />
          </div>
        </div>

        {/* Invoice Container */}
        <div className="bg-white rounded-3xl shadow-xl shadow-secondary/5 overflow-hidden border border-zinc-200/80 print:shadow-none print:border-none print:rounded-none print:m-0">
          {/* Header */}
          <div className="flex flex-col items-start justify-between gap-5 bg-white p-6 text-secondary sm:flex-row sm:p-8 border-b border-zinc-100">
            <div>
              <Image 
                src="/images/logo-virginia-transparent.png"
                alt="Virginia Liquidation" 
                width={200} 
                height={60} 
                className="mb-4 h-10 w-auto object-contain"
              />
              <div className="space-y-0.5 text-zinc-500 text-sm">
                <p>6415 Virginia Manor Rd</p>
                <p>Beltsville, MD 20705</p>
                <p>support@virginialiquidation.com</p>
                <p>+1 (703) 869-1965</p>
              </div>
            </div>
            <div className="text-left sm:text-right w-full sm:w-auto">
              <h2 className="text-3xl font-bold font-display tracking-tight text-secondary mb-2">Invoice</h2>
              <div className="space-y-1 text-sm font-medium">
                <p className="text-zinc-400 uppercase text-[11px] font-bold tracking-wider">Number</p>
                <p className="text-lg font-bold font-mono">{sale.invoice_number}</p>
                <p className="text-zinc-400 uppercase text-[11px] font-bold tracking-wider mt-3">Date</p>
                <p className="text-zinc-700">{formatEventDate(sale.created_at)}</p>
              </div>
            </div>
          </div>

          {sale.status === 'refunded' || sale.status === 'cancelled' ? (
            <div className="bg-rose-50 border-b border-rose-200 px-6 py-4 sm:px-8 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                {sale.status === 'refunded' ? 'Invoice Refunded — Pickup Cancelled' : 'Invoice Cancelled — Void'}
              </p>
              <p className="text-xs text-rose-600 mt-1">
                No payment or warehouse pickup is required for this invoice.
              </p>
            </div>
          ) : (
            <div className="bg-zinc-50/70 border-b border-zinc-100 px-6 py-5 sm:px-8 print:hidden">
              <PickupScheduler 
                saleId={sale.id}
                eventId={sale.event_id}
                currentSlotId={sale.pickup_slot_id}
                slots={slots || []}
                isPaid={sale.status === 'paid'}
                isCollected={!!sale.collected_at}
              />
            </div>
          )}

          <div className="p-6 sm:p-8">
            {/* Bill To / Details Grid */}
            <div className="mb-8 grid grid-cols-1 gap-7 sm:grid-cols-2">
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-3">Bill To</h3>
                <div className="space-y-1">
                  <p className="text-lg font-bold text-secondary font-display">{(sale.winner as any).full_name}</p>
                  <p className="text-sm text-zinc-600">{(sale.winner as any).email}</p>
                  {(sale.winner as any).phone && <p className="text-sm text-zinc-600">{(sale.winner as any).phone}</p>}
                  <p className="text-sm text-zinc-600 mt-2">
                    {(sale.winner as any).address_line}<br />
                    {(sale.winner as any).city}, {(sale.winner as any).state} {(sale.winner as any).zip_code}<br />
                    {(sale.winner as any).country}
                  </p>
                </div>
              </div>
              <div className="sm:text-right">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-3">Auction Details</h3>
                <div className="space-y-1">
                  <p className="font-bold text-secondary font-display">{(sale.event as any)?.title || 'Auction Event'}</p>
                  <p className="text-zinc-500 text-sm">{(sale.event as any)?.location || 'Online Auction'}</p>
                  <div className="mt-3 inline-block px-3 py-1 rounded-full bg-teal-50 text-teal-700 text-xs font-bold uppercase tracking-wider border border-teal-200">
                    Status: {sale.status}
                  </div>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="mb-8">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200">
                    <th className="py-3 text-[11px] font-bold uppercase tracking-wider text-zinc-400">Description</th>
                    <th className="py-3 text-right text-[11px] font-bold uppercase tracking-wider text-zinc-400">Lot #</th>
                    <th className="py-3 text-right text-[11px] font-bold uppercase tracking-wider text-zinc-400">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {sale.sale_items?.map((item: any) => (
                    <tr key={item.id}>
                        <td className="py-4 pr-4">
                        <p className="font-bold text-secondary text-base font-display">{item.auction?.title}</p>
                        {item.auction?.description && (
                          <p className="text-xs text-zinc-500 max-w-md line-clamp-1 mt-0.5">{item.auction?.description}</p>
                        )}
                        </td>
                        <td className="py-4 text-right text-sm font-medium text-zinc-600 tabular-nums">
                        {item.auction?.lot_number || 'N/A'}
                        </td>
                        <td className="py-4 text-right font-bold text-secondary tabular-nums">
                        ${Number(item.hammer_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            <div className="flex justify-end">
              <div className="w-full sm:w-80 space-y-2.5">
                <div className="flex justify-between text-sm text-zinc-500">
                  <span>Hammer Price</span>
                  <span className="tabular-nums">${Number(sale.hammer_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-sm text-zinc-500">
                  <span>Buyer&apos;s Premium ({sale.buyers_premium_rate}%)</span>
                  <span className="tabular-nums">${Number(sale.buyers_premium_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-sm text-zinc-500">
                  <span>Sales Tax ({sale.tax_rate}%)</span>
                  <span className="tabular-nums">${Number(sale.tax_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="pt-3 border-t border-zinc-200 flex justify-between items-center">
                  <span className="font-bold text-secondary">Total Amount</span>
                  <span className="text-2xl font-bold text-primary font-display tabular-nums">
                    ${Number(sale.total_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Footer Notes */}
            <div className="mt-8 border-t border-zinc-100 pt-5 text-center">
              <p className="text-zinc-500 text-sm">
                Thank you for your business. Please schedule your local pickup within the posted pickup window.
              </p>
              <p className="text-zinc-400 text-[11px] font-semibold mt-3 uppercase tracking-wider">
                Virginia Liquidation • Beltsville, MD
              </p>
            </div>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body { background: white !important; padding: 0 !important; margin: 0 !important; }
          .print\:hidden { display: none !important; }
          @page { margin: 0.5cm; size: auto; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .break-inside-avoid { break-inside: avoid; }
        }
      `}} />
    </div>
  )
}

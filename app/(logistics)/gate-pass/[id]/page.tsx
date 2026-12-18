import { createClient } from '@/lib/supabase/server'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { format } from 'date-fns'
import PrintInvoiceButton from '@/components/auction/PrintInvoiceButton'
import { CheckCircle2, Truck, Calendar, Clock, MapPin, ShieldCheck } from 'lucide-react'

export const dynamic = 'force-dynamic'

interface GatePassPageProps {
  params: Promise<{ id: string }>
}

export default async function GatePassPage({ params }: GatePassPageProps) {
  const { id } = await params
  const supabase = await createClient()

  // 1. Fetch User Session
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/signin')

  // 2. Fetch Sale Data with pickup info
  const { data: sale, error } = await supabase
    .from('sales')
    .select(`
      *,
      auction:auctions (
        title,
        lot_number,
        description,
        image_url
      ),
      sale_items (
        id,
        status,
        auction_id,
        hammer_price,
        auction:auctions (
          title,
          lot_number,
          image_url
        )
      ),
      winner:profiles (
        full_name,
        email,
        phone
      ),
      event:auction_events (
        title,
        location
      ),
      pickup_slot:pickup_slots (
        start_at,
        end_at
      )
    `)
    .eq('id', id)
    .single()

  if (error || !sale) {
    console.error('Gate Pass fetch error:', error)
    return notFound()
  }

  // 3. Authorization check
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  const isAdmin = profile?.role === 'admin'
  if (sale.winner_id !== user.id && !isAdmin) {
    return redirect('/profile')
  }

  // 4. Verification Check: Must be PAID with active balance to have a gate pass
  const activeItems = (sale.sale_items || []).filter((item: any) => item.status !== 'refunded')
  const netPaid = Math.max(0, Number(sale.total_amount || 0) - Number(sale.refunded_amount || 0))
  const isVoid = sale.status === 'refunded' || sale.status === 'cancelled'

  if (sale.status !== 'paid' || (sale.sale_items && sale.sale_items.length > 0 && activeItems.length === 0)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-zinc-50 font-sans text-secondary">
        <div className="max-w-md w-full bg-white p-10 rounded-3xl shadow-xl border border-zinc-200/80 text-center">
          <div className="h-16 w-16 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-500 mx-auto mb-6 border border-amber-200">
            <CheckCircle2 size={32} />
          </div>
          <h1 className="text-2xl font-bold text-secondary mb-3 font-display">
            {isVoid ? 'Gate Pass Revoked' : 'Payment Required'}
          </h1>
          <p className="text-zinc-500 text-sm mb-7 leading-relaxed">
            {isVoid ? (
              <>This invoice has been <strong>{sale.status.toUpperCase()}</strong>. No warehouse pickup is authorized for this pass.</>
            ) : (
              <>Your Gate Pass will be generated automatically once your payment has been confirmed as <strong>PAID</strong>.</>
            )}
          </p>
          <Link href={`/invoices/${sale.id}`} className="inline-block bg-secondary text-white px-7 py-3 rounded-xl font-bold text-xs uppercase tracking-wider shadow-md hover:bg-primary transition-colors">
            View Invoice
          </Link>
        </div>
      </div>
    )
  }

  const isCollected = !!sale.collected_at

  // Generate a verification URL for the QR Code (pointing to the simplified verification page)
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'
  const verificationUrl = `${siteUrl}/gate-pass/${sale.id}/verify`
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(verificationUrl)}`

  return (
    <div className="min-h-screen bg-zinc-100 px-4 py-8 font-sans antialiased text-secondary sm:px-6 lg:px-8 print:bg-white print:py-0 print:px-0">
      {/* Admin Indicator for Gate Pass */}
      {isAdmin && sale.winner_id !== user.id && (
        <div className="max-w-2xl mx-auto mb-5 bg-secondary text-white py-2.5 px-5 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2.5 print:hidden">
          <ShieldCheck size={15} className="text-primary" /> Administrative View: Customer Gate Pass ({(sale.winner as any)?.full_name})
        </div>
      )}

      <div className="max-w-2xl mx-auto print:max-w-none">
        {/* Actions - Hidden on print */}
        <div className="mb-5 flex items-center justify-between print:hidden">
          <h1 className="text-2xl font-bold text-secondary font-display">Gate Pass</h1>
          <PrintInvoiceButton />
        </div>

        {/* Gate Pass Container */}
        <div className="bg-white rounded-3xl shadow-xl shadow-secondary/5 overflow-hidden border border-zinc-200/80 print:shadow-none print:border-none print:rounded-none relative print:m-0">
          
          {/* Top Stamp / Status */}
          <div className="absolute top-7 right-7 rotate-12 opacity-20 print:opacity-100 pointer-events-none">
            <div className={`rounded-xl border-4 px-5 py-2 text-center font-bold uppercase tracking-wider font-display ${isCollected ? 'border-emerald-500 text-emerald-500' : 'border-primary text-primary'}`}>
              <p className="text-2xl leading-none">{isCollected ? 'Released' : 'Authorized'}</p>
              {!isCollected && <p className="mt-1 text-[10px] tracking-widest">For Pickup</p>}
            </div>
          </div>

          {/* Header */}
          <div className="border-b-4 border-double border-zinc-200 p-6 sm:p-8">
            <Image 
              src="/images/logo-virginia-transparent.png" 
              alt="Virginia Liquidation" 
              width={180} 
              height={50} 
              className="mb-5 h-10 w-auto object-contain"
            />
            <div className="flex justify-between items-end">
              <div>
                <h2 className="text-3xl font-bold font-display tracking-tight text-secondary leading-none">Gate Pass</h2>
                <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mt-2">Authorization for Pickup</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-bold uppercase text-zinc-400 tracking-wider mb-1">Pass Number</p>
                <p className="text-xl font-bold font-mono text-secondary">GP-{sale.invoice_number.split('-')[1]}</p>
              </div>
            </div>
          </div>

          <div className="space-y-7 p-6 print:space-y-7 print:p-8 sm:p-8">
            
            {/* Primary Details: QR & Appointment */}
            <div className="flex flex-col items-center gap-6 rounded-2xl border border-zinc-200/80 bg-zinc-50 p-6 sm:flex-row sm:items-start break-inside-avoid">
              <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-zinc-200 shrink-0">
                <img src={qrCodeUrl} alt="Verification QR" className="w-32 h-32" />
                <p className="text-[10px] font-bold text-center mt-2 uppercase tracking-wider text-zinc-400">Scan to Verify</p>
              </div>
              <div className="flex-1 space-y-4">
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1.5">
                    <Truck size={13} className="text-primary" /> Pickup Appointment
                  </h3>
                  {sale.pickup_slot ? (
                    <div className="space-y-0.5">
                      <p className="text-lg font-bold text-secondary font-display">
                        {format(new Date(sale.pickup_slot.start_at), 'EEEE, MMMM dd, yyyy')}
                      </p>
                      <p className="text-base font-semibold text-primary">
                        {format(new Date(sale.pickup_slot.start_at), 'hh:mm a')} - {format(new Date(sale.pickup_slot.end_at), 'hh:mm a')}
                      </p>
                    </div>
                  ) : (
                    <p className="text-rose-600 font-semibold text-sm underline underline-offset-4">Appointment Not Scheduled</p>
                  )}
                </div>
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1.5">
                    <MapPin size={13} className="text-primary" /> Pickup Location
                  </h3>
                  <p className="text-sm font-semibold text-zinc-700 leading-relaxed">
                    {(sale.event as any)?.location || '6415 Virginia Manor Rd, Beltsville, MD 20705'}
                  </p>
                </div>
              </div>
            </div>

            {/* Lot Verification */}
            <div>
              <h3 className="mb-4 border-b border-zinc-200 pb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">Authorized Lots</h3>
              <div className="space-y-4">
                {activeItems.length > 0 ? (
                  activeItems.map((item: any) => (
                    <div key={item.id} className="flex items-center gap-4">
                      <div className="h-16 w-16 rounded-xl bg-zinc-50 border border-zinc-200 overflow-hidden shrink-0">
                         {item.auction?.image_url && <img src={item.auction.image_url} className="h-full w-full object-cover" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-primary uppercase tracking-wider mb-0.5">Lot #{item.auction?.lot_number || '---'}</p>
                            <h4 className="text-base font-bold text-secondary font-display leading-snug">{item.auction?.title}</h4>
                            <p className="text-[11px] font-mono text-zinc-400 mt-0.5">ID: {item.auction_id}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-bold text-secondary tabular-nums">${Number(item.hammer_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                ) : sale.auction ? (
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-16 rounded-xl bg-zinc-50 border border-zinc-200 overflow-hidden shrink-0">
                       {sale.auction.image_url && <img src={sale.auction.image_url} className="h-full w-full object-cover" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-primary uppercase tracking-wider mb-0.5">Lot #{sale.auction.lot_number || '---'}</p>
                          <h4 className="text-base font-bold text-secondary font-display leading-snug">{sale.auction.title}</h4>
                          <p className="text-[11px] font-mono text-zinc-400 mt-0.5">ID: {sale.auction_id}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-secondary tabular-nums">${Number(sale.hammer_price).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-zinc-400">No lots linked to this pass.</p>
                )}
              </div>

              {/* Total Summary on Gate Pass */}
              <div className="mt-6 flex items-center justify-between border-t border-zinc-200 pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">Total Paid (Clearance Amount)</p>
                <p className="text-2xl font-bold text-emerald-600 font-display tabular-nums">
                  ${netPaid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            </div>

            {/* Holder Info */}
            <div className="grid grid-cols-2 gap-5 border-t border-dashed border-zinc-200 pt-5">
               <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">Registered Buyer</h3>
                  <p className="font-bold text-secondary">{(sale.winner as any).full_name}</p>
                  <p className="text-xs text-zinc-500 mt-0.5">{(sale.winner as any).phone}</p>
               </div>
               <div className="text-right">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">Invoice Reference</h3>
                  <p className="font-bold text-secondary font-mono">{sale.invoice_number}</p>
                  <p className={`text-xs font-semibold mt-0.5 ${isCollected ? 'text-emerald-600' : 'text-primary'}`}>
                    {isCollected ? 'Collected & Released' : 'Paid & Authorized'}
                  </p>
               </div>
            </div>

            {/* Security Notes */}
            <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50 p-4">
               <p className="text-xs text-zinc-500 leading-relaxed text-center">
                 This document authorizes the holder to pick up the specified lots from our warehouse. 
                 Photo ID verification may be required at check-in.
               </p>
            </div>
          </div>
          
          {/* Footer Cut line */}
          <div className="flex items-center justify-between border-t border-zinc-100 px-6 py-4 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <span>Virginia Liquidation Official Gate Pass</span>
            <span>Beltsville, MD</span>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body { background: white !important; padding: 0 !important; margin: 0 !important; }
          .print\:hidden { display: none !important; }
          @page { margin: 0.5cm; size: auto; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        }
      `}} />
    </div>
  )
}

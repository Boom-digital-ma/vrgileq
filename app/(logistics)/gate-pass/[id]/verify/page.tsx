import { createAdminClient, createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { CheckCircle2, XCircle, Package, Calendar, MapPin, ShieldCheck, Clock, Truck, Loader2 } from 'lucide-react'
import { cn, formatEventDate } from '@/lib/utils'
import { markAsCollected } from '@/app/actions/sales'

export const dynamic = 'force-dynamic'

interface VerifyGatePassProps {
  params: Promise<{ id: string }>
}

export default async function VerifyGatePass({ params }: VerifyGatePassProps) {
  const { id } = await params
  const supabaseAdmin = createAdminClient()
  const supabaseAuth = await createClient()

  // 1. Vérifier si l'utilisateur qui regarde la page est autorisé (Admin ou Logistics)
  const { data: { user: currentUser } } = await supabaseAuth.auth.getUser()
  
  let isAuthorized = false
  if (currentUser) {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', currentUser.id)
      .single()
    isAuthorized = profile?.role === 'admin' || profile?.role === 'logistics'
  }

  // 2. Récupérer les données de la vente
  const { data: sale, error } = await supabaseAdmin
    .from('sales')
    .select(`
      id,
      invoice_number,
      status,
      collected_at,
      total_amount,
      refunded_amount,
      winner:profiles (
        full_name
      ),
      event:auction_events (
        title,
        location
      ),
      sale_items (
        id,
        status,
        auction:auctions (
          lot_number,
          title
        )
      )
    `)
    .eq('id', id)
    .single()

  if (error || !sale) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6 text-center font-sans text-secondary">
        <div className="max-w-sm w-full bg-white p-9 rounded-3xl shadow-xl border border-zinc-200/80">
          <div className="h-16 w-16 bg-rose-50 rounded-2xl flex items-center justify-center text-rose-500 mx-auto mb-5 border border-rose-200">
            <XCircle size={32} />
          </div>
          <h1 className="text-xl font-bold font-display text-secondary mb-2">Invalid Pass</h1>
          <p className="text-zinc-500 text-sm leading-relaxed">This record does not exist or has been revoked.</p>
        </div>
      </div>
    )
  }

  const activeItems = (sale.sale_items || []).filter((item: any) => item.status !== 'refunded')
  const isVoid = sale.status === 'refunded' || sale.status === 'cancelled'
  const isPaid = sale.status === 'paid' && (sale.sale_items?.length ? activeItems.length > 0 : true)
  const isCollected = !!sale.collected_at

  // Masking name for public verification (Privacy)
  const rawName = ((sale.winner as any)?.full_name || 'Buyer').trim()
  const nameParts = rawName.split(/\s+/).filter(Boolean)
  const maskedName = nameParts.map((p: string) => p[0] + '***').join(' ')

  return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6 font-sans antialiased text-secondary">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-zinc-200/80 overflow-hidden">
        
        {/* Verification Status Header */}
        <div className={cn(
          "p-8 text-center text-white relative overflow-hidden",
          isPaid ? (isCollected ? "bg-secondary" : "bg-emerald-600") : "bg-rose-600"
        )}>
          <div className="relative z-10">
            <div className="h-16 w-16 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center mx-auto mb-4 border border-white/20">
              {isPaid ? <CheckCircle2 size={32} /> : <XCircle size={32} />}
            </div>
            <h1 className="text-3xl font-bold font-display tracking-tight leading-none mb-2">
              {isPaid
                ? (isCollected ? "Collected" : "Valid Pass")
                : isVoid
                  ? (sale.status === 'refunded' ? "Refunded / Void" : "Cancelled")
                  : "Payment Pending"}
            </h1>
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
              Warehouse Verification
            </p>
          </div>
          <div className="absolute -bottom-10 -right-10 h-40 w-40 bg-white/10 blur-3xl rounded-full pointer-events-none" />
        </div>

        <div className="p-7 space-y-6">
          {/* Authorized Action Button */}
          {isAuthorized && isPaid && !isCollected && (
            <form action={async () => {
              'use server'
              await markAsCollected(sale.id)
            }}>
              <button 
                type="submit"
                className="w-full bg-secondary text-white py-4 rounded-xl font-bold uppercase tracking-wider text-xs hover:bg-emerald-600 transition-all shadow-md flex items-center justify-center gap-2.5 active:scale-[0.99]"
              >
                <Truck size={17} /> Confirm Collection &amp; Release
              </button>
              <p className="text-xs text-zinc-400 text-center mt-2.5">
                Authorized Staff: {currentUser?.email}
              </p>
            </form>
          )}

          {isCollected && (
             <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl text-center">
                <p className="text-emerald-700 font-semibold text-sm">
                   Lots have been collected and released
                </p>
             </div>
          )}

          {!isAuthorized && !isCollected && isPaid && (
              <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl text-center">
                <p className="text-amber-800 font-medium text-xs leading-relaxed">
                    Verification successful. Please present this screen to warehouse staff for pickup release.
                </p>
              </div>
          )}

          {/* Quick Info */}
          <div className="grid grid-cols-2 gap-3.5">
            <div className="bg-zinc-50 p-3.5 rounded-xl border border-zinc-200/80">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">Pass ID</p>
              <p className="text-sm font-bold text-secondary font-mono">GP-{sale.invoice_number.split('-')[1]}</p>
            </div>
            <div className="bg-zinc-50 p-3.5 rounded-xl border border-zinc-200/80">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1">Buyer Initials</p>
              <p className="text-sm font-bold text-secondary uppercase">{maskedName}</p>
            </div>
          </div>

          {/* Lot List */}
          <div>
            <h3 className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Package size={14} className="text-primary" /> Authorized Lots
            </h3>
            <div className="space-y-2.5">
              {activeItems.map((item: any, idx: number) => (
                <div key={item.id || idx} className="flex justify-between items-center py-2 border-b border-zinc-100 last:border-0">
                  <span className="text-sm font-semibold text-secondary truncate max-w-[210px]">{item.auction?.title || 'Lot'}</span>
                  <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">#{item.auction?.lot_number ?? '—'}</span>
                </div>
              ))}
              {activeItems.length === 0 && (
                <p className="text-xs font-semibold text-rose-600">No active lots authorized for release.</p>
              )}
            </div>
          </div>

          {/* Event Info */}
          <div className="space-y-3.5 pt-4 border-t border-zinc-100">
            <div className="flex items-start gap-3">
              <MapPin size={16} className="text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-0.5">Location</p>
                <p className="text-xs font-semibold text-zinc-600">{(sale.event as any)?.location || '6415 Virginia Manor Rd, Beltsville, MD 20705'}</p>
              </div>
            </div>
            {isCollected && (
              <div className="flex items-start gap-3">
                <Clock size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mb-0.5">Collected At</p>
                  <p className="text-xs font-semibold text-zinc-600">{formatEventDate(sale.collected_at)}</p>
                </div>
              </div>
            )}
          </div>

          {/* Footer Branding */}
          <div className="pt-4 border-t border-zinc-100 text-center">
            <div className="flex items-center justify-center gap-2 text-zinc-400">
              <ShieldCheck size={14} />
              <span className="text-[10px] font-bold uppercase tracking-wider">Virginia Liquidation Verification</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

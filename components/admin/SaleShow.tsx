'use client'

import { useShow, useNavigation, useList } from "@refinedev/core"
import {
  ArrowLeft,
  User,
  Package,
  CreditCard,
  CheckCircle2,
  XCircle,
  Printer,
  Truck,
  Loader2,
  Shield,
  Mail,
  ExternalLink,
  RefreshCw,
  AlertTriangle,
} from "lucide-react"
import { useParams } from "next/navigation"
import { cn, formatEventDate } from "@/lib/utils"
import {
  updateSaleStatus,
  refundSale,
  refundSaleItem,
  sendInvoiceEmailAction,
  getSaleStripeLedger,
  SaleStripeLedger,
} from "@/app/actions/sales"
import { toast } from "sonner"
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import PickupScheduler from "@/components/auction/PickupScheduler"

export const SaleShow = () => {
  const { id } = useParams()
  const { list, show } = useNavigation()
  const [loading, setLoading] = useState(false)
  const [refunding, setRefunding] = useState(false)
  const [loadingItems, setLoadingItems] = useState<Record<string, boolean>>({})
  const [sendingEmail, setSendingEmail] = useState(false)
  const [stripeLedger, setStripeLedger] = useState<SaleStripeLedger | null>(null)
  const [ledgerLoading, setLedgerLoading] = useState(false)
  const [ledgerError, setLedgerError] = useState<string | null>(null)

  const loadStripeLedger = useCallback(async (saleId: string) => {
    setLedgerLoading(true)
    setLedgerError(null)
    try {
      const res = await getSaleStripeLedger(saleId)
      if (res.error) setLedgerError(res.error)
      else if (res.data) setStripeLedger(res.data)
    } catch (err: any) {
      setLedgerError(err?.message || "Failed to load Stripe transactions")
    } finally {
      setLedgerLoading(false)
    }
  }, [])

  useEffect(() => {
    if (id && typeof id === "string") {
      loadStripeLedger(id)
    }
  }, [id, loadStripeLedger])

  const result = useShow({
    resource: "sales",
    id: id as string,
    meta: {
      select:
        "*, auction:auctions(*), sale_items(*, auction:auctions(*)), winner:profiles(*), event:auction_events(*), pickup_slot:pickup_slots(*)",
    },
  })

  const query = (result as any).query
  const sale = query?.data?.data
  const isLoading = query?.isLoading

  const slotsResult = useList({
    resource: "pickup_slots_with_counts",
    filters: [{ field: "event_id", operator: "eq", value: sale?.event_id }],
    pagination: { mode: "off" },
    queryOptions: { enabled: !!sale?.event_id },
  })
  const slots = (slotsResult as any).query?.data?.data || []

  const handleStatusUpdate = async (newStatus: any) => {
    setLoading(true)
    const res = await updateSaleStatus(id as string, newStatus)
    if (res.success) toast.success(`Sale marked as ${newStatus}`)
    else toast.error(res.error)
    query?.refetch()
    setLoading(false)
  }

  const handleRefund = async () => {
    const remaining = Math.max(0, Number(sale?.total_amount || 0) - Number(sale?.refunded_amount || 0))
    const label = Number(sale?.refunded_amount || 0) > 0
      ? `the remaining $${remaining.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `the full amount ($${remaining.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`
    if (!confirm(`CRITICAL: This will refund ${label} to the customer via Stripe. Proceed?`)) return
    setRefunding(true)
    const res = await refundSale(id as string)
    if (res.success) {
      toast.success("Refund issued successfully")
      query?.refetch()
      if (typeof id === "string") loadStripeLedger(id)
    } else {
      toast.error("Refund failed: " + res.error)
    }
    setRefunding(false)
  }

  const handlePartialRefund = async (itemId: string, title: string) => {
    if (
      !confirm(
        `Confirm partial refund for Lot: "${title}"? This will return the lot price + proportional fees to the customer.`
      )
    )
      return

    setLoadingItems((prev) => ({ ...prev, [itemId]: true }))
    try {
      const res = await refundSaleItem(itemId)
      if (res.success) {
        toast.success(`Refund of $${res.amount} issued for ${title}`)
        query?.refetch()
        if (typeof id === "string") loadStripeLedger(id)
      } else {
        toast.error(res.error)
      }
    } finally {
      setLoadingItems((prev) => ({ ...prev, [itemId]: false }))
    }
  }

  const handleSendInvoice = async () => {
    setSendingEmail(true)
    try {
      const res = await sendInvoiceEmailAction(id as string)
      if (res.success) toast.success(`Invoice email sent to ${res.email}`)
      else toast.error(res.error)
    } catch {
      toast.error("Failed to send email")
    } finally {
      setSendingEmail(false)
    }
  }

  if (isLoading) {
    return (
      <div className="p-16 text-center flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">
          Loading Transaction Record...
        </p>
      </div>
    )
  }
  if (!sale) return <div className="p-16 text-center text-sm font-bold text-zinc-600">Sale not found</div>

  const items =
    Array.isArray(sale.sale_items) && sale.sale_items.length > 0
      ? sale.sale_items
      : sale.auction
        ? [{ id: sale.id, hammer_price: sale.hammer_price, status: 'active', auction: sale.auction, isLegacy: true }]
        : []

  const netCollected = Number(sale.total_amount || 0) - Number(sale.refunded_amount || 0)
  const isVoid = sale.status === 'refunded' || sale.status === 'cancelled'
  const hasActivePaidBalance = sale.status === 'paid' && netCollected > 0

  return (
    <div className="space-y-4 pb-10 font-sans text-zinc-900">
      {/* Compact Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-200/80 pb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => list("sales")}
            className="p-2 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl transition-colors text-zinc-500 hover:text-zinc-900 shrink-0"
            title="Back to Sales"
          >
            <ArrowLeft size={17} />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl md:text-2xl font-black tracking-tight text-zinc-900">
                {sale.invoice_number}
              </h1>
              <span
                className={cn(
                  "text-[9px] font-black px-2 py-0.5 rounded-md border uppercase tracking-wider",
                  sale.status === 'paid'
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : sale.status === 'cancelled' || sale.status === 'refunded'
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                )}
              >
                {sale.status}
              </span>
              {sale.event?.id && (
                <button
                  type="button"
                  onClick={() => show("auction_events", sale.event.id)}
                  className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded hover:bg-primary/20 transition-colors truncate max-w-[200px]"
                >
                  {sale.event.title}
                </button>
              )}
            </div>
            <p className="text-[11px] font-medium text-zinc-400 mt-0.5">
              Finalized on {formatEventDate(sale.created_at)}
            </p>
          </div>
        </div>

        {/* Compact Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href={`/invoices/${sale.id}`}
            target="_blank"
            className="bg-white text-zinc-800 border border-zinc-200 hover:bg-zinc-50 px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center gap-1.5"
          >
            <Printer size={14} className="text-zinc-400" /> {isVoid ? 'View Record' : 'Invoice'}
          </Link>

          {!isVoid && (
            <button
              disabled={sendingEmail}
              onClick={handleSendInvoice}
              className="bg-primary text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all inline-flex items-center gap-1.5 hover:bg-primary/90 disabled:opacity-50"
            >
              {sendingEmail ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
              {sendingEmail ? 'Sending...' : 'Email Invoice'}
            </button>
          )}

          {hasActivePaidBalance && (
            <Link
              href={`/gate-pass/${sale.id}`}
              target="_blank"
              className="bg-emerald-600 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all inline-flex items-center gap-1.5 hover:bg-emerald-700"
            >
              <Truck size={14} /> Gate Pass
            </Link>
          )}

          {sale.status === 'pending' && (
            <button
              disabled={loading}
              onClick={() => handleStatusUpdate('paid')}
              className="bg-zinc-900 hover:bg-zinc-800 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all inline-flex items-center gap-1.5"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Mark Paid
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Col: Customer, Lots & Pickup */}
        <div className="lg:col-span-8 space-y-4">
          {/* Compact Customer Info */}
          <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="text-zinc-400" size={14} />
                <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-700">
                  Winner Details
                </h3>
              </div>
              {sale.winner?.id && (
                <button
                  type="button"
                  onClick={() => show("profiles", sale.winner.id)}
                  className="text-[10px] font-bold text-primary hover:underline"
                >
                  Open Profile →
                </button>
              )}
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-zinc-900">{sale.winner?.full_name || 'Anonymous'}</p>
                <p className="text-zinc-500">{sale.winner?.email || 'No email'}</p>
                <p className="text-zinc-500">{sale.winner?.phone || 'No phone provided'}</p>
              </div>
              <div className="text-zinc-600 space-y-0.5">
                <p className="uppercase text-[9px] tracking-widest text-zinc-400 font-black">
                  Dispatch Address
                </p>
                {sale.winner?.address_line || sale.winner?.city ? (
                  <>
                    {sale.winner?.address_line && <p>{sale.winner.address_line}</p>}
                    <p>
                      {[sale.winner?.city, sale.winner?.state].filter(Boolean).join(', ')}{' '}
                      {sale.winner?.zip_code}
                    </p>
                    <p className="text-zinc-400">{sale.winner?.country || 'USA'}</p>
                  </>
                ) : (
                  <p className="text-zinc-400">Not provided</p>
                )}
              </div>
            </div>
          </section>

          {/* Compact Included Assets */}
          <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="text-zinc-400" size={14} />
                <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-700">
                  Included Assets ({items.length})
                </h3>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-100 text-[10px] font-black uppercase tracking-widest text-zinc-400 bg-zinc-50/40">
                    <th className="px-4 py-2.5">Lot</th>
                    <th className="px-4 py-2.5 text-center w-20">Lot #</th>
                    <th className="px-4 py-2.5 text-right">Hammer</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {items.map((item: any) => (
                    <tr key={item.id} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-lg bg-zinc-100 overflow-hidden border border-zinc-200/80 shrink-0 flex items-center justify-center">
                            {item.auction?.image_url ? (
                              <img src={item.auction.image_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <Package size={14} className="text-zinc-300" />
                            )}
                          </div>
                          <div className="min-w-0">
                            {item.auction?.id ? (
                              <button
                                type="button"
                                onClick={() => show("auctions", item.auction.id)}
                                className="font-bold text-zinc-900 hover:text-primary transition-colors text-left line-clamp-1"
                              >
                                {item.auction.title}
                              </button>
                            ) : (
                              <p className="font-bold text-zinc-700">Lot removed</p>
                            )}
                            {item.status === 'refunded' && (
                              <span className="text-[9px] font-black uppercase text-rose-600 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded inline-block mt-0.5">
                                Refunded
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono font-bold text-zinc-600">
                        #{item.auction?.lot_number ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-black text-zinc-900 tabular-nums">
                        ${Number(item.hammer_price || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {!item.isLegacy && sale.status === 'paid' && item.status !== 'refunded' && (
                          sale.stripe_payment_intent_id ? (
                            <button
                              disabled={loadingItems[item.id]}
                              onClick={() => handlePartialRefund(item.id, item.auction?.title)}
                              className="text-[10px] font-black uppercase tracking-wider text-rose-500 hover:text-rose-700 transition-colors disabled:opacity-50"
                            >
                              {loadingItems[item.id] ? "..." : "Refund"}
                            </button>
                          ) : (
                            <span className="text-[9px] font-semibold text-zinc-400">Manual</span>
                          )
                        )}
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-zinc-400 font-semibold">
                        No assets linked to this invoice.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Live Stripe Transactions & Reconciliation */}
          <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CreditCard className="text-zinc-400" size={14} />
                <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-700">
                  Stripe Transactions (Live)
                </h3>
                {stripeLedger?.isTestMode && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-black uppercase">
                    Test Mode
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={ledgerLoading}
                onClick={() => typeof id === "string" && loadStripeLedger(id)}
                className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500 hover:text-zinc-900 disabled:opacity-40"
              >
                <RefreshCw size={11} className={ledgerLoading ? "animate-spin" : ""} /> Refresh
              </button>
            </div>

            {ledgerLoading && !stripeLedger ? (
              <div className="p-6 text-center flex items-center justify-center gap-2 text-xs text-zinc-400">
                <Loader2 size={14} className="animate-spin text-primary" /> Fetching live Stripe ledger...
              </div>
            ) : ledgerError ? (
              <div className="p-4 text-xs text-rose-600 font-semibold">{ledgerError}</div>
            ) : !stripeLedger || stripeLedger.transactions.length === 0 ? (
              <div className="p-5 text-center text-xs text-zinc-400 font-medium">
                No Stripe PaymentIntents linked to this invoice yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {/* Summary Strip */}
                <div className="grid grid-cols-3 gap-2 px-4 py-3 bg-zinc-50/40 text-xs">
                  <div>
                    <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400 block">
                      Total Charged
                    </span>
                    <span className="text-sm font-black tabular-nums text-zinc-900">
                      ${stripeLedger.totals.totalCharged.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400 block">
                      Total Refunded
                    </span>
                    <span className="text-sm font-black tabular-nums text-rose-600">
                      -${stripeLedger.totals.totalRefunded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400 block">
                      Net on Stripe
                    </span>
                    <span className="text-sm font-black tabular-nums text-emerald-700">
                      ${stripeLedger.totals.netOnStripe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* Discrepancy Warning if Stripe Net !== Invoice Net */}
                {Math.abs(stripeLedger.totals.netOnStripe - (isVoid ? 0 : netCollected)) > 0.01 && (
                  <div className="px-4 py-2.5 bg-amber-50 border-y border-amber-200/80 flex items-start gap-2 text-[11px] text-amber-800 font-semibold">
                    <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Reconciliation notice: Net on Stripe is{" "}
                      <strong>${stripeLedger.totals.netOnStripe.toFixed(2)}</strong> vs Invoice net{" "}
                      <strong>${(isVoid ? 0 : netCollected).toFixed(2)}</strong>. Check unrefunded charges or holds below.
                    </span>
                  </div>
                )}

                {/* Individual Stripe PaymentIntents */}
                {stripeLedger.transactions.map((tx) => {
                  const statusLabel =
                    tx.status === 'canceled'
                      ? 'Released'
                      : tx.status === 'requires_capture'
                        ? 'Hold Active'
                        : tx.amountRefunded >= tx.amountCharged && tx.amountCharged > 0
                          ? 'Refunded'
                          : tx.amountRefunded > 0
                            ? 'Part. Refunded'
                            : tx.status === 'succeeded'
                              ? 'Succeeded'
                              : tx.status
                  const statusClass =
                    tx.status === 'canceled'
                      ? 'bg-zinc-100 text-zinc-600 border-zinc-200'
                      : tx.status === 'requires_capture'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : tx.amountRefunded >= tx.amountCharged && tx.amountCharged > 0
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : tx.amountRefunded > 0
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'

                  return (
                    <div key={tx.id} className="px-4 py-3 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={cn(
                              "px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border shrink-0",
                              tx.role === 'hold'
                                ? "bg-violet-50 text-violet-700 border-violet-200"
                                : "bg-zinc-900 text-white border-zinc-900"
                            )}
                          >
                            {tx.role === 'hold' ? 'Deposit Hold' : 'Invoice Charge'}
                          </span>
                          <span className={cn("px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider border shrink-0", statusClass)}>
                            {statusLabel}
                          </span>
                          <a
                            href={tx.dashboardUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-[11px] font-bold text-zinc-600 hover:text-primary inline-flex items-center gap-1 truncate"
                          >
                            {tx.id} <ExternalLink size={11} className="shrink-0" />
                          </a>
                        </div>

                        <div className="text-right tabular-nums shrink-0">
                          <span className="font-black text-zinc-900">
                            ${(tx.amountCharged > 0 ? tx.amountCharged : tx.amountAuthorized).toFixed(2)}
                          </span>
                          {tx.amountRefunded > 0 && (
                            <span className="text-[10px] font-bold text-rose-600 ml-1.5">
                              (-${tx.amountRefunded.toFixed(2)})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-400">
                        <span>
                          {tx.cardBrand && tx.cardLast4
                            ? `${tx.cardBrand.toUpperCase()} •••• ${tx.cardLast4}`
                            : 'Card'}{' '}
                          • {formatEventDate(tx.createdAt)}
                        </span>
                        {tx.description && <span className="truncate max-w-[260px]">{tx.description}</span>}
                      </div>

                      {tx.refunds.length > 0 && (
                        <div className="pl-3 border-l-2 border-rose-200 space-y-1 pt-0.5">
                          {tx.refunds.map((rf) => (
                            <div key={rf.id} className="flex items-center justify-between text-[10px] text-rose-600 font-semibold">
                              <span className="font-mono">
                                Refund {rf.id} • {formatEventDate(rf.createdAt)}
                              </span>
                              <span className="tabular-nums font-bold">-${rf.amount.toFixed(2)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Pickup Assignment (hidden when fully refunded / cancelled) */}
          <section>
            {isVoid || (sale.status === 'paid' && netCollected <= 0) ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm flex items-center gap-3 text-xs text-zinc-500">
                <div className="p-2 rounded-xl bg-rose-50 text-rose-500 shrink-0">
                  <XCircle size={16} />
                </div>
                <div>
                  <p className="font-bold text-zinc-800 uppercase text-[10px] tracking-wider">
                    Pickup & Removal Cancelled
                  </p>
                  <p className="text-zinc-500 mt-0.5">
                    No removal required — this transaction has been {sale.status === 'cancelled' ? 'cancelled' : 'fully refunded'} and any booked appointment slot has been released.
                  </p>
                </div>
              </div>
            ) : (
              <PickupScheduler
                saleId={sale.id}
                eventId={sale.event_id}
                currentSlotId={sale.pickup_slot_id}
                slots={slots}
                isPaid={sale.status === 'paid'}
                isCollected={!!sale.collected_at}
                onSuccess={() => query?.refetch()}
              />
            )}
          </section>
        </div>

        {/* Right Col: Financials & Internal Controls */}
        <div className="lg:col-span-4 space-y-4">
          <section className="bg-zinc-900 rounded-2xl p-5 text-white shadow-md relative overflow-hidden border border-white/5">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-primary mb-4">
              Financial Summary
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-zinc-400 font-semibold">Hammer Price</span>
                <span className="font-bold tabular-nums text-white">
                  ${Number(sale.hammer_price || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-zinc-400 font-semibold">
                  Buyer&apos;s Premium ({sale.buyers_premium_rate}%)
                </span>
                <span className="font-bold tabular-nums text-white">
                  ${Number(sale.buyers_premium_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-zinc-400 font-semibold">Tax ({sale.tax_rate}%)</span>
                <span className="font-bold tabular-nums text-white">
                  ${Number(sale.tax_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              {Number(sale.refunded_amount) > 0 && (
                <>
                  <div className="flex justify-between items-center pt-2 border-t border-white/10">
                    <span className="text-zinc-300 font-bold">Invoice Total</span>
                    <span className="font-bold tabular-nums text-white">
                      ${Number(sale.total_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-rose-400">Refunded to Customer</span>
                    <span className="font-bold tabular-nums text-rose-400">
                      -${Number(sale.refunded_amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </>
              )}

              <div className="pt-3.5 border-t border-white/10 mt-3 flex justify-between items-baseline">
                <span className="text-[10px] font-black uppercase tracking-wider text-primary">
                  {Number(sale.refunded_amount) > 0 ? "Net Collected" : "Invoice Total"}
                </span>
                <span className="text-2xl font-black tabular-nums tracking-tight text-white">
                  ${netCollected.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm space-y-2.5">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
              Internal Controls
            </h3>
            <div className="space-y-2">
              {sale.status === 'refunded' ? (
                <div className="p-3 bg-zinc-50 border border-zinc-200/70 rounded-xl flex items-center gap-2 text-xs font-semibold text-zinc-600">
                  <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                  <span>Transaction fully refunded.</span>
                </div>
              ) : sale.status === 'cancelled' ? (
                <div className="p-3 bg-rose-50/70 border border-rose-200/70 rounded-xl flex items-center gap-2 text-xs font-semibold text-rose-700">
                  <XCircle size={15} className="shrink-0" />
                  <span>Transaction cancelled.</span>
                </div>
              ) : sale.status === 'pending' ? (
                <button
                  disabled={loading}
                  onClick={() => {
                    if (!confirm("Cancel this unpaid invoice? This action marks the transaction as cancelled.")) return
                    handleStatusUpdate('cancelled')
                  }}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-rose-200/80 text-rose-600 text-xs font-bold hover:bg-rose-50 transition-all"
                >
                  Cancel Unpaid Invoice
                  <XCircle size={15} />
                </button>
              ) : sale.status === 'paid' ? (
                netCollected <= 0 ? (
                  <button
                    disabled={loading}
                    onClick={() => handleStatusUpdate('refunded')}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-zinc-200 text-zinc-700 text-xs font-bold hover:bg-zinc-50 transition-all"
                  >
                    Mark Invoice as Refunded
                    <CheckCircle2 size={15} className="text-emerald-600" />
                  </button>
                ) : sale.stripe_payment_intent_id ? (
                  <button
                    disabled={refunding}
                    onClick={handleRefund}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-amber-200 text-amber-700 text-xs font-bold hover:bg-amber-50 transition-all disabled:opacity-50"
                  >
                    <span>
                      {refunding
                        ? "Processing Refund..."
                        : Number(sale.refunded_amount) > 0
                          ? `Refund Remaining ($${netCollected.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`
                          : `Issue Full Refund ($${netCollected.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`}
                    </span>
                    {refunding ? <Loader2 size={15} className="animate-spin" /> : <CreditCard size={15} />}
                  </button>
                ) : (
                  <div className="space-y-2">
                    <div className="p-3 bg-zinc-50 border border-zinc-200/70 rounded-xl space-y-1">
                      <p className="text-[10px] font-black text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                        <Shield size={12} /> Manual Payment
                      </p>
                      <p className="text-[11px] text-zinc-400 leading-snug">
                        No Stripe ID found. Automatic refunds are unavailable for this record.
                      </p>
                    </div>
                    <button
                      disabled={loading}
                      onClick={() => {
                        if (!confirm("Cancel this manually paid transaction?")) return
                        handleStatusUpdate('cancelled')
                      }}
                      className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-rose-200/80 text-rose-600 text-xs font-bold hover:bg-rose-50 transition-all"
                    >
                      Cancel Transaction
                      <XCircle size={15} />
                    </button>
                  </div>
                )
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

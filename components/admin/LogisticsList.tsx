'use client'

import { useTable } from "@refinedev/core"
import { Loader2, Truck, Calendar, Clock, CheckCircle2, ExternalLink, ArrowLeft, ArrowRight, Search, X } from "lucide-react"
import { isToday, isTomorrow } from "date-fns"
import { useMemo, useState } from "react"
import { markAsCollected } from "@/app/actions/sales"
import { toast } from "sonner"
import Link from "next/link"
import { cn, formatEventDate } from "@/lib/utils"

type PickupFilterTab = "all" | "awaiting" | "today" | "collected"

export const LogisticsList = () => {
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<PickupFilterTab>("awaiting")
  const [searchQuery, setSearchQuery] = useState("")

  const result = useTable({
    resource: "sales",
    meta: {
      select:
        "*, auction:auctions(title, lot_number), sale_items(id, status, auction:auctions(title, lot_number)), winner:profiles(full_name, phone), pickup_slot:pickup_slots(*)",
    },
    filters: {
      permanent: [{ field: "status", operator: "eq", value: "paid" }],
    },
    sorters: {
      initial: [{ field: "created_at", order: "desc" }],
    },
    pagination: { pageSize: 50 },
    liveMode: "auto",
  })

  const {
    current,
    setCurrent,
    currentPage,
    setCurrentPage,
    pageSize = 25,
    setPageSize,
    pageCount,
  } = result as any

  const activePage = currentPage || current || 1
  const goToPage = setCurrentPage || setCurrent

  const tableQuery = (result as any).tableQuery
  const sales = useMemo(() => tableQuery?.data?.data || [], [tableQuery?.data?.data])
  const totalSales = tableQuery?.data?.total ?? sales.length
  const isLoading = tableQuery?.isLoading

  const todayCount = sales.filter((s: any) => s.pickup_slot?.start_at && isToday(new Date(s.pickup_slot.start_at))).length
  const tomorrowCount = sales.filter((s: any) => s.pickup_slot?.start_at && isTomorrow(new Date(s.pickup_slot.start_at))).length
  const awaitingCount = sales.filter((s: any) => !s.collected_at).length
  const collectedCount = sales.filter((s: any) => !!s.collected_at).length

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return sales.filter((s: any) => {
      if (activeTab === "awaiting" && s.collected_at) return false
      if (activeTab === "collected" && !s.collected_at) return false
      if (activeTab === "today" && !(s.pickup_slot?.start_at && isToday(new Date(s.pickup_slot.start_at)))) {
        return false
      }
      if (!q) return true

      const name = (s.winner?.full_name || "").toLowerCase()
      const phone = (s.winner?.phone || "").toLowerCase()
      const inv = (s.invoice_number || "").toLowerCase()
      const activeItems = (s.sale_items || []).filter((i: any) => i.status !== "refunded")
      const lotMatch = activeItems.some(
        (i: any) =>
          String(i.auction?.lot_number ?? "").toLowerCase().includes(q) ||
          (i.auction?.title || "").toLowerCase().includes(q)
      )
      const legacyMatch =
        String(s.auction?.lot_number ?? "").toLowerCase().includes(q) ||
        (s.auction?.title || "").toLowerCase().includes(q)

      return name.includes(q) || phone.includes(q) || inv.includes(q) || lotMatch || legacyMatch
    })
  }, [sales, activeTab, searchQuery])

  const handleCollected = async (id: string) => {
    if (!confirm("Confirm this lot has left the premises?")) return
    setProcessingId(id)
    const res = await markAsCollected(id)
    if (res.success) {
      toast.success("Lot marked as collected")
      tableQuery.refetch()
    } else {
      toast.error(res.error)
    }
    setProcessingId(null)
  }

  if (isLoading) {
    return (
      <div className="p-16 text-center flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">
          Loading Pickup Schedule...
        </p>
      </div>
    )
  }

  const showingFrom = totalSales === 0 ? 0 : (activePage - 1) * pageSize + 1
  const showingTo = Math.min(activePage * pageSize, totalSales)

  return (
    <div className="space-y-4 text-zinc-900 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-black uppercase tracking-tight">Pickups</h1>
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
            Warehouse Removal &amp; Gate Pass • {totalSales} paid orders
          </span>
        </div>

        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-zinc-200 shadow-sm self-start sm:self-auto overflow-x-auto">
          {(
            [
              ["awaiting", `Awaiting (${awaitingCount})`],
              ["today", `Today (${todayCount})`],
              ["collected", `Collected (${collectedCount})`],
              ["all", `All (${sales.length})`],
            ] as const
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
                activeTab === tabId
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-zinc-200 px-4 py-3 rounded-2xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Today</p>
            <p className="text-2xl font-black text-zinc-900 leading-tight">{todayCount}</p>
          </div>
          <Calendar size={18} className="text-primary/60" />
        </div>
        <div className="bg-white border border-zinc-200 px-4 py-3 rounded-2xl shadow-sm flex items-center justify-between">
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Tomorrow</p>
            <p className="text-2xl font-black text-zinc-900 leading-tight">{tomorrowCount}</p>
          </div>
          <Clock size={18} className="text-zinc-300" />
        </div>
        <div className="bg-zinc-900 px-4 py-3 rounded-2xl shadow-sm text-white flex items-center justify-between border border-white/5">
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-primary">Awaiting Pickup</p>
            <p className="text-2xl font-black text-white leading-tight">{awaitingCount}</p>
          </div>
          <Truck size={18} className="text-primary" />
        </div>
      </div>

      {/* Counter Quick Search Bar */}
      <div className="bg-white px-3 py-2 rounded-2xl border border-zinc-200 shadow-sm flex items-center gap-2">
        <Search className="text-zinc-400 shrink-0" size={14} />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Quick search customer name, phone, invoice # or lot #..."
          className="flex-1 bg-transparent text-xs font-medium text-zinc-900 outline-none placeholder:text-zinc-400"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="p-1 text-zinc-400 hover:text-zinc-700"
          >
            <X size={13} />
          </button>
        )}
      </div>

      <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden text-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[700px]">
            <thead>
              <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/70 text-[10px] uppercase tracking-widest">
                <th className="px-3.5 py-2.5">Time Slot</th>
                <th className="px-3.5 py-2.5">Customer / Contact</th>
                <th className="px-3.5 py-2.5">Assets</th>
                <th className="px-3.5 py-2.5 text-right">Status & Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredSales.map((sale: any) => {
                const isCollected = !!sale.collected_at
                const slotDate = sale.pickup_slot?.start_at ? new Date(sale.pickup_slot.start_at) : null
                const isValidDate = slotDate && !isNaN(slotDate.getTime())

                return (
                  <tr
                    key={sale.id}
                    className={cn("hover:bg-zinc-50/70 transition-colors", isCollected && "opacity-60")}
                  >
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {isValidDate ? (
                        <div>
                          <span
                            className={cn(
                              "text-xs font-black block",
                              isToday(slotDate) ? "text-primary" : "text-zinc-900"
                            )}
                          >
                            {formatEventDate(slotDate).split("@")[1] || formatEventDate(slotDate)}
                          </span>
                          <span className="text-[10px] font-semibold text-zinc-400">
                            {formatEventDate(slotDate).split("@")[0]}
                          </span>
                        </div>
                      ) : (
                        <Link
                          href={`/admin/sales/${sale.id}`}
                          className="text-[11px] text-rose-500 font-bold hover:underline"
                        >
                          Assign Slot
                        </Link>
                      )}
                    </td>

                    <td className="px-3.5 py-2.5">
                      <span className="font-bold text-zinc-900 block">
                        {sale.winner?.full_name || "Anonymous"}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {sale.winner?.phone || "No phone"}
                      </span>
                    </td>

                    <td className="px-3.5 py-2.5">
                      {(() => {
                        const activeItems = (sale.sale_items || []).filter((i: any) => i.status !== "refunded")
                        return (
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="px-2 py-1 bg-zinc-100 rounded-md border border-zinc-200/70 text-[10px] font-mono font-bold text-zinc-600 shrink-0">
                              {activeItems.length > 0
                                ? `#${activeItems[0].auction?.lot_number}${activeItems.length > 1 ? "+" : ""}`
                                : `#${sale.auction?.lot_number || "—"}`}
                            </span>
                            <div className="min-w-0">
                              <span className="font-bold text-zinc-900 truncate block max-w-[260px]">
                                {activeItems.length > 0
                                  ? activeItems.length === 1
                                    ? activeItems[0].auction?.title
                                    : `${activeItems.length} items — ${activeItems[0].auction?.title}...`
                                  : sale.auction?.title || "No Asset Linked"}
                              </span>
                              {activeItems.length > 1 && (
                                <span className="text-[10px] text-zinc-400 font-medium">
                                  Lots: {activeItems.map((i: any) => i.auction?.lot_number).join(", ")}
                                </span>
                              )}
                            </div>
                          </div>
                        )
                      })()}
                    </td>

                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <div className="flex justify-end items-center gap-2">
                        {isCollected ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200/70 text-[10px] font-black uppercase tracking-wider">
                            <CheckCircle2 size={12} /> Collected
                          </span>
                        ) : (
                          <button
                            onClick={() => handleCollected(sale.id)}
                            disabled={processingId === sale.id}
                            className="bg-zinc-900 hover:bg-primary text-white px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider active:scale-95 transition-all inline-flex items-center gap-1.5"
                          >
                            {processingId === sale.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Truck size={12} />
                            )}
                            Collect
                          </button>
                        )}
                        <Link
                          href={`/admin/sales/${sale.id}`}
                          className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors"
                          title="Open Invoice"
                        >
                          <ExternalLink size={15} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {filteredSales.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-zinc-400 font-semibold">
                    {searchQuery
                      ? `No pickup orders match "${searchQuery}".`
                      : activeTab === "awaiting"
                        ? "All paid orders have been collected."
                        : "No pickup appointments in this view."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Compact Footer Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-2.5 bg-zinc-50/60 border-t border-zinc-100 text-[11px]">
          <div className="flex items-center gap-2.5 text-zinc-500">
            <span>
              Showing <strong className="text-zinc-900">{showingFrom}–{showingTo}</strong> of{" "}
              <strong className="text-zinc-900">{totalSales}</strong> orders
            </span>
            {setPageSize && (
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  goToPage?.(1)
                }}
                className="h-7 bg-white border border-zinc-200 rounded-lg px-2 text-[11px] font-bold text-zinc-700 outline-none"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            )}
          </div>

          {pageCount > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                disabled={activePage <= 1}
                onClick={() => goToPage(activePage - 1)}
                className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
              >
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="font-bold text-zinc-600 px-1.5">
                {activePage} / {pageCount}
              </span>
              <button
                disabled={activePage >= pageCount}
                onClick={() => goToPage(activePage + 1)}
                className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
              >
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

'use client'

import { useList } from "@refinedev/core"
import { cn, formatEventDateShort } from "@/lib/utils"
import {
  Loader2,
  FileText,
  Eye,
  Package,
  ArrowLeft,
  ArrowRight,
  Download,
  Search,
  Layers,
  CalendarDays,
  Users,
  DollarSign,
  CheckCircle2,
  Clock,
  X,
  ArrowUpDown,
} from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"
import { exportSalesCsvAction } from "@/app/actions/sales"
import { toast } from "sonner"

type GroupMode = "none" | "event" | "bidder" | "lot"
type SortOption = "created_desc" | "created_asc" | "total_desc" | "total_asc"

interface SaleLotEntry {
  id: string
  lotNumber: number | null
  title: string
  imageUrl: string | null
  price: number | null
}

function getSaleLots(sale: any): SaleLotEntry[] {
  if (Array.isArray(sale.sale_items) && sale.sale_items.length > 0) {
    return sale.sale_items.map((item: any, idx: number) => ({
      id: item.auction?.id || item.auction_id || `${sale.id}-item-${idx}`,
      lotNumber: item.auction?.lot_number ?? null,
      title: item.auction?.title || "Untitled Lot",
      imageUrl: item.auction?.image_url || null,
      price: item.hammer_price != null ? Number(item.hammer_price) : null,
    }))
  }
  if (sale.auction) {
    return [
      {
        id: sale.auction.id || sale.auction_id || `${sale.id}-single`,
        lotNumber: sale.auction.lot_number ?? null,
        title: sale.auction.title || "Untitled Lot",
        imageUrl: sale.auction.image_url || null,
        price: sale.hammer_price != null ? Number(sale.hammer_price) : null,
      },
    ]
  }
  return []
}

export const SalesList = () => {
  const [exportingCsv, setExportingCsv] = useState(false)
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [eventFilter, setEventFilter] = useState<string>("")
  const [bidderFilter, setBidderFilter] = useState<string>("")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [groupMode, setGroupMode] = useState<GroupMode>("none")
  const [sortOption, setSortOption] = useState<SortOption>("created_desc")
  const [page, setPage] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(25)

  const listResult = useList({
    resource: "sales",
    meta: {
      select:
        "*, auction:auctions(id, title, lot_number, image_url), sale_items(id, hammer_price, auction_id, auction:auctions(id, title, lot_number, image_url)), winner:profiles(id, full_name, email), event:auction_events(id, title)",
    },
    pagination: { mode: "off" },
    sorters: [{ field: "created_at", order: "desc" }],
    liveMode: "auto",
  })

  const queryState = (listResult as any).query || (listResult as any).result
  const allSales: any[] = queryState?.data?.data || []
  const isLoading = queryState?.isLoading

  // Dropdown options derived from all sales
  const eventOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of allSales) {
      const id = s.event_id || s.event?.id
      if (id && !map.has(id)) {
        map.set(id, s.event?.title || "Untitled Event")
      }
    }
    return Array.from(map.entries())
      .map(([id, title]) => ({ id, title }))
      .sort((a, b) => a.title.localeCompare(b.title))
  }, [allSales])

  const bidderOptions = useMemo(() => {
    const map = new Map<string, { name: string; email: string }>()
    for (const s of allSales) {
      const id = s.winner_id || s.winner?.id
      if (id && !map.has(id)) {
        map.set(id, {
          name: s.winner?.full_name || "Anonymous Bidder",
          email: s.winner?.email || "",
        })
      }
    }
    return Array.from(map.entries())
      .map(([id, info]) => ({ id, ...info }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [allSales])

  // Filtered + sorted sales
  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const qStrippedHash = q.startsWith("#") ? q.slice(1) : q

    const matches = allSales.filter((sale) => {
      if (statusFilter !== "all" && sale.status !== statusFilter) return false
      if (eventFilter && (sale.event_id || sale.event?.id) !== eventFilter) return false
      if (bidderFilter && (sale.winner_id || sale.winner?.id) !== bidderFilter) return false

      if (q) {
        const invoiceNum = (sale.invoice_number || "").toLowerCase()
        const bidderName = (sale.winner?.full_name || "").toLowerCase()
        const bidderEmail = (sale.winner?.email || "").toLowerCase()
        const eventTitle = (sale.event?.title || "").toLowerCase()
        const lots = getSaleLots(sale)
        const lotMatch = lots.some((l) => {
          const titleMatch = l.title.toLowerCase().includes(q)
          const numMatch =
            l.lotNumber != null &&
            (String(l.lotNumber) === qStrippedHash ||
              `lot ${l.lotNumber}`.includes(q) ||
              `#${l.lotNumber}`.includes(q))
          return titleMatch || numMatch
        })

        if (
          !invoiceNum.includes(q) &&
          !bidderName.includes(q) &&
          !bidderEmail.includes(q) &&
          !eventTitle.includes(q) &&
          !lotMatch
        ) {
          return false
        }
      }
      return true
    })

    const sorted = [...matches].sort((a, b) => {
      if (sortOption === "created_asc") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      }
      if (sortOption === "total_desc") {
        return (Number(b.total_amount) || 0) - (Number(a.total_amount) || 0)
      }
      if (sortOption === "total_asc") {
        return (Number(a.total_amount) || 0) - (Number(b.total_amount) || 0)
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })

    return sorted
  }, [allSales, statusFilter, eventFilter, bidderFilter, searchQuery, sortOption])

  // KPI metrics for currently filtered invoices
  const kpis = useMemo(() => {
    let totalVolume = 0
    let paidVolume = 0
    let paidCount = 0
    let pendingVolume = 0
    let pendingCount = 0
    let totalLots = 0
    const uniqueBidders = new Set<string>()

    for (const s of filteredSales) {
      const total = Number(s.total_amount) || 0
      const refunded = Number(s.refunded_amount) || 0
      const isVoid = s.status === "cancelled" || s.status === "refunded"
      const net = isVoid ? 0 : Math.max(0, total - refunded)

      if (!isVoid) totalVolume += net
      if (s.status === "paid") {
        paidVolume += net
        paidCount++
      } else if (s.status === "pending") {
        pendingVolume += total
        pendingCount++
      }
      if (s.winner_id) uniqueBidders.add(s.winner_id)
      totalLots += Math.max(1, getSaleLots(s).length)
    }

    return {
      totalVolume,
      paidVolume,
      paidCount,
      pendingVolume,
      pendingCount,
      uniqueBidders: uniqueBidders.size,
      totalLots,
    }
  }, [filteredSales])

  // Grouping logic (matching BidList UX)
  const groupedSales = useMemo(() => {
    if (groupMode === "none") return null

    const groups: Record<
      string,
      {
        label: string
        sublabel?: string
        thumbUrl?: string | null
        sales: any[]
        totalAmount: number
        paidCount: number
        pendingCount: number
      }
    > = {}

    const pushToGroup = (
      key: string,
      label: string,
      sale: any,
      sublabel?: string,
      thumbUrl?: string | null,
      amountOverride?: number
    ) => {
      if (!groups[key]) {
        groups[key] = {
          label,
          sublabel,
          thumbUrl,
          sales: [],
          totalAmount: 0,
          paidCount: 0,
          pendingCount: 0,
        }
      }
      groups[key].sales.push(sale)
      const isVoid = sale.status === "cancelled" || sale.status === "refunded"
      if (!isVoid) {
        groups[key].totalAmount +=
          amountOverride !== undefined ? amountOverride : Number(sale.total_amount) || 0
      }
      if (sale.status === "paid") groups[key].paidCount++
      if (sale.status === "pending") groups[key].pendingCount++
    }

    for (const sale of filteredSales) {
      if (groupMode === "event") {
        const key = sale.event_id || "no-event"
        const label = sale.event?.title || "General Sale"
        pushToGroup(key, label, sale)
      } else if (groupMode === "bidder") {
        const key = sale.winner_id || "unknown-bidder"
        const label = sale.winner?.full_name || "Anonymous Bidder"
        const sublabel = sale.winner?.email || ""
        pushToGroup(key, label, sale, sublabel)
      } else if (groupMode === "lot") {
        const lots = getSaleLots(sale)
        if (lots.length === 0) {
          pushToGroup("no-lot", "No Lot Linked", sale)
        } else {
          for (const lot of lots) {
            pushToGroup(
              lot.id,
              lot.title,
              sale,
              lot.lotNumber != null ? `Lot #${lot.lotNumber}` : undefined,
              lot.imageUrl,
              lot.price != null ? lot.price : Number(sale.total_amount) || 0
            )
          }
        }
      }
    }

    return Object.entries(groups).sort((a, b) => b[1].totalAmount - a[1].totalAmount)
  }, [filteredSales, groupMode])

  const totalSales = filteredSales.length
  const pageCount = Math.max(1, Math.ceil(totalSales / pageSize))
  const safePage = Math.min(page, pageCount)
  const paginatedSales = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredSales.slice(start, start + pageSize)
  }, [filteredSales, safePage, pageSize])

  const showingFrom = totalSales === 0 ? 0 : (safePage - 1) * pageSize + 1
  const showingTo = Math.min(safePage * pageSize, totalSales)

  const hasActiveFilters = Boolean(
    statusFilter !== "all" || eventFilter || bidderFilter || searchQuery.trim()
  )

  const handleResetFilters = () => {
    setStatusFilter("all")
    setEventFilter("")
    setBidderFilter("")
    setSearchQuery("")
    setSortOption("created_desc")
    setPage(1)
  }

  const handleExportCsv = async () => {
    setExportingCsv(true)
    try {
      const res = await exportSalesCsvAction(statusFilter, {
        eventId: eventFilter || undefined,
        bidderId: bidderFilter || undefined,
      })
      if (!res.success || !res.csv) {
        toast.error(res.error || "Failed to export CSV")
        return
      }
      const blob = new Blob(["\uFEFF" + res.csv], { type: "text/csv;charset=utf-8;" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = res.filename || "sales-export.csv"
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      toast.success(`Exported ${res.count} invoice(s) to CSV`)
    } finally {
      setExportingCsv(false)
    }
  }

  if (isLoading) {
    return (
      <div className="p-16 text-center flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">
          Loading Invoices...
        </p>
      </div>
    )
  }

  const groupModes: { value: GroupMode; label: string; icon: any }[] = [
    { value: "none", label: "Flat", icon: Layers },
    { value: "event", label: "Event", icon: CalendarDays },
    { value: "bidder", label: "Bidder", icon: Users },
    { value: "lot", label: "Lot", icon: Package },
  ]

  const renderInvoiceRow = (sale: any, keySuffix = "") => {
    const lots = getSaleLots(sale)
    const thumbUrl = lots[0]?.imageUrl || null
    const lotNumbersPreview = lots
      .map((l) => (l.lotNumber != null ? `#${l.lotNumber}` : null))
      .filter(Boolean)
      .slice(0, 3)

    const lotSummary =
      lots.length === 0
        ? "No Lot Linked"
        : lots.length === 1
          ? lots[0].title
          : `${lots.length} items: ${lots[0].title}...`

    const refundedAmt = Number(sale.refunded_amount || 0)

    return (
      <tr key={`${sale.id}${keySuffix}`} className="hover:bg-zinc-50/70 transition-colors">
        <td className="px-3.5 py-2.5 whitespace-nowrap">
          <Link
            href={`/admin/sales/${sale.id}`}
            className="font-bold text-zinc-900 hover:text-primary transition-colors block"
          >
            {sale.invoice_number}
          </Link>
          <span className="text-[10px] text-zinc-400 font-mono">
            {formatEventDateShort(sale.created_at)}
          </span>
        </td>
        <td className="px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-zinc-100 overflow-hidden border border-zinc-200/80 shrink-0 flex items-center justify-center">
              {thumbUrl ? (
                <img src={thumbUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <Package size={14} className="text-zinc-300" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-zinc-900 truncate max-w-[180px]">
                  {sale.winner?.full_name || "Anonymous Bidder"}
                </span>
                {sale.winner?.email && (
                  <span className="text-[10px] text-zinc-400 truncate max-w-[160px] hidden xl:inline">
                    ({sale.winner.email})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                {lotNumbersPreview.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded bg-teal-50 text-teal-700 border border-teal-100 text-[9px] font-black uppercase tracking-wider shrink-0">
                    Lot {lotNumbersPreview.join(", ")}
                    {lots.length > 3 ? ` +${lots.length - 3}` : ""}
                  </span>
                )}
                <span className="text-[11px] text-zinc-500 truncate max-w-[230px]">
                  {lotSummary}
                </span>
              </div>
            </div>
          </div>
        </td>
        <td className="px-3.5 py-2.5">
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 text-[10px] font-semibold border border-zinc-200/70 truncate max-w-[170px]">
            {sale.event?.title || "General Sale"}
          </span>
        </td>
        <td className="px-3.5 py-2.5 whitespace-nowrap">
          <span
            className={cn(
              "text-[9px] font-black uppercase px-2 py-0.5 rounded-md border tracking-wider",
              sale.status === "paid"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : sale.status === "cancelled" || sale.status === "refunded"
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
            )}
          >
            {sale.status}
          </span>
        </td>
        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
          <span className="font-black text-zinc-900 tabular-nums text-sm block">
            ${Number(sale.total_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </span>
          {refundedAmt > 0 && (
            <span className="text-[10px] font-bold text-rose-600 tabular-nums">
              -${refundedAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })} ref.
            </span>
          )}
        </td>
        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
          <div className="flex justify-end gap-1">
            <Link
              href={`/invoices/${sale.id}`}
              target="_blank"
              className="p-1.5 text-zinc-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors"
              title="Open Public Invoice"
            >
              <FileText size={15} />
            </Link>
            <Link
              href={`/admin/sales/${sale.id}`}
              className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors"
              title="Invoice Details"
            >
              <Eye size={15} />
            </Link>
          </div>
        </td>
      </tr>
    )
  }

  return (
    <div className="space-y-4 text-zinc-900 pb-10 font-sans">
      {/* Compact Header + Status Tabs + CSV Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-black uppercase tracking-tight">Invoices</h1>
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
            {totalSales.toLocaleString()} {hasActiveFilters ? "matching" : "total"}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-zinc-200 shadow-sm overflow-x-auto">
            {["all", "pending", "paid", "refunded", "cancelled"].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStatusFilter(s)
                  setPage(1)
                }}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
                  statusFilter === s
                    ? "bg-zinc-900 text-white shadow-sm"
                    : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
                )}
              >
                {s}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={exportingCsv}
            onClick={handleExportCsv}
            className="h-9 px-3.5 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-900 hover:text-white text-zinc-800 text-[10px] font-black uppercase tracking-wider shadow-sm transition-all inline-flex items-center gap-1.5 disabled:opacity-50"
            title="Export filtered invoices to CSV for accounting & tax filing"
          >
            {exportingCsv ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5 shadow-sm flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-teal-50 text-primary flex items-center justify-center shrink-0">
            <DollarSign size={17} />
          </div>
          <div className="min-w-0">
            <p className="text-lg font-black text-zinc-900 leading-none tabular-nums truncate">
              ${kpis.totalVolume.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400 mt-1">
              Net Volume
            </p>
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5 shadow-sm flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 size={17} />
          </div>
          <div className="min-w-0">
            <p className="text-lg font-black text-zinc-900 leading-none tabular-nums truncate">
              ${kpis.paidVolume.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 mt-1">
              Paid ({kpis.paidCount})
            </p>
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5 shadow-sm flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Clock size={17} />
          </div>
          <div className="min-w-0">
            <p className="text-lg font-black text-zinc-900 leading-none tabular-nums truncate">
              ${kpis.pendingVolume.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[10px] font-black uppercase tracking-wider text-amber-700 mt-1">
              Pending ({kpis.pendingCount})
            </p>
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-3.5 shadow-sm flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-zinc-100 text-zinc-700 flex items-center justify-center shrink-0">
            <Users size={17} />
          </div>
          <div className="min-w-0">
            <p className="text-lg font-black text-zinc-900 leading-none tabular-nums">
              {kpis.uniqueBidders.toLocaleString()}
            </p>
            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400 mt-1">
              Bidders • {kpis.totalLots} Lots
            </p>
          </div>
        </div>
      </div>

      {/* Filter, Search & Group By Toolbar */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-3 shadow-sm space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Search invoice #, event, lot #, lot title, bidder name or email..."
              className="w-full h-9 pl-9 pr-8 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 outline-none focus:bg-white focus:border-zinc-900 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("")
                  setPage(1)
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Event Filter */}
          <select
            value={eventFilter}
            onChange={(e) => {
              setEventFilter(e.target.value)
              setPage(1)
            }}
            className="h-9 bg-zinc-50 border border-zinc-200 rounded-xl px-3 text-xs font-bold text-zinc-700 outline-none focus:bg-white focus:border-zinc-900 max-w-full lg:max-w-[210px]"
          >
            <option value="">All Events ({eventOptions.length})</option>
            {eventOptions.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>

          {/* Bidder Filter */}
          <select
            value={bidderFilter}
            onChange={(e) => {
              setBidderFilter(e.target.value)
              setPage(1)
            }}
            className="h-9 bg-zinc-50 border border-zinc-200 rounded-xl px-3 text-xs font-bold text-zinc-700 outline-none focus:bg-white focus:border-zinc-900 max-w-full lg:max-w-[210px]"
          >
            <option value="">All Bidders ({bidderOptions.length})</option>
            {bidderOptions.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
                {b.email ? ` (${b.email})` : ""}
              </option>
            ))}
          </select>

          {/* Sort */}
          <div className="flex items-center gap-1.5">
            <ArrowUpDown size={13} className="text-zinc-400 hidden sm:block shrink-0" />
            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as SortOption)}
              className="h-9 bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 text-xs font-bold text-zinc-700 outline-none focus:bg-white focus:border-zinc-900"
            >
              <option value="created_desc">Newest First</option>
              <option value="created_asc">Oldest First</option>
              <option value="total_desc">Highest Total</option>
              <option value="total_asc">Lowest Total</option>
            </select>
          </div>
        </div>

        {/* Bottom Row: Group By Switcher + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mr-1">
              Group By:
            </span>
            <div className="flex items-center gap-1 bg-zinc-50 p-1 rounded-xl border border-zinc-200/80">
              {groupModes.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setGroupMode(m.value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                    groupMode === m.value
                      ? "bg-zinc-900 text-white shadow-sm"
                      : "text-zinc-500 hover:text-zinc-900 hover:bg-white"
                  )}
                >
                  <m.icon size={12} className={groupMode === m.value ? "text-primary" : ""} />
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-black uppercase tracking-wider transition-colors"
            >
              <X size={12} /> Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* GROUPED VIEW */}
      {groupMode !== "none" && groupedSales ? (
        <div className="space-y-3">
          {groupedSales.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl py-12 text-center text-zinc-400 font-semibold text-xs shadow-sm">
              No invoices match your filters.
            </div>
          ) : (
            groupedSales.map(([key, group]) => (
              <div
                key={key}
                className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden text-xs"
              >
                <div className="px-4 py-3 bg-zinc-50/90 border-b border-zinc-200/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {group.thumbUrl && (
                      <img
                        src={group.thumbUrl}
                        alt=""
                        className="h-9 w-9 rounded-lg object-cover border border-zinc-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {group.sublabel && groupMode === "lot" && (
                          <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 text-[10px] font-black uppercase tracking-wider">
                            {group.sublabel}
                          </span>
                        )}
                        <h3 className="text-sm font-black text-zinc-900 truncate max-w-md">
                          {group.label}
                        </h3>
                      </div>
                      {group.sublabel && groupMode !== "lot" && (
                        <p className="text-[11px] font-semibold text-zinc-500">{group.sublabel}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-white border border-zinc-200 text-[10px] font-black text-zinc-700">
                        {group.sales.length} invoice{group.sales.length > 1 ? "s" : ""}
                      </span>
                      {group.paidCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[10px] font-black text-emerald-700">
                          {group.paidCount} paid
                        </span>
                      )}
                      {group.pendingCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-black text-amber-700">
                          {group.pendingCount} pending
                        </span>
                      )}
                    </div>
                    <span className="text-sm font-black text-zinc-900 tabular-nums">
                      ${group.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left min-w-[740px]">
                    <tbody className="divide-y divide-zinc-100">
                      {group.sales.map((sale, idx) => renderInvoiceRow(sale, `-${key}-${idx}`))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* FLAT TABLE VIEW */
        <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden text-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[740px]">
              <thead>
                <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/70">
                  <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Invoice</th>
                  <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">
                    Customer / Lots
                  </th>
                  <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Event</th>
                  <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Status</th>
                  <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest text-right">
                    Total
                  </th>
                  <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {paginatedSales.map((sale: any) => renderInvoiceRow(sale))}
                {paginatedSales.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-zinc-400 font-semibold">
                      No invoices found.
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
                Showing{" "}
                <strong className="text-zinc-900">
                  {showingFrom}–{showingTo}
                </strong>{" "}
                of <strong className="text-zinc-900">{totalSales}</strong> invoices
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setPage(1)
                }}
                className="h-7 bg-white border border-zinc-200 rounded-lg px-2 text-[11px] font-bold text-zinc-700 outline-none"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
            </div>

            {pageCount > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage(safePage - 1)}
                  className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
                >
                  <ArrowLeft size={13} /> Prev
                </button>
                <span className="font-bold text-zinc-600 px-1.5">
                  {safePage} / {pageCount}
                </span>
                <button
                  type="button"
                  disabled={safePage >= pageCount}
                  onClick={() => setPage(safePage + 1)}
                  className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
                >
                  Next <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

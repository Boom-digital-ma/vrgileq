'use client'

import { useTable, useInvalidate } from "@refinedev/core"
import { cn, formatEventDate } from "@/lib/utils"
import { Search, Loader2, ArrowLeft, ArrowRight, User, Clock, Layers, CalendarDays, Package, Users, Ban, X, Lock, Radio, Archive, DollarSign, Gavel, Flame } from "lucide-react"
import Link from "next/link"
import { useState, useMemo } from "react"
import { adminCancelBid } from "@/app/actions/bids"
import { toast } from "sonner"

type GroupMode = 'none' | 'event' | 'lot' | 'bidder'
type ScopeTab = 'live' | 'history'

function isBidOnLiveLot(bid: any): boolean {
  const auction = bid.auctions
  if (!auction) return false
  const event = Array.isArray(auction.auction_events) ? auction.auction_events[0] : auction.auction_events
  if (auction.status !== 'live') return false
  if (event && event.status !== 'live') return false
  if (auction.ends_at && new Date(auction.ends_at) <= new Date()) return false
  return true
}

export const BidList = () => {
  const invalidate = useInvalidate()
  const result = useTable({
    resource: "bids",
    meta: {
      select: "*, auctions(title, id, lot_number, event_id, status, ends_at, current_price, auction_events(title, status)), profiles:user_id(full_name, email)"
    },
    pagination: { pageSize: 100 },
    sorters: { initial: [{ field: "created_at", order: "desc" }] },
    liveMode: "auto",
  })

  const tableQuery = (result as any).tableQuery;
  const bids = tableQuery?.data?.data || []
  const totalBidCount = tableQuery?.data?.total || 0
  const isLoading = tableQuery?.isLoading

  const {
    current,
    setCurrent,
    currentPage,
    setCurrentPage,
    pageCount,
    setFilters,
    filters
  } = result as any

  const activePage = currentPage || current;
  const goToPage = setCurrentPage || setCurrent;

  const [searchQuery, setSearchQuery] = useState("")
  const [scopeTab, setScopeTab] = useState<ScopeTab>('live')
  const [groupMode, setGroupMode] = useState<GroupMode>('none')
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const handleSearch = (val: string) => {
    setSearchQuery(val)
  }

  const liveBids = useMemo(() => bids.filter((b: any) => isBidOnLiveLot(b)), [bids])
  const historyBids = useMemo(() => bids.filter((b: any) => !isBidOnLiveLot(b)), [bids])
  const scopedBids = scopeTab === 'live' ? liveBids : historyBids

  // Compact Live / Scope KPIs (updates automatically via liveMode: "auto")
  const scopeKpis = useMemo(() => {
    const lotMap = new Map<
      string,
      { id: string; lotNumber: any; title: string; count: number; maxAmount: number; currentPrice: number }
    >()
    const bidderIds = new Set<string>()
    const eventIds = new Set<string>()
    let activeCount = 0
    let outbidCount = 0
    let wonCount = 0
    let cancelledCount = 0

    for (const bid of scopedBids) {
      if (bid.user_id) bidderIds.add(bid.user_id)
      if (bid.auctions?.event_id) eventIds.add(bid.auctions.event_id)
      if (bid.status === 'active') activeCount += 1
      else if (bid.status === 'outbid') outbidCount += 1
      else if (bid.status === 'won') wonCount += 1
      else if (bid.status === 'cancelled') cancelledCount += 1

      if (!bid.auction_id) continue
      const existing = lotMap.get(bid.auction_id) || {
        id: bid.auction_id,
        lotNumber: bid.auctions?.lot_number,
        title: bid.auctions?.title || 'Unknown Lot',
        count: 0,
        maxAmount: 0,
        currentPrice: Number(bid.auctions?.current_price) || 0,
      }
      existing.count += 1
      if (bid.status !== 'cancelled') {
        existing.maxAmount = Math.max(existing.maxAmount, Number(bid.amount) || 0)
      }
      lotMap.set(bid.auction_id, existing)
    }

    const lots = Array.from(lotMap.values())
    const winningVolume = lots.reduce((acc, l) => acc + (l.maxAmount > 0 ? l.maxAmount : l.currentPrice), 0)
    const hottestLot = lots.sort((a, b) => b.count - a.count || b.maxAmount - a.maxAmount)[0] || null
    const avgBidsPerBidder = bidderIds.size > 0 ? (scopedBids.length / bidderIds.size).toFixed(1) : "0.0"

    return {
      winningVolume,
      uniqueLots: lots.length,
      uniqueEvents: eventIds.size,
      uniqueBidders: bidderIds.size,
      avgBidsPerBidder,
      activeCount,
      outbidCount,
      wonCount,
      cancelledCount,
      hottestLot,
    }
  }, [scopedBids])

  const filteredBids = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return scopedBids
    return scopedBids.filter((bid: any) => {
      const lotTitle = (bid.auctions?.title || "").toLowerCase()
      const lotNum = bid.auctions?.lot_number != null ? String(bid.auctions.lot_number) : ""
      const eventTitle = (bid.auctions?.auction_events?.title || "").toLowerCase()
      const bidderName = (bid.profiles?.full_name || "").toLowerCase()
      const bidderEmail = (bid.profiles?.email || "").toLowerCase()
      return (
        lotTitle.includes(q) ||
        lotNum === q ||
        eventTitle.includes(q) ||
        bidderName.includes(q) ||
        bidderEmail.includes(q)
      )
    })
  }, [scopedBids, searchQuery])

  const handleStatusFilter = (status: string) => {
    setFilters([
      { field: "status", operator: "eq", value: status === "all" ? undefined : status }
    ], "merge")
  }

  const handleCancelBid = async (bidId: string) => {
    setCancellingId(bidId)
    try {
      const result = await adminCancelBid(bidId)
      if (!result.success) throw new Error(result.error)
      toast.success("Bid cancelled successfully")
      invalidate({ resource: "bids", invalidates: ["list"] })
    } catch (err: any) {
      toast.error(err.message || "Failed to cancel bid")
    } finally {
      setCancellingId(null)
      setConfirmId(null)
    }
  }

  // Group bids based on selected mode
  const groupedBids = useMemo(() => {
    if (groupMode === 'none') return null

    const groups: Record<string, { label: string; sublabel?: string; bids: any[]; totalAmount: number; count: number }> = {}

    for (const bid of filteredBids) {
      let key = ''
      let label = ''
      let sublabel = ''

      if (groupMode === 'event') {
        key = bid.auctions?.event_id || 'no-event'
        label = bid.auctions?.auction_events?.title || 'No Event'
      } else if (groupMode === 'lot') {
        key = bid.auction_id || 'unknown'
        const lotNum = bid.auctions?.lot_number
        label = bid.auctions?.title || 'Unknown Lot'
        sublabel = lotNum ? `Lot #${lotNum}` : ''
      } else if (groupMode === 'bidder') {
        key = bid.user_id || 'unknown'
        label = bid.profiles?.full_name || 'Anonymous'
        sublabel = bid.profiles?.email || ''
      }

      if (!groups[key]) {
        groups[key] = { label, sublabel, bids: [], totalAmount: 0, count: 0 }
      }
      groups[key].bids.push(bid)
      groups[key].totalAmount += Number(bid.amount) || 0
      groups[key].count += 1
    }

    return Object.entries(groups).sort((a, b) => b[1].totalAmount - a[1].totalAmount)
  }, [filteredBids, groupMode])

  if (isLoading) {
    return (
      <div className="p-16 text-center flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">Loading bids...</p>
      </div>
    )
  }

  const groupModes: { value: GroupMode; label: string; icon: any }[] = [
    { value: 'none', label: 'Flat', icon: Layers },
    { value: 'event', label: 'Event', icon: CalendarDays },
    { value: 'lot', label: 'Lot', icon: Package },
    { value: 'bidder', label: 'Bidder', icon: Users },
  ]

  const hasFilters = Boolean(searchQuery || filters.some((f: any) => f.field === "status" && f.value))

  return (
    <div className="space-y-4 text-zinc-900 pb-10">
      {/* Compact Header + Live vs History Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-2xl font-black uppercase tracking-tight">Live Bids</h1>
          <span className="text-[11px] text-zinc-400 font-bold uppercase tracking-wider">{totalBidCount.toLocaleString()} total</span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-white border border-zinc-200 rounded-full">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[9px] font-bold uppercase text-zinc-600 tracking-wider">Real-time</span>
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Primary Scope Switcher: Live Now vs History/Closed */}
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-zinc-200 shadow-sm">
            <button
              type="button"
              onClick={() => setScopeTab('live')}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                scopeTab === 'live'
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
              )}
            >
              <Radio size={12} />
              Live Now
              <span className={cn("px-1.5 py-0.2 rounded text-[9px]", scopeTab === 'live' ? "bg-white/20 text-white" : "bg-zinc-100 text-zinc-600")}>
                {liveBids.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setScopeTab('history')}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all",
                scopeTab === 'history'
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
              )}
            >
              <Archive size={12} />
              History / Closed
              <span className={cn("px-1.5 py-0.2 rounded text-[9px]", scopeTab === 'history' ? "bg-white/20 text-white" : "bg-zinc-100 text-zinc-600")}>
                {historyBids.length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-zinc-200 shadow-sm overflow-x-auto">
            {['all', 'active', 'outbid', 'won', 'cancelled'].map((s) => {
              const isActive =
                filters.find((f: any) => f.field === "status")?.value === s ||
                (s === 'all' && !filters.find((f: any) => f.field === "status")?.value)
              return (
                <button
                  key={s}
                  onClick={() => handleStatusFilter(s)}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
                    isActive ? "bg-zinc-900 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
                  )}
                >
                  {s}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Compact Live / Scoped KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-zinc-200 px-4 py-3 rounded-2xl shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">
              {scopeTab === 'live' ? 'Live Bid Volume' : 'Hammer Volume'}
            </p>
            <p className="text-xl font-black text-zinc-900 tabular-nums leading-tight mt-0.5">
              ${scopeKpis.winningVolume.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="text-[10px] font-semibold text-zinc-400 truncate mt-0.5">
              {scopeKpis.uniqueLots} lot{scopeKpis.uniqueLots === 1 ? '' : 's'}
              {scopeKpis.uniqueEvents > 0 && ` • ${scopeKpis.uniqueEvents} event${scopeKpis.uniqueEvents === 1 ? '' : 's'}`}
            </p>
          </div>
          <DollarSign size={18} className="text-emerald-500/70 shrink-0" />
        </div>

        <div className="bg-white border border-zinc-200 px-4 py-3 rounded-2xl shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">
              {scopeTab === 'live' ? 'Live Bids' : 'Archived Bids'}
            </p>
            <p className="text-xl font-black text-zinc-900 tabular-nums leading-tight mt-0.5">
              {scopedBids.length.toLocaleString('en-US')}
            </p>
            <p className="text-[10px] font-semibold text-zinc-400 truncate mt-0.5">
              {scopeTab === 'live'
                ? `${scopeKpis.activeCount} active • ${scopeKpis.outbidCount} outbid`
                : `${scopeKpis.wonCount} won • ${scopeKpis.cancelledCount} cancelled`}
            </p>
          </div>
          <Gavel size={18} className="text-amber-500/70 shrink-0" />
        </div>

        <div className="bg-white border border-zinc-200 px-4 py-3 rounded-2xl shadow-sm flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400">
              {scopeTab === 'live' ? 'Active Bidders' : 'Unique Bidders'}
            </p>
            <p className="text-xl font-black text-zinc-900 tabular-nums leading-tight mt-0.5">
              {scopeKpis.uniqueBidders.toLocaleString('en-US')}
            </p>
            <p className="text-[10px] font-semibold text-zinc-400 truncate mt-0.5">
              {scopeKpis.avgBidsPerBidder} avg bids / bidder
            </p>
          </div>
          <Users size={18} className="text-violet-500/70 shrink-0" />
        </div>

        {scopeKpis.hottestLot ? (
          <Link
            href={`/admin/auctions/${scopeKpis.hottestLot.id}`}
            className="bg-zinc-900 px-4 py-3 rounded-2xl shadow-sm text-white flex items-center justify-between gap-2 border border-white/5 hover:bg-zinc-800 transition-colors group"
          >
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-widest text-primary">
                Most Active Lot
              </p>
              <p className="text-xs font-black text-white truncate mt-1 group-hover:text-primary transition-colors">
                {scopeKpis.hottestLot.lotNumber ? `#${scopeKpis.hottestLot.lotNumber} ` : ''}
                {scopeKpis.hottestLot.title}
              </p>
              <p className="text-[10px] font-semibold text-zinc-400 mt-0.5 tabular-nums">
                {scopeKpis.hottestLot.count} bids • ${scopeKpis.hottestLot.maxAmount.toFixed(2)}
              </p>
            </div>
            <Flame size={18} className="text-primary shrink-0" />
          </Link>
        ) : (
          <div className="bg-zinc-900 px-4 py-3 rounded-2xl shadow-sm text-white flex items-center justify-between gap-2 border border-white/5">
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-widest text-primary">
                Most Active Lot
              </p>
              <p className="text-xs font-bold text-zinc-400 mt-1">Waiting for bids…</p>
            </div>
            <Flame size={18} className="text-zinc-600 shrink-0" />
          </div>
        )}
      </div>

      {scopeTab === 'history' && (
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-100 border border-zinc-200/80 text-[11px] font-semibold text-zinc-600">
          <Lock size={13} className="text-zinc-400 shrink-0" />
          <span>Read-only archive: bids on closed or sold lots cannot be cancelled to preserve invoicing integrity.</span>
        </div>
      )}

      {/* Compact Search + Group Mode Bar */}
      <div className="bg-white px-3 py-2.5 rounded-2xl border border-zinc-200 shadow-sm flex flex-col md:flex-row items-stretch md:items-center gap-2">
        <div className="flex-1 flex items-center gap-2 bg-zinc-50 border border-zinc-200/70 rounded-xl px-3 h-9">
          <Search className="text-zinc-400 shrink-0" size={14} />
          <input
            type="text"
            placeholder="Search by lot title, bidder name or email..."
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            className="flex-1 outline-none text-xs bg-transparent font-sans placeholder:text-zinc-400"
          />
          {searchQuery && (
            <button onClick={() => handleSearch("")} className="text-zinc-400 hover:text-zinc-700 p-0.5">
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 bg-zinc-100 p-0.5 rounded-xl border border-zinc-200/70 shrink-0">
            {groupModes.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                onClick={() => setGroupMode(value)}
                className={cn(
                  "flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all",
                  groupMode === value ? "bg-secondary text-white shadow-sm" : "text-zinc-500 hover:text-zinc-800"
                )}
              >
                <Icon size={12} />
                {label}
              </button>
            ))}
          </div>

          {hasFilters && (
            <button
              onClick={() => {
                setSearchQuery("")
                setFilters([])
              }}
              className="h-9 px-2.5 flex items-center gap-1 bg-rose-50 text-rose-600 border border-rose-100 rounded-xl hover:bg-rose-100 transition-all text-[11px] font-bold shrink-0"
              title="Clear Filters"
            >
              <X size={13} /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Content: Grouped or Flat */}
      {scopeTab === 'live' && liveBids.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-3 shadow-sm">
          <Radio size={26} className="mx-auto text-zinc-300" />
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-zinc-700">No Live Bids Right Now</p>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Active bids will stream here automatically once an event is live.
            </p>
          </div>
          {historyBids.length > 0 && (
            <button
              type="button"
              onClick={() => setScopeTab('history')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 hover:bg-primary text-white text-[10px] font-black uppercase tracking-wider transition-all"
            >
              <Archive size={12} /> View History / Closed ({historyBids.length})
            </button>
          )}
        </div>
      ) : groupMode === 'none' ? (
        <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
          <FlatTable bids={filteredBids} confirmId={confirmId} cancellingId={cancellingId} onConfirm={setConfirmId} onCancel={handleCancelBid} />
        </div>
      ) : (
        <div className="space-y-3">
          {groupedBids?.map(([key, group]) => (
            <div key={key} className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-50/80 border-b border-zinc-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-7 w-7 bg-secondary/10 rounded-lg flex items-center justify-center shrink-0">
                    {groupMode === 'event' && <CalendarDays size={14} className="text-secondary" />}
                    {groupMode === 'lot' && <Package size={14} className="text-secondary" />}
                    {groupMode === 'bidder' && <User size={14} className="text-secondary" />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-xs text-secondary truncate">{group.label}</h3>
                    {group.sublabel && <p className="text-[10px] text-zinc-400 truncate">{group.sublabel}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <span className="text-[9px] font-bold text-zinc-400 uppercase block">Bids</span>
                    <span className="text-xs font-black text-secondary">{group.count}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] font-bold text-zinc-400 uppercase block">Total</span>
                    <span className="text-xs font-black text-primary tabular-nums">${group.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                </div>
              </div>
              <FlatTable bids={group.bids} hideColumn={groupMode} confirmId={confirmId} cancellingId={cancellingId} onConfirm={setConfirmId} onCancel={handleCancelBid} />
            </div>
          ))}
          {groupedBids?.length === 0 && (
            <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center">
              <p className="text-zinc-400 text-xs font-semibold">No bids found</p>
            </div>
          )}
        </div>
      )}

      {/* Compact Pagination */}
      {pageCount > 1 && (
        <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-xl border border-zinc-200 text-xs">
          <span className="text-zinc-500 font-semibold">
            Page <strong className="text-zinc-900">{activePage}</strong> / {pageCount}
          </span>
          <div className="flex items-center gap-1.5">
            <button disabled={activePage <= 1} onClick={() => goToPage(activePage - 1)} className="px-2.5 py-1 border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1">
              <ArrowLeft size={13} /> Prev
            </button>
            <button disabled={activePage >= pageCount} onClick={() => goToPage(activePage + 1)} className="px-2.5 py-1 border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1">
              Next <ArrowRight size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function FlatTable({ bids, hideColumn, confirmId, cancellingId, onConfirm, onCancel }: {
  bids: any[];
  hideColumn?: GroupMode;
  confirmId: string | null;
  cancellingId: string | null;
  onConfirm: (id: string | null) => void;
  onCancel: (id: string) => void;
}) {
  const canCancel = (bid: any) =>
    isBidOnLiveLot(bid) && (bid.status === 'active' || bid.status === 'outbid')

  return (
    <div className="text-xs font-sans overflow-x-auto">
      <table className="w-full text-left min-w-[700px]">
        <thead>
          <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/70 text-[10px] uppercase tracking-widest">
            {hideColumn !== 'lot' && <th className="px-3.5 py-2.5">Lot / Auction</th>}
            {hideColumn !== 'event' && <th className="px-3.5 py-2.5">Event</th>}
            {hideColumn !== 'bidder' && <th className="px-3.5 py-2.5">Bidder</th>}
            <th className="px-3.5 py-2.5">Bid / Proxy</th>
            <th className="px-3.5 py-2.5">Timestamp</th>
            <th className="px-3.5 py-2.5 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 font-sans">
          {bids.map((bid: any) => {
            const isConfirming = confirmId === bid.id
            const isCancelling = cancellingId === bid.id

            return (
              <tr key={bid.id} className={cn(
                "transition-colors group",
                bid.status === 'cancelled' ? "opacity-45 bg-zinc-50/50" : "hover:bg-zinc-50/70"
              )}>
                {hideColumn !== 'lot' && (
                  <td className="px-3.5 py-2">
                    <Link
                      href={bid.auction_id ? `/admin/auctions/${bid.auction_id}` : '#'}
                      className="flex items-center gap-2 min-w-0 hover:text-primary transition-colors"
                    >
                      {bid.auctions?.lot_number && (
                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px] font-mono font-bold shrink-0">
                          #{bid.auctions.lot_number}
                        </span>
                      )}
                      <span className="font-bold text-zinc-900 group-hover:text-primary text-xs truncate max-w-[200px]">
                        {bid.auctions?.title || 'Unknown'}
                      </span>
                    </Link>
                  </td>
                )}
                {hideColumn !== 'event' && (
                  <td className="px-3.5 py-2">
                    {bid.auctions?.event_id ? (
                      <Link
                        href={`/admin/events/${bid.auctions.event_id}`}
                        className="text-[11px] font-medium text-zinc-500 hover:text-primary truncate block max-w-[150px] transition-colors"
                      >
                        {bid.auctions?.auction_events?.title || '—'}
                      </Link>
                    ) : (
                      <span className="text-[11px] font-medium text-zinc-500 truncate block max-w-[150px]">
                        {bid.auctions?.auction_events?.title || '—'}
                      </span>
                    )}
                  </td>
                )}
                {hideColumn !== 'bidder' && (
                  <td className="px-3.5 py-2">
                    <Link
                      href={bid.user_id ? `/admin/users/${bid.user_id}` : '/admin/users'}
                      className="min-w-0 block group/bidder"
                    >
                      <span className="font-bold text-zinc-900 group-hover/bidder:text-primary text-xs block truncate max-w-[160px] transition-colors">
                        {bid.profiles?.full_name || 'Anonymous'}
                      </span>
                      <span className="text-[10px] text-zinc-400 block truncate max-w-[160px]">
                        {bid.profiles?.email || '—'}
                      </span>
                    </Link>
                  </td>
                )}
                <td className="px-3.5 py-2 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <span className={cn(
                      "font-black tabular-nums text-xs",
                      bid.status === 'cancelled' ? "text-zinc-400 line-through" : "text-secondary"
                    )}>
                      ${Number(bid.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className={cn(
                      "px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wide border",
                      bid.status === 'won' ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                      bid.status === 'outbid' ? "bg-rose-50 text-rose-700 border-rose-200" :
                      bid.status === 'cancelled' ? "bg-zinc-100 text-zinc-400 border-zinc-200" :
                      "bg-blue-50 text-blue-700 border-blue-200"
                    )}>{bid.status}</span>
                  </div>
                  {bid.max_amount && Number(bid.max_amount) > Number(bid.amount) && (
                    <span className="text-[9px] font-bold text-amber-600 block mt-0.5">
                      Proxy: ${Number(bid.max_amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  )}
                </td>
                <td className="px-3.5 py-2 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1 text-zinc-500 font-medium text-[11px] tabular-nums">
                    <Clock size={11} className="text-zinc-300" />
                    {formatEventDate(bid.created_at)}
                  </span>
                </td>
                <td className="px-3.5 py-2 text-right whitespace-nowrap">
                  {canCancel(bid) ? (
                    isConfirming ? (
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => onCancel(bid.id)}
                          disabled={isCancelling}
                          className="flex items-center gap-1 px-2.5 py-1 bg-rose-500 text-white rounded-lg text-[10px] font-bold hover:bg-rose-600 transition-all disabled:opacity-50"
                        >
                          {isCancelling ? <Loader2 size={11} className="animate-spin" /> : <Ban size={11} />}
                          Confirm
                        </button>
                        <button
                          onClick={() => onConfirm(null)}
                          className="p-1 text-zinc-400 hover:text-zinc-600"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => onConfirm(bid.id)}
                        className="p-1.5 text-zinc-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                        title="Cancel this bid"
                      >
                        <Ban size={14} />
                      </button>
                    )
                  ) : !isBidOnLiveLot(bid) ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-400 text-[9px] font-bold uppercase tracking-wider">
                      <Lock size={10} /> Closed
                    </span>
                  ) : null}
                </td>
              </tr>
            )
          })}
          {bids.length === 0 && (
            <tr>
              <td colSpan={6} className="px-4 py-10 text-center text-zinc-400 font-semibold">
                No bids found
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

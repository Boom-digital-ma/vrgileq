'use client'

import { useMemo } from "react"
import { useList } from "@refinedev/core"
import {
  Users,
  DollarSign,
  Activity,
  Calendar,
  Truck,
  Gavel,
  TrendingUp,
  ArrowUpRight,
  Clock,
  CreditCard,
  Target,
  ChevronRight,
  UserCheck,
  AlertTriangle,
  Package,
  Radio,
} from "lucide-react"
import Link from "next/link"
import { cn, formatEventDate } from "@/lib/utils"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts"
import { format, subDays, startOfDay, startOfMonth, subMonths, isSameDay } from "date-fns"

const STATUS_PRIORITY: Record<string, number> = {
  live: 0,
  scheduled: 1,
  coming_soon: 2,
  draft: 3,
  closed: 4,
}

function getEventBadgeStyle(status: string) {
  if (status === "live") return "bg-emerald-50 text-emerald-700 border-emerald-200"
  if (status === "coming_soon") return "bg-violet-50 text-violet-700 border-violet-200"
  if (status === "scheduled") return "bg-blue-50 text-blue-700 border-blue-200"
  if (status === "draft") return "bg-amber-50 text-amber-700 border-amber-200"
  return "bg-zinc-900 text-white border-zinc-900"
}

export const Dashboard = () => {
  // Stable date filters so TanStack Query does not abort & refetch on every render
  const { sevenDaysAgoIso, todayStartMs } = useMemo(() => {
    const now = new Date()
    return {
      sevenDaysAgoIso: startOfDay(subDays(now, 7)).toISOString(),
      todayStartMs: startOfDay(now).getTime(),
    }
  }, [])

  // Fetching resources with minimal selects
  const eventsResult = useList({
    resource: "auction_events",
    meta: { select: "id, title, status, start_at, ends_at, image_url" },
    pagination: { mode: "off" },
  })
  const auctionsResult = useList({
    resource: "auctions",
    meta: { select: "id, event_id, status, current_price, winner_id, bids(count)" },
    pagination: { mode: "off" },
  })
  const profilesResult = useList({
    resource: "profiles",
    meta: { select: "id, full_name, role, stripe_customer_id, default_payment_method_id, created_at" },
    pagination: { mode: "off" },
  })
  const salesResult = useList({
    resource: "sales",
    meta: { select: "id, event_id, status, total_amount, refunded_amount, winner_id, collected_at, pickup_slot_id, created_at" },
    pagination: { mode: "off" },
  })
  const registrationsResult = useList({
    resource: "event_registrations",
    meta: { select: "id, event_id, status, deposit_captured" },
    pagination: { mode: "off" },
  })
  const pickupSlotsResult = useList({
    resource: "pickup_slots",
    meta: { select: "id, event_id, start_at, max_capacity" },
    pagination: { mode: "off" },
  })

  // Trend Data Query (Last 7 days — only fields needed for chart)
  const trendBidsResult = useList({
    resource: "bids",
    meta: { select: "id, user_id, amount, created_at" },
    filters: [
      {
        field: "created_at",
        operator: "gte",
        value: sevenDaysAgoIso,
      },
    ],
    pagination: { mode: "off" },
  })

  // Live Activity Feed (Recent Bids)
  const recentBidsResult = useList({
    resource: "bids",
    meta: { select: "id, auction_id, user_id, amount, created_at, auctions(id, title, lot_number), profiles:user_id(full_name, id)" },
    pagination: { pageSize: 8 },
    sorters: [{ field: "created_at", order: "desc" }],
    liveMode: "auto",
  })

  // Data Extraction
  const events = (eventsResult as any).query?.data?.data || []
  const auctions = (auctionsResult as any).query?.data?.data || []
  const profiles = (profilesResult as any).query?.data?.data || []
  const sales = (salesResult as any).query?.data?.data || []
  const registrations = (registrationsResult as any).query?.data?.data || []
  const pickupSlots = (pickupSlotsResult as any).query?.data?.data || []
  const trendBids = (trendBidsResult as any).query?.data?.data || []
  const recentBids = (recentBidsResult as any).query?.data?.data || []

  const isLoading =
    (eventsResult as any).query?.isLoading ||
    (auctionsResult as any).query?.isLoading ||
    (salesResult as any).query?.isLoading

  // --- KPI CALCULATIONS ---

  // 1. Financial Performance (Net collected deducts partial refunds; pending tracked separately)
  const paidSales = sales.filter((s: any) => s.status === "paid")
  const pendingSales = sales.filter((s: any) => s.status === "pending")
  const totalNetRevenue = paidSales.reduce(
    (acc: number, s: any) => acc + Math.max(0, (Number(s.total_amount) || 0) - (Number(s.refunded_amount) || 0)),
    0
  )
  const pendingRevenue = pendingSales.reduce((acc: number, s: any) => acc + (Number(s.total_amount) || 0), 0)

  // 2. Velocity & Engagement (only count live lots inside truly live events)
  const liveEventIds = new Set(events.filter((e: any) => e.status === "live").map((e: any) => e.id))
  const liveLots = auctions.filter((a: any) => a.status === "live" && liveEventIds.has(a.event_id))
  const activeBidLots = liveLots.filter((a: any) => Boolean(a.winner_id) || (a.bids?.[0]?.count || 0) > 0)
  const liveWinningTotal = activeBidLots.reduce((acc: number, a: any) => acc + (Number(a.current_price) || 0), 0)
  const liveWinningCount = activeBidLots.length

  const totalBidsCount = auctions.reduce((acc: number, a: any) => acc + (a.bids?.[0]?.count || 0), 0)
  const biddedOrClosedLots = auctions.filter(
    (a: any) => a.status === "sold" || a.status === "ended" || (a.bids?.[0]?.count || 0) > 0 || liveEventIds.has(a.event_id)
  )
  const avgBidsPerLot =
    biddedOrClosedLots.length > 0 ? (totalBidsCount / biddedOrClosedLots.length).toFixed(1) : "0.0"

  // 3. Users & Registrations (Card on File = bidding-ready clients; Active Holds = uncaptured authorized holds)
  const activeHolds = registrations.filter(
    (r: any) => r.status === "authorized" && !r.deposit_captured
  ).length
  const clientProfiles = profiles.filter((profile: any) => profile.role === "client")
  const cardOnFileProfiles = clientProfiles.filter(
    (profile: any) => Boolean(profile.default_payment_method_id)
  ).length

  // 4. Logistics (Exclude refunded & cancelled invoices from pickup denominator)
  const fulfillableSales = sales.filter((s: any) => s.status === "paid" || s.status === "pending")
  const collectedLotsCount = fulfillableSales.filter((s: any) => Boolean(s.collected_at)).length
  const pickupRate =
    fulfillableSales.length > 0 ? Math.round((collectedLotsCount / fulfillableSales.length) * 100) : 0

  // --- EVENTS RADAR & OPERATIONAL ALERTS ---
  const pickupSlotsByEvent = new Map<string, number>()
  for (const slot of pickupSlots) {
    if (slot.event_id) {
      pickupSlotsByEvent.set(slot.event_id, (pickupSlotsByEvent.get(slot.event_id) || 0) + 1)
    }
  }

  const eventLotsStats = new Map<string, { total: number; bids: number; hammer: number }>()
  for (const lot of auctions) {
    if (!lot.event_id) continue
    const curr = eventLotsStats.get(lot.event_id) || { total: 0, bids: 0, hammer: 0 }
    const bidCount = lot.bids?.[0]?.count || 0
    curr.total += 1
    curr.bids += bidCount
    if (Boolean(lot.winner_id) || bidCount > 0) {
      curr.hammer += Number(lot.current_price) || 0
    }
    eventLotsStats.set(lot.event_id, curr)
  }

  const radarEvents = [...events]
    .filter((e: any) => e.status !== "closed")
    .sort((a: any, b: any) => {
      const pa = STATUS_PRIORITY[a.status] ?? 9
      const pb = STATUS_PRIORITY[b.status] ?? 9
      if (pa !== pb) return pa - pb
      return new Date(a.ends_at || 0).getTime() - new Date(b.ends_at || 0).getTime()
    })
    .slice(0, 4)

  const liveEventCount = events.filter((e: any) => e.status === "live").length
  const comingSoonCount = events.filter((e: any) => e.status === "coming_soon").length
  const eventsMissingPickups = events.filter(
    (e: any) => (e.status === "live" || e.status === "scheduled") && (pickupSlotsByEvent.get(e.id) || 0) === 0
  ).length

  // --- DATA TRANSFORMATION FOR CHARTS ---

  // 1. 7-Day Trend Series (Bids, Paid Revenue, New Clients)
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = subDays(new Date(), 6 - i)
    const bidsDay = trendBids.filter((b: any) => isSameDay(new Date(b.created_at), d)).length
    const signupsDay = clientProfiles.filter(
      (p: any) => p.created_at && isSameDay(new Date(p.created_at), d)
    ).length
    const revDay = paidSales
      .filter((s: any) => s.created_at && isSameDay(new Date(s.created_at), d))
      .reduce(
        (acc: number, s: any) =>
          acc + Math.max(0, (Number(s.total_amount) || 0) - (Number(s.refunded_amount) || 0)),
        0
      )
    return {
      date: format(d, "MMM dd"),
      count: bidsDay,
      signups: signupsDay,
      revenue: Math.round(revDay * 100) / 100,
    }
  })

  // 2. Client registrations grouped by calendar month (Last 6 months)
  const monthlyRegistrationTrend = Array.from({ length: 6 }, (_, i) => {
    const monthStart = startOfMonth(subMonths(new Date(), 5 - i))
    const nextMonthStart = startOfMonth(subMonths(new Date(), 4 - i))

    return {
      date: format(monthStart, "MMM"),
      count: clientProfiles.filter((profile: any) => {
        const createdAt = profile.created_at ? new Date(profile.created_at) : null
        return createdAt && createdAt >= monthStart && createdAt < nextMonthStart
      }).length,
    }
  })

  // 3. Upcoming Pickup Slots (only today/future, sorted earliest first)
  const upcomingPickupSlots = [...pickupSlots]
    .filter((slot: any) => slot.start_at && new Date(slot.start_at).getTime() >= todayStartMs)
    .sort((a: any, b: any) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
    .slice(0, 5)

  // 4. Top Participants — live winners first, fallback to top paid buyers / recent bidders
  const profileById = new Map<string, any>(profiles.map((p: any) => [p.id, p]))

  const liveWinnerStats: Record<string, { id: string; name: string; count: number; total: number; mode: "live" | "paid" | "recent" }> = {}
  for (const a of activeBidLots) {
    if (!a.winner_id) continue
    const userId = a.winner_id
    if (!liveWinnerStats[userId]) {
      const profile = profileById.get(userId)
      liveWinnerStats[userId] = {
        id: userId,
        name: profile?.full_name || "User " + userId.substring(0, 4),
        count: 0,
        total: 0,
        mode: "live",
      }
    }
    liveWinnerStats[userId].count += 1
    liveWinnerStats[userId].total += Number(a.current_price) || 0
  }

  let topBidders = Object.values(liveWinnerStats)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5)
  let topBiddersSubtitle = "Live Leaders"

  if (topBidders.length === 0 && paidSales.length > 0) {
    const paidBuyerStats: Record<string, { id: string; name: string; count: number; total: number; mode: "live" | "paid" | "recent" }> = {}
    for (const s of paidSales) {
      if (!s.winner_id) continue
      const net = Math.max(0, (Number(s.total_amount) || 0) - (Number(s.refunded_amount) || 0))
      if (net <= 0) continue
      if (!paidBuyerStats[s.winner_id]) {
        const profile = profileById.get(s.winner_id)
        paidBuyerStats[s.winner_id] = {
          id: s.winner_id,
          name: profile?.full_name || "User " + s.winner_id.substring(0, 4),
          count: 0,
          total: 0,
          mode: "paid",
        }
      }
      paidBuyerStats[s.winner_id].count += 1
      paidBuyerStats[s.winner_id].total += net
    }
    topBidders = Object.values(paidBuyerStats)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
    topBiddersSubtitle = "Top Buyers"
  }

  if (topBidders.length === 0 && trendBids.length > 0) {
    const recentBidderStats: Record<string, { id: string; name: string; count: number; total: number; mode: "live" | "paid" | "recent" }> = {}
    for (const b of trendBids) {
      if (!b.user_id) continue
      if (!recentBidderStats[b.user_id]) {
        const profile = profileById.get(b.user_id)
        recentBidderStats[b.user_id] = {
          id: b.user_id,
          name: profile?.full_name || "User " + b.user_id.substring(0, 4),
          count: 0,
          total: 0,
          mode: "recent",
        }
      }
      recentBidderStats[b.user_id].count += 1
      recentBidderStats[b.user_id].total = Math.max(recentBidderStats[b.user_id].total, Number(b.amount) || 0)
    }
    topBidders = Object.values(recentBidderStats)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
    topBiddersSubtitle = "Active (7d)"
  }

  const primaryStats = [
    {
      label: "Net Revenue (Paid)",
      href: "/admin/sales",
      value: `$${totalNetRevenue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      subValue:
        pendingSales.length > 0
          ? `+$${pendingRevenue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pending (${pendingSales.length})`
          : `${paidSales.length} paid invoice${paidSales.length === 1 ? "" : "s"}`,
      icon: DollarSign,
      color: "text-emerald-600",
      hex: "#059669",
      bg: "bg-emerald-50",
      border: "border-emerald-100",
      sparkKey: "revenue" as const,
    },
    {
      label: "Live Bids Total",
      href: "/admin/events",
      value: `$${liveWinningTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      subValue:
        liveWinningCount > 0
          ? `${liveWinningCount} lot${liveWinningCount === 1 ? "" : "s"} with active bids`
          : `${liveEventCount} live • ${comingSoonCount} coming soon`,
      icon: CreditCard,
      color: "text-rose-600",
      hex: "#e11d48",
      bg: "bg-rose-50",
      border: "border-rose-100",
      sparkKey: "count" as const,
    },
    {
      label: "Total Bids Placed",
      href: "/admin/bids",
      value: totalBidsCount.toLocaleString("en-US"),
      subValue: `${avgBidsPerLot} avg bids / active lot`,
      icon: Gavel,
      color: "text-amber-600",
      hex: "#d97706",
      bg: "bg-amber-50",
      border: "border-amber-100",
      sparkKey: "count" as const,
    },
    {
      label: "Client Registrations",
      href: "/admin/users",
      value: clientProfiles.length.toLocaleString("en-US"),
      subValue: `${cardOnFileProfiles} with card on file`,
      icon: UserCheck,
      color: "text-violet-600",
      hex: "#7c3aed",
      bg: "bg-violet-50",
      border: "border-violet-100",
      sparkKey: "signups" as const,
    },
  ]

  if (isLoading) {
    return (
      <div className="p-16 text-center flex flex-col items-center gap-3">
        <Activity className="h-8 w-8 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">
          Loading dashboard...
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4 text-zinc-900 font-sans pb-10">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 pb-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className="text-2xl font-black uppercase tracking-tight">Dashboard</h1>
          <span className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest">
            Overview
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {pendingSales.length > 0 && (
            <Link
              href="/admin/sales"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-amber-100 transition-colors"
            >
              <AlertTriangle size={12} />
              {pendingSales.length} Pending Invoice{pendingSales.length === 1 ? "" : "s"}
            </Link>
          )}
          {eventsMissingPickups > 0 && (
            <Link
              href="/admin/events"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-rose-100 transition-colors"
            >
              <Calendar size={12} />
              {eventsMissingPickups} Missing Pickups
            </Link>
          )}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 text-white rounded-xl shadow-sm shrink-0">
            <Activity size={13} className="text-primary animate-pulse" />
            <span className="text-[10px] font-black uppercase tracking-wider">Online</span>
          </div>
        </div>
      </div>

      {/* Primary Stats Grid (Clickable KPI Cards with Real Hex Sparklines) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {primaryStats.map((stat, i) => (
          <Link
            key={i}
            href={stat.href}
            className="bg-white border border-zinc-200 p-4 rounded-2xl shadow-sm hover:shadow-md hover:border-zinc-300 transition-all flex flex-col justify-between group"
          >
            <div className="flex justify-between items-start mb-3">
              <div className={cn("p-2 rounded-xl border transition-colors group-hover:bg-white", stat.bg, stat.border)}>
                <stat.icon size={18} className={stat.color} />
              </div>
              <div className="h-8 w-16 min-w-0 opacity-60 group-hover:opacity-100 transition-opacity">
                <ResponsiveContainer width="100%" height={32} minWidth={0}>
                  <AreaChart data={last7Days}>
                    <Area
                      type="monotone"
                      dataKey={stat.sparkKey}
                      stroke={stat.hex}
                      strokeWidth={1.75}
                      fill={stat.hex}
                      fillOpacity={0.14}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-black text-zinc-400 uppercase tracking-wider">{stat.label}</p>
                <ArrowUpRight size={12} className="text-zinc-300 group-hover:text-primary transition-colors" />
              </div>
              <h3 className="text-2xl font-black tabular-nums tracking-tight mt-0.5">{stat.value}</h3>
              <p className="text-[11px] text-zinc-500 font-medium mt-1 truncate">{stat.subValue}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Events Radar Strip (Quick Access to Active, Scheduled, Coming Soon, Draft Events) */}
      {radarEvents.length > 0 && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <Radio size={13} className="text-primary" /> Active &amp; Upcoming Events
            </h2>
            <Link
              href="/admin/events"
              className="text-[10px] font-black uppercase tracking-wider text-zinc-500 hover:text-primary inline-flex items-center gap-0.5 transition-colors"
            >
              Manage Events <ChevronRight size={12} />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {radarEvents.map((ev: any) => {
              const stats = eventLotsStats.get(ev.id) || { total: 0, bids: 0, hammer: 0 }
              const hasPickups = (pickupSlotsByEvent.get(ev.id) || 0) > 0
              return (
                <Link
                  key={ev.id}
                  href={`/admin/events/${ev.id}`}
                  className="p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/60 hover:bg-white hover:border-zinc-300 hover:shadow-sm transition-all flex flex-col justify-between gap-2 group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border",
                        getEventBadgeStyle(ev.status)
                      )}
                    >
                      {String(ev.status).replace("_", " ")}
                    </span>
                    <span className="text-[10px] font-bold text-zinc-500 inline-flex items-center gap-1 tabular-nums">
                      <Package size={11} className="text-zinc-400" /> {stats.total}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-zinc-900 group-hover:text-primary transition-colors line-clamp-1">
                    {ev.title}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-zinc-500 pt-1.5 border-t border-zinc-200/60">
                    <span className="font-bold tabular-nums text-zinc-700">
                      ${stats.hammer.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      <span className="text-zinc-400 font-medium"> • {stats.bids} bids</span>
                    </span>
                    {!hasPickups && (ev.status === "live" || ev.status === "scheduled") && (
                      <span className="text-[9px] font-black uppercase text-rose-600">No pickups</span>
                    )}
                    {stats.total === 0 && (
                      <span className="text-[9px] font-black uppercase text-amber-600">Empty</span>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Main Trend Chart */}
        <div className="lg:col-span-2 min-w-0 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                <TrendingUp size={13} className="text-primary" /> Bidding Activity
              </h3>
              <p className="text-xs font-bold text-zinc-800 mt-0.5">Bids Placed (Last 7 Days)</p>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-2.5 w-2.5 rounded-full bg-primary/20 border border-primary" />
              <span className="text-[10px] font-bold text-zinc-500">Daily Bids</span>
            </div>
          </div>
          <div className="h-[220px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={220} minWidth={0}>
              <AreaChart data={last7Days}>
                <defs>
                  <linearGradient id="colorBids" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#049A9E" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#049A9E" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: "#A1A1AA" }} dy={6} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: "#A1A1AA" }} />
                <Tooltip
                  contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)", padding: "10px" }}
                  labelStyle={{ fontWeight: 800, fontSize: "11px", marginBottom: "2px" }}
                />
                <Area type="monotone" dataKey="count" name="Bids" stroke="#049A9E" strokeWidth={2.5} fillOpacity={1} fill="url(#colorBids)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly User Registration Chart */}
        <div className="min-w-0 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <Users size={13} className="text-primary" /> New Customers
            </h3>
            <p className="text-xs font-bold text-zinc-800 mt-0.5">Signups (Last 6 Months)</p>
          </div>
          <div className="h-[220px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={220} minWidth={0}>
              <BarChart data={monthlyRegistrationTrend}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: "#A1A1AA" }} dy={6} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: "#A1A1AA" }} />
                <Tooltip
                  contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)", padding: "10px" }}
                />
                <Bar dataKey="count" name="Registrations" fill="#049A9E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Operational Insights Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Upcoming Pickup Capacity */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <Calendar size={13} className="text-rose-500" /> Upcoming Pickups
            </h3>
            <span className="px-2 py-0.5 bg-rose-50 text-rose-600 text-[9px] font-black rounded-md uppercase">
              {upcomingPickupSlots.length} Slot{upcomingPickupSlots.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="space-y-3 flex-1">
            {upcomingPickupSlots.map((slot: any) => {
              const bookingCount = fulfillableSales.filter((s: any) => s.pickup_slot_id === slot.id).length
              const percentage = Math.round((bookingCount / (slot.max_capacity || 1)) * 100)
              const event = events.find((e: any) => e.id === slot.event_id)

              return (
                <div key={slot.id} className="space-y-1.5 group">
                  <div className="flex justify-between items-center text-[10px] font-bold">
                    <div className="min-w-0">
                      <span className="text-zinc-900 uppercase block leading-tight">
                        {format(new Date(slot.start_at), "MMM dd @ HH:mm")}
                      </span>
                      <span className="text-[9px] text-zinc-400 truncate block max-w-[160px]">
                        {event?.title || "General Event"}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full border shrink-0 tabular-nums",
                        percentage > 80
                          ? "bg-rose-50 text-rose-600 border-rose-100"
                          : "bg-zinc-50 text-zinc-600 border-zinc-200/70"
                      )}
                    >
                      {bookingCount}/{slot.max_capacity}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-zinc-100 rounded-full overflow-hidden">
                    <div
                      className={cn("h-full transition-all duration-700", percentage > 80 ? "bg-rose-500" : "bg-primary")}
                      style={{ width: `${Math.min(percentage, 100)}%` }}
                    />
                  </div>
                </div>
              )
            })}
            {upcomingPickupSlots.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-zinc-300 gap-1.5">
                <Calendar size={24} className="opacity-40" />
                <p className="text-[10px] font-black uppercase tracking-widest">No Upcoming Slots</p>
              </div>
            )}
          </div>
          <Link
            href="/admin/logistics"
            className="w-full mt-3 py-2 border border-zinc-200/80 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 transition-colors flex items-center justify-center gap-1"
          >
            Pickup Schedule <ChevronRight size={12} />
          </Link>
        </div>

        {/* Top Participants Leaderboard */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <Target size={13} className="text-amber-500" /> Top Bidders
            </h3>
            <span className="px-2 py-0.5 bg-zinc-100 text-zinc-600 text-[9px] font-black rounded-md uppercase">
              {topBiddersSubtitle}
            </span>
          </div>
          <div className="space-y-2 flex-1">
            {topBidders.map((bidder, i) => (
              <Link
                key={bidder.id}
                href={`/admin/users/${bidder.id}`}
                className="flex items-center justify-between px-3 py-2 bg-zinc-50 rounded-xl hover:bg-zinc-100 transition-colors group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-7 w-7 rounded-full bg-white border border-zinc-200 flex items-center justify-center font-black text-[10px] shrink-0 group-hover:bg-primary group-hover:text-white group-hover:border-primary transition-colors">
                    #{i + 1}
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-zinc-900 group-hover:text-primary transition-colors truncate block">
                      {bidder.name}
                    </span>
                    <span className="text-[10px] font-semibold text-zinc-400">
                      {bidder.mode === "live"
                        ? `${bidder.count} winning`
                        : bidder.mode === "paid"
                          ? `${bidder.count} invoice${bidder.count === 1 ? "" : "s"}`
                          : `${bidder.count} bid${bidder.count === 1 ? "" : "s"}`}
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xs font-black text-secondary tabular-nums">
                    ${bidder.total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <div
                    className={cn(
                      "flex items-center justify-end text-[9px] font-bold",
                      bidder.mode === "live" ? "text-emerald-600" : "text-zinc-400"
                    )}
                  >
                    <ArrowUpRight size={10} />
                    {bidder.mode === "live" ? "Live" : bidder.mode === "paid" ? "Paid" : "Top Bid"}
                  </div>
                </div>
              </Link>
            ))}
            {topBidders.length === 0 && (
              <div className="flex flex-col items-center justify-center py-8 text-zinc-300 gap-1.5">
                <Users size={28} className="opacity-30" />
                <p className="text-[10px] font-black uppercase tracking-widest">No Active Bidders Yet</p>
              </div>
            )}
          </div>
          <Link
            href="/admin/users"
            className="w-full mt-3 py-2 border border-zinc-200/80 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 transition-colors flex items-center justify-center gap-1"
          >
            All Customers <ChevronRight size={12} />
          </Link>
        </div>

        {/* Fulfillment Velocity */}
        <div className="bg-zinc-900 rounded-2xl p-5 text-white shadow-md relative overflow-hidden group flex flex-col justify-between">
          <div className="relative z-10 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck size={15} className="text-primary" />
                <h3 className="text-[10px] font-black uppercase tracking-widest text-white">Pickup Progress</h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-white/10 text-[9px] font-black uppercase text-primary border border-primary/20">
                Active Orders
              </span>
            </div>

            <div>
              <div className="flex justify-between items-baseline mb-2">
                <p className="text-[10px] text-white/50 font-bold uppercase tracking-wider">Pickup Rate</p>
                <span className="text-3xl font-black font-mono text-primary">{pickupRate}%</span>
              </div>
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-1000"
                  style={{ width: `${pickupRate}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-white/10 text-center">
                <div>
                  <span className="text-[9px] text-white/40 uppercase font-bold block">Collected</span>
                  <span className="text-sm font-black tabular-nums">{collectedLotsCount}</span>
                </div>
                <div>
                  <span className="text-[9px] text-white/40 uppercase font-bold block">Active Inv.</span>
                  <span className="text-sm font-black tabular-nums">{fulfillableSales.length}</span>
                </div>
                <div>
                  <span className="text-[9px] text-white/40 uppercase font-bold block">Active Holds</span>
                  <span className="text-sm font-black text-primary tabular-nums">{activeHolds}</span>
                </div>
              </div>
            </div>
          </div>
          <Link
            href="/admin/logistics"
            className="relative z-10 mt-4 py-2 bg-white/10 hover:bg-white/15 rounded-xl text-[10px] font-black uppercase tracking-widest text-white/80 flex items-center justify-center gap-1 transition-colors"
          >
            Manage Pickups <ChevronRight size={12} />
          </Link>
        </div>
      </div>

      {/* Compact Live Activity Stream */}
      <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity size={15} className="text-primary" />
            <h2 className="text-xs font-black uppercase tracking-wider">Recent Bids</h2>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/bids"
              className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-zinc-900 transition-colors"
            >
              All Bids →
            </Link>
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-white border border-zinc-200 rounded-full">
              <div
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  liveEventCount > 0 ? "bg-emerald-500 animate-pulse" : "bg-zinc-300"
                )}
              />
              <span className="text-[9px] font-bold uppercase text-zinc-600 tracking-wider">
                {liveEventCount > 0 ? "Live" : "Real-time"}
              </span>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <tbody className="divide-y divide-zinc-100 font-sans text-zinc-900">
              {recentBids.map((bid: any) => {
                const lotId = bid.auctions?.id || bid.auction_id
                const bidderId = bid.profiles?.id || bid.user_id
                return (
                  <tr key={bid.id} className="hover:bg-zinc-50/70 transition-colors group">
                    <td className="px-4 py-2.5">
                      <Link href={`/admin/auctions/${lotId}`} className="flex items-center gap-2.5">
                        <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 text-[10px] font-mono font-bold border border-zinc-200/70 shrink-0">
                          #{bid.auctions?.lot_number || "-"}
                        </span>
                        <span className="font-bold text-xs truncate max-w-[260px] group-hover:text-primary transition-colors">
                          {bid.auctions?.title || "Unknown Lot"}
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-2.5">
                      <Link
                        href={bidderId ? `/admin/users/${bidderId}` : "/admin/users"}
                        className="inline-flex items-center gap-2 hover:text-primary transition-colors"
                      >
                        <div className="h-6 w-6 rounded-full bg-zinc-100 flex items-center justify-center text-[10px] font-black border border-zinc-200 uppercase shrink-0">
                          {bid.profiles?.full_name?.charAt(0) || "?"}
                        </div>
                        <span className="text-xs font-semibold text-zinc-700 hover:text-primary">
                          {bid.profiles?.full_name || "Anonymous Bidder"}
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <span className="font-black text-secondary tabular-nums text-xs">
                        ${Number(bid.amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-zinc-400 text-[10px] tabular-nums font-semibold">
                        <Clock size={10} />
                        {formatEventDate(bid.created_at)}
                      </span>
                    </td>
                  </tr>
                )
              })}
              {recentBids.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[10px] font-black uppercase tracking-widest text-zinc-300">
                    No Bids Recorded Yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

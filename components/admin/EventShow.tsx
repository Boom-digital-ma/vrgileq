'use client'

import { useShow, useList, useNavigation, useDelete, useInvalidate, useTable } from "@refinedev/core"
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Loader2,
  Package,
  Gavel,
  Trash2,
  Edit,
  Save,
  Eye,
  Search,
  Calendar,
  FileText,
  Unlock,
  Zap,
  Menu,
  CreditCard,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  Users,
  MapPin,
  LayoutGrid,
  List,
  X,
  Sparkles,
  ListOrdered,
  Shuffle,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  GripVertical,
} from "lucide-react"
import { cn, formatEventDate, formatDateForInput } from "@/lib/utils"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Modal } from "./Modal"
import { ImageUpload } from "./ImageUpload"
import { adminUpsertLot, reorderEventLots } from "@/app/actions/lots"
import {
  annotatePriceTiers,
  countAdjacentSimilarities,
  PriceTier,
  smartMixLots,
} from "@/lib/lot-sequencing"
import { generateEventPickupSlots, deleteEventPickupSlots } from "@/app/actions/events"
import { releaseEventDeposits, processEventPayments } from "@/app/actions/payment"
import { generateEventInvoicesAction } from "@/app/actions/sales"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"

type LotViewMode = 'list' | 'grid'

function getLotDisplayStatus(lot: any) {
  if (lot.status === 'draft') return 'draft'
  if (lot.status === 'sold') return 'sold'
  const now = new Date()
  const isEnded = lot.status === 'ended' || (lot.status !== 'live' && lot.ends_at && new Date(lot.ends_at) <= now)
  return isEnded ? 'ended' : 'live'
}

export const EventShow = () => {
  const params = useParams()
  const eventId = params?.id as string
  const invalidate = useInvalidate()
  const supabase = createClient()

  const [viewMode, setViewMode] = useState<LotViewMode>('list')

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('admin_event_lots_view_mode')
      if (saved === 'list' || saved === 'grid') setViewMode(saved)
    } catch {}
  }, [])

  const handleViewModeChange = (mode: LotViewMode) => {
    setViewMode(mode)
    try {
      window.localStorage.setItem('admin_event_lots_view_mode', mode)
    } catch {}
  }

  // 1. Fetch Event Info
  const resultShow = useShow({
    resource: "auction_events",
    id: eventId,
  })
  const event = (resultShow as any).query?.data?.data
  const isEventLoading = (resultShow as any).query?.isLoading

  // 2. Paginated Lots Table
  const resultTable = useTable({
    resource: "auctions",
    filters: {
      permanent: [{ field: "event_id", operator: "eq", value: eventId }],
    },
    sorters: {
      initial: [{ field: "display_order", order: "asc" }],
    },
    pagination: { pageSize: 25 },
    syncWithLocation: false,
    queryOptions: { enabled: !!eventId },
    meta: { select: "*, auction_images(*), bids(count)" },
  })

  // 2a. Lightweight full-event lot metrics (accurate across ALL pages, not just current page)
  const allLotsMetricsResult = useList({
    resource: "auctions",
    filters: [{ field: "event_id", operator: "eq", value: eventId }],
    sorters: [{ field: "display_order", order: "asc" }],
    pagination: { mode: "off" },
    meta: { select: "id, lot_number, display_order, title, status, start_price, current_price, winner_id, metadata, bids(count)" },
    queryOptions: { enabled: !!eventId },
  })
  const allEventLots = (allLotsMetricsResult as any).query?.data?.data || []

  const tableQuery = (resultTable as any).tableQuery
  const lots = tableQuery?.data?.data || []
  const total = tableQuery?.data?.total || 0
  const isLoadingLots = tableQuery?.isLoading

  // 2b. Fetch pickup slots
  const pickupSlotsResult = useList({
    resource: "pickup_slots",
    filters: [{ field: "event_id", operator: "eq", value: eventId }],
    pagination: { mode: "off" },
    queryOptions: { enabled: !!eventId },
  })
  const pickupCount =
    (pickupSlotsResult as any).query?.data?.total ||
    (pickupSlotsResult as any).query?.data?.data?.length ||
    0

  // 2c. Fetch existing invoices
  const salesResult = useList({
    resource: "sales",
    filters: [{ field: "event_id", operator: "eq", value: eventId }],
    pagination: { mode: "off" },
    queryOptions: { enabled: !!eventId },
  })
  const eventSales = (salesResult as any).query?.data?.data || []
  const invoiceCount = (salesResult as any).query?.data?.total || eventSales.length || 0

  // 2d. Fetch registrations
  const regsResult = useList({
    resource: "event_registrations",
    filters: [{ field: "event_id", operator: "eq", value: eventId }],
    pagination: { mode: "off" },
    queryOptions: { enabled: !!eventId },
  })
  const registrations = (regsResult as any).query?.data?.data || []

  // 2e. Fetch global bidding defaults
  const settingsResult = useList({ resource: "site_settings" })
  const siteSettings = (settingsResult as any).query?.data?.data?.[0] || {}
  const defaultStartingBid =
    siteSettings.default_starting_bid != null ? Number(siteSettings.default_starting_bid) : 0.50
  const defaultMinIncrement =
    siteSettings.min_bid_increment != null ? Number(siteSettings.min_bid_increment) : 0.50

  const {
    current = 1,
    setCurrent,
    currentPage = 1,
    setCurrentPage,
    pageSize = 25,
    setPageSize,
    pageCount = 1,
    setFilters,
    filters = [],
  } = (resultTable as any) || {}

  const activePage = currentPage || current
  const setActivePage = setCurrentPage || setCurrent

  // 3. Categories
  const { query: categoriesQuery } = useList({ resource: "categories" }) as any
  const categoriesList = categoriesQuery?.data?.data || []

  const { show } = useNavigation()
  const { mutate: deleteLot } = useDelete()

  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isPickupOpen, setIsPickupOpen] = useState(false)
  const [isReorderOpen, setIsReorderOpen] = useState(false)
  const [reorderList, setReorderList] = useState<(any & { retail_price: number; tier: PriceTier })[]>([])
  const [reorderDragIdx, setReorderDragIdx] = useState<number | null>(null)
  const [recalcClosing, setRecalcClosing] = useState(true)
  const [savingOrder, setSavingOrder] = useState(false)
  const [isActionsOpen, setIsActionsOpen] = useState(false)

  const openReorderModal = () => {
    const sortedCurrent = [...allEventLots].sort((a: any, b: any) => {
      const da = a.display_order ?? a.lot_number ?? 999999
      const db = b.display_order ?? b.lot_number ?? 999999
      return da - db
    })
    setReorderList(annotatePriceTiers(sortedCurrent))
    setRecalcClosing(event?.status !== 'closed')
    setIsReorderOpen(true)
  }

  const moveReorderItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= reorderList.length || fromIdx === toIdx) return
    setReorderList((prev) => {
      const next = [...prev]
      const [moved] = next.splice(fromIdx, 1)
      next.splice(toIdx, 0, moved)
      return next
    })
  }

  const handleSaveOrder = async () => {
    if (reorderList.length === 0) return
    setSavingOrder(true)
    try {
      const res = await reorderEventLots(
        eventId,
        reorderList.map((l) => l.id),
        recalcClosing
      )
      if (res.success) {
        toast.success(`Sequence updated for ${res.count} lots!`)
        setIsReorderOpen(false)
        tableQuery?.refetch?.()
        ;(allLotsMetricsResult as any)?.query?.refetch?.()
      } else {
        toast.error(res.error || "Failed to save sequence")
      }
    } finally {
      setSavingOrder(false)
    }
  }
  const [selectedLotId, setSelectedId] = useState<string | null>(null)
  const [uploadedImages, setUploadedImages] = useState<string[]>([])
  const [formLoading, setFormLoading] = useState(false)
  const [invoiceLoading, setInvoiceLoading] = useState(false)
  const [paymentLoading, setPaymentLoading] = useState(false)
  const [searchValue, setSearchValue] = useState("")

  // Custom Edit Fetching State
  const [editLotData, setEditLotData] = useState<any>(null)
  const [fetchingLot, setFetchingLot] = useState(false)

  const handleSearch = (val: string) => {
    setSearchValue(val)
    setFilters([{ field: "title", operator: "contains", value: val || undefined }], "merge")
    setActivePage?.(1)
  }

  const handleStatusFilter = (status: string) => {
    setFilters(
      [{ field: "status", operator: "eq", value: status === "all" ? undefined : status }],
      "merge"
    )
    setActivePage?.(1)
  }

  const handleUpsert = async (e: React.FormEvent<HTMLFormElement>, lotId?: string) => {
    e.preventDefault()
    setFormLoading(true)
    const formData = new FormData(e.currentTarget)
    const data = Object.fromEntries(formData.entries())

    try {
      const res = await adminUpsertLot(
        {
          ...data,
          event_id: eventId,
          images: uploadedImages,
        },
        lotId
      )

      if (res.error) {
        toast.error("SERVER ERROR: " + res.error)
      } else {
        toast.success(lotId ? "Item updated" : "Item added to catalog")
        await invalidate({ resource: "auctions", invalidates: ["list", "detail"] })
        setIsCreateOpen(false)
        setIsEditOpen(false)
        tableQuery?.refetch?.()
        ;(allLotsMetricsResult as any)?.query?.refetch?.()
      }
    } catch (err: any) {
      toast.error("CRITICAL UI ERROR: " + err.message)
    } finally {
      setFormLoading(false)
    }
  }

  const handleEditClick = async (lotId: string) => {
    setSelectedId(lotId)
    setFetchingLot(true)
    setIsEditOpen(true)
    setEditLotData(null)

    try {
      const { data, error } = await supabase
        .from('auctions')
        .select('*, auction_images(*)')
        .eq('id', lotId)
        .single()

      if (error) throw error

      setEditLotData(data)

      const currentImages = [
        ...(data.image_url ? [data.image_url] : []),
        ...(data.auction_images?.map((img: any) => img.url) || []),
      ].filter((v, i, a) => a.indexOf(v) === i)

      setUploadedImages(currentImages)
    } catch (err: any) {
      toast.error("Failed to load lot details: " + err.message)
      setIsEditOpen(false)
    } finally {
      setFetchingLot(false)
    }
  }

  const handleDeleteLot = (lot: any) => {
    if (!confirm(`Remove lot "${lot.title}"?`)) return
    deleteLot(
      { resource: "auctions", id: lot.id },
      {
        onSuccess: () => {
          toast.success("Lot removed")
          tableQuery?.refetch?.()
          ;(allLotsMetricsResult as any)?.query?.refetch?.()
        },
        onError: (err: any) => {
          toast.error(
            err?.message?.includes("foreign key") || err?.statusCode === 409
              ? "Cannot delete lot linked to an existing invoice."
              : err?.message || "Failed to delete lot"
          )
        },
      }
    )
  }

  const inputClasses =
    "w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl px-4 text-sm outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all font-medium text-zinc-900 font-sans"
  const labelClasses = "text-[11px] font-black uppercase tracking-widest text-zinc-400 ml-1 mb-1 block font-sans"

  if (isEventLoading) {
    return (
      <div className="p-16 text-center flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">
          Loading event...
        </p>
      </div>
    )
  }

  // Accurate Pulse Stats across ALL lots of the event
  const totalEventLots = allEventLots.length || total
  const hammerTotal = allEventLots
    .filter((l: any) => {
      const hasBids = Boolean(l.winner_id) || (l.bids?.[0]?.count ?? 0) > 0
      return (l.status === 'sold' || l.status === 'live' || l.status === 'ended') && hasBids
    })
    .reduce((acc: number, curr: any) => acc + (Number(curr.current_price) || 0), 0)
  const totalBids = allEventLots.reduce(
    (acc: number, l: any) => acc + (l.bids?.[0]?.count ?? 0),
    0
  )
  const soldLots = allEventLots.filter((l: any) => l.status === 'sold').length
  const soldRate = totalEventLots > 0 ? Math.round((soldLots / totalEventLots) * 100) : 0

  // Settlement Hub status (computed across all event lots)
  const winnersCount = Array.from(
    new Set(
      allEventLots
        .filter((l: any) => l.status === 'sold' && l.winner_id)
        .map((l: any) => l.winner_id)
    )
  ).length
  const isInvoicingDone = invoiceCount >= winnersCount && winnersCount > 0
  const isCaptureDone =
    invoiceCount > 0 &&
    eventSales.every((s: any) => s.status === 'paid' || s.status === 'refunded')
  const activeHoldCount = registrations.filter(
    (r: any) => r.status === 'authorized' && !r.deposit_captured
  ).length
  const isReleaseDone = registrations.length > 0 && activeHoldCount === 0

  const currentStatusFilter = filters?.find((f: any) => f.field === "status")?.value || 'all'
  const showingFrom = total === 0 ? 0 : (activePage - 1) * pageSize + 1
  const showingTo = Math.min(activePage * pageSize, total)

  return (
    <div className="space-y-4 font-sans text-zinc-900 pb-12">
      {/* Compact Pickup Reminder Alert */}
      {pickupCount === 0 && event?.status !== 'closed' && (
        <button
          onClick={() => setIsPickupOpen(true)}
          className="w-full bg-rose-50 border border-rose-200 px-4 py-2.5 rounded-2xl flex items-center justify-between gap-3 group hover:bg-rose-100/80 transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-rose-500 text-white p-1.5 rounded-lg shrink-0">
              <Calendar size={15} />
            </div>
            <p className="text-xs font-bold text-rose-900 truncate">
              <span className="uppercase text-rose-600 mr-1.5">Logistics:</span>
              No pickup slots generated for this event yet.
            </p>
          </div>
          <span className="flex items-center gap-1 bg-rose-500 text-white px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider shrink-0 group-hover:bg-rose-600 transition-colors">
            Generate Slots <Zap size={12} className="fill-current" />
          </span>
        </button>
      )}

      {/* Compact Top Header + Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/admin/events"
            className="p-2 bg-white border border-zinc-200 rounded-xl hover:bg-zinc-50 transition-all text-zinc-500 hover:text-zinc-900 shrink-0"
            title="Back to Events"
          >
            <ArrowLeft size={17} />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl md:text-2xl font-black tracking-tight text-zinc-900 truncate">
                {event?.title || 'Auction Inventory'}
              </h1>
              {event?.status && (
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border",
                    event.status === 'live'
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : event.status === 'closed'
                        ? "bg-zinc-900 text-white border-zinc-900"
                        : event.status === 'draft'
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : event.status === 'coming_soon'
                            ? "bg-violet-50 text-violet-700 border-violet-200"
                            : "bg-blue-50 text-blue-700 border-blue-200"
                  )}
                >
                  {event.status.replace('_', ' ')}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-500 mt-0.5">
              {event?.ends_at && (
                <span className="inline-flex items-center gap-1">
                  <Calendar size={11} className="text-zinc-400" />
                  Closes {formatEventDate(event.ends_at)}
                </span>
              )}
              {event?.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={11} className="text-zinc-400" />
                  {event.location}
                </span>
              )}
              <span className="font-semibold text-zinc-600">{totalEventLots} lots</span>
              {pickupCount > 0 && (
                <span className="text-emerald-700 font-semibold">{pickupCount} pickup slots</span>
              )}
              {event?.slug && (
                <Link
                  href={`/events/${event.slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-primary hover:underline"
                  title="Open public SEO URL"
                >
                  /events/{event.slug}
                  <ExternalLink size={10} />
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {allEventLots.length > 1 && (
            <button
              onClick={openReorderModal}
              className="bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-200 px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all flex items-center gap-1.5"
              title="Smart Mix or manually reorder catalog sequence"
            >
              <ListOrdered size={15} className="text-primary" /> Sequence
            </button>
          )}
          <button
            onClick={() => {
              setUploadedImages([])
              setIsCreateOpen(true)
            }}
            className="bg-zinc-900 hover:bg-zinc-800 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all flex items-center gap-1.5"
          >
            <Plus size={15} strokeWidth={2.5} /> New Lot
          </button>

          <div className="relative">
            <button
              onClick={() => setIsActionsOpen(!isActionsOpen)}
              className={cn(
                "px-3.5 py-2 rounded-xl border transition-all flex items-center gap-1.5 text-xs font-bold",
                isActionsOpen
                  ? "bg-zinc-900 border-zinc-900 text-white"
                  : "bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50"
              )}
            >
              <Menu size={15} /> Tools
            </button>

            {isActionsOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsActionsOpen(false)} />
                <div className="absolute right-0 mt-2 w-60 bg-white border border-zinc-200 rounded-2xl shadow-xl z-50 overflow-hidden py-1.5">
                  <button
                    onClick={() => {
                      setIsPickupOpen(true)
                      setIsActionsOpen(false)
                    }}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 text-zinc-700 hover:bg-zinc-50 transition-all text-xs font-semibold"
                  >
                    <Calendar size={15} className="text-zinc-400" />
                    <span>Manage Pickups ({pickupCount})</span>
                  </button>
                  <Link
                    href={`/admin/events/${eventId}/import`}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 text-zinc-700 hover:bg-zinc-50 transition-all text-xs font-semibold"
                  >
                    <Save size={15} className="text-zinc-400" />
                    <span>ManyFastScan Sync</span>
                  </Link>
                  <div className="my-1 border-t border-zinc-100" />
                  <button
                    onClick={async () => {
                      setIsActionsOpen(false)
                      setFormLoading(true)
                      try {
                        const { error } = await supabase.rpc('check_and_open_and_close_events')
                        if (error) throw error
                        toast.success("Closing sequence executed")
                        tableQuery?.refetch?.()
                        ;(resultShow as any)?.query?.refetch?.()
                        ;(allLotsMetricsResult as any)?.query?.refetch?.()
                      } catch (err: any) {
                        toast.error("Execution failed: " + err.message)
                      } finally {
                        setFormLoading(false)
                      }
                    }}
                    disabled={formLoading}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 text-rose-600 hover:bg-rose-50 transition-all text-xs font-semibold"
                  >
                    <Zap size={15} />
                    <span>Force Close Event</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* COMPACT EVENT PULSE STRIP */}
      <div className="bg-zinc-900 rounded-2xl px-5 py-3.5 text-white shadow-md relative overflow-hidden border border-white/5">
        <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-0 md:divide-x divide-white/10">
          <div className="md:pr-5">
            <span className="text-[9px] font-black uppercase tracking-widest text-primary block">
              Hammer Total
            </span>
            <span className="text-xl font-black tabular-nums">
              ${hammerTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="md:px-5">
            <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400 block">
              Total Bids
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xl font-black tabular-nums">{totalBids}</span>
              <TrendingUp size={15} className="text-emerald-400" />
            </div>
          </div>
          <div className="md:px-5">
            <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400 block">
              Registered Bidders
            </span>
            <div className="flex items-center gap-2">
              <Users size={15} className="text-zinc-400" />
              <span className="text-xl font-black tabular-nums">{registrations.length}</span>
              {winnersCount > 0 && (
                <span className="text-[10px] text-zinc-400 font-semibold">
                  ({winnersCount} winners)
                </span>
              )}
            </div>
          </div>
          <div className="md:pl-5 flex flex-col justify-center gap-1.5">
            <div className="flex justify-between items-baseline">
              <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400">
                Sold Lots ({soldLots}/{totalEventLots})
              </span>
              <span className="text-xs font-black text-primary">{soldRate}%</span>
            </div>
            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-700"
                style={{ width: `${soldRate}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* COMPACT SETTLEMENT HUB (3 Horizontal Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* STEP 1: INVOICING */}
        <div
          className={cn(
            "px-4 py-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3",
            isInvoicingDone ? "bg-emerald-50/70 border-emerald-200" : "bg-white border-zinc-200"
          )}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "p-2 rounded-xl shrink-0",
                isInvoicingDone ? "bg-emerald-500 text-white" : "bg-zinc-100 text-zinc-500"
              )}
            >
              {isInvoicingDone ? <CheckCircle2 size={16} /> : <FileText size={16} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-900 truncate">
                1. Invoices
              </h3>
              <p className="text-[11px] text-zinc-500 truncate">
                {isInvoicingDone ? `${invoiceCount} generated` : "Consolidate winner lots"}
              </p>
            </div>
          </div>

          <button
            onClick={async () => {
              if (invoiceLoading || isInvoicingDone || event?.status !== 'closed') return
              setInvoiceLoading(true)
              try {
                const res = await generateEventInvoicesAction(eventId)
                if (res.success) {
                  toast.success(`${res.count} invoices generated!`)
                  await invalidate({ resource: "sales", invalidates: ["list", "detail"] })
                } else toast.error(res.error)
              } finally {
                setInvoiceLoading(false)
              }
            }}
            disabled={invoiceLoading || isInvoicingDone || event?.status !== 'closed'}
            className={cn(
              "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all shrink-0",
              isInvoicingDone
                ? "bg-emerald-500/15 text-emerald-700 cursor-default"
                : event?.status !== 'closed'
                  ? "bg-zinc-100 text-zinc-400 cursor-not-allowed"
                  : "bg-zinc-900 text-white hover:bg-primary active:scale-95"
            )}
          >
            {invoiceLoading ? (
              <Loader2 size={13} className="animate-spin" />
            ) : event?.status !== 'closed' ? (
              "Pending"
            ) : isInvoicingDone ? (
              "Done"
            ) : (
              "Generate"
            )}
          </button>
        </div>

        {/* STEP 2: PAYMENT CAPTURE */}
        <div
          className={cn(
            "px-4 py-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3",
            isCaptureDone
              ? "bg-blue-50/70 border-blue-200"
              : !isInvoicingDone
                ? "bg-zinc-50/70 border-zinc-200/60 opacity-70"
                : "bg-white border-zinc-200"
          )}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "p-2 rounded-xl shrink-0",
                isCaptureDone ? "bg-blue-500 text-white" : "bg-zinc-100 text-zinc-500"
              )}
            >
              {isCaptureDone ? <CheckCircle2 size={16} /> : <CreditCard size={16} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-[11px] font-black uppercase tracking-wider text-zinc-900 truncate">
                2. Payments
              </h3>
              <p className="text-[11px] text-zinc-500 truncate">
                {isCaptureDone ? "All funds cleared" : "Charge invoices & release holds"}
              </p>
            </div>
          </div>

          <button
            onClick={async () => {
              if (paymentLoading || isCaptureDone || event?.status !== 'closed') return
              if (!confirm("This will CHARGE winning invoices and automatically RELEASE deposit holds. Proceed?"))
                return
              setPaymentLoading(true)
              try {
                const res = await processEventPayments(eventId)
                if (res.success) {
                  toast.success(res.message)
                  await invalidate({ resource: "sales", invalidates: ["list", "detail"] })
                  await invalidate({
                    resource: "event_registrations",
                    invalidates: ["list", "detail"],
                  })
                } else toast.error(res.error)
              } finally {
                setPaymentLoading(false)
              }
            }}
            disabled={paymentLoading || !isInvoicingDone || isCaptureDone || event?.status !== 'closed'}
            className={cn(
              "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all shrink-0",
              isCaptureDone
                ? "bg-blue-500/15 text-blue-700 cursor-default"
                : event?.status !== 'closed' || !isInvoicingDone
                  ? "bg-zinc-100 text-zinc-400 cursor-not-allowed"
                  : "bg-zinc-900 text-white hover:bg-primary active:scale-95"
            )}
          >
            {paymentLoading ? (
              <Loader2 size={13} className="animate-spin" />
            ) : event?.status !== 'closed' ? (
              "Pending"
            ) : isCaptureDone ? (
              "Cleared"
            ) : (
              "Charge"
            )}
          </button>
        </div>

        {/* STEP 3: RELEASE DEPOSITS */}
        <div
          className={cn(
            "px-4 py-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3",
            isReleaseDone
              ? "bg-zinc-900 text-white border-zinc-900"
              : event?.status !== 'closed'
                ? "bg-zinc-50/70 border-zinc-200/60 opacity-70"
                : "bg-white border-zinc-200"
          )}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "p-2 rounded-xl shrink-0",
                isReleaseDone ? "bg-primary text-white" : "bg-zinc-100 text-zinc-500"
              )}
            >
              {isReleaseDone ? <ShieldCheck size={16} /> : <Unlock size={16} />}
            </div>
            <div className="min-w-0">
              <h3
                className={cn(
                  "text-[11px] font-black uppercase tracking-wider truncate",
                  isReleaseDone ? "text-white" : "text-zinc-900"
                )}
              >
                3. Release Holds
              </h3>
              <p
                className={cn(
                  "text-[11px] truncate",
                  isReleaseDone ? "text-white/60" : "text-zinc-500"
                )}
              >
                {isReleaseDone
                  ? "All holds released"
                  : activeHoldCount > 0
                    ? `${activeHoldCount} active hold${activeHoldCount === 1 ? "" : "s"}`
                    : "No holds to release"}
              </p>
            </div>
          </div>

          <button
            onClick={async () => {
              if (formLoading || isReleaseDone || activeHoldCount === 0 || event?.status !== 'closed') return
              if (!confirm(`Release ${activeHoldCount} remaining authorized hold(s) for this event?`)) return
              setFormLoading(true)
              try {
                const res = await releaseEventDeposits(eventId)
                if (res.success) {
                  toast.success(res.message)
                  await invalidate({
                    resource: "event_registrations",
                    invalidates: ["list", "detail"],
                  })
                } else toast.error(res.error)
              } finally {
                setFormLoading(false)
              }
            }}
            disabled={formLoading || isReleaseDone || activeHoldCount === 0 || event?.status !== 'closed'}
            className={cn(
              "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all shrink-0",
              isReleaseDone
                ? "bg-white/10 text-primary cursor-default"
                : event?.status !== 'closed' || activeHoldCount === 0
                  ? "bg-zinc-100 text-zinc-400 cursor-not-allowed"
                  : "bg-zinc-900 text-white hover:bg-rose-500 active:scale-95"
            )}
          >
            {formLoading ? (
              <Loader2 size={13} className="animate-spin" />
            ) : event?.status !== 'closed' ? (
              "Pending"
            ) : isReleaseDone ? (
              "Cleared"
            ) : (
              "Release"
            )}
          </button>
        </div>
      </div>

      {/* COMPACT SEARCH + STATUS FILTER + VIEW SWITCHER BAR */}
      <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center bg-white px-3 py-2.5 rounded-2xl border border-zinc-200 shadow-sm">
        <div className="relative flex-1 flex items-center bg-zinc-50 border border-zinc-200/70 rounded-xl px-3 h-9">
          <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0 mr-2" />
          <input
            type="text"
            placeholder="Search lots by title..."
            value={searchValue}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full text-xs border-none outline-none focus:ring-0 placeholder:text-zinc-400 bg-transparent text-zinc-900"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => handleSearch("")}
              className="text-zinc-400 hover:text-zinc-700 p-0.5"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {['all', 'live', 'sold', 'draft', 'ended'].map((s) => (
              <button
                key={s}
                onClick={() => handleStatusFilter(s)}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
                  currentStatusFilter === s
                    ? "bg-zinc-900 text-white shadow-sm"
                    : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                )}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-zinc-100 p-0.5 rounded-xl border border-zinc-200/70 shrink-0">
            <button
              type="button"
              onClick={() => handleViewModeChange('list')}
              className={cn(
                "px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all",
                viewMode === 'list' ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"
              )}
              title="Compact List View"
            >
              <List size={13} /> List
            </button>
            <button
              type="button"
              onClick={() => handleViewModeChange('grid')}
              className={cn(
                "px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all",
                viewMode === 'grid' ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"
              )}
              title="Card Grid View"
            >
              <LayoutGrid size={13} /> Cards
            </button>
          </div>
        </div>
      </div>

      {/* LOTS INVENTORY: LIST OR GRID */}
      {isLoadingLots ? (
        <div className="bg-white border border-zinc-200 rounded-2xl py-14 text-center flex flex-col items-center gap-2">
          <Loader2 className="h-7 w-7 text-primary animate-spin" />
          <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">
            Loading Inventory...
          </p>
        </div>
      ) : lots.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl py-12 text-center text-xs font-semibold text-zinc-400">
          No lots match this filter.
        </div>
      ) : viewMode === 'list' ? (
        <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden text-zinc-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[680px]">
              <thead>
                <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/70 text-[10px] uppercase tracking-widest">
                  <th className="px-3.5 py-2.5 w-20 text-center">Lot #</th>
                  <th className="px-3.5 py-2.5">Product</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-center">Bids</th>
                  <th className="px-3.5 py-2.5 text-right">Current Bid</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {lots.map((lot: any) => {
                  const bidCount = lot.bids?.[0]?.count ?? 0
                  const displayStatus = getLotDisplayStatus(lot)
                  return (
                    <tr key={lot.id} className="hover:bg-zinc-50/70 transition-colors group">
                      <td className="px-3.5 py-2 font-black text-zinc-700 text-xs text-center font-mono">
                        {lot.lot_number ?? '—'}
                      </td>
                      <td className="px-3.5 py-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => show("auctions", lot.id)}
                            className="h-10 w-10 rounded-lg bg-zinc-100 overflow-hidden border border-zinc-200/80 flex items-center justify-center shrink-0"
                          >
                            {lot.image_url ? (
                              <img src={lot.image_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <Package size={15} className="text-zinc-300" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => show("auctions", lot.id)}
                            className="font-bold text-zinc-900 hover:text-primary transition-colors text-xs text-left line-clamp-1"
                          >
                            {lot.title}
                          </button>
                        </div>
                      </td>
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        <span
                          className={cn(
                            "text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border",
                            displayStatus === 'live'
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : displayStatus === 'sold'
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : displayStatus === 'draft'
                                  ? "bg-amber-50 text-amber-700 border-amber-200"
                                  : "bg-zinc-100 text-zinc-500 border-zinc-200"
                          )}
                        >
                          {displayStatus}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 text-center whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold",
                            bidCount > 0
                              ? "bg-teal-50 text-teal-700"
                              : "text-zinc-400"
                          )}
                        >
                          <Gavel size={12} /> {bidCount}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 font-black text-zinc-900 text-right tabular-nums text-sm whitespace-nowrap">
                        ${Number(lot.current_price || 0).toLocaleString()}
                      </td>
                      <td className="px-3.5 py-2 text-right whitespace-nowrap">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => show("auctions", lot.id)}
                            className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors"
                            title="View Lot"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            onClick={() => handleEditClick(lot.id)}
                            className="p-1.5 text-zinc-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors"
                            title="Edit Lot"
                          >
                            <Edit size={15} />
                          </button>
                          <button
                            onClick={() => handleDeleteLot(lot)}
                            className="p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Remove Lot"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* COMPACT CARD GRID VIEW FOR LOTS */
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {lots.map((lot: any) => {
            const bidCount = lot.bids?.[0]?.count ?? 0
            const displayStatus = getLotDisplayStatus(lot)
            return (
              <div
                key={lot.id}
                className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-zinc-300 transition-all group flex flex-col"
              >
                <div
                  onClick={() => show("auctions", lot.id)}
                  className="relative h-28 bg-zinc-100 overflow-hidden border-b border-zinc-100 cursor-pointer flex items-center justify-center"
                >
                  {lot.image_url ? (
                    <img
                      src={lot.image_url}
                      alt=""
                      className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <Package size={22} className="text-zinc-300" />
                  )}
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-zinc-900/75 text-white text-[10px] font-mono font-bold backdrop-blur-sm">
                    #{lot.lot_number ?? '—'}
                  </span>
                  <span
                    className={cn(
                      "absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded text-[9px] font-black uppercase border backdrop-blur-sm",
                      displayStatus === 'live'
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : displayStatus === 'sold'
                          ? "bg-blue-50 text-blue-700 border-blue-200"
                          : displayStatus === 'draft'
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-zinc-100 text-zinc-600 border-zinc-200"
                    )}
                  >
                    {displayStatus}
                  </span>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => show("auctions", lot.id)}
                    className="text-xs font-bold text-zinc-900 hover:text-primary text-left line-clamp-2 leading-snug"
                  >
                    {lot.title}
                  </button>
                  <div className="flex items-center justify-between pt-1.5 border-t border-zinc-100">
                    <span className="font-black text-sm text-zinc-900 tabular-nums">
                      ${Number(lot.current_price || 0).toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-500">
                      <Gavel size={11} className={bidCount > 0 ? "text-primary" : "text-zinc-300"} />
                      {bidCount}
                    </span>
                  </div>
                </div>

                <div className="bg-zinc-50/80 px-2.5 py-1.5 border-t border-zinc-100 flex justify-end gap-1">
                  <button
                    onClick={() => show("auctions", lot.id)}
                    className="p-1 text-zinc-400 hover:text-zinc-900 rounded"
                    title="View"
                  >
                    <Eye size={13} />
                  </button>
                  <button
                    onClick={() => handleEditClick(lot.id)}
                    className="p-1 text-zinc-400 hover:text-teal-600 rounded"
                    title="Edit"
                  >
                    <Edit size={13} />
                  </button>
                  <button
                    onClick={() => handleDeleteLot(lot)}
                    className="p-1 text-zinc-400 hover:text-rose-600 rounded"
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Compact Pagination Footer */}
      {total > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 bg-white px-4 py-2.5 rounded-xl border border-zinc-200 text-xs">
          <div className="flex items-center gap-3 text-zinc-500">
            <span>
              Showing <strong className="text-zinc-900">{showingFrom}–{showingTo}</strong> of{" "}
              <strong className="text-zinc-900">{total}</strong> lots
            </span>
            {setPageSize && (
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setActivePage?.(1)
                }}
                aria-label="Lots per page"
                className="h-7 bg-zinc-50 border border-zinc-200 rounded-lg px-2 text-[11px] font-bold text-zinc-700 outline-none"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            )}
          </div>

          {pageCount > 1 && setActivePage && (
            <div className="flex items-center gap-1.5">
              <button
                disabled={activePage <= 1}
                onClick={() => setActivePage(activePage - 1)}
                className="px-2.5 py-1 border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
              >
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="font-bold text-zinc-600 px-1.5">
                {activePage} / {pageCount}
              </span>
              <button
                disabled={activePage >= pageCount}
                onClick={() => setActivePage(activePage + 1)}
                className="px-2.5 py-1 border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
              >
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* CREATE MODAL */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Catalog New Item">
        <form onSubmit={(e) => handleUpsert(e)} className="p-8 space-y-6 not-italic">
          <ImageUpload onUpload={setUploadedImages} defaultValues={[]} />
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-4">
              <div className="col-span-1">
                <label className={labelClasses}>Lot #</label>
                <input name="lot_number" type="number" step="any" className={inputClasses} placeholder="101" />
              </div>
              <div className="col-span-3">
                <label className={labelClasses}>Product Title</label>
                <input name="title" required className={inputClasses} />
              </div>
            </div>
            <div>
              <label className={labelClasses}>Category</label>
              <select name="category_id" className={inputClasses}>
                <option value="">Select a category...</option>
                {categoriesList.map((cat: any) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClasses}>Description</label>
              <textarea name="description" rows={3} className={cn(inputClasses, "h-auto py-3 resize-none")} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClasses}>Opening Bid ($)</label>
                <input
                  name="start_price"
                  type="number"
                  step="0.01"
                  defaultValue={defaultStartingBid}
                  key={`start-${defaultStartingBid}`}
                  required
                  className={inputClasses}
                />
              </div>
              <div>
                <label className={labelClasses}>Min. Increment ($)</label>
                <input
                  name="min_increment"
                  type="number"
                  step="0.01"
                  defaultValue={defaultMinIncrement}
                  key={`inc-${defaultMinIncrement}`}
                  className={inputClasses}
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end pt-4">
            <button
              disabled={formLoading}
              className="bg-zinc-900 text-white px-8 py-3 rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg"
            >
              {formLoading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <>
                  <Save size={18} /> Add to Catalog
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT MODAL */}
      <Modal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} title="Edit Lot Details">
        {fetchingLot || !editLotData ? (
          <div className="p-20 flex justify-center items-center">
            <Loader2 className="h-8 w-8 animate-spin text-zinc-300" />
          </div>
        ) : (
          <form onSubmit={(e) => handleUpsert(e, selectedLotId!)} className="p-8 space-y-6 not-italic" key={selectedLotId}>
            <ImageUpload onUpload={setUploadedImages} defaultValues={uploadedImages} />
            <div className="space-y-4">
              <div className="grid grid-cols-4 gap-4">
                <div className="col-span-1">
                  <label className={labelClasses}>Lot #</label>
                  <input
                    name="lot_number"
                    type="number"
                    step="any"
                    defaultValue={editLotData.lot_number}
                    className={inputClasses}
                  />
                </div>
                <div className="col-span-3">
                  <label className={labelClasses}>Product Title</label>
                  <input name="title" defaultValue={editLotData.title} required className={inputClasses} />
                </div>
              </div>
              <div>
                <label className={labelClasses}>Category</label>
                <select
                  name="category_id"
                  defaultValue={editLotData.category_id}
                  key={editLotData.category_id}
                  className={inputClasses}
                >
                  <option value="">Select a category...</option>
                  {categoriesList.map((cat: any) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClasses}>Description</label>
                <textarea
                  name="description"
                  defaultValue={editLotData.description}
                  rows={3}
                  className={cn(inputClasses, "h-auto py-3 resize-none")}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClasses}>Current Valuation ($)</label>
                  <input
                    name="current_price"
                    type="number"
                    step="any"
                    defaultValue={editLotData.current_price}
                    required
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Start Price ($)</label>
                  <input
                    name="start_price"
                    type="number"
                    step="any"
                    defaultValue={editLotData.start_price}
                    className={inputClasses}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClasses}>Closing Date</label>
                  <input
                    name="ends_at"
                    type="datetime-local"
                    defaultValue={formatDateForInput(editLotData.ends_at)}
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Min. Increment ($)</label>
                  <input
                    name="min_increment"
                    type="number"
                    step="any"
                    defaultValue={editLotData.min_increment}
                    className={inputClasses}
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end pt-4 font-sans text-zinc-900">
              <button
                disabled={formLoading}
                className="bg-zinc-900 text-white px-8 py-3 rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg"
              >
                {formLoading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <>
                    <Save size={18} /> Update Item
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* PICKUP MANAGEMENT MODAL */}
      <Modal isOpen={isPickupOpen} onClose={() => setIsPickupOpen(false)} title="Manage Pickup Windows">
        <div className="p-8 space-y-6 font-sans not-italic">
          <div className="bg-zinc-50 p-5 rounded-2xl border border-zinc-100 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-1">
                Current Configuration
              </p>
              <p className="text-sm font-bold text-zinc-900">{pickupCount} Time Slots Generated</p>
            </div>
            {pickupCount > 0 && (
              <button
                onClick={async () => {
                  if (confirm("Delete all existing pickup slots for this event?")) {
                    const res = await deleteEventPickupSlots(eventId)
                    if (res.success) {
                      toast.success("Slots cleared")
                      ;(pickupSlotsResult as any)?.query?.refetch?.()
                    } else toast.error(res.error)
                  }
                }}
                className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
              >
                <Trash2 size={18} />
              </button>
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setFormLoading(true)
              const fd = new FormData(e.currentTarget)
              const res = await generateEventPickupSlots({
                eventId,
                date: fd.get('date') as string,
                startTime: fd.get('startTime') as string,
                endTime: fd.get('endTime') as string,
                intervalMinutes: Number(fd.get('interval')),
                maxCapacity: Number(fd.get('capacity')),
              })
              if (res.success) {
                toast.success(`${res.count} slots generated!`)
                ;(pickupSlotsResult as any)?.query?.refetch?.()
                setIsPickupOpen(false)
              } else {
                toast.error(res.error)
              }
              setFormLoading(false)
            }}
            className="space-y-5"
          >
            <div className="space-y-4">
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-zinc-900 border-l-4 border-primary pl-3">
                Generate Automated Slots
              </h3>

              <div>
                <label className={labelClasses}>Pickup Date</label>
                <input name="date" type="date" required className={inputClasses} />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClasses}>Start Time</label>
                  <input name="startTime" type="time" defaultValue="09:00" required className={inputClasses} />
                </div>
                <div>
                  <label className={labelClasses}>End Time</label>
                  <input name="endTime" type="time" defaultValue="17:00" required className={inputClasses} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClasses}>Interval (mins)</label>
                  <select name="interval" className={inputClasses}>
                    <option value="15">15 Minutes</option>
                    <option value="30">30 Minutes</option>
                    <option value="60">1 Hour</option>
                  </select>
                </div>
                <div>
                  <label className={labelClasses}>Capacity / Slot</label>
                  <input name="capacity" type="number" defaultValue={2} className={inputClasses} />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                disabled={formLoading}
                className="bg-zinc-900 text-white px-7 py-3 rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg active:scale-95 transition-all"
              >
                {formLoading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <>
                    <Save size={16} /> Generate Sequence
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* LOT SEQUENCE / SMART MIX MODAL */}
      <Modal
        isOpen={isReorderOpen}
        onClose={() => !savingOrder && setIsReorderOpen(false)}
        title="Catalog Sequence & Smart Mix"
        maxWidth="max-w-3xl"
      >
        <div className="p-6 space-y-4 font-sans not-italic text-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-50 border border-zinc-200/80 rounded-2xl p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReorderList((prev) => smartMixLots(prev))}
                className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-primary text-white text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all"
              >
                <Sparkles size={12} className="text-primary" /> Smart Mix (Retail + Variety)
              </button>
              <button
                type="button"
                onClick={() =>
                  setReorderList((prev) =>
                    annotatePriceTiers(
                      [...prev].sort((a, b) => (a.lot_number ?? 999999) - (b.lot_number ?? 999999))
                    )
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1"
              >
                <ArrowUpDown size={11} /> Lot #
              </button>
              <button
                type="button"
                onClick={() =>
                  setReorderList((prev) =>
                    annotatePriceTiers([...prev].sort((a, b) => b.retail_price - a.retail_price))
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 text-[10px] font-bold uppercase tracking-wider"
              >
                High → Low
              </button>
              <button
                type="button"
                onClick={() =>
                  setReorderList((prev) => {
                    const copy = [...prev]
                    for (let i = copy.length - 1; i > 0; i--) {
                      const j = Math.floor(Math.random() * (i + 1))
                      ;[copy[i], copy[j]] = [copy[j], copy[i]]
                    }
                    return annotatePriceTiers(copy)
                  })
                }
                className="px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 hover:bg-zinc-100 text-zinc-700 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1"
              >
                <Shuffle size={11} /> Shuffle
              </button>
            </div>

            <span
              className={cn(
                "px-2 py-1 rounded-lg text-[10px] font-bold border",
                countAdjacentSimilarities(reorderList) === 0
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              )}
            >
              {countAdjacentSimilarities(reorderList)} similar neighbors
            </span>
          </div>

          <div className="border border-zinc-200 rounded-2xl overflow-hidden max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-100 text-[10px] uppercase tracking-widest text-zinc-400">
                <tr>
                  <th className="px-3 py-2 w-14 text-center">Seq</th>
                  <th className="px-3 py-2 w-16 text-center">Lot #</th>
                  <th className="px-3 py-2 w-20">Tier</th>
                  <th className="px-3 py-2">Title</th>
                  <th className="px-3 py-2 text-right">Retail</th>
                  <th className="px-3 py-2 text-right w-20">Move</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {reorderList.map((lot, idx) => (
                  <tr
                    key={lot.id}
                    draggable
                    onDragStart={() => setReorderDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (reorderDragIdx !== null) moveReorderItem(reorderDragIdx, idx)
                      setReorderDragIdx(null)
                    }}
                    onDragEnd={() => setReorderDragIdx(null)}
                    className={cn(
                      "hover:bg-zinc-50/80 transition-colors cursor-grab active:cursor-grabbing",
                      reorderDragIdx === idx && "opacity-40 bg-teal-50"
                    )}
                  >
                    <td className="px-3 py-1.5 text-center font-mono font-bold text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <GripVertical size={12} className="text-zinc-300" />
                        {idx + 1}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-center font-mono font-bold text-zinc-700">
                      #{lot.lot_number ?? '—'}
                    </td>
                    <td className="px-3 py-1.5">
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded text-[9px] font-black uppercase border",
                          lot.tier === 'high'
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : lot.tier === 'middle'
                              ? "bg-blue-50 text-blue-700 border-blue-200"
                              : "bg-zinc-100 text-zinc-600 border-zinc-200"
                        )}
                      >
                        {lot.tier}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 font-semibold text-zinc-900 max-w-[260px] truncate">
                      {lot.title}
                    </td>
                    <td className="px-3 py-1.5 text-right font-bold tabular-nums text-zinc-600">
                      {lot.retail_price > 0
                        ? `$${lot.retail_price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                        : '—'}
                    </td>
                    <td className="px-3 py-1.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveReorderItem(idx, idx - 1)}
                          className="p-1 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded disabled:opacity-25"
                        >
                          <ChevronUp size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === reorderList.length - 1}
                          onClick={() => moveReorderItem(idx, idx + 1)}
                          className="p-1 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded disabled:opacity-25"
                        >
                          <ChevronDown size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-600 cursor-pointer">
              <input
                type="checkbox"
                checked={recalcClosing}
                onChange={(e) => setRecalcClosing(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-primary focus:ring-primary/20"
              />
              Also recalculate staggered closing times (2 lots / 2 min)
            </label>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                disabled={savingOrder}
                onClick={() => setIsReorderOpen(false)}
                className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-600 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingOrder}
                onClick={handleSaveOrder}
                className="px-5 py-2 rounded-xl bg-zinc-900 hover:bg-primary text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-all"
              >
                {savingOrder ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save Sequence
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}

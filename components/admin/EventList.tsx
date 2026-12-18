'use client'

import { useTable, useNavigation, useForm, useList, useInvalidate } from "@refinedev/core"
import {
  Edit,
  Trash2,
  Plus,
  Loader2,
  Calendar,
  DollarSign,
  Eye,
  Save,
  Gavel,
  Copy,
  AlertCircle,
  AlertTriangle,
  ShieldAlert,
  FileText,
  LayoutGrid,
  List,
  MapPin,
  Package,
  ArrowLeft,
  ArrowRight,
} from "lucide-react"
import { cn, formatEventDate, formatDateForInput, parseNYTimeToUTC } from "@/lib/utils"
import { useEffect, useState } from "react"
import { Modal } from "./Modal"
import { ImageUpload } from "./ImageUpload"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { duplicateEvent, getEventDeletionImpact, deleteEventAction } from "@/app/actions/events"

type EventViewMode = 'grid' | 'list'

function getDisplayStatus(event: any) {
  if (event.status === 'draft') return 'draft'
  if (event.status === 'coming_soon') return 'coming_soon'
  const now = new Date()
  const isEnded =
    event.status === 'closed' ||
    (event.status !== 'live' && new Date(event.ends_at) <= now)
  const isUpcoming =
    event.status === 'scheduled' ||
    (event.status === 'live' && event.start_at && new Date(event.start_at) > now)

  if (isEnded) return 'closed'
  if (isUpcoming) return 'upcoming'
  return 'live'
}

function formatStatusLabel(displayStatus: string) {
  return displayStatus === 'coming_soon' ? 'coming soon' : displayStatus
}

function getStatusBadgeClasses(displayStatus: string) {
  if (displayStatus === 'live') return "bg-emerald-50 text-emerald-700 border-emerald-200"
  if (displayStatus === 'closed') return "bg-zinc-900 text-white border-zinc-900"
  if (displayStatus === 'draft') return "bg-amber-50 text-amber-700 border-amber-200"
  if (displayStatus === 'coming_soon') return "bg-violet-50 text-violet-700 border-violet-200"
  return "bg-blue-50 text-blue-700 border-blue-200"
}

export const EventList = () => {
  const [activeTab, setActiveTab] = useState<'all' | 'live' | 'coming_soon' | 'upcoming' | 'closed'>('all')
  const [viewMode, setViewMode] = useState<EventViewMode>('grid')
  const [isDuplicating, setIsDuplicating] = useState<string | null>(null)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('admin_events_view_mode')
      if (saved === 'grid' || saved === 'list') setViewMode(saved)
    } catch {}
  }, [])

  const handleViewModeChange = (mode: EventViewMode) => {
    setViewMode(mode)
    try {
      window.localStorage.setItem('admin_events_view_mode', mode)
    } catch {}
  }

  const { show, edit } = useNavigation()

  const handleDuplicate = async (id: string) => {
    setIsDuplicating(id)
    const res = await duplicateEvent(id)
    if (res.success) {
      toast.success("Event and all lots duplicated as drafts!")
      edit("auction_events", res.id!)
    } else {
      toast.error(res.error || "Failed to duplicate")
    }
    setIsDuplicating(null)
  }

  const result = useTable({
    resource: "auction_events",
    pagination: { pageSize: 24 },
    sorters: {
        initial: [{ field: "start_at", order: "desc" }]
    },
    meta: {
        select: "*, auctions(count)"
    }
  })

  const { setFilters, current, setCurrent, currentPage, setCurrentPage, pageCount } = result as any;
  const activePage = currentPage || current || 1;
  const goToPage = setCurrentPage || setCurrent;

  const handleTabChange = (tab: 'all' | 'live' | 'coming_soon' | 'upcoming' | 'closed') => {
    setActiveTab(tab)
    
    if (tab === 'all') {
        setFilters([], "replace")
    } else if (tab === 'live') {
        setFilters([
            { field: "status", operator: "eq", value: "live" }
        ], "replace")
    } else if (tab === 'coming_soon') {
        setFilters([
            { field: "status", operator: "eq", value: "coming_soon" }
        ], "replace")
    } else if (tab === 'upcoming') {
        setFilters([
            { field: "status", operator: "eq", value: "scheduled" }
        ], "replace")
    } else if (tab === 'closed') {
        setFilters([
            { field: "status", operator: "eq", value: "closed" }
        ], "replace")
    }
  }

  // Fetch global settings for dynamic default deposit
  const settingsResult = useList({ resource: "site_settings" })
  const settings = (settingsResult as any).query?.data?.data?.[0] || {}
  const globalDefaultDeposit = settings.default_deposit != null ? Number(settings.default_deposit) : 500

  const tableQuery = (result as any).tableQuery;
  const events = tableQuery?.data?.data || []
  const totalEvents = tableQuery?.data?.total ?? events.length
  const isLoading = tableQuery?.isLoading

  const invalidate = useInvalidate()

  // --- ÉTATS DES MODALES ---
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [uploadedImages, setUploadedImages] = useState<string[]>([])

  // --- ÉTATS SUPPRESSION HYBRIDE ---
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string; status: string } | null>(null)
  const [deleteImpact, setDeleteImpact] = useState<{
    lotCount: number
    salesCount: number
    paidSalesCount: number
    totalRevenue: number
  } | null>(null)
  const [isLoadingImpact, setIsLoadingImpact] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [showForceConfirm, setShowForceConfirm] = useState(false)
  const [forceConfirmInput, setForceConfirmInput] = useState("")

  // --- FORMULAIRES ---
  const createForm = useForm({ 
    resource: "auction_events", 
    action: "create", 
    onMutationSuccess: () => { setIsCreateOpen(false); setUploadedImages([]); } 
  })

  const editForm = useForm({
    resource: "auction_events",
    action: "edit",
    id: selectedId || undefined,
    onMutationSuccess: () => { setIsEditOpen(false); setUploadedImages([]); }
  })

  const editData = (editForm as any).queryResult?.data?.data || (editForm as any).query?.data?.data;

  const handleEditClick = (event: any) => {
    setSelectedId(event.id)
    setUploadedImages(event.image_url ? [event.image_url] : [])
    setIsEditOpen(true)
  }

  const closeDeleteModal = () => {
    if (isDeleting) return
    setIsDeleteOpen(false)
    setDeleteTarget(null)
    setDeleteImpact(null)
    setShowForceConfirm(false)
    setForceConfirmInput("")
  }

  const handleDeleteClick = async (event: any) => {
    setSelectedId(event.id)
    setDeleteTarget({ id: event.id, title: event.title, status: event.status })
    setDeleteImpact(null)
    setShowForceConfirm(false)
    setForceConfirmInput("")
    setIsDeleteOpen(true)
    setIsLoadingImpact(true)

    const res = await getEventDeletionImpact(event.id)
    if (res.success && res.data) {
      setDeleteImpact({
        lotCount: res.data.lotCount,
        salesCount: res.data.salesCount,
        paidSalesCount: res.data.paidSalesCount,
        totalRevenue: res.data.totalRevenue,
      })
    } else {
      toast.error(res.error || "Failed to check event dependencies")
      setIsDeleteOpen(false)
    }
    setIsLoadingImpact(false)
  }

  const handleConfirmDelete = async (force: boolean) => {
    if (!deleteTarget) return
    if (force && forceConfirmInput.trim().toUpperCase() !== "DELETE") {
      toast.error('Please type "DELETE" to confirm permanent removal.')
      return
    }

    setIsDeleting(true)
    try {
      const res = await deleteEventAction(deleteTarget.id, force)

      if (res.blocked) {
        setDeleteImpact((prev) => ({
          lotCount: prev?.lotCount ?? 0,
          salesCount: res.salesCount ?? prev?.salesCount ?? 1,
          paidSalesCount: res.paidSalesCount ?? prev?.paidSalesCount ?? 0,
          totalRevenue: res.totalRevenue ?? prev?.totalRevenue ?? 0,
        }))
        toast.warning(res.error || "This event has invoices. Use Force Delete to remove it.")
        return
      }

      if (!res.success) {
        toast.error(res.error || "Failed to delete event")
        return
      }

      const imgNote = (res.deletedImages ?? 0) > 0 ? ` (${res.deletedImages} image(s) removed from storage)` : ""
      toast.success(
        force && (res.deletedSales ?? 0) > 0
          ? `Event and ${res.deletedSales} associated invoice(s) permanently deleted${imgNote}.`
          : `Event deleted successfully${imgNote}.`
      )

      setIsDeleteOpen(false)
      setDeleteTarget(null)
      setDeleteImpact(null)
      setShowForceConfirm(false)
      setForceConfirmInput("")

      tableQuery?.refetch?.()
      invalidate({ resource: "auction_events", invalidates: ["list", "many"] })
      if (force) {
        invalidate({ resource: "sales", invalidates: ["list", "many"] })
        invalidate({ resource: "auctions", invalidates: ["list", "many"] })
      }
    } catch (err: any) {
      toast.error(err?.message || "Unexpected error while deleting event")
    } finally {
      setIsDeleting(false)
    }
  }

  const handleCreateSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const d = Object.fromEntries(new FormData(e.currentTarget))
    createForm.onFinish({
        ...d,
        start_at: d.start_at ? parseNYTimeToUTC(d.start_at as string) : undefined,
        ends_at: d.ends_at ? parseNYTimeToUTC(d.ends_at as string) : undefined,
        image_url: uploadedImages.length > 0 ? uploadedImages[0] : null
    })
  }

  const handleEditSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const d = Object.fromEntries(new FormData(e.currentTarget))
    editForm.onFinish({
        ...d,
        start_at: d.start_at ? parseNYTimeToUTC(d.start_at as string) : undefined,
        ends_at: d.ends_at ? parseNYTimeToUTC(d.ends_at as string) : undefined,
        image_url: uploadedImages.length > 0 ? uploadedImages[0] : null
    })
  }

  const inputClasses = "w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl px-4 text-sm outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all font-medium text-zinc-900 font-sans"
  const labelClasses = "text-[11px] font-black uppercase tracking-widest text-zinc-400 ml-1 mb-1 block font-sans"

  if (isLoading) return <div className="p-16 text-center"><Loader2 className="h-9 w-9 text-primary animate-spin mx-auto" /></div>

  return (
    <div className="space-y-4 text-zinc-900 font-sans">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
            <h1 className="text-2xl font-black uppercase tracking-tight">Events</h1>
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              {totalEvents} {totalEvents === 1 ? 'event' : 'events'}
            </span>
        </div>
        <div className="flex items-center gap-2">
            <button 
                onClick={async () => {
                    const confirmClose = confirm("Execute closing sequence for all expired lots across all events?");
                    if (!confirmClose) return;
                    try {
                        const { error } = await createClient().rpc('check_and_open_and_close_events');
                        if (error) throw error;
                        toast.success("Global closing sequence executed");
                        tableQuery.refetch();
                    } catch (err: any) {
                        toast.error("Execution failed: " + err.message);
                    }
                }}
                className="bg-rose-50 text-rose-600 border border-rose-200/70 px-3.5 py-2 rounded-xl text-xs font-bold active:scale-95 transition-all flex items-center gap-1.5 hover:bg-rose-100"
            >
                <Gavel size={14} /> Force Close Expired
            </button>
            <button onClick={() => { setUploadedImages([]); setIsCreateOpen(true); }} className="bg-zinc-900 hover:bg-zinc-800 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95 flex items-center gap-1.5">
                <Plus size={15} /> Launch Event
            </button>
        </div>
      </div>

      {/* Combined Tabs + View Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 pb-3">
        <nav className="flex items-center gap-1.5 overflow-x-auto">
          {[
              { id: 'all', label: 'All' },
              { id: 'live', label: 'Live' },
              { id: 'coming_soon', label: 'Coming Soon' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'closed', label: 'Closed' }
          ].map((tab) => (
              <button
                  key={tab.id}
                  onClick={() => handleTabChange(tab.id as any)}
                  className={cn(
                      "px-3.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap",
                      activeTab === tab.id 
                          ? "bg-zinc-900 text-white shadow-sm" 
                          : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                  )}
              >
                  {tab.label}
              </button>
          ))}
        </nav>

        <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-xl border border-zinc-200/70">
          <button
            type="button"
            onClick={() => handleViewModeChange('grid')}
            className={cn(
              "px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all",
              viewMode === 'grid'
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500 hover:text-zinc-800"
            )}
            title="Card Grid View"
          >
            <LayoutGrid size={14} /> Cards
          </button>
          <button
            type="button"
            onClick={() => handleViewModeChange('list')}
            className={cn(
              "px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all",
              viewMode === 'list'
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-500 hover:text-zinc-800"
            )}
            title="Compact List View"
          >
            <List size={14} /> List
          </button>
        </div>
      </div>

      {/* Empty State */}
      {events.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl py-12 text-center text-xs font-semibold text-zinc-400">
          No events found for this filter.
        </div>
      ) : viewMode === 'grid' ? (
        /* COMPACT CARD GRID VIEW */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {events.map((event: any) => {
            const displayStatus = getDisplayStatus(event)
            const lotCount = event.auctions?.[0]?.count ?? 0

            return (
              <div key={event.id} className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-zinc-300 transition-all group flex flex-col text-zinc-900">
                <div
                  onClick={() => show("auction_events", event.id)}
                  className="relative h-28 w-full bg-zinc-100 overflow-hidden border-b border-zinc-100 cursor-pointer"
                >
                  {event.image_url ? (
                    <img src={event.image_url} alt="" className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-zinc-300 uppercase font-black text-[10px]">No Cover</div>
                  )}
                  <span className={cn(
                    "absolute top-2 left-2 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border backdrop-blur-sm",
                    getStatusBadgeClasses(displayStatus)
                  )}>
                    {formatStatusLabel(displayStatus)}
                  </span>
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-bold bg-zinc-900/75 text-white backdrop-blur-sm flex items-center gap-1">
                    <Package size={11} /> {lotCount}
                  </span>
                </div>

                <div className="p-3.5 flex-1 flex flex-col gap-2">
                  <div>
                    <button
                      type="button"
                      onClick={() => show("auction_events", event.id)}
                      className="text-sm font-bold text-zinc-900 group-hover:text-primary transition-colors line-clamp-1 text-left w-full"
                    >
                      {event.title}
                    </button>
                    {event.description && (
                      <p className="text-[11px] text-zinc-500 line-clamp-1 mt-0.5">{event.description}</p>
                    )}
                  </div>

                  <div className="space-y-1 border-t border-zinc-100 pt-2 mt-auto text-[11px] text-zinc-500">
                    <div className="flex items-center gap-1.5 truncate">
                      <Calendar size={12} className="text-zinc-400 shrink-0" />
                      <span className="truncate">{formatEventDate(event.ends_at)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1">
                        <DollarSign size={12} className="text-zinc-400 shrink-0" />
                        <strong className="text-zinc-800">${Number(event.deposit_amount || 0).toLocaleString()}</strong>
                      </span>
                      {event.location && (
                        <span className="inline-flex items-center gap-1 truncate text-zinc-400 max-w-[130px]">
                          <MapPin size={11} className="shrink-0" />
                          <span className="truncate">{event.location}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="bg-zinc-50/80 px-3 py-1.5 border-t border-zinc-100 flex justify-between items-center">
                  <div className="flex items-center gap-0.5">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDuplicate(event.id); }}
                      disabled={isDuplicating === event.id}
                      className="p-1.5 hover:bg-primary/10 rounded-lg transition-colors text-zinc-400 hover:text-primary"
                      title="Duplicate Event & Lots"
                    >
                      {isDuplicating === event.id ? <Loader2 size={14} className="animate-spin" /> : <Copy size={14} />}
                    </button>
                    <button onClick={() => handleEditClick(event)} className="p-1.5 hover:bg-zinc-200/70 rounded-lg transition-colors text-zinc-400 hover:text-zinc-900" title="Edit Event"><Edit size={14} /></button>
                    <button onClick={() => handleDeleteClick(event)} className="p-1.5 hover:bg-rose-50 rounded-lg transition-colors text-zinc-400 hover:text-rose-600" title="Delete Event"><Trash2 size={14} /></button>
                  </div>
                  <button onClick={() => show("auction_events", event.id)} className="text-[10px] font-black uppercase tracking-wider text-zinc-700 hover:text-primary transition-colors">
                    Lots →
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        /* COMPACT LIST / TABLE VIEW */
        <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[760px]">
              <thead>
                <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/70 text-[10px] uppercase tracking-widest">
                  <th className="px-3.5 py-2.5">Event</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Lots</th>
                  <th className="px-3.5 py-2.5">Closes</th>
                  <th className="px-3.5 py-2.5 text-right">Hold</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {events.map((event: any) => {
                  const displayStatus = getDisplayStatus(event)
                  const lotCount = event.auctions?.[0]?.count ?? 0

                  return (
                    <tr key={event.id} className="hover:bg-zinc-50/70 transition-colors group">
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => show("auction_events", event.id)}
                            className="h-9 w-14 rounded-lg bg-zinc-100 overflow-hidden border border-zinc-200/70 shrink-0"
                          >
                            {event.image_url ? (
                              <img src={event.image_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[9px] font-bold text-zinc-300">IMG</div>
                            )}
                          </button>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => show("auction_events", event.id)}
                              className="font-bold text-zinc-900 hover:text-primary transition-colors text-xs text-left truncate block max-w-[260px]"
                            >
                              {event.title}
                            </button>
                            <div className="flex items-center gap-2 text-[11px] text-zinc-400 mt-0.5">
                              {event.location && (
                                <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                                  <MapPin size={11} className="shrink-0" />
                                  {event.location}
                                </span>
                              )}
                              {event.description && !event.location && (
                                <span className="truncate max-w-[240px]">{event.description}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className={cn(
                          "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border",
                          getStatusBadgeClasses(displayStatus)
                        )}>
                          {formatStatusLabel(displayStatus)}
                        </span>
                      </td>

                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => show("auction_events", event.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 hover:bg-zinc-200/70 text-zinc-700 font-bold text-[11px] transition-colors"
                        >
                          <Package size={12} className="text-zinc-400" /> {lotCount}
                        </button>
                      </td>

                      <td className="px-3.5 py-2.5 whitespace-nowrap text-zinc-600 font-medium">
                        <div className="flex items-center gap-1.5">
                          <Calendar size={12} className="text-zinc-400 shrink-0" />
                          <span>{formatEventDate(event.ends_at)}</span>
                        </div>
                      </td>

                      <td className="px-3.5 py-2.5 whitespace-nowrap text-right font-bold text-zinc-900 tabular-nums">
                        ${Number(event.deposit_amount || 0).toLocaleString()}
                      </td>

                      <td className="px-3.5 py-2.5 whitespace-nowrap text-right">
                        <div className="flex justify-end items-center gap-1">
                          <button
                            onClick={() => show("auction_events", event.id)}
                            className="p-1.5 hover:bg-zinc-100 rounded-lg transition-colors text-zinc-400 hover:text-zinc-900"
                            title="View Lots"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDuplicate(event.id); }}
                            disabled={isDuplicating === event.id}
                            className="p-1.5 hover:bg-primary/10 rounded-lg transition-colors text-zinc-400 hover:text-primary"
                            title="Duplicate Event & Lots"
                          >
                            {isDuplicating === event.id ? <Loader2 size={15} className="animate-spin" /> : <Copy size={15} />}
                          </button>
                          <button
                            onClick={() => handleEditClick(event)}
                            className="p-1.5 hover:bg-zinc-100 rounded-lg transition-colors text-zinc-400 hover:text-zinc-900"
                            title="Edit Event"
                          >
                            <Edit size={15} />
                          </button>
                          <button
                            onClick={() => handleDeleteClick(event)}
                            className="p-1.5 hover:bg-rose-50 rounded-lg transition-colors text-zinc-400 hover:text-rose-600"
                            title="Delete Event"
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
      )}

      {/* Compact Pagination */}
      {pageCount > 1 && (
        <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-xl border border-zinc-200 text-xs">
          <span className="text-zinc-500 font-semibold">
            Page <strong className="text-zinc-900">{activePage}</strong> / {pageCount}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={activePage <= 1}
              onClick={() => goToPage(activePage - 1)}
              className="px-2.5 py-1 border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
            >
              <ArrowLeft size={13} /> Prev
            </button>
            <button
              disabled={activePage >= pageCount}
              onClick={() => goToPage(activePage + 1)}
              className="px-2.5 py-1 border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1"
            >
              Next <ArrowRight size={13} />
            </button>
          </div>
        </div>
      )}

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Launch New Auction Event">
        <form onSubmit={handleCreateSubmit} className="p-8 space-y-6 font-sans">
            <ImageUpload onUpload={setUploadedImages} defaultValues={[]} />
            <div className="space-y-4">
                <div><label className={labelClasses}>Event Title</label><input name="title" required className={inputClasses} /></div>
                <div><label className={labelClasses}>Description</label><textarea name="description" rows={2} className={cn(inputClasses, "h-auto py-3 resize-none")} /></div>
                
                <div className="grid grid-cols-2 gap-4">
                    <div><label className={labelClasses}>Location</label><input name="location" placeholder="e.g. Alexandria, VA" className={inputClasses} /></div>
                    <div>
                        <label className={labelClasses}>Initial Status</label>
                        <select name="status" defaultValue="draft" className={inputClasses}>
                            <option value="draft">Draft (Hidden)</option>
                            <option value="coming_soon">Coming Soon (Manual Open)</option>
                            <option value="scheduled">Scheduled (Auto Open)</option>
                            <option value="live">Live</option>
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div><label className={labelClasses}>Start Date (Virginia Time)</label><input name="start_at" type="datetime-local" className={inputClasses} /></div>
                    <div><label className={labelClasses}>Closing Date (Virginia Time)</label><input name="ends_at" type="datetime-local" required className={inputClasses} /></div>
                </div>

                <div><label className={labelClasses}>Deposit ($)</label><input name="deposit_amount" type="number" defaultValue={globalDefaultDeposit} key={globalDefaultDeposit} className={inputClasses} /></div>
            </div>
            <div className="flex justify-end pt-4"><button disabled={createForm.formLoading} className="bg-zinc-900 text-white px-8 py-3 rounded-xl text-sm font-bold flex items-center gap-2">{createForm.formLoading ? <Loader2 size={18} className="animate-spin" /> : <><Save size={18} /> Launch Sale</>}</button></div>
        </form>
      </Modal>

      <Modal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} title="Update Event Details">
        {(() => {
            const isClosed = editData?.status === 'closed';
            
            return (
                <form 
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (isClosed) {
                            toast.error("Closed events cannot be edited directly. Please duplicate it instead.");
                            return;
                        }
                        handleEditSubmit(e);
                    }} 
                    className="p-8 space-y-6 font-sans text-zinc-900"
                >
                    {isClosed && (
                        <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-start gap-3 mb-6">
                            <AlertCircle className="text-amber-600 mt-0.5" size={18} />
                            <div className="flex-1">
                                <p className="text-xs font-bold text-amber-900 uppercase tracking-tight">Archived Event</p>
                                <p className="text-[10px] text-amber-700/80 leading-relaxed mt-1 font-medium">
                                    This event is closed and its configuration is locked to maintain historical integrity. Duplicate it to create a new editable draft with all its lots.
                                </p>
                                <button 
                                    type="button"
                                    onClick={() => handleDuplicate(selectedId!)}
                                    disabled={isDuplicating === selectedId}
                                    className="mt-3 inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all"
                                >
                                    {isDuplicating === selectedId ? <Loader2 size={12} className="animate-spin" /> : <Copy size={12} />}
                                    Duplicate Event & Lots
                                </button>
                            </div>
                        </div>
                    )}

                    <fieldset disabled={isClosed} className={cn("space-y-4", isClosed && "opacity-50 pointer-events-none")}>
                        <ImageUpload onUpload={setUploadedImages} defaultValues={uploadedImages} key={uploadedImages.join(',')} />
                        <div className="space-y-4">
                            <div><label className={labelClasses}>Event Title</label><input name="title" defaultValue={editData?.title} key={editData?.title} required className={inputClasses} /></div>
                            <div>
                                <label className={labelClasses}>Public URL Slug (SEO)</label>
                                <div className="flex items-center bg-zinc-50 border border-zinc-200 rounded-xl overflow-hidden focus-within:bg-white focus-within:border-zinc-900">
                                    <span className="px-3 text-xs font-mono text-zinc-400 bg-zinc-100/80 h-11 flex items-center border-r border-zinc-200 shrink-0">/events/</span>
                                    <input
                                        name="slug"
                                        defaultValue={editData?.slug || ""}
                                        key={editData?.slug || editData?.id}
                                        placeholder="auto-generated-from-title"
                                        className="flex-1 h-11 bg-transparent px-3 text-sm font-mono outline-none text-zinc-900"
                                    />
                                </div>
                            </div>
                            <div><label className={labelClasses}>Description</label><textarea name="description" defaultValue={editData?.description} key={editData?.description} rows={2} className={cn(inputClasses, "h-auto py-3 resize-none")} /></div>
                            
                            <div className="grid grid-cols-2 gap-4">
                                <div><label className={labelClasses}>Location</label><input name="location" defaultValue={editData?.location} key={editData?.location} placeholder="e.g. Alexandria, VA" className={inputClasses} /></div>
                                <div>
                                    <label className={labelClasses}>Status</label>
                                    <select name="status" defaultValue={editData?.status} key={editData?.status} className={inputClasses}>
                                        <option value="draft">Draft (Hidden)</option>
                                        <option value="coming_soon">Coming Soon (Manual Open)</option>
                                        <option value="scheduled">Scheduled (Auto Open)</option>
                                        <option value="live">Live</option>
                                        <option value="closed">Closed</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div><label className={labelClasses}>Start Date (Virginia Time)</label><input name="start_at" type="datetime-local" defaultValue={formatDateForInput(editData?.start_at)} key={editData?.start_at} className={inputClasses} /></div>
                                <div><label className={labelClasses}>End Date (Virginia Time)</label><input name="ends_at" type="datetime-local" defaultValue={formatDateForInput(editData?.ends_at)} key={editData?.ends_at} required className={inputClasses} /></div>
                            </div>

                            <div><label className={labelClasses}>Deposit Amount ($)</label><input name="deposit_amount" type="number" defaultValue={editData?.deposit_amount} key={editData?.deposit_amount} className={inputClasses} /></div>
                        </div>
                    </fieldset>

                    {!isClosed && (
                        <div className="flex justify-end pt-4 font-sans">
                            <button disabled={editForm.formLoading} className="bg-zinc-900 text-white px-8 py-3 rounded-xl text-sm font-bold flex items-center gap-2">
                                {editForm.formLoading ? <Loader2 size={18} className="animate-spin" /> : <><Save size={18} /> Update Event</>}
                            </button>
                        </div>
                    )}
                </form>
            );
        })()}
      </Modal>

      <Modal
        isOpen={isDeleteOpen}
        onClose={closeDeleteModal}
        title={deleteImpact && deleteImpact.salesCount > 0 ? "Protected Event — Invoices Attached" : "Delete Auction Event"}
        maxWidth="max-w-lg"
      >
        <div className="p-8 space-y-6 font-sans not-italic text-zinc-900">
          {isLoadingImpact ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-zinc-400">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-xs font-bold uppercase tracking-widest">Checking invoices & dependencies...</p>
            </div>
          ) : deleteImpact && deleteImpact.salesCount > 0 ? (
            <>
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex items-start gap-4">
                <div className="h-10 w-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <ShieldAlert size={20} />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-black uppercase tracking-wider text-amber-900">
                    Standard deletion blocked
                  </p>
                  <p className="text-xs text-amber-800/90 leading-relaxed">
                    <span className="font-bold">{deleteTarget?.title}</span> has active billing records attached. Normal deletion is prevented to protect invoices and revenue history.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Lots</p>
                  <p className="text-xl font-black text-zinc-900 mt-1">{deleteImpact.lotCount}</p>
                </div>
                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Invoices</p>
                  <p className="text-xl font-black text-rose-600 mt-1">{deleteImpact.salesCount}</p>
                </div>
                <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 text-center">
                  <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Paid Vol.</p>
                  <p className="text-xl font-black text-zinc-900 mt-1">
                    ${deleteImpact.totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </p>
                </div>
              </div>

              {deleteImpact.paidSalesCount > 0 && (
                <div className="flex items-center gap-2.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
                  <FileText size={16} className="shrink-0" />
                  <span>
                    Includes {deleteImpact.paidSalesCount} paid invoice(s). Deleting them will remove their Gate Passes and affect dashboard revenue totals.
                  </span>
                </div>
              )}

              {!showForceConfirm ? (
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeDeleteModal}
                    className="flex-1 px-5 py-3 text-xs font-bold uppercase tracking-widest text-zinc-600 bg-zinc-100 hover:bg-zinc-200 rounded-xl transition-all"
                  >
                    Keep Event
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowForceConfirm(true)}
                    className="flex-1 px-5 py-3 text-xs font-bold uppercase tracking-widest text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-all"
                  >
                    Force Delete...
                  </button>
                </div>
              ) : (
                <div className="space-y-4 border-t border-zinc-100 pt-5">
                  <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-2">
                    <p className="text-xs font-black uppercase tracking-wider text-rose-800 flex items-center gap-2">
                      <AlertTriangle size={15} /> Final Confirmation Required
                    </p>
                    <p className="text-xs text-rose-700 leading-relaxed">
                      This will permanently delete the event, its <strong>{deleteImpact.lotCount}</strong> lot(s), all bids, pickup slots, and all <strong>{deleteImpact.salesCount}</strong> invoice(s). This action cannot be undone.
                    </p>
                  </div>

                  <div>
                    <label className="text-[11px] font-black uppercase tracking-widest text-zinc-500 block mb-2">
                      Type <span className="text-rose-600">DELETE</span> to confirm
                    </label>
                    <input
                      type="text"
                      value={forceConfirmInput}
                      onChange={(e) => setForceConfirmInput(e.target.value)}
                      placeholder="DELETE"
                      autoFocus
                      className={cn(inputClasses, "border-rose-200 focus:border-rose-500 focus:ring-rose-500/10 uppercase tracking-widest font-bold")}
                    />
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={closeDeleteModal}
                      className="flex-1 px-5 py-3 text-xs font-bold uppercase tracking-widest text-zinc-500 bg-zinc-100 hover:bg-zinc-200 rounded-xl transition-all disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting || forceConfirmInput.trim().toUpperCase() !== "DELETE"}
                      onClick={() => handleConfirmDelete(true)}
                      className="flex-1 px-5 py-3 text-xs font-bold uppercase tracking-widest text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-all shadow-lg shadow-rose-600/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {isDeleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                      Force Delete All
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 rounded-2xl bg-rose-50 text-rose-500 border border-rose-100 flex items-center justify-center shrink-0">
                  <AlertTriangle size={22} />
                </div>
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-zinc-900">
                    Delete &ldquo;{deleteTarget?.title}&rdquo;?
                  </p>
                  <p className="text-xs text-zinc-500 leading-relaxed">
                    This event has no invoices attached. Deleting it will permanently remove the event
                    {deleteImpact && deleteImpact.lotCount > 0
                      ? ` along with its ${deleteImpact.lotCount} lot(s), bids, and pickup slots.`
                      : " from the registry."}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={closeDeleteModal}
                  className="flex-1 px-5 py-3 text-xs font-bold uppercase tracking-widest text-zinc-500 bg-zinc-100 hover:bg-zinc-200 rounded-xl transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => handleConfirmDelete(false)}
                  className="flex-1 px-5 py-3 text-xs font-bold uppercase tracking-widest text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-all shadow-lg shadow-rose-600/20 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isDeleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                  Delete Event
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  )
}

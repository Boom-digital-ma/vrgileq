'use client'

import { useTable, useNavigation, useDelete, useForm, useSelect } from "@refinedev/core"
import { Edit, Trash2, Plus, Loader2, Package, Search, Save, Gavel, Eye, ArrowLeft, ArrowRight, Copy, AlertCircle, X } from "lucide-react"
import { cn, formatDateForInput } from "@/lib/utils"
import { useState, useEffect } from "react"
import { Modal, ConfirmModal } from "./Modal"
import { duplicateLot } from "@/app/actions/lots"
import { toast } from "sonner"

export const AuctionList = () => {
  const { list, show, edit } = useNavigation()
  const [isDuplicating, setIsDuplicating] = useState<string | null>(null)
  
  const result = useTable({
    resource: "auctions",
    meta: { select: "*, auction_events(title), bids(count), categories(name)" },
    sorters: { initial: [{ field: "created_at", order: "desc" }] },
    pagination: { pageSize: 25 }
  })

  const tableQuery = (result as any).tableQuery;
  const auctions = tableQuery?.data?.data || []
  const totalLots = tableQuery?.data?.total ?? auctions.length
  const isLoading = tableQuery?.isLoading

  const handleDuplicate = async (id: string) => {
    setIsDuplicating(id)
    const res = await duplicateLot(id)
    if (res.success) {
      toast.success("Lot duplicated as draft!")
      edit("auctions", res.id!)
    } else {
      toast.error(res.error || "Failed to duplicate")
    }
    setIsDuplicating(null)
  }
  const { 
    current = 1,
    setCurrent,
    currentPage = 1,
    setCurrentPage,
    pageSize = 25,
    setPageSize,
    pageCount = 1,
    setFilters, 
    filters 
  } = result as any

  const activePage = currentPage || current
  const setActivePage = setCurrentPage || setCurrent
  const { mutate: deleteRecord } = useDelete()

  // --- ÉTATS DES MODALES ---
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [searchValue, setSearchValue] = useState("")

  // --- GESTION DES FORMULAIRES ---
  const createForm = useForm({ resource: "auctions", action: "create", onMutationSuccess: () => setIsCreateOpen(false) })
  const editForm = useForm({ resource: "auctions", action: "edit", id: selectedId || undefined, onMutationSuccess: () => setIsEditOpen(false) })
  
  const { options: categories } = useSelect({ resource: "categories" })

  const handleSearch = (val: string) => {
    setSearchValue(val)
    setFilters([{ field: "title", operator: "contains", value: val || undefined }], "merge")
    setActivePage?.(1)
  }

  const handleStatusFilter = (status: string) => {
    setFilters([{ field: "status", operator: "eq", value: status === "all" ? undefined : status }], "merge")
    setActivePage?.(1)
  }

  const handleEditClick = (id: string) => {
    setSelectedId(id)
    setIsEditOpen(true)
  }

  const handleDeleteClick = (id: string) => {
    setSelectedId(id)
    setIsDeleteOpen(true)
  }

  const inputClasses = "w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl px-4 text-sm outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all font-medium"
  const labelClasses = "text-[11px] font-black uppercase tracking-widest text-zinc-400 ml-1 mb-1 block"

  if (isLoading) return (
    <div className="p-16 text-center flex flex-col items-center gap-3">
      <Loader2 className="h-8 w-8 text-primary animate-spin" />
      <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">Loading Inventory...</p>
    </div>
  )

  const currentStatus = filters.find((f: any) => f.field === "status")?.value || 'all'
  const showingFrom = totalLots === 0 ? 0 : (activePage - 1) * pageSize + 1
  const showingTo = Math.min(activePage * pageSize, totalLots)

  return (
    <div className="space-y-4 text-zinc-900 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-black uppercase tracking-tight">Lots Inventory</h1>
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">{totalLots.toLocaleString()} lots</span>
        </div>
        <button
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 self-start sm:self-auto"
        >
          <Plus size={15} /> Create Lot
        </button>
      </div>

      {/* Compact Filter Bar */}
      <div className="flex flex-col md:flex-row gap-2 items-stretch md:items-center bg-white px-3 py-2.5 rounded-2xl border border-zinc-200 shadow-sm">
        <div className="relative flex-1 flex items-center bg-zinc-50 border border-zinc-200/70 rounded-xl px-3 h-9">
          <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0 mr-2" />
          <input
            type="text"
            placeholder="Search lots by title..."
            value={searchValue}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full text-xs border-none outline-none focus:ring-0 placeholder:text-zinc-400 bg-transparent"
          />
          {searchValue && (
            <button onClick={() => handleSearch("")} className="text-zinc-400 hover:text-zinc-700 p-0.5">
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          {['all', 'live', 'sold', 'draft', 'ended'].map((s) => (
            <button
              key={s}
              onClick={() => handleStatusFilter(s)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
                currentStatus === s
                  ? "bg-zinc-900 text-white shadow-sm"
                  : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[780px]">
            <thead>
              <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/70">
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest w-16 text-center">Lot #</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Asset</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Event</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Status</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest text-center">Bids</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest text-right">Value</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 font-sans">
              {auctions.map((auction: any) => {
                const bidCount = auction.bids?.[0]?.count ?? 0
                return (
                  <tr key={auction.id} className="hover:bg-zinc-50/70 transition-colors group">
                    <td className="px-3.5 py-2 font-black text-zinc-700 text-center font-mono">
                      {auction.lot_number ?? '—'}
                    </td>
                    <td className="px-3.5 py-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => show("auctions", auction.id)}
                          className="h-9 w-9 rounded-lg bg-zinc-100 overflow-hidden border border-zinc-200/80 shrink-0 flex items-center justify-center"
                        >
                          {auction.image_url ? (
                            <img src={auction.image_url} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <Package size={14} className="text-zinc-300" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => show("auctions", auction.id)}
                            className="font-bold text-zinc-900 hover:text-primary transition-colors text-xs text-left truncate block max-w-[240px]"
                          >
                            {auction.title}
                          </button>
                          <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 mt-0.5">
                            <span className="text-primary font-bold">{auction.categories?.name || 'Uncategorized'}</span>
                            <span>•</span>
                            <span className="font-mono">#{auction.id.slice(0, 8)}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-zinc-100 text-zinc-600 border border-zinc-200/70 truncate max-w-[160px]">
                        {auction.auction_events?.title || 'Unassigned'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 whitespace-nowrap">
                      <span className={cn(
                        "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border",
                        auction.status === 'live' ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                        auction.status === 'sold' ? "bg-blue-50 text-blue-700 border-blue-200" :
                        auction.status === 'draft' ? "bg-amber-50 text-amber-700 border-amber-200" :
                        "bg-zinc-100 text-zinc-500 border-zinc-200"
                      )}>
                        {auction.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-center whitespace-nowrap">
                      <span className={cn("inline-flex items-center gap-1 font-bold", bidCount > 0 ? "text-teal-700" : "text-zinc-400")}>
                        <Gavel size={12} /> {bidCount}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-right font-black text-zinc-900 tabular-nums whitespace-nowrap">
                      ${Number(auction.current_price || 0).toLocaleString()}
                    </td>
                    <td className="px-3.5 py-2 text-right whitespace-nowrap">
                      <div className="flex justify-end gap-0.5">
                        <button onClick={() => show("auctions", auction.id)} className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors" title="View"><Eye size={14} /></button>
                        <button
                          onClick={() => handleDuplicate(auction.id)}
                          disabled={isDuplicating === auction.id}
                          className="p-1.5 text-zinc-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                          title="Duplicate"
                        >
                          {isDuplicating === auction.id ? <Loader2 size={14} className="animate-spin" /> : <Copy size={14} />}
                        </button>
                        <button onClick={() => handleEditClick(auction.id)} className="p-1.5 text-zinc-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors" title="Edit"><Edit size={14} /></button>
                        <button onClick={() => handleDeleteClick(auction.id)} className="p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors" title="Delete"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {auctions.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-400 font-semibold">
                    No lots found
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
              <strong className="text-zinc-900">{totalLots}</strong> lots
            </span>
            {setPageSize && (
              <select
                value={pageSize}
                onChange={(e) => { setPageSize(Number(e.target.value)); setActivePage?.(1); }}
                className="h-7 bg-white border border-zinc-200 rounded-lg px-2 text-[11px] font-bold text-zinc-700 outline-none"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            )}
          </div>
          {pageCount > 1 && setActivePage && (
            <div className="flex items-center gap-1.5">
              <button disabled={activePage <= 1} onClick={() => setActivePage(activePage - 1)} className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1">
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="font-bold text-zinc-600 px-1.5">{activePage} / {pageCount}</span>
              <button disabled={activePage >= pageCount} onClick={() => setActivePage(activePage + 1)} className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 font-bold text-zinc-700 flex items-center gap-1">
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* --- MODALES --- */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Add New Auction Lot">
        <form onSubmit={(e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget)); createForm.onFinish(d); }} className="p-8 space-y-6">
            <div className="space-y-4 font-sans">
                <div>
                    <label className={labelClasses}>Asset Title</label>
                    <input name="title" required className={inputClasses} placeholder="Haas CNC VF-2..." />
                </div>
                <div className="grid grid-cols-2 gap-4 font-sans">
                    <div>
                        <label className={labelClasses}>Category</label>
                        <select name="category_id" required className={inputClasses}>
                            {categories?.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className={labelClasses}>Start Price ($)</label>
                        <input name="start_price" type="number" required className={inputClasses} />
                    </div>
                </div>
                <div>
                    <label className={labelClasses}>Status</label>
                    <select name="status" defaultValue="draft" className={inputClasses}>
                        <option value="draft">Draft</option>
                        <option value="live">Live</option>
                    </select>
                </div>
            </div>
            <div className="flex justify-end pt-4">
                <button disabled={createForm.formLoading} className="bg-zinc-900 text-white px-8 py-3 rounded-xl text-sm font-bold flex items-center gap-2">
                    {createForm.formLoading ? <Loader2 size={18} className="animate-spin" /> : <><Save size={18} /> Publish Lot</>}
                </button>
            </div>
        </form>
      </Modal>

      <Modal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} title="Update Auction Details">
        {(() => {
          const auction = (editForm as any).queryResult?.data?.data
          const isClosed = auction?.status === 'sold' || auction?.status === 'ended'
          
          return (
            <form 
                onSubmit={(e) => { 
                    e.preventDefault(); 
                    if (isClosed) {
                        toast.error("Closed lots cannot be edited directly. Please duplicate it instead.");
                        return;
                    }
                    const d = Object.fromEntries(new FormData(e.currentTarget)); 
                    editForm.onFinish(d); 
                }} 
                className="p-8 space-y-6 font-sans"
            >
                {isClosed && (
                    <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-start gap-3 mb-6">
                        <AlertCircle className="text-amber-600 mt-0.5" size={18} />
                        <div className="flex-1">
                            <p className="text-xs font-bold text-amber-900 uppercase tracking-tight">Locked Asset</p>
                            <p className="text-[10px] text-amber-700/80 leading-relaxed mt-1">
                                This lot is closed and cannot be modified. Duplicate it to create a new editable draft.
                            </p>
                            <button 
                                type="button"
                                onClick={() => handleDuplicate(auction.id)}
                                disabled={isDuplicating === auction.id}
                                className="mt-3 inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all"
                            >
                                {isDuplicating === auction.id ? <Loader2 size={12} className="animate-spin" /> : <Copy size={12} />}
                                Duplicate as Draft
                            </button>
                        </div>
                    </div>
                )}

                <fieldset disabled={isClosed} className={cn("space-y-4", isClosed && "opacity-50")}>
                    <div>
                        <label className={labelClasses}>Asset Title</label>
                        <input name="title" defaultValue={auction?.title} required className={inputClasses} />
                    </div>
                    <div>
                        <label className={labelClasses}>Status</label>
                        <select name="status" defaultValue={auction?.status} className={inputClasses}>
                            <option value="draft">Draft</option>
                            <option value="live">Live</option>
                            <option value="sold">Sold</option>
                        </select>
                    </div>
                </fieldset>

                {!isClosed && (
                    <div className="flex justify-end pt-4 font-sans">
                        <button disabled={editForm.formLoading} className="bg-zinc-900 text-white px-8 py-3 rounded-xl text-sm font-bold flex items-center gap-2">
                            {editForm.formLoading ? <Loader2 size={18} className="animate-spin" /> : <><Save size={18} /> Update Changes</>}
                        </button>
                    </div>
                )}
            </form>
          )
        })()}
      </Modal>

      <ConfirmModal 
        isOpen={isDeleteOpen} 
        onClose={() => setIsDeleteOpen(false)} 
        onConfirm={() =>
          deleteRecord(
            { resource: "auctions", id: selectedId! },
            {
              onSuccess: () => toast.success("Lot removed"),
              onError: (err: any) =>
                toast.error(
                  err?.message?.includes("foreign key") || err?.statusCode === 409
                    ? "Cannot delete lot linked to an existing invoice."
                    : err?.message || "Failed to remove lot"
                ),
            }
          )
        }
        title="Revoke Asset"
        message="Are you sure you want to permanently remove this lot from the inventory?"
        confirmText="Remove Lot"
        variant="danger"
      />
    </div>
  )
}

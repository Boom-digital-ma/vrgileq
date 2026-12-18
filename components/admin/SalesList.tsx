'use client'

import { useTable } from "@refinedev/core"
import { cn, formatEventDateShort } from "@/lib/utils"
import { Loader2, FileText, Eye, Package, ArrowLeft, ArrowRight, Download } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { exportSalesCsvAction } from "@/app/actions/sales"
import { toast } from "sonner"

export const SalesList = () => {
  const [exportingCsv, setExportingCsv] = useState(false)
  const result = useTable({
    resource: "sales",
    meta: {
      select:
        "*, auction:auctions(title, image_url), sale_items(id, auction:auctions(title, image_url)), winner:profiles(full_name), event:auction_events(title)",
    },
    pagination: { pageSize: 25 },
    sorters: {
      initial: [{ field: "created_at", order: "desc" }],
    },
  })

  const tableQuery = (result as any).tableQuery
  const sales = tableQuery?.data?.data || []
  const totalSales = tableQuery?.data?.total ?? sales.length
  const isLoading = tableQuery?.isLoading

  const {
    setFilters,
    filters,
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

  const handleStatusFilter = (status: string) => {
    setFilters(
      [{ field: "status", operator: "eq", value: status === "all" ? undefined : status }],
      "replace"
    )
    goToPage?.(1)
  }

  if (isLoading) {
    return (
      <div className="p-16 text-center flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">Loading Sales...</p>
      </div>
    )
  }

  const currentStatus = filters.find((f: any) => f.field === "status")?.value || "all"
  const showingFrom = totalSales === 0 ? 0 : (activePage - 1) * pageSize + 1
  const showingTo = Math.min(activePage * pageSize, totalSales)

  const handleExportCsv = async () => {
    setExportingCsv(true)
    try {
      const res = await exportSalesCsvAction(currentStatus)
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

  return (
    <div className="space-y-4 text-zinc-900 pb-10">
      {/* Compact Header + Status Tabs + CSV Export inline */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-black uppercase tracking-tight">Sales & Invoices</h1>
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
            {totalSales.toLocaleString()} invoices
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-zinc-200 shadow-sm overflow-x-auto">
            {["all", "pending", "paid", "refunded", "cancelled"].map((s) => (
              <button
                key={s}
                onClick={() => handleStatusFilter(s)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
                  currentStatus === s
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

      <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden text-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[740px]">
            <thead>
              <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/70">
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Invoice</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Customer / Lots</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Event</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest">Status</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest text-right">Total</th>
                <th className="px-3.5 py-2.5 uppercase text-[10px] tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {sales.map((sale: any) => {
                const thumbUrl =
                  sale.sale_items && sale.sale_items.length > 0
                    ? sale.sale_items[0].auction?.image_url
                    : sale.auction?.image_url

                const lotSummary =
                  sale.sale_items && sale.sale_items.length > 0
                    ? sale.sale_items.length === 1
                      ? sale.sale_items[0].auction?.title
                      : `${sale.sale_items.length} items: ${sale.sale_items[0].auction?.title}...`
                    : sale.auction?.title || "No Lot Linked"

                return (
                  <tr key={sale.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="px-3.5 py-2 whitespace-nowrap">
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
                    <td className="px-3.5 py-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-9 w-9 rounded-lg bg-zinc-100 overflow-hidden border border-zinc-200/80 shrink-0 flex items-center justify-center">
                          {thumbUrl ? (
                            <img src={thumbUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <Package size={14} className="text-zinc-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-zinc-900 block truncate max-w-[200px]">
                            {sale.winner?.full_name || "Anonymous Bidder"}
                          </span>
                          <span className="text-[11px] text-zinc-500 block truncate max-w-[240px]">
                            {lotSummary}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 text-[10px] font-semibold border border-zinc-200/70 truncate max-w-[160px]">
                        {sale.event?.title || "General Sale"}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 whitespace-nowrap">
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
                    <td className="px-3.5 py-2 text-right whitespace-nowrap">
                      <span className="font-black text-zinc-900 tabular-nums text-sm">
                        ${Number(sale.total_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-right whitespace-nowrap">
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
              })}
              {sales.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-zinc-400 font-semibold">
                    No sales found in the registry.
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
              <strong className="text-zinc-900">{totalSales}</strong> invoices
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

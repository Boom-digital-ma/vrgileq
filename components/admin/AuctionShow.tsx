'use client'

import React from "react"
import { useShow, useList, useNavigation } from "@refinedev/core"
import {
  ArrowLeft,
  Package,
  History,
  Loader2,
  Info,
  LayoutGrid,
  Cpu,
  Factory,
  ExternalLink,
  Sparkles,
} from "lucide-react"
import { cn, formatEventDate } from "@/lib/utils"
import Link from "next/link"

export const AuctionShow = () => {
  const { list, show } = useNavigation()
  const result = useShow({
    resource: "auctions",
    meta: { select: "*, categories(name), auction_events(id, title)" },
  })
  const { data, isLoading } = (result as any).query || result
  const lot = data?.data

  // Fetch ALL bids for this lot, newest first
  const bidsResult = useList({
    resource: "bids",
    filters: [{ field: "auction_id", operator: "eq", value: lot?.id }],
    queryOptions: { enabled: !!lot?.id },
    meta: { select: "*, profiles(full_name)" },
    sorters: [{ field: "created_at", order: "desc" }],
    pagination: { mode: "off" },
    liveMode: "auto",
  })
  const bids = (bidsResult as any).query?.data?.data || []

  if (isLoading) {
    return (
      <div className="p-16 text-center flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">
          Retrieving Asset Records...
        </p>
      </div>
    )
  }

  if (!lot) {
    return (
      <div className="p-16 text-center space-y-3">
        <p className="text-sm font-bold text-zinc-700">Lot not found</p>
        <button
          onClick={() => list("auctions")}
          className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold"
        >
          Back to Inventory
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4 text-zinc-900 font-sans pb-10">
      {/* Compact Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-zinc-200/80 pb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => list("auctions")}
            className="p-2 hover:bg-zinc-50 rounded-xl transition-colors text-zinc-500 hover:text-zinc-900 border border-zinc-200 bg-white shrink-0"
            title="Back to Inventory"
          >
            <ArrowLeft size={17} />
          </button>

          {lot.image_url && (
            <div className="h-11 w-11 rounded-xl bg-zinc-100 overflow-hidden border border-zinc-200 shrink-0">
              <img src={lot.image_url} alt="" className="h-full w-full object-cover" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              {lot.auction_events?.id ? (
                <button
                  type="button"
                  onClick={() => show("auction_events", lot.auction_events.id)}
                  className="font-black uppercase tracking-wider text-primary px-2 py-0.5 bg-primary/10 rounded hover:bg-primary/20 transition-colors"
                >
                  {lot.auction_events.title}
                </button>
              ) : (
                <span className="font-black uppercase tracking-wider text-zinc-500 px-2 py-0.5 bg-zinc-100 rounded">
                  Standalone Asset
                </span>
              )}
              <span className="font-mono font-bold text-zinc-500">LOT #{lot.lot_number ?? '—'}</span>
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border",
                  lot.status === 'live'
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : lot.status === 'sold'
                      ? "bg-blue-50 text-blue-700 border-blue-200"
                      : lot.status === 'draft'
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-zinc-100 text-zinc-500 border-zinc-200"
                )}
              >
                {lot.status}
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black tracking-tight text-zinc-900 truncate mt-0.5">
              {lot.title}
            </h1>
          </div>
        </div>

        <Link
          href={`/auctions/${lot.id}`}
          target="_blank"
          className="px-3.5 py-2 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl text-xs font-bold text-zinc-700 inline-flex items-center gap-1.5 self-start md:self-auto shrink-0"
        >
          <ExternalLink size={14} /> Public Page
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-4">
          {/* Compact Asset Specs Strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white border border-zinc-200 rounded-2xl px-4 py-3 flex items-center gap-3">
              <div className="bg-zinc-50 p-2 rounded-lg text-zinc-400 shrink-0">
                <Factory size={15} />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400 block">
                  Manufacturer
                </span>
                <span className="text-xs font-bold text-zinc-900 truncate block">
                  {lot.manufacturer || 'N/A'}
                </span>
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-2xl px-4 py-3 flex items-center gap-3">
              <div className="bg-zinc-50 p-2 rounded-lg text-zinc-400 shrink-0">
                <Cpu size={15} />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400 block">
                  Model
                </span>
                <span className="text-xs font-bold text-zinc-900 truncate block">
                  {lot.model || 'N/A'}
                </span>
              </div>
            </div>

            <div className="bg-white border border-zinc-200 rounded-2xl px-4 py-3 flex items-center gap-3">
              <div className="bg-zinc-50 p-2 rounded-lg text-zinc-400 shrink-0">
                <LayoutGrid size={15} />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400 block">
                  Category
                </span>
                <span className="text-xs font-bold text-zinc-900 truncate block">
                  {lot.categories?.name || 'Generic'}
                </span>
              </div>
            </div>
          </div>

          {/* Compact Description */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-2 shadow-sm">
            <div className="flex items-center gap-2">
              <Info className="text-primary" size={14} />
              <h3 className="font-black uppercase tracking-widest text-[10px] text-zinc-500">
                Asset Description
              </h3>
            </div>
            <p className="text-xs text-zinc-600 leading-relaxed whitespace-pre-line">
              {lot.description || "No extended description provided for this asset."}
            </p>
          </div>

          {/* Compact Bidding History */}
          <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="text-primary" size={14} />
                <h3 className="font-black uppercase tracking-widest text-[10px] text-zinc-800">
                  Bidding History ({bids.length})
                </h3>
              </div>
              <span className="text-[10px] font-semibold text-zinc-400">Newest first</span>
            </div>

            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[10px] font-black uppercase tracking-widest text-zinc-400 border-b border-zinc-100 bg-zinc-50/40">
                    <th className="px-4 py-2.5">Bidder</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5 text-center">Status</th>
                    <th className="px-4 py-2.5 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 font-sans">
                  {bids.map((bid: any) => (
                    <tr key={bid.id} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2.5">
                          <div className="h-7 w-7 bg-zinc-100 rounded-full flex items-center justify-center border border-zinc-200 text-zinc-600 font-black text-[10px] shrink-0">
                            {bid.profiles?.full_name?.charAt(0) || 'U'}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => show("profiles", bid.user_id)}
                              className="text-xs font-bold text-zinc-900 hover:text-primary transition-colors block truncate max-w-[180px]"
                            >
                              {bid.profiles?.full_name || 'Verified Bidder'}
                            </button>
                            <span className="text-[10px] text-zinc-400 font-mono">
                              #{bid.user_id?.slice(0, 8)}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-right whitespace-nowrap">
                        <div className="flex flex-col items-end">
                          <div className="flex items-center gap-1.5">
                            {bid.is_auto && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[9px] font-bold uppercase">
                                <Sparkles size={9} /> Auto
                              </span>
                            )}
                            <span className="font-black tabular-nums text-zinc-900">
                              ${Number(bid.amount).toLocaleString()}
                            </span>
                          </div>
                          {bid.max_amount && Number(bid.max_amount) > Number(bid.amount) && (
                            <span className="text-[9px] font-bold text-amber-600">
                              Max ${Number(bid.max_amount).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2 text-center whitespace-nowrap">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border",
                            bid.status === 'won'
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : bid.status === 'outbid'
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : bid.status === 'cancelled'
                                  ? "bg-zinc-100 text-zinc-400 border-zinc-200"
                                  : "bg-blue-50 text-blue-700 border-blue-200"
                          )}
                        >
                          {bid.status}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right text-zinc-400 text-[11px] tabular-nums whitespace-nowrap">
                        {formatEventDate(bid.created_at)}
                      </td>
                    </tr>
                  ))}
                  {bids.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-zinc-400 text-xs font-semibold">
                        No bids recorded for this asset yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Compact Metadata JSONB Viewer */}
          {lot.metadata && Object.keys(lot.metadata).length > 0 && (
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-sm">
              <div className="flex items-center gap-2">
                <Package size={14} className="text-zinc-400" />
                <h3 className="font-black uppercase tracking-widest text-[10px] text-zinc-500">
                  Imported Attributes
                </h3>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
                {Object.entries(lot.metadata).map(([key, value]) => (
                  <div
                    key={key}
                    className="bg-zinc-50 px-3 py-2 rounded-xl border border-zinc-100 flex flex-col gap-0.5"
                  >
                    <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400 truncate">
                      {key.replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs font-bold text-zinc-800 break-words">
                      {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-zinc-900 rounded-2xl p-5 text-white shadow-md relative overflow-hidden">
            <div className="relative z-10 space-y-3.5">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-primary">
                Financial Overview
              </h3>

              <div className="flex justify-between items-baseline border-b border-white/10 pb-3.5">
                <span className="text-[10px] text-white/50 font-bold uppercase tracking-wider">
                  Current High Bid
                </span>
                <span className="text-3xl font-black tabular-nums text-primary">
                  ${Number(lot.current_price || 0).toLocaleString()}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-white/50">Opening Bid</span>
                  <span className="font-bold tabular-nums text-white/90">
                    ${Number(lot.start_price || 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-white/50">Total Bids</span>
                  <span className="font-bold tabular-nums text-white/90">{bids.length}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-white/50">Min. Increment</span>
                  <span className="font-bold tabular-nums text-white/90">
                    ${Number(lot.min_increment || 0).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-1.5 bg-primary rounded-full" />
              <h3 className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                System Information
              </h3>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-zinc-100 pb-2">
                <span className="text-zinc-400">Database ID</span>
                <span className="font-mono text-[11px] text-zinc-700 font-semibold">
                  {lot.id?.slice(0, 14)}...
                </span>
              </div>
              <div className="flex justify-between border-b border-zinc-100 pb-2">
                <span className="text-zinc-400">Registered</span>
                <span className="font-semibold text-zinc-800">{formatEventDate(lot.created_at)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Closing Date</span>
                <span className="font-semibold text-zinc-800">{formatEventDate(lot.ends_at)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

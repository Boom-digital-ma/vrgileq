'use client'

import { useEffect, useMemo, useState } from "react"
import { useShow, useList, useInvalidate, useNavigation } from "@refinedev/core"
import {
  ArrowLeft,
  Loader2,
  Image as ImageIcon,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Zap,
  Sparkles,
  ArrowUpDown,
  Shuffle,
  ChevronUp,
  ChevronDown,
  GripVertical,
  ListOrdered,
  TrendingDown,
  TrendingUp,
} from "lucide-react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { importLots } from "@/app/actions/lots"
import { optimizeImageForUpload, getWebpFilename } from "@/lib/image-optimization"
import {
  annotatePriceTiers,
  countAdjacentSimilarities,
  PriceTier,
  smartMixLots,
} from "@/lib/lot-sequencing"
import { toast } from "sonner"
import * as XLSX from 'xlsx'
import Papa from 'papaparse'
import { cn } from "@/lib/utils"

interface ParsedImportLot {
  _key: string
  lot_number: number | null
  title: string
  description: string
  start_price: number
  manufacturer: string | null
  model: string | null
  metadata: Record<string, any>
  retail_price: number
  tier: PriceTier
}

type SequencePreset = 'smart' | 'original' | 'high_low' | 'low_high' | 'shuffle' | 'custom'

const CORE_COLUMNS = new Set([
  'lot', 'Lot #', 'lot_number',
  'name', 'Title', 'title', 'Name',
  'description', 'Description',
  'minimum_starting_bid', 'Opening Bid', 'Price', 'start_price',
  'manufacturer', 'model',
])

function tierBadgeClasses(tier: PriceTier) {
  if (tier === 'high') return "bg-emerald-50 text-emerald-700 border-emerald-200"
  if (tier === 'middle') return "bg-blue-50 text-blue-700 border-blue-200"
  return "bg-zinc-100 text-zinc-600 border-zinc-200"
}

export const AdvancedInventoryLoader = () => {
  const params = useParams()
  const eventId = params?.id as string

  const { query } = useShow({
    resource: "auction_events",
    id: eventId,
  })
  const event = (query as any)?.data?.data
  const settingsResult = useList({ resource: "site_settings" })
  const siteSettings = (settingsResult as any)?.query?.data?.data?.[0] || {}
  const globalDefaultStartBid =
    siteSettings.default_starting_bid != null ? Number(siteSettings.default_starting_bid) : 0.50

  const invalidate = useInvalidate()
  const { show } = useNavigation()
  const supabase = createClient()

  const [importLoading, setImportLoading] = useState(false)
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, phase: "" })
  const [orderedLots, setOrderedLots] = useState<ParsedImportLot[]>([])
  const [activePreset, setActivePreset] = useState<SequencePreset>('smart')
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overrideStartBidEnabled, setOverrideStartBidEnabled] = useState(true)
  const [overrideStartBidValue, setOverrideStartBidValue] = useState<number>(0.50)

  useEffect(() => {
    if (siteSettings.default_starting_bid != null) {
      setOverrideStartBidValue(Number(siteSettings.default_starting_bid))
    }
  }, [siteSettings.default_starting_bid])
  const [selectedFiles, setSelectedFiles] = useState<{ excel: File | null; images: File[] }>({
    excel: null,
    images: [],
  })

  // Count how many selected photos match each lot number
  const photoCountByLot = useMemo(() => {
    const map: Record<string, number> = {}
    for (const file of selectedFiles.images) {
      const m = file.name.match(/^(\d+)-/)
      if (m) {
        map[m[1]] = (map[m[1]] || 0) + 1
      }
    }
    return map
  }, [selectedFiles.images])

  const parseRawRows = (rows: any[]) => {
    const mapped = rows
      .filter((row) => row && Object.keys(row).length > 0)
      .map((row, idx) => {
        const rawLot = row['lot'] ?? row['Lot #'] ?? row['lot_number'] ?? ''
        const lotStr = String(rawLot).trim()
        const lotNum = lotStr ? Number.parseInt(lotStr, 10) : null

        const metadata: Record<string, any> = {}
        Object.keys(row).forEach((key) => {
          if (!CORE_COLUMNS.has(key)) {
            metadata[key] = row[key]
          }
        })

        const startPriceRaw =
          row['minimum_starting_bid'] ?? row['Opening Bid'] ?? row['Price'] ?? row['start_price'] ?? 0
        const startPrice =
          typeof startPriceRaw === 'number'
            ? startPriceRaw
            : Number.parseFloat(String(startPriceRaw).replace(/[^0-9.-]/g, '')) || 0

        return {
          _key: `${lotNum ?? 'row'}-${idx}`,
          lot_number: Number.isFinite(lotNum as number) ? lotNum : null,
          title: String(row['name'] || row['Title'] || row['title'] || row['Name'] || `Lot #${lotStr || idx + 1}`).trim(),
          description: String(row['description'] || row['Description'] || ''),
          start_price: startPrice,
          manufacturer: row['manufacturer'] ? String(row['manufacturer']) : null,
          model: row['model'] ? String(row['model']) : null,
          metadata,
        }
      })

    // Default to Smart Mix (High/Mid/Low retail + anti-similar titles)
    const mixed = smartMixLots(mapped)
    setOrderedLots(mixed)
    setActivePreset('smart')
    toast.success(`${mixed.length} lots loaded & auto-mixed by Retail Price + Title variety`)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, files } = e.target
    if (!files || files.length === 0) return

    if (name === 'excel') {
      const file = files[0]
      setSelectedFiles((prev) => ({ ...prev, excel: file }))

      if (file.name.toLowerCase().endsWith('.csv')) {
        Papa.parse(file, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => parseRawRows(results.data as any[]),
          error: (err) => toast.error("CSV parse error: " + err.message),
        })
      } else {
        const reader = new FileReader()
        reader.onload = (evt) => {
          const bstr = evt.target?.result
          const wb = XLSX.read(bstr, { type: 'binary' })
          const wsname = wb.SheetNames.find((n) => n === 'Worksheet') || wb.SheetNames[0]
          const ws = wb.Sheets[wsname]
          const data = XLSX.utils.sheet_to_json(ws)
          parseRawRows(data as any[])
        }
        reader.readAsBinaryString(file)
      }
    } else {
      setSelectedFiles((prev) => ({ ...prev, images: Array.from(files) }))
    }
  }

  const applyPreset = (preset: Exclude<SequencePreset, 'custom'>) => {
    if (orderedLots.length === 0) return
    setActivePreset(preset)

    if (preset === 'smart') {
      setOrderedLots((prev) => smartMixLots(prev))
      return
    }

    if (preset === 'original') {
      setOrderedLots((prev) =>
        annotatePriceTiers(
          [...prev].sort((a, b) => (a.lot_number ?? 999999) - (b.lot_number ?? 999999))
        )
      )
      return
    }

    if (preset === 'high_low') {
      setOrderedLots((prev) =>
        annotatePriceTiers([...prev].sort((a, b) => b.retail_price - a.retail_price))
      )
      return
    }

    if (preset === 'low_high') {
      setOrderedLots((prev) =>
        annotatePriceTiers([...prev].sort((a, b) => a.retail_price - b.retail_price))
      )
      return
    }

    if (preset === 'shuffle') {
      setOrderedLots((prev) => {
        const copy = [...prev]
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[copy[i], copy[j]] = [copy[j], copy[i]]
        }
        return annotatePriceTiers(copy)
      })
    }
  }

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= orderedLots.length || fromIdx === toIdx) return
    setOrderedLots((prev) => {
      const next = [...prev]
      const [moved] = next.splice(fromIdx, 1)
      next.splice(toIdx, 0, moved)
      return next
    })
    setActivePreset('custom')
  }

  const tierStats = useMemo(() => {
    const high = orderedLots.filter((l) => l.tier === 'high').length
    const middle = orderedLots.filter((l) => l.tier === 'middle').length
    const low = orderedLots.filter((l) => l.tier === 'low').length
    const adjacentSimilar = countAdjacentSimilarities(orderedLots)
    return { high, middle, low, adjacentSimilar }
  }, [orderedLots])

  const startSync = async () => {
    if (!selectedFiles.excel || orderedLots.length === 0) {
      toast.error("Please select an Excel or CSV file first.")
      return
    }
    if (!eventId) {
      toast.error("System Error: Event ID not found.")
      return
    }

    setImportLoading(true)
    try {
      setImportProgress({
        current: 0,
        total: selectedFiles.images.length,
        phase: "Optimizing & syncing photos to storage...",
      })

      const imageUrlMap: Record<string, string[]> = {}
      const folderCache: Record<string, string[]> = {}

      for (const file of selectedFiles.images) {
        const lotNumMatch = file.name.match(/^(\d+)-/)
        if (!lotNumMatch) continue

        const lotNum = lotNumMatch[1]
        const folderPath = `${eventId}/${lotNum}`

        if (!folderCache[folderPath]) {
          const { data: existingFiles } = await supabase.storage
            .from('auction-images')
            .list(folderPath)
          folderCache[folderPath] = existingFiles?.map((f: any) => f.name) || []
        }

        const expectedWebpName = getWebpFilename(file.name)
        let finalFilePath = `${folderPath}/${expectedWebpName}`

        if (!folderCache[folderPath].includes(expectedWebpName)) {
          const optimizedFile = await optimizeImageForUpload(file)
          finalFilePath = `${folderPath}/${optimizedFile.name}`

          if (!folderCache[folderPath].includes(optimizedFile.name)) {
            const { error: uploadError } = await supabase.storage
              .from('auction-images')
              .upload(finalFilePath, optimizedFile, {
                upsert: true,
                contentType: optimizedFile.type || undefined,
                cacheControl: '31536000',
              })

            if (uploadError) {
              console.error(`UPLOAD ERROR for ${optimizedFile.name}:`, uploadError)
            } else {
              folderCache[folderPath].push(optimizedFile.name)
            }
          }
        }

        const {
          data: { publicUrl },
        } = supabase.storage.from('auction-images').getPublicUrl(finalFilePath)
        if (!imageUrlMap[lotNum]) imageUrlMap[lotNum] = []
        imageUrlMap[lotNum].push(publicUrl)

        setImportProgress((prev) => ({ ...prev, current: prev.current + 1 }))
      }

      setImportProgress({
        current: orderedLots.length,
        total: orderedLots.length,
        phase: "Saving sequenced lots & staggered closing times...",
      })

      const finalLots = orderedLots.map((lot, idx) => {
        const lotKey = lot.lot_number != null ? String(lot.lot_number) : ''
        const resolvedStartPrice =
          overrideStartBidEnabled && Number.isFinite(overrideStartBidValue) && overrideStartBidValue > 0
            ? overrideStartBidValue
            : (lot.start_price > 0 ? lot.start_price : globalDefaultStartBid)
        return {
          lot_number: lot.lot_number,
          display_order: idx + 1,
          title: lot.title,
          description: lot.description,
          start_price: resolvedStartPrice,
          manufacturer: lot.manufacturer,
          model: lot.model,
          image_url: lotKey ? imageUrlMap[lotKey]?.[0] || null : null,
          all_images: lotKey ? imageUrlMap[lotKey] || [] : [],
          metadata: lot.metadata,
        }
      })

      const res = await importLots(eventId, finalLots)
      if (res.success) {
        toast.success(`${res.count} lots imported in chosen sequence!`)
        invalidate({ resource: "auctions", invalidates: ["list"] })
        show("auction_events", eventId)
      } else {
        throw new Error(res.error)
      }
    } catch (err: any) {
      toast.error("CRITICAL SYNC ERROR: " + err.message)
    } finally {
      setImportLoading(false)
    }
  }

  return (
    <div className="space-y-4 font-sans pb-12 text-zinc-900">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200/80 pb-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/admin/events/${eventId}`}
            className="p-2 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl transition-colors text-zinc-500 hover:text-zinc-900 shrink-0"
          >
            <ArrowLeft size={17} />
          </Link>
          <div className="min-w-0">
            <h1 className="text-xl md:text-2xl font-black uppercase tracking-tight">
              Import Lots (ManyFastScan)
            </h1>
            <p className="text-[11px] font-bold text-primary truncate">
              Target Event: {event?.title || "Loading..."}
            </p>
          </div>
        </div>

        <button
          onClick={startSync}
          disabled={!selectedFiles.excel || orderedLots.length === 0 || importLoading}
          className="bg-zinc-900 text-white px-5 py-2.5 rounded-xl font-black uppercase text-xs tracking-wider shadow-sm hover:bg-primary transition-all active:scale-95 disabled:opacity-30 flex items-center gap-2 self-start sm:self-auto shrink-0"
        >
          {importLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Zap size={15} className="text-primary" />
          )}
          {importLoading ? "Importing..." : `Import ${orderedLots.length} Lots`}
        </button>
      </div>

      {/* Upload Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-primary/10 p-1.5 rounded-lg">
                <FileSpreadsheet size={16} className="text-primary" />
              </div>
              <h3 className="font-black uppercase tracking-wider text-xs">1. Inventory Sheet</h3>
            </div>
            {orderedLots.length > 0 && (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                {orderedLots.length} lots ready
              </span>
            )}
          </div>

          <label className="relative block border-2 border-dashed border-zinc-200 hover:border-primary/50 rounded-xl px-4 py-3.5 text-center cursor-pointer transition-colors bg-zinc-50/60">
            <input
              name="excel"
              type="file"
              accept=".csv, .xlsx, .xls"
              onChange={handleFileChange}
              className="hidden"
            />
            <span className="text-xs font-bold text-zinc-600 block truncate">
              {selectedFiles.excel ? selectedFiles.excel.name : "Click to select ManyFastScan Excel / CSV"}
            </span>
            <span className="text-[10px] text-zinc-400">
              Reads Retail Price, Lot #, Title, Start Price & auto-applies Smart Mix
            </span>
          </label>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="bg-primary/10 p-1.5 rounded-lg">
                <ImageIcon size={16} className="text-primary" />
              </div>
              <h3 className="font-black uppercase tracking-wider text-xs">2. Lot Photos</h3>
            </div>
            {selectedFiles.images.length > 0 && (
              <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                {selectedFiles.images.length} selected
              </span>
            )}
          </div>

          <label className="relative block border-2 border-dashed border-zinc-200 hover:border-primary/50 rounded-xl px-4 py-3.5 text-center cursor-pointer transition-colors bg-zinc-50/60">
            <input
              name="images"
              type="file"
              multiple
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <span className="text-xs font-bold text-zinc-600 block truncate">
              {selectedFiles.images.length > 0
                ? `${selectedFiles.images.length} images matched by [LotNum]-index.jpg`
                : "Click to select all scan photos"}
            </span>
            <span className="text-[10px] text-zinc-400">
              Original Lot # stays intact so photos always match accurately
            </span>
          </label>
        </div>
      </div>

      {/* Progress Banner */}
      {importLoading && (
        <div className="bg-zinc-900 rounded-2xl p-5 text-white space-y-3 shadow-md">
          <div className="flex justify-between items-center">
            <div>
              <p className="text-primary font-black uppercase tracking-widest text-[10px]">
                Sync in Progress
              </p>
              <p className="text-sm font-bold mt-0.5">{importProgress.phase}</p>
            </div>
            <span className="text-2xl font-black text-primary tabular-nums">
              {importProgress.total > 0
                ? Math.round((importProgress.current / importProgress.total) * 100)
                : 0}
              %
            </span>
          </div>
          <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden">
            <div
              className="bg-primary h-full rounded-full transition-all duration-300"
              style={{
                width: `${
                  importProgress.total > 0
                    ? (importProgress.current / importProgress.total) * 100
                    : 0
                }%`,
              }}
            />
          </div>
          <p className="text-[10px] font-bold text-white/50 text-right">
            {importProgress.current} / {importProgress.total} processed
          </p>
        </div>
      )}

      {/* Interactive Sequence Builder */}
      {orderedLots.length > 0 && !importLoading && (
        <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 bg-zinc-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-zinc-800 flex items-center gap-1.5">
                <ListOrdered size={15} className="text-primary" />
                Catalog & Closing Sequence
              </span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                High: {tierStats.high}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                Mid: {tierStats.middle}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 border border-zinc-200 text-[10px] font-bold">
                Low: {tierStats.low}
              </span>
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md text-[10px] font-bold border inline-flex items-center gap-1",
                  tierStats.adjacentSimilar === 0
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                )}
                title="Number of adjacent lots with similar product names"
              >
                <CheckCircle2 size={11} />
                {tierStats.adjacentSimilar} similar neighbors
              </span>
            </div>

            {/* Sequence Presets */}
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => applyPreset('smart')}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 transition-all",
                  activePreset === 'smart'
                    ? "bg-zinc-900 text-white shadow-sm"
                    : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                )}
              >
                <Sparkles size={12} className="text-primary" /> Smart Mix
              </button>
              <button
                type="button"
                onClick={() => applyPreset('original')}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 transition-all",
                  activePreset === 'original'
                    ? "bg-zinc-900 text-white shadow-sm"
                    : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                )}
              >
                <ArrowUpDown size={11} /> Original
              </button>
              <button
                type="button"
                onClick={() => applyPreset('high_low')}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 transition-all",
                  activePreset === 'high_low'
                    ? "bg-zinc-900 text-white shadow-sm"
                    : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                )}
              >
                <TrendingDown size={11} /> High→Low
              </button>
              <button
                type="button"
                onClick={() => applyPreset('low_high')}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 transition-all",
                  activePreset === 'low_high'
                    ? "bg-zinc-900 text-white shadow-sm"
                    : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                )}
              >
                <TrendingUp size={11} /> Low→High
              </button>
              <button
                type="button"
                onClick={() => applyPreset('shuffle')}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 transition-all",
                  activePreset === 'shuffle'
                    ? "bg-zinc-900 text-white shadow-sm"
                    : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                )}
              >
                <Shuffle size={11} /> Shuffle
              </button>

              <div className="h-5 w-px bg-zinc-200 mx-1 hidden sm:block" />

              <div className="inline-flex items-center gap-1.5 bg-white border border-zinc-200 rounded-lg px-2 py-1">
                <label className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overrideStartBidEnabled}
                    onChange={(e) => setOverrideStartBidEnabled(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-zinc-300 text-primary focus:ring-primary/20"
                  />
                  Start Bid $
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  disabled={!overrideStartBidEnabled}
                  value={overrideStartBidValue}
                  onChange={(e) => setOverrideStartBidValue(Number(e.target.value))}
                  className="w-16 bg-zinc-50 border border-zinc-200 rounded px-1.5 py-0.5 text-[11px] font-bold text-zinc-900 tabular-nums disabled:opacity-40"
                />
              </div>
            </div>
          </div>

          <div className="max-h-[460px] overflow-y-auto overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead className="sticky top-0 z-10 bg-zinc-50 border-b border-zinc-100 text-[10px] uppercase tracking-widest text-zinc-400">
                <tr>
                  <th className="px-3 py-2 w-14 text-center">Seq</th>
                  <th className="px-3 py-2 w-16 text-center">Lot #</th>
                  <th className="px-3 py-2 w-20">Tier</th>
                  <th className="px-3 py-2">Product Title</th>
                  <th className="px-3 py-2 text-right">Retail</th>
                  <th className="px-3 py-2 text-right">Start Bid</th>
                  <th className="px-3 py-2 text-center w-16">Photos</th>
                  <th className="px-3 py-2 text-right w-20">Move</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {orderedLots.map((lot, idx) => {
                  const matchedPhotos =
                    lot.lot_number != null ? photoCountByLot[String(lot.lot_number)] || 0 : 0
                  return (
                    <tr
                      key={lot._key}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null) moveItem(dragIndex, idx)
                        setDragIndex(null)
                      }}
                      onDragEnd={() => setDragIndex(null)}
                      className={cn(
                        "hover:bg-zinc-50/80 transition-colors cursor-grab active:cursor-grabbing",
                        dragIndex === idx && "opacity-40 bg-teal-50"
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
                            tierBadgeClasses(lot.tier)
                          )}
                        >
                          {lot.tier}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 font-semibold text-zinc-900 max-w-[300px] truncate">
                        {lot.title}
                      </td>
                      <td className="px-3 py-1.5 text-right font-bold tabular-nums text-zinc-700">
                        {lot.retail_price > 0
                          ? `$${lot.retail_price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                          : '—'}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-zinc-500">
                        ${Number(
                          overrideStartBidEnabled && Number.isFinite(overrideStartBidValue) && overrideStartBidValue > 0
                            ? overrideStartBidValue
                            : (lot.start_price > 0 ? lot.start_price : globalDefaultStartBid)
                        ).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-1.5 text-center">
                        <span
                          className={cn(
                            "text-[10px] font-bold px-1.5 py-0.5 rounded",
                            matchedPhotos > 0
                              ? "bg-teal-50 text-teal-700"
                              : "text-zinc-300"
                          )}
                        >
                          {matchedPhotos}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveItem(idx, idx - 1)}
                            className="p-1 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded disabled:opacity-25"
                            title="Move up"
                          >
                            <ChevronUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedLots.length - 1}
                            onClick={() => moveItem(idx, idx + 1)}
                            className="p-1 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded disabled:opacity-25"
                            title="Move down"
                          >
                            <ChevronDown size={13} />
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

      {!importLoading && orderedLots.length === 0 && (
        <div className="flex items-center gap-3 px-4 py-3 bg-white border border-zinc-200 rounded-2xl text-xs text-zinc-500">
          <AlertCircle className="text-primary shrink-0" size={18} />
          <p>
            Select your ManyFastScan Excel/CSV sheet to preview the <strong className="text-zinc-800">Smart Mix</strong> sequence (alternating High / Middle / Low retail prices and spacing similar product titles apart). Drag rows or click arrows to adjust order before syncing.
          </p>
        </div>
      )}
    </div>
  )
}

'use client'

import React, { useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import Link from 'next/link'
import {
  Upload,
  FileSpreadsheet,
  Users,
  UserCheck,
  UserPlus,
  AlertTriangle,
  CheckCircle2,
  Search,
  Send,
  Download,
  Loader2,
  Trash2,
  Database,
  RefreshCw,
  CreditCard,
  BadgeCheck,
  ExternalLink,
  X,
  CheckSquare,
  Square,
  Mail,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { ConfirmModal } from '../Modal'
import {
  ComparedCsvRow,
  CsvComparisonResult,
  CsvContactInput,
  SavedMarketingContact,
  compareCsvContactsAction,
  convertCsvToCustomersAction,
  deleteMarketingContactsAction,
  saveMarketingContactsAction,
} from '@/app/actions/campaigns'

interface CsvImportCompareTabProps {
  savedContacts: SavedMarketingContact[]
  contactsTableReady: boolean
  onRefreshData: () => Promise<void>
  onTargetInCampaign: (
    recipients: Array<{ email: string; full_name?: string }>,
    label: string,
    useInviteTemplate?: boolean
  ) => void
}

interface ColumnMapping {
  email: string
  full_name: string
  first_name: string
  last_name: string
  phone: string
  address_line: string
  city: string
  state: string
  zip_code: string
}

const EMPTY_MAPPING: ColumnMapping = {
  email: '',
  full_name: '',
  first_name: '',
  last_name: '',
  phone: '',
  address_line: '',
  city: '',
  state: '',
  zip_code: '',
}

function autoDetectMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = { ...EMPTY_MAPPING }
  const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '')

  for (const header of headers) {
    const n = norm(header)
    if (!mapping.email && (n === 'email' || n === 'emailaddress' || n === 'mail' || n.includes('email'))) {
      mapping.email = header
    } else if (
      !mapping.full_name &&
      (n === 'fullname' || n === 'name' || n === 'customername' || n === 'contactname' || n === 'clientname')
    ) {
      mapping.full_name = header
    } else if (!mapping.first_name && (n === 'firstname' || n === 'fname' || n === 'prenom' || n === 'givenname')) {
      mapping.first_name = header
    } else if (!mapping.last_name && (n === 'lastname' || n === 'lname' || n === 'nom' || n === 'surname' || n === 'familyname')) {
      mapping.last_name = header
    } else if (!mapping.phone && (n.includes('phone') || n.includes('mobile') || n.includes('tel') || n === 'cell')) {
      mapping.phone = header
    } else if (!mapping.address_line && (n.includes('address') || n.includes('street'))) {
      mapping.address_line = header
    } else if (!mapping.city && (n === 'city' || n === 'ville' || n === 'town')) {
      mapping.city = header
    } else if (!mapping.state && (n === 'state' || n === 'province' || n === 'region')) {
      mapping.state = header
    } else if (!mapping.zip_code && (n.includes('zip') || n.includes('postal'))) {
      mapping.zip_code = header
    }
  }
  return mapping
}

function extractMappedContacts(
  rawRows: Record<string, any>[],
  mapping: ColumnMapping,
  sourceTag: string
): CsvContactInput[] {
  return rawRows.map((row) => {
    const getVal = (col: string) => (col ? String(row[col] ?? '').trim() : '')
    const first = getVal(mapping.first_name)
    const last = getVal(mapping.last_name)
    const combinedName = [first, last].filter(Boolean).join(' ')
    const fullName = getVal(mapping.full_name) || combinedName

    return {
      email: getVal(mapping.email),
      full_name: fullName,
      phone: getVal(mapping.phone),
      address_line: getVal(mapping.address_line),
      city: getVal(mapping.city),
      state: getVal(mapping.state),
      zip_code: getVal(mapping.zip_code),
      source_tag: sourceTag,
    }
  })
}

export function CsvImportCompareTab({
  savedContacts,
  contactsTableReady,
  onRefreshData,
  onTargetInCampaign,
}: CsvImportCompareTabProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [subView, setSubView] = useState<'upload' | 'library'>('upload')

  // Upload & Mapping state
  const [fileName, setFileName] = useState('')
  const [sourceTag, setSourceTag] = useState('')
  const [headers, setHeaders] = useState<string[]>([])
  const [rawRows, setRawRows] = useState<Record<string, any>[]>([])
  const [mapping, setMapping] = useState<ColumnMapping>(EMPTY_MAPPING)
  const [isDragging, setIsDragging] = useState(false)

  // Comparison state
  const [comparing, setComparing] = useState(false)
  const [comparison, setComparison] = useState<CsvComparisonResult | null>(null)
  const [statusFilter, setStatusFilter] = useState<'all' | 'not_registered' | 'registered' | 'issues'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedEmails, setSelectedEmails] = useState<Set<string>>(new Set())

  // Conversion & Save state
  const [sendWelcomeOnConvert, setSendWelcomeOnConvert] = useState(false)
  const [converting, setConverting] = useState(false)
  const [savingContacts, setSavingContacts] = useState(false)
  const [confirmConvertOpen, setConfirmConvertOpen] = useState(false)
  const [convertTargetSource, setConvertTargetSource] = useState<'csv' | 'library'>('csv')
  const [lastConvertReport, setLastConvertReport] = useState<{
    created: number
    skipped: number
    failed: number
    emailed: number
    errors: Array<{ email: string; error: string }>
  } | null>(null)

  // Saved Library state
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'not_registered' | 'registered'>('all')
  const [librarySearch, setLibrarySearch] = useState('')
  const [libraryTagFilter, setLibraryTagFilter] = useState('')
  const [selectedLibraryIds, setSelectedLibraryIds] = useState<Set<string>>(new Set())
  const [deletingLibrary, setDeletingLibrary] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const runComparison = async (
    rowsToProcess: Record<string, any>[],
    colMapping: ColumnMapping,
    tag: string
  ) => {
    if (!colMapping.email) {
      toast.error('Please map the Email column before comparing.')
      return
    }
    setComparing(true)
    setLastConvertReport(null)
    try {
      const contacts = extractMappedContacts(rowsToProcess, colMapping, tag)
      const res = await compareCsvContactsAction(contacts)
      if (res.error || !res.data) {
        toast.error(res.error || 'Failed to compare CSV against customers')
        return
      }
      setComparison(res.data)
      // Pre-select all non-registered rows for convenience
      const nonRegEmails = new Set(
        res.data.rows
          .filter((r) => r.status === 'not_registered')
          .map((r) => r.email)
      )
      setSelectedEmails(nonRegEmails)
      toast.success(
        `Compared ${res.data.summary.total} rows: ${res.data.summary.registered} already registered, ${res.data.summary.not_registered} new.`
      )
    } finally {
      setComparing(false)
    }
  }

  const handleFile = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (!ext || !['csv', 'xlsx', 'xls'].includes(ext)) {
      toast.error('Please upload a .csv, .xlsx, or .xls file.')
      return
    }

    const baseName = file.name.replace(/\.[^.]+$/, '')
    setFileName(file.name)
    setSourceTag(baseName)
    setComparison(null)
    setLastConvertReport(null)

    try {
      let parsedRows: Record<string, any>[] = []
      let detectedHeaders: string[] = []

      if (ext === 'csv') {
        const text = await file.text()
        const result = Papa.parse<Record<string, any>>(text, {
          header: true,
          skipEmptyLines: true,
        })
        parsedRows = result.data || []
        detectedHeaders = result.meta.fields || []
      } else {
        const buffer = await file.arrayBuffer()
        const workbook = XLSX.read(buffer, { type: 'array' })
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
        parsedRows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, {
          defval: '',
        })
        detectedHeaders = parsedRows.length > 0 ? Object.keys(parsedRows[0]) : []
      }

      if (parsedRows.length === 0 || detectedHeaders.length === 0) {
        toast.error('The uploaded file appears to be empty or has no column headers.')
        return
      }

      const detected = autoDetectMapping(detectedHeaders)
      setHeaders(detectedHeaders)
      setRawRows(parsedRows)
      setMapping(detected)

      if (detected.email) {
        await runComparison(parsedRows, detected, baseName)
      } else {
        toast.info('File loaded. Please select the Email column and click "Compare with Customers".')
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to parse file')
    }
  }

  const filteredRows = useMemo(() => {
    if (!comparison) return []
    const q = searchQuery.trim().toLowerCase()
    return comparison.rows.filter((r) => {
      if (statusFilter === 'not_registered' && r.status !== 'not_registered') return false
      if (statusFilter === 'registered' && r.status !== 'registered') return false
      if (statusFilter === 'issues' && r.status !== 'duplicate' && r.status !== 'invalid') return false
      if (q) {
        const haystack = `${r.email} ${r.full_name} ${r.phone} ${r.city} ${r.existingProfile?.full_name || ''}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [comparison, statusFilter, searchQuery])

  const notRegisteredRows = useMemo(
    () => (comparison?.rows || []).filter((r) => r.status === 'not_registered'),
    [comparison]
  )

  const selectedCsvContactsForConversion = useMemo(
    () => notRegisteredRows.filter((r) => selectedEmails.has(r.email)),
    [notRegisteredRows, selectedEmails]
  )

  const toggleSelectEmail = (email: string) => {
    setSelectedEmails((prev) => {
      const next = new Set(prev)
      if (next.has(email)) next.delete(email)
      else next.add(email)
      return next
    })
  }

  const toggleSelectAllNotRegistered = () => {
    if (selectedEmails.size === notRegisteredRows.length && notRegisteredRows.length > 0) {
      setSelectedEmails(new Set())
    } else {
      setSelectedEmails(new Set(notRegisteredRows.map((r) => r.email)))
    }
  }

  // Library filtering
  const uniqueTags = useMemo(() => {
    const tags = new Set<string>()
    for (const c of savedContacts) {
      if (c.source_tag) tags.add(c.source_tag)
    }
    return Array.from(tags).sort()
  }, [savedContacts])

  const filteredLibrary = useMemo(() => {
    const q = librarySearch.trim().toLowerCase()
    return savedContacts.filter((c) => {
      if (libraryFilter === 'not_registered' && c.is_registered) return false
      if (libraryFilter === 'registered' && !c.is_registered) return false
      if (libraryTagFilter && c.source_tag !== libraryTagFilter) return false
      if (q) {
        const hay = `${c.email} ${c.full_name || ''} ${c.phone || ''} ${c.source_tag || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [savedContacts, libraryFilter, libraryTagFilter, librarySearch])

  const selectedLibraryContacts = useMemo(
    () => savedContacts.filter((c) => selectedLibraryIds.has(c.id)),
    [savedContacts, selectedLibraryIds]
  )

  const selectedLibraryUnregistered = useMemo(
    () => selectedLibraryContacts.filter((c) => !c.is_registered),
    [selectedLibraryContacts]
  )

  const handleSaveToLibrary = async () => {
    if (!comparison) return
    const validRows = comparison.rows.filter(
      (r) => r.status === 'not_registered' || r.status === 'registered'
    )
    if (validRows.length === 0) {
      toast.error('No valid contacts to save.')
      return
    }
    setSavingContacts(true)
    try {
      const res = await saveMarketingContactsAction(
        validRows.map((r) => ({
          email: r.email,
          full_name: r.full_name,
          phone: r.phone,
          address_line: r.address_line,
          city: r.city,
          state: r.state,
          zip_code: r.zip_code,
          source_tag: sourceTag || fileName,
        })),
        sourceTag || fileName
      )
      if (res.success) {
        toast.success(`Saved ${res.saved} deduplicated contact(s) to your Contacts Library!`)
        await onRefreshData()
      } else {
        toast.error(res.error || 'Failed to save contacts')
      }
    } finally {
      setSavingContacts(false)
    }
  }

  const handleExecuteConvert = async () => {
    setConfirmConvertOpen(false)
    const contactsToConvert: CsvContactInput[] =
      convertTargetSource === 'csv'
        ? selectedCsvContactsForConversion.map((r) => ({
            email: r.email,
            full_name: r.full_name,
            phone: r.phone,
            address_line: r.address_line,
            city: r.city,
            state: r.state,
            zip_code: r.zip_code,
            source_tag: sourceTag || fileName,
          }))
        : selectedLibraryUnregistered.map((c) => ({
            email: c.email,
            full_name: c.full_name || '',
            phone: c.phone || '',
            address_line: c.address_line || '',
            city: c.city || '',
            state: c.state || '',
            zip_code: c.zip_code || '',
            source_tag: c.source_tag || '',
          }))

    if (contactsToConvert.length === 0) {
      toast.error('No unregistered contacts selected.')
      return
    }

    setConverting(true)
    try {
      const res = await convertCsvToCustomersAction(contactsToConvert, {
        sendWelcomeEmail: sendWelcomeOnConvert,
        sourceTag: sourceTag || fileName,
      })

      setLastConvertReport({
        created: res.created,
        skipped: res.skipped,
        failed: res.failed,
        emailed: res.emailed,
        errors: res.errors,
      })

      if (res.created > 0) {
        toast.success(
          `Converted ${res.created} contact(s) into Customer accounts${res.emailed ? ` (${res.emailed} welcome emails sent)` : ''}!`
        )
      } else if (res.error) {
        toast.error(res.error)
      } else {
        toast.info(`No new accounts created (${res.skipped} skipped, ${res.failed} failed).`)
      }

      await onRefreshData()
      if (convertTargetSource === 'csv' && rawRows.length > 0 && mapping.email) {
        await runComparison(rawRows, mapping, sourceTag || fileName)
      } else {
        setSelectedLibraryIds(new Set())
      }
    } finally {
      setConverting(false)
    }
  }

  const handleDeleteSelectedLibrary = async () => {
    setConfirmDeleteOpen(false)
    if (selectedLibraryIds.size === 0) return
    setDeletingLibrary(true)
    try {
      const res = await deleteMarketingContactsAction(Array.from(selectedLibraryIds))
      if (res.success) {
        toast.success(`Removed ${res.deleted} contact(s) from saved library.`)
        setSelectedLibraryIds(new Set())
        await onRefreshData()
      } else {
        toast.error(res.error || 'Failed to delete contacts')
      }
    } finally {
      setDeletingLibrary(false)
    }
  }

  const handleExportComparisonCsv = () => {
    if (!comparison) return
    const exportRows = comparison.rows.map((r) => ({
      Row: r.rowIndex,
      Email: r.email,
      FullName: r.full_name,
      Phone: r.phone,
      City: r.city,
      State: r.state,
      Status: r.status,
      Reason: r.reason || '',
      RegisteredProfileName: r.existingProfile?.full_name || '',
      Verified: r.existingProfile ? (r.existingProfile.is_verified ? 'Yes' : 'No') : '',
      CardOnFile: r.existingProfile ? (r.existingProfile.has_card ? 'Yes' : 'No') : '',
      BidsCount: r.existingProfile?.bids_count ?? '',
      SalesCount: r.existingProfile?.sales_count ?? '',
    }))
    const csv = Papa.unparse(exportRows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `comparison-${sourceTag || 'contacts'}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const resetUpload = () => {
    setFileName('')
    setSourceTag('')
    setHeaders([])
    setRawRows([])
    setMapping(EMPTY_MAPPING)
    setComparison(null)
    setSelectedEmails(new Set())
    setLastConvertReport(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const selectClasses =
    'w-full h-9 bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 text-xs font-semibold text-zinc-800 outline-none focus:bg-white focus:border-zinc-900 transition-all'

  const convertTargetCount =
    convertTargetSource === 'csv'
      ? selectedCsvContactsForConversion.length
      : selectedLibraryUnregistered.length

  return (
    <div className="space-y-4">
      {/* Sub-mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-zinc-200 rounded-2xl p-3 shadow-sm">
        <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setSubView('upload')}
            className={cn(
              'px-3.5 py-2 rounded-lg text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all',
              subView === 'upload'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-500 hover:text-zinc-900'
            )}
          >
            <Upload size={13} /> Upload & Compare CSV
          </button>
          <button
            type="button"
            onClick={() => setSubView('library')}
            className={cn(
              'px-3.5 py-2 rounded-lg text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all',
              subView === 'library'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-500 hover:text-zinc-900'
            )}
          >
            <Database size={13} /> Saved CSV Library
            <span
              className={cn(
                'px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums',
                subView === 'library' ? 'bg-white/15 text-primary' : 'bg-white text-zinc-600'
              )}
            >
              {savedContacts.length}
            </span>
          </button>
        </div>

        <p className="text-xs text-zinc-500 font-medium">
          Import external CSV/Excel contact lists, compare them against registered customers, convert leads into accounts, or email them via Resend.
        </p>
      </div>

      {/* Conversion Report Banner */}
      {lastConvertReport && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-black text-emerald-900 uppercase tracking-wider">
                Customer Conversion Complete
              </p>
              <p className="text-xs font-semibold text-emerald-800">
                Created: <span className="font-black">{lastConvertReport.created}</span> • Skipped (already registered/invalid):{' '}
                <span className="font-black">{lastConvertReport.skipped}</span> • Failed:{' '}
                <span className="font-black">{lastConvertReport.failed}</span>
                {lastConvertReport.emailed > 0 && (
                  <>
                    {' '}• Welcome Emails Sent: <span className="font-black">{lastConvertReport.emailed}</span>
                  </>
                )}
              </p>
              {lastConvertReport.errors.length > 0 && (
                <div className="mt-1 text-[11px] text-rose-700 space-y-0.5">
                  {lastConvertReport.errors.slice(0, 5).map((e, i) => (
                    <p key={i}>
                      {e.email}: {e.error}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastConvertReport(null)}
            className="text-emerald-700 hover:text-emerald-950 p-1 self-start sm:self-center"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {subView === 'upload' ? (
        <div className="space-y-4">
          {/* Step 1: File Dropzone */}
          {rawRows.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDragging(false)
                const file = e.dataTransfer.files?.[0]
                if (file) handleFile(file)
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'bg-white border-2 border-dashed rounded-3xl p-10 text-center cursor-pointer transition-all',
                isDragging
                  ? 'border-primary bg-primary/5'
                  : 'border-zinc-200 hover:border-primary/60 hover:bg-zinc-50/70'
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleFile(file)
                }}
              />
              <div className="h-14 w-14 rounded-2xl bg-teal-50 text-primary mx-auto mb-4 flex items-center justify-center">
                <FileSpreadsheet size={28} />
              </div>
              <h3 className="text-base font-black text-zinc-900">
                Drop a CSV or Excel file here to compare & import
              </h3>
              <p className="text-xs text-zinc-500 mt-1.5 max-w-md mx-auto leading-relaxed">
                Supports <span className="font-bold text-zinc-700">.csv</span>, <span className="font-bold text-zinc-700">.xlsx</span>, and <span className="font-bold text-zinc-700">.xls</span> files. Columns like Email, First/Last Name, Phone, and Address are auto-detected and instantly compared against registered Virginia Liquidation customers.
              </p>
              <span className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-black uppercase tracking-wider shadow-sm">
                <Upload size={14} /> Choose File
              </span>
            </div>
          ) : (
            /* Step 2: Column Mapping Panel */
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-teal-50 text-primary flex items-center justify-center shrink-0">
                    <FileSpreadsheet size={20} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-zinc-900">{fileName}</h3>
                    <p className="text-[11px] font-semibold text-zinc-500">
                      {rawRows.length.toLocaleString()} row(s) detected • {headers.length} column(s)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                      Source Tag:
                    </span>
                    <input
                      type="text"
                      value={sourceTag}
                      onChange={(e) => setSourceTag(e.target.value)}
                      placeholder="e.g. Facebook Leads Dec"
                      className="h-8 bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 text-xs font-semibold text-zinc-800 outline-none focus:bg-white focus:border-zinc-900 w-44"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={comparing || !mapping.email}
                    onClick={() => runComparison(rawRows, mapping, sourceTag || fileName)}
                    className="h-8 px-3.5 rounded-lg bg-zinc-900 hover:bg-primary text-white text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all disabled:opacity-40"
                  >
                    {comparing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                    Compare with Customers
                  </button>
                  <button
                    type="button"
                    onClick={resetUpload}
                    className="h-8 px-3 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-600 text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <X size={13} /> Change File
                  </button>
                </div>
              </div>

              {/* Column Map Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {(
                  [
                    ['email', 'Email (Required) *'],
                    ['full_name', 'Full Name'],
                    ['first_name', 'First Name'],
                    ['last_name', 'Last Name'],
                    ['phone', 'Phone'],
                    ['address_line', 'Address'],
                    ['city', 'City'],
                    ['state', 'State'],
                    ['zip_code', 'ZIP Code'],
                  ] as Array<[keyof ColumnMapping, string]>
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-1 block">
                      {label}
                    </label>
                    <select
                      value={mapping[key]}
                      onChange={(e) =>
                        setMapping((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className={cn(
                        selectClasses,
                        key === 'email' && !mapping.email && 'border-rose-400 bg-rose-50/40'
                      )}
                    >
                      <option value="">— Ignore —</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 3: Comparison Results */}
          {comparison && (
            <div className="space-y-4">
              {/* Summary KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={cn(
                    'bg-white border rounded-2xl p-4 text-left transition-all shadow-sm',
                    statusFilter === 'all' ? 'border-zinc-900 ring-2 ring-zinc-900/10' : 'border-zinc-200 hover:bg-zinc-50'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                      Total CSV Rows
                    </span>
                    <Users size={15} className="text-zinc-400" />
                  </div>
                  <p className="text-2xl font-black text-zinc-900 mt-1 tabular-nums">
                    {comparison.summary.total.toLocaleString()}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter('not_registered')}
                  className={cn(
                    'bg-white border rounded-2xl p-4 text-left transition-all shadow-sm',
                    statusFilter === 'not_registered'
                      ? 'border-primary ring-2 ring-primary/15'
                      : 'border-teal-200/80 hover:bg-teal-50/30'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-primary">
                      Not Registered (New)
                    </span>
                    <UserPlus size={15} className="text-primary" />
                  </div>
                  <p className="text-2xl font-black text-zinc-900 mt-1 tabular-nums">
                    {comparison.summary.not_registered.toLocaleString()}
                  </p>
                  <p className="text-[10px] font-semibold text-teal-700 mt-0.5">
                    Ready to convert or invite
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter('registered')}
                  className={cn(
                    'bg-white border rounded-2xl p-4 text-left transition-all shadow-sm',
                    statusFilter === 'registered'
                      ? 'border-emerald-600 ring-2 ring-emerald-500/15'
                      : 'border-emerald-200/80 hover:bg-emerald-50/30'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
                      Already Registered
                    </span>
                    <UserCheck size={15} className="text-emerald-600" />
                  </div>
                  <p className="text-2xl font-black text-zinc-900 mt-1 tabular-nums">
                    {comparison.summary.registered.toLocaleString()}
                  </p>
                  <p className="text-[10px] font-semibold text-emerald-700 mt-0.5">
                    Matched in Customer DB
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter('issues')}
                  className={cn(
                    'bg-white border rounded-2xl p-4 text-left transition-all shadow-sm',
                    statusFilter === 'issues'
                      ? 'border-amber-600 ring-2 ring-amber-500/15'
                      : 'border-amber-200/80 hover:bg-amber-50/30'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-amber-700">
                      Duplicates & Invalid
                    </span>
                    <AlertTriangle size={15} className="text-amber-500" />
                  </div>
                  <p className="text-2xl font-black text-zinc-900 mt-1 tabular-nums">
                    {(comparison.summary.duplicates + comparison.summary.invalid).toLocaleString()}
                  </p>
                  <p className="text-[10px] font-semibold text-amber-700 mt-0.5">
                    {comparison.summary.duplicates} dup • {comparison.summary.invalid} invalid
                  </p>
                </button>
              </div>

              {/* Action Toolbar */}
              <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={converting || selectedCsvContactsForConversion.length === 0}
                      onClick={() => {
                        setConvertTargetSource('csv')
                        setConfirmConvertOpen(true)
                      }}
                      className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-primary text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-40"
                    >
                      {converting ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
                      Convert Selected to Customers ({selectedCsvContactsForConversion.length})
                    </button>

                    <button
                      type="button"
                      disabled={notRegisteredRows.length === 0}
                      onClick={() =>
                        onTargetInCampaign(
                          (selectedCsvContactsForConversion.length > 0
                            ? selectedCsvContactsForConversion
                            : notRegisteredRows
                          ).map((r) => ({ email: r.email, full_name: r.full_name })),
                          `CSV Not Registered (${selectedCsvContactsForConversion.length > 0 ? selectedCsvContactsForConversion.length : notRegisteredRows.length})`,
                          true
                        )
                      }
                      className="px-3.5 py-2.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold inline-flex items-center gap-1.5 transition-all disabled:opacity-40"
                    >
                      <Send size={13} /> Email Not Registered (
                      {selectedCsvContactsForConversion.length > 0
                        ? selectedCsvContactsForConversion.length
                        : notRegisteredRows.length}
                      )
                    </button>

                    <button
                      type="button"
                      disabled={comparison.summary.registered + comparison.summary.not_registered === 0}
                      onClick={() => {
                        const valid = comparison.rows
                          .filter((r) => r.status === 'not_registered' || r.status === 'registered')
                          .map((r) => ({ email: r.email, full_name: r.full_name }))
                        onTargetInCampaign(valid, `All Valid CSV Contacts (${valid.length})`, false)
                      }}
                      className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 transition-all disabled:opacity-40"
                    >
                      <Mail size={13} /> Email All Valid CSV (
                      {comparison.summary.registered + comparison.summary.not_registered})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingContacts || !contactsTableReady}
                      title={!contactsTableReady ? 'Run latest SQL migration to enable Contacts Library' : ''}
                      onClick={handleSaveToLibrary}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 transition-all disabled:opacity-40"
                    >
                      {savingContacts ? <Loader2 size={13} className="animate-spin" /> : <Database size={13} />}
                      Save to Library
                    </button>
                    <button
                      type="button"
                      onClick={handleExportComparisonCsv}
                      className="px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 transition-all"
                    >
                      <Download size={13} /> Export Report
                    </button>
                  </div>
                </div>

                {/* Welcome Email toggle + Search */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-zinc-100">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sendWelcomeOnConvert}
                      onChange={(e) => setSendWelcomeOnConvert(e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-300 accent-primary"
                    />
                    <span className="text-xs font-semibold text-zinc-700">
                      Send branded Welcome &amp; Password Setup email via Resend when converting to Customers
                    </span>
                  </label>

                  <div className="relative w-full sm:w-64">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter by email, name, city..."
                      className="w-full h-9 pl-9 pr-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-medium text-zinc-800 outline-none focus:bg-white focus:border-zinc-900"
                    />
                  </div>
                </div>
              </div>

              {/* Comparison Table */}
              <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-zinc-50 border-b border-zinc-200 sticky top-0 z-10">
                      <tr>
                        <th className="py-3 px-4 w-10">
                          <button
                            type="button"
                            onClick={toggleSelectAllNotRegistered}
                            title="Select / deselect all Not Registered rows"
                            className="text-zinc-500 hover:text-zinc-900"
                          >
                            {selectedEmails.size > 0 && selectedEmails.size === notRegisteredRows.length ? (
                              <CheckSquare size={16} className="text-primary" />
                            ) : (
                              <Square size={16} />
                            )}
                          </button>
                        </th>
                        <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                          CSV Contact
                        </th>
                        <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                          Phone / Location
                        </th>
                        <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                          Comparison Status
                        </th>
                        <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                          Platform Account
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs">
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-zinc-400 font-semibold">
                            No rows match the current filter.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.slice(0, 500).map((row) => {
                          const canSelect = row.status === 'not_registered'
                          const isChecked = canSelect && selectedEmails.has(row.email)
                          return (
                            <tr
                              key={`${row.rowIndex}-${row.email}`}
                              className={cn(
                                'hover:bg-zinc-50/80 transition-colors',
                                isChecked && 'bg-teal-50/30'
                              )}
                            >
                              <td className="py-3 px-4">
                                {canSelect ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleSelectEmail(row.email)}
                                    className="text-zinc-400 hover:text-primary"
                                  >
                                    {isChecked ? (
                                      <CheckSquare size={16} className="text-primary" />
                                    ) : (
                                      <Square size={16} />
                                    )}
                                  </button>
                                ) : (
                                  <span className="text-[10px] font-bold text-zinc-300">#{row.rowIndex}</span>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-bold text-zinc-900">
                                  {row.full_name || <span className="text-zinc-400 font-normal">No name</span>}
                                </p>
                                <p className="text-[11px] font-medium text-zinc-500">{row.email || '—'}</p>
                              </td>
                              <td className="py-3 px-4 text-zinc-600">
                                <p className="font-medium">{row.phone || '—'}</p>
                                {(row.city || row.state) && (
                                  <p className="text-[11px] text-zinc-400">
                                    {[row.city, row.state, row.zip_code].filter(Boolean).join(', ')}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                {row.status === 'not_registered' && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-black uppercase tracking-wider">
                                    <UserPlus size={11} /> Not Registered
                                  </span>
                                )}
                                {row.status === 'registered' && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase tracking-wider">
                                    <UserCheck size={11} /> Registered
                                  </span>
                                )}
                                {row.status === 'duplicate' && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-black uppercase tracking-wider">
                                    Duplicate
                                  </span>
                                )}
                                {row.status === 'invalid' && (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black uppercase tracking-wider">
                                    Invalid
                                  </span>
                                )}
                                {row.reason && (
                                  <p className="text-[10px] text-zinc-400 mt-0.5">{row.reason}</p>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                {row.existingProfile ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Link
                                      href={`/admin/users/${row.existingProfile.id}`}
                                      className="inline-flex items-center gap-1 font-bold text-secondary hover:text-primary"
                                    >
                                      {row.existingProfile.full_name || 'View Profile'}
                                      <ExternalLink size={11} />
                                    </Link>
                                    {row.existingProfile.is_verified && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                        <BadgeCheck size={11} /> Verified
                                      </span>
                                    )}
                                    {row.existingProfile.has_card && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-bold">
                                        <CreditCard size={11} /> Card
                                      </span>
                                    )}
                                    <span className="text-[10px] font-semibold text-zinc-400">
                                      {row.existingProfile.bids_count} bids • {row.existingProfile.sales_count} sales
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-zinc-400">Not in customer database</span>
                                )}
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                {filteredRows.length > 500 && (
                  <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-200 text-[11px] font-semibold text-zinc-500 text-center">
                    Showing first 500 of {filteredRows.length.toLocaleString()} matching rows. All selected rows are included when converting or sending.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* SAVED MARKETING CONTACTS LIBRARY */
        <div className="space-y-4">
          {!contactsTableReady && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
              <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                <p className="font-black uppercase tracking-wider">Database Migration Pending</p>
                <p className="font-medium">
                  The <code className="bg-amber-100 px-1.5 py-0.5 rounded">marketing_contacts</code> table is not applied yet. You can still upload, compare, convert to customers, and send campaigns in the &ldquo;Upload &amp; Compare CSV&rdquo; view right now. Apply migration <code className="bg-amber-100 px-1.5 py-0.5 rounded">20261222000000_add_email_campaigns_and_contacts.sql</code> to persist contact lists across sessions.
                </p>
              </div>
            </div>
          )}

          <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['all', `All (${savedContacts.length})`],
                    ['not_registered', `Not Registered (${savedContacts.filter((c) => !c.is_registered).length})`],
                    ['registered', `Registered (${savedContacts.filter((c) => c.is_registered).length})`],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setLibraryFilter(val)}
                    className={cn(
                      'px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all border',
                      libraryFilter === val
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                    )}
                  >
                    {label}
                  </button>
                ))}

                {uniqueTags.length > 0 && (
                  <select
                    value={libraryTagFilter}
                    onChange={(e) => setLibraryTagFilter(e.target.value)}
                    className="h-8 bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 text-xs font-semibold text-zinc-700 outline-none"
                  >
                    <option value="">All Source Tags</option>
                    {uniqueTags.map((tag) => (
                      <option key={tag} value={tag}>
                        {tag}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="relative w-full lg:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder="Search saved contacts..."
                  className="w-full h-9 pl-9 pr-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-medium text-zinc-800 outline-none focus:bg-white focus:border-zinc-900"
                />
              </div>
            </div>

            {selectedLibraryIds.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-100">
                <span className="text-xs font-bold text-zinc-700">
                  {selectedLibraryIds.size} contact(s) selected ({selectedLibraryUnregistered.length} not registered)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedLibraryUnregistered.length === 0 || converting}
                    onClick={() => {
                      setConvertTargetSource('library')
                      setConfirmConvertOpen(true)
                    }}
                    className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-primary text-white text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <UserPlus size={13} /> Convert to Customers ({selectedLibraryUnregistered.length})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onTargetInCampaign(
                        selectedLibraryContacts.map((c) => ({
                          email: c.email,
                          full_name: c.full_name || '',
                        })),
                        `Selected Library Contacts (${selectedLibraryContacts.length})`,
                        selectedLibraryUnregistered.length === selectedLibraryContacts.length
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    <Send size={13} /> Email Selected
                  </button>
                  <button
                    type="button"
                    disabled={deletingLibrary}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-zinc-50 border-b border-zinc-200 sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-4 w-10">
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedLibraryIds.size === filteredLibrary.length && filteredLibrary.length > 0) {
                            setSelectedLibraryIds(new Set())
                          } else {
                            setSelectedLibraryIds(new Set(filteredLibrary.map((c) => c.id)))
                          }
                        }}
                        className="text-zinc-500 hover:text-zinc-900"
                      >
                        {selectedLibraryIds.size > 0 && selectedLibraryIds.size === filteredLibrary.length ? (
                          <CheckSquare size={16} className="text-primary" />
                        ) : (
                          <Square size={16} />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                      Contact
                    </th>
                    <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                      Source Tag
                    </th>
                    <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                      Status vs Customers
                    </th>
                    <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                      Location
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {filteredLibrary.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-zinc-400 font-semibold">
                        No saved CSV contacts yet. Upload a CSV and click &ldquo;Save to Library&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    filteredLibrary.map((c) => {
                      const isChecked = selectedLibraryIds.has(c.id)
                      return (
                        <tr key={c.id} className={cn('hover:bg-zinc-50/80', isChecked && 'bg-teal-50/30')}>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedLibraryIds((prev) => {
                                  const next = new Set(prev)
                                  if (next.has(c.id)) next.delete(c.id)
                                  else next.add(c.id)
                                  return next
                                })
                              }
                              className="text-zinc-400 hover:text-primary"
                            >
                              {isChecked ? <CheckSquare size={16} className="text-primary" /> : <Square size={16} />}
                            </button>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-zinc-900">{c.full_name || '—'}</p>
                            <p className="text-[11px] text-zinc-500">{c.email}</p>
                            {c.phone && <p className="text-[10px] text-zinc-400">{c.phone}</p>}
                          </td>
                          <td className="py-3 px-4">
                            {c.source_tag ? (
                              <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600 text-[10px] font-bold">
                                {c.source_tag}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {c.is_registered ? (
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase">
                                  <UserCheck size={11} /> Registered
                                </span>
                                {c.existing_profile && (
                                  <Link
                                    href={`/admin/users/${c.existing_profile.id}`}
                                    className="text-[11px] font-bold text-secondary hover:text-primary inline-flex items-center gap-0.5"
                                  >
                                    Profile <ExternalLink size={10} />
                                  </Link>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-black uppercase">
                                <UserPlus size={11} /> Not Registered
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-zinc-500 text-[11px]">
                            {[c.city, c.state, c.zip_code].filter(Boolean).join(', ') || '—'}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modals */}
      <ConfirmModal
        isOpen={confirmConvertOpen}
        onClose={() => setConfirmConvertOpen(false)}
        onConfirm={handleExecuteConvert}
        title="Convert Contacts to Customers"
        message={`Create ${convertTargetCount} new Virginia Liquidation customer account(s) in Supabase?${
          sendWelcomeOnConvert
            ? ' Each new customer will also receive a branded Welcome & Password Setup email via Resend.'
            : ' Accounts will be created silently (no automatic email sent).'
        }`}
        confirmText={`Convert ${convertTargetCount}`}
        variant="primary"
      />

      <ConfirmModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteSelectedLibrary}
        title="Delete Saved Contacts"
        message={`Remove ${selectedLibraryIds.size} contact(s) from your saved CSV library? Registered Customer accounts will NOT be affected.`}
        confirmText="Delete Contacts"
        variant="danger"
      />
    </div>
  )
}

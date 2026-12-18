'use client'

import { useShow, useList, useNavigation } from "@refinedev/core"
import {
  ArrowLeft,
  Mail,
  Shield,
  Calendar,
  BadgeCheck,
  ShieldAlert,
  History,
  Gavel,
  MapPin,
  Phone,
  DollarSign,
  Truck,
  FileText,
  Eye,
  CreditCard,
  Clock,
  Edit,
  ExternalLink,
  Copy,
  Check,
  CheckCircle2,
  Loader2,
  User,
  Ticket,
  Sparkles,
  Package,
} from "lucide-react"
import { cn, formatEventDate } from "@/lib/utils"
import Link from "next/link"
import { useMemo, useState } from "react"
import { format, formatDistanceToNow } from "date-fns"
import { Modal } from "./Modal"
import { adminUpdateUser } from "@/app/actions/users"
import { toast } from "sonner"

type BidFilter = "all" | "active" | "won" | "outbid"

function getInitials(name?: string | null, email?: string | null) {
  const source = (name || email || "?").trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export const UserShow = () => {
  const { show } = useNavigation()
  const [bidFilter, setBidFilter] = useState<BidFilter>("all")
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const result = useShow({
    resource: "profiles",
  })

  // SÉCURISATION REFINE v5
  const queryResult = (result as any)?.queryResult || (result as any)?.query
  const { data, isLoading } = queryResult || {}
  const record = data?.data

  // 1. Fetch ALL bids for this user, newest first
  const bidsResult = useList({
    resource: "bids",
    filters: [{ field: "user_id", operator: "eq", value: record?.id }],
    sorters: [{ field: "created_at", order: "desc" }],
    pagination: { mode: "off" },
    meta: { select: "*, auctions(id, title, lot_number, status, current_price)" },
    queryOptions: { enabled: !!record?.id },
    liveMode: "auto",
  })
  const bids = (bidsResult as any)?.query?.data?.data || []

  // 2. Fetch ALL sales (consolidated + legacy), newest first
  const salesResult = useList({
    resource: "sales",
    filters: [{ field: "winner_id", operator: "eq", value: record?.id }],
    sorters: [{ field: "created_at", order: "desc" }],
    pagination: { mode: "off" },
    meta: {
      select:
        "*, event:auction_events(id, title), auction:auctions(id, title, lot_number), sale_items(id, hammer_price, status, auction:auctions(id, title, lot_number)), pickup_slot:pickup_slots(id, start_at, end_at)",
    },
    queryOptions: { enabled: !!record?.id },
    liveMode: "auto",
  })
  const sales = (salesResult as any)?.query?.data?.data || []

  // 3. Fetch event registrations / deposit holds, newest first
  const registrationsResult = useList({
    resource: "event_registrations",
    filters: [{ field: "user_id", operator: "eq", value: record?.id }],
    sorters: [{ field: "created_at", order: "desc" }],
    pagination: { mode: "off" },
    meta: {
      select: "*, auction_events(id, title, status, deposit_amount)",
    },
    queryOptions: { enabled: !!record?.id },
  })
  const registrations = (registrationsResult as any)?.query?.data?.data || []

  const filteredBids = useMemo(() => {
    if (bidFilter === "all") return bids
    return bids.filter((b: any) => b.status === bidFilter)
  }, [bids, bidFilter])

  const copyToClipboard = async (label: string, value?: string | null) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopiedField(label)
      toast.success(`${label} copied`)
      setTimeout(() => setCopiedField(null), 1500)
    } catch {
      toast.error("Failed to copy")
    }
  }

  const handleEditSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!record?.id) return
    setSaving(true)
    const formData = new FormData(e.currentTarget)
    const res = await adminUpdateUser(record.id, {
      full_name: formData.get("full_name") as string,
      phone: formData.get("phone") as string,
      address_line: formData.get("address_line") as string,
      city: formData.get("city") as string,
      state: formData.get("state") as string,
      zip_code: formData.get("zip_code") as string,
      role: formData.get("role") as string,
      is_verified: formData.get("is_verified") === "true",
    })
    if (res.success) {
      toast.success("Account updated successfully")
      setIsEditOpen(false)
      queryResult?.refetch?.()
    } else {
      toast.error(res.error || "Failed to update account")
    }
    setSaving(false)
  }

  if (isLoading || !queryResult) {
    return (
      <div className="p-20 text-center flex flex-col items-center gap-4">
        <Loader2 className="h-9 w-9 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">
          Assembling User Dossier...
        </p>
      </div>
    )
  }

  if (!record) {
    return (
      <div className="p-20 text-center flex flex-col items-center gap-4">
        <ShieldAlert className="h-10 w-10 text-zinc-300" />
        <p className="text-sm font-bold text-zinc-700">User not found</p>
        <Link
          href="/admin/users"
          className="px-5 py-2.5 bg-zinc-900 text-white rounded-xl text-xs font-bold"
        >
          Back to User Registry
        </Link>
      </div>
    )
  }

  const isStaff =
    record.role === "admin" || record.role === "moderator" || record.role === "logistics"

  const totalSpent = sales
    .filter((s: any) => s.status === "paid")
    .reduce((acc: number, curr: any) => acc + (Number(curr.total_amount) || 0), 0)

  const pendingBalance = sales
    .filter((s: any) => s.status === "pending")
    .reduce((acc: number, curr: any) => acc + (Number(curr.total_amount) || 0), 0)

  const wonLotsCount = sales.reduce((acc: number, sale: any) => {
    const items = Array.isArray(sale.sale_items) ? sale.sale_items : []
    if (items.length > 0) {
      return acc + items.filter((item: any) => item.status !== "refunded").length
    }
    return acc + (sale.auction_id ? 1 : 0)
  }, 0)

  const activeBidsCount = bids.filter((b: any) => b.status === "active").length
  const wonBidsCount = bids.filter((b: any) => b.status === "won").length

  const hasAddress = Boolean(record.address_line || record.city || record.state || record.zip_code)
  const cityStateZip = [
    [record.city, record.state].filter(Boolean).join(", "),
    record.zip_code,
  ]
    .filter(Boolean)
    .join(" ")

  const inputClasses =
    "w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl px-4 text-sm outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all font-medium text-zinc-900"
  const labelClasses = "text-[11px] font-black uppercase tracking-widest text-zinc-400 ml-1 mb-1 block"

  const editAccountModal = (
    <Modal
      isOpen={isEditOpen}
      onClose={() => !saving && setIsEditOpen(false)}
      title={isStaff ? "Edit Team Member & Role" : "Edit Account & Access"}
      maxWidth="max-w-lg"
    >
      <form key={record.id} onSubmit={handleEditSubmit} className="p-6 space-y-4 font-sans not-italic text-zinc-900">
        <div className="bg-zinc-50 px-3.5 py-2.5 rounded-xl border border-zinc-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Mail className="text-zinc-400 shrink-0" size={14} />
            <span className="font-bold text-zinc-700 truncate">{record.email || "No email"}</span>
          </div>
          {!isStaff && (
            <span
              className={cn(
                "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border shrink-0",
                record.default_payment_method_id
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-zinc-100 text-zinc-500 border-zinc-200"
              )}
            >
              {record.default_payment_method_id ? "Card on File" : "No Card Saved"}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className={labelClasses}>Full Name</label>
            <input
              name="full_name"
              defaultValue={record.full_name || ""}
              required
              className={inputClasses}
              placeholder="John Doe"
            />
          </div>
          <div>
            <label className={labelClasses}>Phone</label>
            <input
              name="phone"
              defaultValue={record.phone || ""}
              className={inputClasses}
              placeholder="+1 (703) 000-0000"
            />
          </div>
        </div>

        {!isStaff && (
          <div className="space-y-3 pt-1">
            <div>
              <label className={labelClasses}>Street Address</label>
              <input
                name="address_line"
                defaultValue={record.address_line || ""}
                className={inputClasses}
                placeholder="Street address"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={labelClasses}>City</label>
                <input name="city" defaultValue={record.city || ""} className={inputClasses} placeholder="Beltsville" />
              </div>
              <div>
                <label className={labelClasses}>State</label>
                <input name="state" defaultValue={record.state || ""} className={inputClasses} placeholder="MD" />
              </div>
              <div>
                <label className={labelClasses}>ZIP</label>
                <input name="zip_code" defaultValue={record.zip_code || ""} className={inputClasses} placeholder="20705" />
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3.5 pt-2 border-t border-zinc-100">
          <div>
            <label className={labelClasses}>Account Role</label>
            <select name="role" defaultValue={record.role || "client"} required className={inputClasses}>
              <option value="client">Customer (Client)</option>
              <option value="logistics">Logistics Staff</option>
              <option value="moderator">Moderator</option>
              <option value="admin">Administrator</option>
            </select>
          </div>
          <div>
            <label className={labelClasses}>Verified Badge</label>
            <select
              name="is_verified"
              defaultValue={record.is_verified ? "true" : "false"}
              required
              className={inputClasses}
            >
              <option value="true">Verified</option>
              <option value="false">Unverified</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
          <button
            type="button"
            disabled={saving}
            onClick={() => setIsEditOpen(false)}
            className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-600 text-xs font-bold transition-all"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-zinc-900 hover:bg-primary text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all active:scale-95 shadow-sm disabled:opacity-50"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Shield size={14} />}
            Save Changes
          </button>
        </div>
      </form>
    </Modal>
  )

  if (isStaff) {
    const permissions =
      record.role === "admin"
        ? [
            { label: "Auction Events & Inventory", desc: "Create, sequence, publish & delete events and lots", granted: true },
            { label: "Financials, Invoices & Stripe Refunds", desc: "Generate invoices, collect payments, release holds & issue refunds", granted: true },
            { label: "Warehouse Logistics & QR Verification", desc: "Manage pickup schedules and confirm item release", granted: true },
            { label: "System Settings, Categories & Team", desc: "Configure fees, bidding rules, maintenance mode & staff access", granted: true },
            { label: "Public Marketplace Bidding", desc: "Restricted — staff accounts cannot place public bids", granted: false },
          ]
        : record.role === "logistics"
          ? [
              { label: "Warehouse Logistics & QR Verification", desc: "Scan Gate Passes and confirm customer item pickup", granted: true },
              { label: "Auction Events & Inventory", desc: "Admin only", granted: false },
              { label: "Financials, Invoices & Stripe Refunds", desc: "Admin only", granted: false },
              { label: "System Settings & Team", desc: "Admin only", granted: false },
            ]
          : [
              { label: "Catalog & Bid Moderation", desc: "Review lots and live bidding activity", granted: true },
              { label: "Financials, Invoices & Stripe Refunds", desc: "Admin only", granted: false },
              { label: "System Settings & Team", desc: "Admin only", granted: false },
            ]

    return (
      <div className="space-y-5 font-sans text-zinc-900 pb-16">
        {/* Compact Staff Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200/80 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/admin/settings"
              className="p-2 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl transition-colors text-zinc-500 hover:text-zinc-900 shrink-0"
              title="Back to Settings & Team"
            >
              <ArrowLeft size={17} />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl md:text-2xl font-black tracking-tight text-zinc-900 truncate">
                  {record.full_name || "Team Member"}
                </h1>
                <span
                  className={cn(
                    "inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black border uppercase tracking-wider",
                    record.role === "admin"
                      ? "bg-zinc-900 text-white border-zinc-950"
                      : record.role === "logistics"
                        ? "bg-teal-50 text-teal-700 border-teal-200"
                        : "bg-blue-50 text-blue-700 border-blue-200"
                  )}
                >
                  {record.role}
                </span>
              </div>
              <p className="text-[11px] font-medium text-zinc-400 mt-0.5">
                Internal Team Account • Added{" "}
                {record.created_at ? format(new Date(record.created_at), "MMM d, yyyy") : "Unknown"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsEditOpen(true)}
            className="px-4 py-2 bg-zinc-900 hover:bg-primary text-white rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Edit size={14} /> Edit Role & Details
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Staff Identity & Session */}
          <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
            <h2 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
              <User size={13} className="text-primary" /> Staff Identity
            </h2>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2 py-2 border-b border-zinc-100">
                <span className="text-zinc-400 font-semibold">Email</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard("Email", record.email)}
                  className="font-bold text-zinc-800 hover:text-primary inline-flex items-center gap-1 truncate"
                >
                  {record.email || "—"}
                  {copiedField === "Email" ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} className="text-zinc-300" />}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 py-2 border-b border-zinc-100">
                <span className="text-zinc-400 font-semibold">Phone</span>
                <span className="font-bold text-zinc-800">{record.phone || "Not set"}</span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2 border-b border-zinc-100">
                <span className="text-zinc-400 font-semibold">Account ID</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard("User ID", record.id)}
                  className="font-mono text-[11px] font-bold text-zinc-600 hover:text-primary inline-flex items-center gap-1"
                >
                  {record.id.slice(0, 12)}…
                  {copiedField === "User ID" ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} className="text-zinc-300" />}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-zinc-400 font-semibold">Last Sign-In</span>
                <span className="font-bold text-zinc-700">
                  {record.last_sign_in_at
                    ? formatDistanceToNow(new Date(record.last_sign_in_at), { addSuffix: true })
                    : "Never"}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Permissions & Access Scope */}
          <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                <Shield size={13} className="text-primary" /> Role Permissions &amp; Access Scope
              </h2>
              <span className="text-[10px] font-bold uppercase text-zinc-400">
                Role: <strong className="text-zinc-800">{record.role}</strong>
              </span>
            </div>

            <div className="divide-y divide-zinc-100">
              {permissions.map((perm) => (
                <div key={perm.label} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-zinc-900">{perm.label}</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">{perm.desc}</p>
                  </div>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border shrink-0",
                      perm.granted
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-zinc-100 text-zinc-400 border-zinc-200"
                    )}
                  >
                    {perm.granted ? "Allowed" : "Restricted"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {editAccountModal}
      </div>
    )
  }

  return (
    <div className="space-y-6 font-sans text-zinc-900 pb-20">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-200/80 pb-6">
        <div className="flex items-center gap-4">
          <Link
            href="/admin/users"
            className="p-2.5 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl transition-colors text-zinc-500 hover:text-zinc-900 shrink-0"
            title="Back to User Registry"
          >
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl md:text-3xl font-black tracking-tight text-zinc-900 truncate">
                {record.full_name || "Anonymous User"}
              </h1>
              <span
                className={cn(
                  "inline-flex items-center px-2.5 py-0.5 rounded-lg text-[10px] font-black border uppercase tracking-wider",
                  record.role === "admin"
                    ? "bg-zinc-900 text-white border-zinc-950"
                    : record.role === "logistics"
                      ? "bg-teal-50 text-teal-700 border-teal-200"
                      : record.role === "moderator"
                        ? "bg-blue-50 text-blue-700 border-blue-200"
                        : "bg-zinc-100 text-zinc-600 border-zinc-200"
                )}
              >
                {record.role}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400 mt-1">
              <button
                type="button"
                onClick={() => copyToClipboard("User ID", record.id)}
                className="inline-flex items-center gap-1 font-mono hover:text-zinc-700 transition-colors"
                title="Copy full UUID"
              >
                ID: #{record.id.slice(0, 8)}
                {copiedField === "User ID" ? (
                  <Check size={12} className="text-emerald-600" />
                ) : (
                  <Copy size={11} />
                )}
              </button>
              {record.created_at && (
                <span>
                  • Joined {formatDistanceToNow(new Date(record.created_at), { addSuffix: true })} (
                  {format(new Date(record.created_at), "MMM d, yyyy")})
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          {isStaff ? (
            <div className="bg-zinc-100 text-zinc-600 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border border-zinc-200 flex items-center gap-1.5">
              <Shield size={14} /> Internal Staff
            </div>
          ) : record.is_verified ? (
            <div className="bg-emerald-50 text-emerald-700 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border border-emerald-200/70 flex items-center gap-1.5">
              <BadgeCheck size={15} /> Verified Bidder
            </div>
          ) : (
            <div className="bg-amber-50 text-amber-700 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border border-amber-200/70 flex items-center gap-1.5">
              <ShieldAlert size={15} /> Setup Needed
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsEditOpen(true)}
            className="px-4 py-2 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-xl text-xs font-bold text-zinc-700 flex items-center gap-1.5 transition-all"
          >
            <Edit size={14} /> Edit Access
          </button>

          <Link
            href={`/profile/${record.id}`}
            target="_blank"
            className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
          >
            <ExternalLink size={14} /> Client View
          </Link>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Sidebar: Identity, Contact, Billing & Activity Timestamps */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-zinc-200 rounded-3xl p-6 shadow-sm space-y-6">
            {/* Avatar & Quick Summary */}
            <div className="flex items-center gap-4">
              <div
                className={cn(
                  "h-16 w-16 rounded-2xl flex items-center justify-center text-xl font-black shrink-0 border",
                  isStaff
                    ? "bg-zinc-900 text-white border-zinc-900"
                    : record.is_verified
                      ? "bg-teal-50 text-primary border-teal-100"
                      : "bg-zinc-100 text-zinc-500 border-zinc-200"
                )}
              >
                {getInitials(record.full_name, record.email)}
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-zinc-900 truncate">
                  {record.full_name || "Anonymous"}
                </h2>
                <p className="text-xs text-zinc-400 truncate">{record.email || "No email"}</p>
              </div>
            </div>

            {/* Contact Details */}
            <div className="space-y-4 border-t border-zinc-100 pt-5">
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                Contact Information
              </p>

              <div className="flex items-start gap-3">
                <div className="p-2 bg-zinc-50 rounded-xl text-zinc-400 shrink-0">
                  <Mail size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Email</p>
                  {record.email ? (
                    <div className="flex items-center gap-2">
                      <a
                        href={`mailto:${record.email}`}
                        className="text-sm font-semibold text-zinc-800 hover:text-primary break-all"
                      >
                        {record.email}
                      </a>
                      <button
                        type="button"
                        onClick={() => copyToClipboard("Email", record.email)}
                        className="text-zinc-300 hover:text-zinc-600 shrink-0"
                        title="Copy email"
                      >
                        {copiedField === "Email" ? (
                          <Check size={13} className="text-emerald-600" />
                        ) : (
                          <Copy size={13} />
                        )}
                      </button>
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-400">Not provided</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 bg-zinc-50 rounded-xl text-zinc-400 shrink-0">
                  <Phone size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Phone</p>
                  {record.phone ? (
                    <a
                      href={`tel:${record.phone}`}
                      className="text-sm font-semibold text-zinc-800 hover:text-primary"
                    >
                      {record.phone}
                    </a>
                  ) : (
                    <p className="text-sm text-zinc-400">Not provided</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 bg-zinc-50 rounded-xl text-zinc-400 shrink-0">
                  <MapPin size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Address</p>
                  {hasAddress ? (
                    <div className="text-sm font-medium text-zinc-700 leading-snug">
                      {record.address_line && <p>{record.address_line}</p>}
                      {cityStateZip && <p>{cityStateZip}</p>}
                      <p className="text-xs text-zinc-400">{record.country || "USA"}</p>
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-400">Not provided</p>
                  )}
                </div>
              </div>
            </div>

            {/* Account & Payment Metadata */}
            <div className="space-y-3 border-t border-zinc-100 pt-5">
              <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                Account & Billing Readiness
              </p>

              <div className="bg-zinc-50 border border-zinc-100 rounded-2xl p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500 flex items-center gap-1.5">
                    <CreditCard size={13} className="text-zinc-400" /> Payment Method
                  </span>
                  {record.default_payment_method_id ? (
                    <span className="font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 size={13} /> Card on file
                    </span>
                  ) : (
                    <span className="font-semibold text-amber-600">No card saved</span>
                  )}
                </div>

                {record.stripe_customer_id && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500">Stripe Customer</span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard("Stripe ID", record.stripe_customer_id)}
                      className="font-mono text-[11px] font-semibold text-zinc-700 hover:text-primary inline-flex items-center gap-1"
                    >
                      {record.stripe_customer_id}
                      {copiedField === "Stripe ID" ? (
                        <Check size={11} className="text-emerald-600" />
                      ) : (
                        <Copy size={11} className="text-zinc-400" />
                      )}
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200/60">
                  <span className="text-zinc-500 flex items-center gap-1.5">
                    <Calendar size={13} className="text-zinc-400" /> Registered
                  </span>
                  <span className="font-semibold text-zinc-800">
                    {record.created_at
                      ? format(new Date(record.created_at), "MMM d, yyyy • h:mm a")
                      : "Unknown"}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500 flex items-center gap-1.5">
                    <Clock size={13} className="text-zinc-400" /> Last Sign In
                  </span>
                  <span className="font-semibold text-zinc-800">
                    {record.last_sign_in_at
                      ? formatDistanceToNow(new Date(record.last_sign_in_at), { addSuffix: true })
                      : "Never"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Event Registrations & Deposits */}
          <div className="bg-white border border-zinc-200 rounded-3xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 bg-zinc-50/50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ticket size={16} className="text-zinc-400" />
                <h3 className="text-xs font-black uppercase tracking-widest text-zinc-800">
                  Event Registrations
                </h3>
              </div>
              <span className="text-[11px] font-bold text-zinc-400">{registrations.length}</span>
            </div>

            {registrations.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-zinc-400">
                No event deposit authorizations yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 max-h-72 overflow-y-auto">
                {registrations.map((reg: any) => (
                  <div key={reg.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      {reg.auction_events?.id ? (
                        <button
                          type="button"
                          onClick={() => show("auction_events", reg.auction_events.id)}
                          className="text-xs font-bold text-zinc-800 hover:text-primary truncate block max-w-[200px] text-left"
                        >
                          {reg.auction_events.title}
                        </button>
                      ) : (
                        <p className="text-xs font-bold text-zinc-600">Event removed</p>
                      )}
                      <p className="text-[10px] text-zinc-400 mt-0.5">
                        {reg.created_at ? format(new Date(reg.created_at), "MMM d, yyyy") : ""}
                        {reg.auction_events?.deposit_amount != null &&
                          ` • $${Number(reg.auction_events.deposit_amount).toLocaleString()} hold`}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border shrink-0",
                        reg.status === "captured"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : reg.status === "authorized"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-zinc-100 text-zinc-500 border-zinc-200"
                      )}
                    >
                      {reg.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Main Content: KPIs, Invoices & Bid Stream */}
        <div className="lg:col-span-8 space-y-6">
          {/* KPI Row */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200 rounded-3xl p-5 shadow-sm">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="p-2 bg-teal-50 rounded-xl text-primary">
                  <Gavel size={18} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Bids Placed
                </span>
              </div>
              <p className="text-3xl font-black text-zinc-900 tracking-tight">{bids.length}</p>
              <p className="text-[11px] font-semibold text-zinc-400 mt-1">
                {activeBidsCount} active • {wonBidsCount} won
              </p>
            </div>

            <div className="bg-white border border-zinc-200 rounded-3xl p-5 shadow-sm">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="p-2 bg-emerald-50 rounded-xl text-emerald-600">
                  <Package size={18} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Lots Won
                </span>
              </div>
              <p className="text-3xl font-black text-zinc-900 tracking-tight">{wonLotsCount}</p>
              <p className="text-[11px] font-semibold text-zinc-400 mt-1">
                Across {sales.length} invoice(s)
              </p>
            </div>

            <div className="bg-white border border-zinc-200 rounded-3xl p-5 shadow-sm">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="p-2 bg-amber-50 rounded-xl text-amber-600">
                  <FileText size={18} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Balance Due
                </span>
              </div>
              <p
                className={cn(
                  "text-3xl font-black tracking-tight tabular-nums",
                  pendingBalance > 0 ? "text-amber-600" : "text-zinc-900"
                )}
              >
                ${pendingBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] font-semibold text-zinc-400 mt-1">
                {sales.filter((s: any) => s.status === "pending").length} unpaid invoice(s)
              </p>
            </div>

            <div className="bg-zinc-900 rounded-3xl p-5 shadow-lg shadow-zinc-200/70 text-white relative overflow-hidden">
              <div className="relative z-10">
                <div className="flex items-center gap-2.5 mb-3">
                  <div className="p-2 bg-white/10 rounded-xl text-primary">
                    <DollarSign size={18} />
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-white/50">
                    Total Paid
                  </span>
                </div>
                <p className="text-3xl font-black tracking-tight tabular-nums">
                  ${totalSpent.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </p>
                <p className="text-[11px] font-medium text-white/50 mt-1">
                  {sales.filter((s: any) => s.status === "paid").length} settled invoice(s)
                </p>
              </div>
              <div className="absolute -bottom-6 -right-6 h-24 w-24 bg-primary/20 blur-2xl rounded-full" />
            </div>
          </div>

          {/* Acquisition & Invoice Log (supports consolidated sale_items + legacy) */}
          <div className="bg-white border border-zinc-200 rounded-3xl shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-zinc-100 bg-zinc-50/50 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <FileText size={18} className="text-zinc-400" />
                <h3 className="text-xs font-black uppercase tracking-widest text-zinc-900">
                  Invoices & Logistics ({sales.length})
                </h3>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Newest first
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[640px]">
                <thead>
                  <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/30 uppercase text-[10px] tracking-widest">
                    <th className="px-6 py-3.5">Invoice & Event / Lots</th>
                    <th className="px-6 py-3.5">Pickup Status</th>
                    <th className="px-6 py-3.5 text-right">Amount & Status</th>
                    <th className="px-6 py-3.5 text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {sales.map((sale: any) => {
                    const items = Array.isArray(sale.sale_items) ? sale.sale_items : []
                    const itemCount = items.length > 0 ? items.length : sale.auction ? 1 : 0
                    const primaryLabel =
                      sale.event?.title ||
                      sale.auction?.title ||
                      items[0]?.auction?.title ||
                      "Auction Purchase"

                    return (
                      <tr key={sale.id} className="hover:bg-zinc-50/60 transition-colors group">
                        <td className="px-6 py-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => show("sales", sale.id)}
                                className="font-black text-zinc-900 hover:text-primary transition-colors text-xs"
                              >
                                {sale.invoice_number}
                              </button>
                              <span className="text-[10px] font-semibold text-zinc-400">
                                {sale.created_at
                                  ? format(new Date(sale.created_at), "MMM d, yyyy")
                                  : ""}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-zinc-600 truncate max-w-[260px]">
                              {primaryLabel}
                            </p>
                            {itemCount > 0 && (
                              <p className="text-[10px] font-bold text-zinc-400">
                                {itemCount} {itemCount === 1 ? "lot" : "lots"}
                                {items.length === 1 && items[0]?.auction?.lot_number
                                  ? ` • Lot #${items[0].auction.lot_number}`
                                  : ""}
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="px-6 py-4">
                          {sale.collected_at ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-bold">
                              <Truck size={12} /> Collected{" "}
                              {format(new Date(sale.collected_at), "MMM d")}
                            </span>
                          ) : sale.pickup_slot ? (
                            <div className="flex items-center gap-1.5 text-teal-700 font-semibold text-xs">
                              <Calendar size={13} className="shrink-0" />
                              <span>{formatEventDate(sale.pickup_slot.start_at)}</span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-zinc-400">Not scheduled</span>
                          )}
                        </td>

                        <td className="px-6 py-4 text-right">
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-black text-zinc-900 tabular-nums text-sm">
                              ${Number(sale.total_amount).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </span>
                            <span
                              className={cn(
                                "text-[9px] font-black uppercase px-2 py-0.5 rounded-md border tracking-wider",
                                sale.status === "paid"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : sale.status === "refunded" || sale.status === "cancelled"
                                    ? "bg-zinc-100 text-zinc-500 border-zinc-200"
                                    : "bg-amber-50 text-amber-700 border-amber-200"
                              )}
                            >
                              {sale.status}
                            </span>
                          </div>
                        </td>

                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => show("sales", sale.id)}
                            className="p-2 bg-zinc-50 hover:bg-zinc-900 text-zinc-500 hover:text-white rounded-xl transition-all"
                            title="Open Invoice"
                          >
                            <Eye size={16} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}

                  {sales.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-xs font-medium text-zinc-400">
                        No invoices generated for this user yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bidding History (sorted newest-first with status tabs) */}
          <div className="bg-white border border-zinc-200 rounded-3xl shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-zinc-100 bg-zinc-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <History size={18} className="text-zinc-400" />
                <h3 className="text-xs font-black uppercase tracking-widest text-zinc-900">
                  Bidding History ({bids.length})
                </h3>
              </div>

              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-zinc-200 self-start sm:self-auto">
                {(
                  [
                    ["all", `All (${bids.length})`],
                    ["active", `Active (${activeBidsCount})`],
                    ["won", `Won (${wonBidsCount})`],
                    ["outbid", "Outbid"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setBidFilter(key)}
                    className={cn(
                      "px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all whitespace-nowrap",
                      bidFilter === key
                        ? "bg-zinc-900 text-white shadow-sm"
                        : "text-zinc-500 hover:text-zinc-900"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[420px] overflow-y-auto">
              {filteredBids.length === 0 ? (
                <div className="py-12 text-center text-xs font-medium text-zinc-400">
                  {bids.length === 0
                    ? "This user has not placed any bids yet."
                    : `No ${bidFilter} bids found.`}
                </div>
              ) : (
                <table className="w-full text-left">
                  <tbody className="divide-y divide-zinc-100">
                    {filteredBids.map((bid: any) => (
                      <tr key={bid.id} className="hover:bg-zinc-50/60 transition-colors">
                        <td className="px-6 py-3.5">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              {bid.auctions?.lot_number && (
                                <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[10px] font-mono font-bold shrink-0">
                                  #{bid.auctions.lot_number}
                                </span>
                              )}
                              {bid.auction_id ? (
                                <button
                                  type="button"
                                  onClick={() => show("auctions", bid.auction_id)}
                                  className="font-bold text-zinc-900 hover:text-primary transition-colors text-xs text-left line-clamp-1"
                                >
                                  {bid.auctions?.title || "Lot"}
                                </button>
                              ) : (
                                <span className="font-bold text-zinc-600 text-xs">Deleted Lot</span>
                              )}
                              {bid.is_auto && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[9px] font-bold uppercase shrink-0"
                                  title="Automatic proxy bid"
                                >
                                  <Sparkles size={10} /> Auto
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-400">
                              {bid.created_at
                                ? `${formatDistanceToNow(new Date(bid.created_at), { addSuffix: true })} • ${format(new Date(bid.created_at), "MMM d, yyyy h:mm a")}`
                                : ""}
                            </p>
                          </div>
                        </td>

                        <td className="px-6 py-3.5 text-right whitespace-nowrap">
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-baseline gap-2">
                              <span className="font-black text-zinc-900 tabular-nums text-sm">
                                ${Number(bid.amount).toLocaleString()}
                              </span>
                              {bid.max_amount && Number(bid.max_amount) > Number(bid.amount) && (
                                <span className="text-[10px] font-bold text-primary">
                                  Max ${Number(bid.max_amount).toLocaleString()}
                                </span>
                              )}
                            </div>
                            <span
                              className={cn(
                                "text-[9px] font-black uppercase px-2 py-0.5 rounded-md border tracking-wider",
                                bid.status === "active"
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : bid.status === "won"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-zinc-100 text-zinc-500 border-zinc-200"
                              )}
                            >
                              {bid.status}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Edit Access Modal */}
      {editAccountModal}
    </div>
  )
}

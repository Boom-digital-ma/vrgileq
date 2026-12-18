'use client'

import { useList, useTable, useNavigation, useDelete } from "@refinedev/core"
import {
  BadgeCheck,
  ShieldAlert,
  User,
  UserPlus,
  Search,
  Plus,
  Trash2,
  Loader2,
  Eye,
  Mail,
  Key,
  Save,
  ArrowLeft,
  ArrowRight,
  Edit,
  Shield,
  Phone,
  MapPin,
  Gavel,
  FileText,
  CreditCard,
  Clock,
  Activity,
  ArrowUpDown,
  X,
  Users,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useMemo, useState } from "react"
import { Modal, ConfirmModal } from "./Modal"
import { EmailCampaignModal } from "./EmailCampaignModal"
import { adminCreateUser, adminUpdateUser } from "@/app/actions/users"
import { toast } from "sonner"
import {
  differenceInHours,
  format,
  formatDistanceToNow,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from "date-fns"

type RegistrationPeriod = "day" | "thisMonth" | "lastMonth" | "all"
type SortOption = "created_desc" | "created_asc" | "signin_desc" | "name_asc"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const SORT_MAP: Record<SortOption, { field: string; order: "asc" | "desc" }> = {
  created_desc: { field: "created_at", order: "desc" },
  created_asc: { field: "created_at", order: "asc" },
  signin_desc: { field: "last_sign_in_at", order: "desc" },
  name_asc: { field: "full_name", order: "asc" },
}

function getInitials(name?: string | null, email?: string | null) {
  const source = (name || email || "?").trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export const UserList = ({
  audience = "customers",
  embedded = false,
}: {
  audience?: "customers" | "team"
  embedded?: boolean
} = {}) => {
  const isTeam = audience === "team"
  const [registrationPeriod, setRegistrationPeriod] = useState<RegistrationPeriod>("thisMonth")
  const [sortOption, setSortOption] = useState<SortOption>("created_desc")
  const [searchQuery, setSearchQuery] = useState("")
  const [roleFilter, setRoleFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")

  const permanentFilters = useMemo(
    () =>
      isTeam
        ? [{ field: "role", operator: "ne" as const, value: "client" }]
        : [{ field: "role", operator: "eq" as const, value: "client" }],
    [isTeam]
  )

  const result = useTable({
    resource: "profiles",
    filters: {
      permanent: permanentFilters,
    },
    pagination: { pageSize: isTeam ? 25 : 25 },
    sorters: {
      initial: [{ field: "created_at", order: "desc" }],
    },
    syncWithLocation: !embedded,
    meta: {
      select: "*, bids(count), sales(count)",
    },
    liveMode: "auto",
  })

  // Lightweight full directory metrics for accurate KPI cards (customers only)
  const metricsResult = useList({
    resource: "profiles",
    meta: {
      select: "id, role, is_verified, default_payment_method_id, created_at, last_sign_in_at",
    },
    pagination: { mode: "off" },
    queryOptions: { enabled: !isTeam },
    liveMode: "auto",
  })

  const tableQuery = (result as any).tableQuery
  const profiles = tableQuery?.data?.data || []
  const totalRecords: number = tableQuery?.data?.total ?? profiles.length
  const isLoading = tableQuery?.isLoading
  const isFetching = tableQuery?.isFetching

  const allProfiles = (metricsResult as any)?.query?.data?.data || []

  const {
    current,
    setCurrent,
    currentPage,
    setCurrentPage,
    pageSize = 25,
    setPageSize,
    pageCount,
    setFilters,
    setSorters,
  } = result as any

  // Safety aliasing for Refine v5 inconsistencies
  const activePage = currentPage || current || 1
  const goToPage = setCurrentPage || setCurrent

  const { show } = useNavigation()
  const { mutate: deleteRecord } = useDelete()

  // Compute KPI metrics from the lightweight query
  const metrics = useMemo(() => {
    const now = new Date()
    const clients = allProfiles.filter((p: any) => p.role === "client")
    const verifiedClients = clients.filter((p: any) => Boolean(p.is_verified))
    const cardReadyClients = clients.filter((p: any) => Boolean(p.default_payment_method_id))

    const periodStart =
      registrationPeriod === "day"
        ? startOfDay(now)
        : registrationPeriod === "thisMonth"
          ? startOfMonth(now)
          : registrationPeriod === "lastMonth"
            ? startOfMonth(subMonths(now, 1))
            : null
    const thisMonthStart = startOfMonth(now)

    const periodRegistrations = clients.filter((p: any) => {
      if (!periodStart) return true
      if (!p.created_at) return false
      const createdAt = new Date(p.created_at)
      if (registrationPeriod === "lastMonth") {
        return createdAt >= periodStart && createdAt < thisMonthStart
      }
      return createdAt >= periodStart
    }).length

    const sevenDaysAgo = subDays(now, 7)
    const activeLast7d = clients.filter(
      (p: any) => p.last_sign_in_at && new Date(p.last_sign_in_at) >= sevenDaysAgo
    ).length

    return {
      totalAll: allProfiles.length,
      totalClients: clients.length,
      verifiedClients: verifiedClients.length,
      cardReadyClients: cardReadyClients.length,
      verifiedPct: clients.length > 0 ? Math.round((verifiedClients.length / clients.length) * 100) : 0,
      periodRegistrations,
      periodStart,
      activeLast7d,
    }
  }, [allProfiles, registrationPeriod])

  // --- MODAL STATES ---
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isCampaignOpen, setIsCampaignOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedProfile, setSelectedProfile] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const handleCreateSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setCreateError(null)
    const formData = new FormData(e.currentTarget)
    const data = {
      email: formData.get("email") as string,
      password: formData.get("password") as string,
      full_name: formData.get("full_name") as string,
      role: (formData.get("role") as string) || (isTeam ? "admin" : "client"),
    }
    const res = await adminCreateUser(data)
    if (res.success) {
      toast.success(isTeam ? "Team member provisioned successfully" : "Customer account created successfully")
      setIsCreateOpen(false)
      tableQuery?.refetch?.()
      ;(metricsResult as any)?.query?.refetch?.()
    } else {
      setCreateError(res.error || "Failed to create user")
    }
    setLoading(false)
  }

  const handleEditClick = (profile: any) => {
    setSelectedId(profile.id)
    setSelectedProfile(profile)
    setIsEditOpen(true)
  }

  const handleEditSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedId) return
    setLoading(true)
    const formData = new FormData(e.currentTarget)
    const data = {
      full_name: formData.get("full_name") as string,
      phone: formData.get("phone") as string,
      address_line: formData.get("address_line") as string,
      city: formData.get("city") as string,
      state: formData.get("state") as string,
      zip_code: formData.get("zip_code") as string,
      role: formData.get("role") as string,
      is_verified: formData.get("is_verified") === "true",
    }
    const res = await adminUpdateUser(selectedId, data)
    if (res.success) {
      toast.success("Account updated successfully")
      setIsEditOpen(false)
      tableQuery?.refetch?.()
      ;(metricsResult as any)?.query?.refetch?.()
    } else {
      toast.error(res.error || "Failed to update account")
    }
    setLoading(false)
  }

  const applyFilters = (query: string, role: string, status: string) => {
    const trimmed = query.trim()
    const filters: any[] = []

    if (trimmed) {
      if (UUID_REGEX.test(trimmed)) {
        filters.push({ field: "id", operator: "eq", value: trimmed })
      } else {
        filters.push({
          operator: "or",
          value: [
            { field: "full_name", operator: "contains", value: trimmed },
            { field: "email", operator: "contains", value: trimmed },
            { field: "phone", operator: "contains", value: trimmed },
            { field: "city", operator: "contains", value: trimmed },
          ],
        })
      }
    }

    if (role) {
      filters.push({ field: "role", operator: "eq", value: role })
    }

    if (status === "verified") {
      filters.push({ field: "is_verified", operator: "eq", value: true })
    } else if (status === "unverified") {
      filters.push({ field: "is_verified", operator: "eq", value: false })
    } else if (status === "has_card") {
      filters.push({ field: "default_payment_method_id", operator: "nnull", value: null })
    }

    setFilters(filters, "replace")
    goToPage?.(1)
  }

  const handleSearch = (val: string) => {
    setSearchQuery(val)
    applyFilters(val, roleFilter, statusFilter)
  }

  const handleRoleChange = (val: string) => {
    setRoleFilter(val)
    applyFilters(searchQuery, val, statusFilter)
  }

  const handleStatusChange = (val: string) => {
    setStatusFilter(val)
    applyFilters(searchQuery, roleFilter, val)
  }

  const handleSortChange = (option: SortOption) => {
    setSortOption(option)
    const { field, order } = SORT_MAP[option]
    setSorters?.([{ field, order }])
    goToPage?.(1)
  }

  const handleResetFilters = () => {
    setSearchQuery("")
    setRoleFilter("")
    setStatusFilter("")
    setFilters([], "replace")
    goToPage?.(1)
  }

  const hasActiveFilters = Boolean(searchQuery || roleFilter || statusFilter)
  const showingFrom = totalRecords === 0 ? 0 : (activePage - 1) * pageSize + 1
  const showingTo = Math.min(activePage * pageSize, totalRecords)

  const inputClasses =
    "w-full h-11 bg-zinc-50 border border-zinc-200 rounded-xl px-4 text-sm outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all font-medium text-zinc-900"
  const labelClasses = "text-[11px] font-black uppercase tracking-widest text-zinc-400 ml-1 mb-1 block"

  if (isLoading) {
    return (
      <div className="p-20 text-center flex flex-col items-center gap-4">
        <Loader2 className="h-10 w-10 text-primary animate-spin" />
        <p className="text-zinc-400 font-bold uppercase tracking-widest text-[10px]">Syncing Directory...</p>
      </div>
    )
  }

  return (
    <div className={cn("space-y-4 text-zinc-900 font-sans", !embedded && "pb-12")}>
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          {embedded ? (
            <h2 className="text-base font-black uppercase tracking-tight">Team & Staff Access</h2>
          ) : (
            <h1 className="text-2xl font-black uppercase tracking-tight">
              {isTeam ? "Team & Staff" : "Customers"}
            </h1>
          )}
          <span className="text-[11px] text-zinc-400 font-bold uppercase tracking-wider">
            {totalRecords.toLocaleString()} {hasActiveFilters ? "matching" : isTeam ? "staff" : "customers"} •{" "}
            {sortOption === "created_desc"
              ? "Newest First"
              : sortOption === "created_asc"
                ? "Oldest First"
                : sortOption === "signin_desc"
                  ? "Recent Sign-In"
                  : "Name (A–Z)"}
          </span>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {!isTeam && (
            <button
              type="button"
              onClick={() => setIsCampaignOpen(true)}
              className="bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-200 px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all flex items-center gap-1.5"
            >
              <Mail size={14} className="text-primary" /> Email Campaign
            </button>
          )}
          <button
            onClick={() => setIsCreateOpen(true)}
            className="bg-zinc-900 hover:bg-zinc-800 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all flex items-center gap-1.5"
          >
            <Plus size={15} /> {isTeam ? "Add Team Member" : "Add Customer"}
          </button>
        </div>
      </div>

      {/* Compact KPI Strip (Customers only) */}
      {!isTeam && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Registrations with period toggle */}
        <div className="lg:col-span-6 bg-white border border-teal-100 rounded-2xl px-4 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-teal-50 text-primary flex items-center justify-center shrink-0">
              <UserPlus size={18} />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <p className="text-xl font-black tracking-tight text-zinc-900 leading-none">{metrics.periodRegistrations}</p>
                <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                  {registrationPeriod === "day"
                    ? "Today"
                    : registrationPeriod === "thisMonth"
                      ? "This Month"
                      : registrationPeriod === "lastMonth"
                        ? "Last Month"
                        : "All-Time"}{" "}
                  Signups
                </p>
              </div>
              <p className="text-[10px] font-semibold text-teal-700 mt-0.5">
                {metrics.periodStart
                  ? registrationPeriod === "lastMonth"
                    ? format(metrics.periodStart, "MMMM yyyy")
                    : `Since ${format(metrics.periodStart, "MMM d, yyyy")}`
                  : "All client accounts"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-0.5 bg-zinc-50 p-0.5 rounded-lg border border-zinc-100 sm:ml-auto overflow-x-auto">
            {(
              [
                ["day", "Day"],
                ["thisMonth", "Month"],
                ["lastMonth", "Last Mo"],
                ["all", "All"],
              ] as const
            ).map(([period, label]) => (
              <button
                key={period}
                onClick={() => setRegistrationPeriod(period)}
                className={cn(
                  "px-2 py-1 rounded-md text-[9px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
                  registrationPeriod === period
                    ? "bg-zinc-900 text-white shadow-sm"
                    : "text-zinc-400 hover:text-zinc-900"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Verified / Bidding Ready */}
        <div className="lg:col-span-3 bg-white border border-zinc-200 rounded-2xl px-4 py-3 shadow-sm flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <BadgeCheck size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <p className="text-xl font-black tracking-tight text-zinc-900 leading-none">{metrics.verifiedClients}</p>
              <span className="text-[11px] font-bold text-emerald-600">{metrics.verifiedPct}%</span>
              <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">Verified</span>
            </div>
            <p className="text-[10px] font-semibold text-zinc-400 truncate mt-0.5">
              {metrics.cardReadyClients} cards • {metrics.totalClients} clients
            </p>
          </div>
        </div>

        {/* Active Last 7 Days */}
        <div className="lg:col-span-3 bg-white border border-zinc-200 rounded-2xl px-4 py-3 shadow-sm flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-blue-50 text-secondary flex items-center justify-center shrink-0">
            <Activity size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <p className="text-xl font-black tracking-tight text-zinc-900 leading-none">{metrics.activeLast7d}</p>
              <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400">Active 7d</span>
            </div>
            <p className="text-[10px] font-semibold text-zinc-400 truncate mt-0.5">Recent client sign-ins</p>
          </div>
        </div>
      </div>
      )}

      {/* Compact Filters & Sorting Bar */}
      <div className="bg-white px-3 py-2.5 rounded-2xl border border-zinc-200 shadow-sm flex flex-col xl:flex-row items-stretch xl:items-center gap-2">
        <div className="flex-1 flex items-center gap-2 bg-zinc-50 border border-zinc-200/70 rounded-xl px-3 h-9">
          <Search className="text-zinc-400 shrink-0" size={14} />
          <input
            type="text"
            placeholder="Search name, email, phone, city or UUID..."
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            className="flex-1 outline-none text-xs bg-transparent font-sans placeholder:text-zinc-400"
          />
          {searchQuery && (
            <button
              onClick={() => handleSearch("")}
              className="text-zinc-400 hover:text-zinc-700 p-0.5"
              title="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isTeam && (
            <select
              value={roleFilter}
              onChange={(e) => handleRoleChange(e.target.value)}
              aria-label="Filter by role"
              className="h-9 bg-white border border-zinc-200 rounded-xl px-2.5 text-[11px] font-bold text-zinc-700 outline-none focus:ring-2 focus:ring-zinc-900/5 transition-all"
            >
              <option value="">All Staff Roles</option>
              <option value="admin">Admin</option>
              <option value="logistics">Logistics</option>
              <option value="moderator">Moderator</option>
            </select>
          )}

          {!isTeam && (
            <select
              value={statusFilter}
              onChange={(e) => handleStatusChange(e.target.value)}
              aria-label="Filter by verification status"
              className="h-9 bg-white border border-zinc-200 rounded-xl px-2.5 text-[11px] font-bold text-zinc-700 outline-none focus:ring-2 focus:ring-zinc-900/5 transition-all"
            >
              <option value="">All Statuses</option>
              <option value="verified">Verified</option>
              <option value="unverified">Setup Needed</option>
              <option value="has_card">Card On File</option>
            </select>
          )}

          <div className="relative flex items-center">
            <ArrowUpDown size={12} className="absolute left-2.5 text-zinc-400 pointer-events-none" />
            <select
              value={sortOption}
              onChange={(e) => handleSortChange(e.target.value as SortOption)}
              aria-label="Sort users"
              className="h-9 bg-zinc-50 border border-zinc-200 rounded-xl pl-7 pr-2.5 text-[11px] font-bold text-zinc-800 outline-none focus:ring-2 focus:ring-zinc-900/5 transition-all"
            >
              <option value="created_desc">Newest First</option>
              <option value="created_asc">Oldest First</option>
              <option value="signin_desc">Recent Sign-In</option>
              <option value="name_asc">Name (A–Z)</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="h-9 px-2.5 flex items-center gap-1 bg-rose-50 text-rose-600 border border-rose-100 rounded-xl hover:bg-rose-100 transition-all text-[11px] font-bold shrink-0"
              title="Reset all filters"
            >
              <X size={13} /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Compact Directory Table */}
      <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden text-xs font-sans relative">
        {isFetching && !isLoading && (
          <div className="absolute top-2 right-3 z-10 flex items-center gap-1 bg-white/90 backdrop-blur px-2 py-0.5 rounded-full border border-zinc-200 text-[10px] font-bold text-zinc-500 shadow-sm">
            <Loader2 size={11} className="animate-spin text-primary" /> Updating...
          </div>
        )}

        <div className="overflow-x-auto">
          <table className={cn("w-full text-left", isTeam ? "min-w-[680px]" : "min-w-[820px]")}>
            <thead>
              <tr className="text-zinc-400 font-bold border-b border-zinc-100 bg-zinc-50/70 text-[10px] uppercase tracking-widest">
                <th className="px-3.5 py-2.5">{isTeam ? "Team Member & Role" : "Customer"}</th>
                <th className="px-3.5 py-2.5">Contact</th>
                {isTeam ? (
                  <th className="px-3.5 py-2.5">Access Scope</th>
                ) : (
                  <>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5">Activity</th>
                  </>
                )}
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleSortChange(sortOption === "created_desc" ? "created_asc" : "created_desc")
                    }
                    className="inline-flex items-center gap-1 hover:text-zinc-900 transition-colors uppercase"
                  >
                    {isTeam ? "Added" : "Registered"}
                    <ArrowUpDown
                      size={11}
                      className={cn(
                        sortOption === "created_desc" || sortOption === "created_asc"
                          ? "text-primary"
                          : "text-zinc-300"
                      )}
                    />
                  </button>
                </th>
                <th className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleSortChange("signin_desc")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 transition-colors uppercase"
                  >
                    Last Sign In
                    <ArrowUpDown
                      size={11}
                      className={cn(sortOption === "signin_desc" ? "text-primary" : "text-zinc-300")}
                    />
                  </button>
                </th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-zinc-100">
              {profiles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-2 text-zinc-400">
                      <Users size={20} className="text-zinc-300" />
                      <p className="text-xs font-bold text-zinc-700">No users found</p>
                      {hasActiveFilters && (
                        <button
                          onClick={handleResetFilters}
                          className="mt-1 px-3 py-1.5 bg-zinc-900 text-white rounded-lg text-[11px] font-bold hover:bg-zinc-800 transition-all"
                        >
                          Clear Filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                profiles.map((profile: any) => {
                  const isStaff =
                    profile.role === "admin" ||
                    profile.role === "moderator" ||
                    profile.role === "logistics"
                  const isNew =
                    profile.created_at &&
                    differenceInHours(new Date(), new Date(profile.created_at)) <= 24
                  const bidCount = profile.bids?.[0]?.count ?? 0
                  const saleCount = profile.sales?.[0]?.count ?? 0
                  const locationText = [profile.city, profile.state].filter(Boolean).join(", ")

                  return (
                    <tr
                      key={profile.id}
                      className="hover:bg-zinc-50/70 transition-colors group text-zinc-900"
                    >
                      {/* 1. User & Role */}
                      <td className="px-3.5 py-2">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => show("profiles", profile.id)}
                            className={cn(
                              "h-8 w-8 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0 border transition-all",
                              isStaff
                                ? "bg-zinc-900 text-white border-zinc-900"
                                : profile.is_verified
                                  ? "bg-teal-50 text-primary border-teal-100 group-hover:border-primary/40"
                                  : "bg-zinc-100 text-zinc-500 border-zinc-200/70"
                            )}
                          >
                            {getInitials(profile.full_name, profile.email)}
                          </button>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => show("profiles", profile.id)}
                                className="font-bold text-zinc-900 hover:text-primary transition-colors text-xs truncate max-w-[165px] text-left"
                              >
                                {profile.full_name || "Anonymous"}
                              </button>
                              {isNew && (
                                <span className="px-1 py-0.5 rounded bg-teal-500/15 text-teal-700 text-[8px] font-black uppercase tracking-wider shrink-0">
                                  New
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span
                                className={cn(
                                  "inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-black border uppercase tracking-wider",
                                  profile.role === "admin"
                                    ? "bg-zinc-900 text-white border-zinc-950"
                                    : profile.role === "logistics"
                                      ? "bg-teal-50 text-teal-700 border-teal-200"
                                      : profile.role === "moderator"
                                        ? "bg-blue-50 text-blue-700 border-blue-200"
                                        : "bg-zinc-50 text-zinc-500 border-zinc-200"
                                )}
                              >
                                {profile.role}
                              </span>
                              <span className="text-[9px] text-zinc-400 font-mono">
                                #{profile.id.slice(0, 8)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Contact & Location */}
                      <td className="px-3.5 py-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1 text-zinc-700">
                            <Mail size={11} className="text-zinc-400 shrink-0" />
                            <span className="text-[11px] font-medium truncate max-w-[195px]">
                              {profile.email || "No email"}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 text-[10px] text-zinc-400">
                            {profile.phone && (
                              <span className="inline-flex items-center gap-0.5">
                                <Phone size={10} className="text-zinc-300" />
                                {profile.phone}
                              </span>
                            )}
                            {locationText && (
                              <span className="inline-flex items-center gap-0.5">
                                <MapPin size={10} className="text-zinc-300" />
                                {locationText}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 3 & 4. Access Scope (Team) OR Status + Activity (Customers) */}
                      {isTeam ? (
                        <td className="px-3.5 py-2 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-50 text-zinc-600 border border-zinc-200/70 font-semibold text-[10px]">
                            <Shield size={11} className="text-primary" />
                            {profile.role === "admin"
                              ? "Full Platform Control"
                              : profile.role === "logistics"
                                ? "Warehouse & Gate Pass"
                                : "Catalog Moderation"}
                          </span>
                        </td>
                      ) : (
                        <>
                          <td className="px-3.5 py-2 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-0.5">
                              {profile.is_verified ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 font-bold text-[9px] uppercase tracking-wider">
                                  <BadgeCheck size={11} /> Verified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200/70 font-bold text-[9px] uppercase tracking-wider">
                                  <ShieldAlert size={11} /> Setup Needed
                                </span>
                              )}
                              {profile.default_payment_method_id && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-zinc-500 pl-0.5">
                                  <CreditCard size={10} className="text-primary" /> Card on file
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="px-3.5 py-2 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border",
                                  bidCount > 0
                                    ? "bg-teal-50/70 text-teal-700 border-teal-100"
                                    : "bg-zinc-50 text-zinc-400 border-zinc-100"
                                )}
                                title={`${bidCount} bid(s) placed`}
                              >
                                <Gavel size={11} />
                                {bidCount}
                              </span>
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border",
                                  saleCount > 0
                                    ? "bg-blue-50 text-secondary border-blue-100"
                                    : "bg-zinc-50 text-zinc-400 border-zinc-100"
                                )}
                                title={`${saleCount} invoice(s)`}
                              >
                                <FileText size={11} />
                                {saleCount}
                              </span>
                            </div>
                          </td>
                        </>
                      )}

                      {/* 5. Registered */}
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        {profile.created_at ? (
                          <div>
                            <p className="text-[11px] font-bold text-zinc-800 leading-tight">
                              {formatDistanceToNow(new Date(profile.created_at), { addSuffix: true })}
                            </p>
                            <p className="text-[9px] font-medium text-zinc-400">
                              {format(new Date(profile.created_at), "MMM d, yyyy • h:mm a")}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[11px] text-zinc-300">Unknown</span>
                        )}
                      </td>

                      {/* 6. Last Sign In */}
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        {profile.last_sign_in_at ? (
                          <div>
                            <p className="text-[11px] font-semibold text-zinc-700 leading-tight flex items-center gap-1">
                              <Clock size={10} className="text-zinc-300" />
                              {formatDistanceToNow(new Date(profile.last_sign_in_at), {
                                addSuffix: true,
                              })}
                            </p>
                            <p className="text-[9px] font-medium text-zinc-400">
                              {format(new Date(profile.last_sign_in_at), "MMM d, yyyy • h:mm a")}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[11px] font-medium text-zinc-300">Never</span>
                        )}
                      </td>

                      {/* 7. Actions */}
                      <td className="px-3.5 py-2 text-right whitespace-nowrap">
                        <div className="flex justify-end gap-0.5">
                          <button
                            onClick={() => show("profiles", profile.id)}
                            className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-all"
                            title="View User Dossier"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            onClick={() => handleEditClick(profile)}
                            className="p-1.5 text-zinc-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-all"
                            title="Edit Access & Role"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedId(profile.id)
                              setSelectedProfile(profile)
                              setIsDeleteOpen(true)
                            }}
                            className="p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all"
                            title="Revoke Account"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Compact Footer Pagination Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-2.5 bg-zinc-50/60 border-t border-zinc-100">
          <div className="flex items-center gap-2.5 text-[11px] text-zinc-500">
            <span>
              Showing <strong className="text-zinc-900">{showingFrom}–{showingTo}</strong> of{" "}
              <strong className="text-zinc-900">{totalRecords}</strong> {isTeam ? "team members" : "customers"}
            </span>
            {setPageSize && (
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  goToPage?.(1)
                }}
                aria-label="Rows per page"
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
                className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 transition-all text-[11px] font-bold text-zinc-700 flex items-center gap-1"
              >
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="text-[11px] font-bold text-zinc-600 px-1.5">
                {activePage} / {pageCount}
              </span>
              <button
                disabled={activePage >= pageCount}
                onClick={() => goToPage(activePage + 1)}
                className="px-2.5 py-1 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-40 transition-all text-[11px] font-bold text-zinc-700 flex items-center gap-1"
              >
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* EMAIL CAMPAIGN MODAL (Customers view) */}
      {!isTeam && (
        <EmailCampaignModal
          isOpen={isCampaignOpen}
          onClose={() => setIsCampaignOpen(false)}
        />
      )}

      {/* CREATE MODAL */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title={isTeam ? "Add Team Member" : "Add Customer Account"}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateSubmit} className="p-8 space-y-6 font-sans not-italic">
          {createError && (
            <div className="p-4 bg-rose-50 border border-rose-100 rounded-xl text-rose-600 text-xs font-bold flex items-center gap-2">
              <ShieldAlert size={16} /> {createError}
            </div>
          )}

          <div className="space-y-4 font-sans text-zinc-900">
            <div>
              <label className={labelClasses}>Full Identity Name</label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <input name="full_name" required className={cn(inputClasses, "pl-10")} placeholder="e.g. John Doe" />
              </div>
            </div>

            <div>
              <label className={labelClasses}>Professional Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <input
                  name="email"
                  type="email"
                  required
                  className={cn(inputClasses, "pl-10")}
                  placeholder="name@company.com"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 font-sans">
              <div>
                <label className={labelClasses}>Set Password</label>
                <div className="relative">
                  <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <input
                    name="password"
                    type="password"
                    required
                    className={cn(inputClasses, "pl-10")}
                    placeholder="••••••••"
                  />
                </div>
              </div>
              <div>
                <label className={labelClasses}>Access Role</label>
                {isTeam ? (
                  <select name="role" defaultValue="admin" required className={inputClasses}>
                    <option value="admin">Administrator</option>
                    <option value="logistics">Logistics</option>
                    <option value="moderator">Moderator</option>
                  </select>
                ) : (
                  <select name="role" defaultValue="client" required className={inputClasses}>
                    <option value="client">Customer (Client)</option>
                  </select>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 font-sans">
            <button
              disabled={loading}
              className="bg-zinc-900 text-white px-8 py-3 rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-zinc-800 transition-all active:scale-95 shadow-lg shadow-zinc-200"
            >
              {loading ? <Loader2 size={18} className="animate-spin" /> : <><Save size={18} /> Provision Account</>}
            </button>
          </div>
        </form>
      </Modal>

      {/* EDIT MODAL */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => !loading && setIsEditOpen(false)}
        title={isTeam ? "Edit Team Member" : "Edit Customer & Access"}
        maxWidth="max-w-lg"
      >
        {selectedProfile && (
          <form key={selectedProfile.id} onSubmit={handleEditSubmit} className="p-6 space-y-4 font-sans not-italic text-zinc-900">
            <div className="bg-zinc-50 px-3.5 py-2.5 rounded-xl border border-zinc-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Mail className="text-zinc-400 shrink-0" size={14} />
                <span className="font-bold text-zinc-700 truncate">{selectedProfile.email || "No email"}</span>
              </div>
              {!isTeam && (
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border shrink-0",
                    selectedProfile.default_payment_method_id
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-zinc-100 text-zinc-500 border-zinc-200"
                  )}
                >
                  {selectedProfile.default_payment_method_id ? "Card on File" : "No Card Saved"}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className={labelClasses}>Full Name</label>
                <input
                  name="full_name"
                  defaultValue={selectedProfile.full_name || ""}
                  required
                  className={inputClasses}
                  placeholder="John Doe"
                />
              </div>
              <div>
                <label className={labelClasses}>Phone</label>
                <input
                  name="phone"
                  defaultValue={selectedProfile.phone || ""}
                  className={inputClasses}
                  placeholder="+1 (703) 000-0000"
                />
              </div>
            </div>

            {!isTeam && (
              <div className="space-y-3">
                <div>
                  <label className={labelClasses}>Street Address</label>
                  <input
                    name="address_line"
                    defaultValue={selectedProfile.address_line || ""}
                    className={inputClasses}
                    placeholder="Street address"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className={labelClasses}>City</label>
                    <input name="city" defaultValue={selectedProfile.city || ""} className={inputClasses} placeholder="Beltsville" />
                  </div>
                  <div>
                    <label className={labelClasses}>State</label>
                    <input name="state" defaultValue={selectedProfile.state || ""} className={inputClasses} placeholder="MD" />
                  </div>
                  <div>
                    <label className={labelClasses}>ZIP</label>
                    <input name="zip_code" defaultValue={selectedProfile.zip_code || ""} className={inputClasses} placeholder="20705" />
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3.5 pt-2 border-t border-zinc-100">
              <div>
                <label className={labelClasses}>Account Role</label>
                <select name="role" defaultValue={selectedProfile.role || "client"} required className={inputClasses}>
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
                  defaultValue={selectedProfile.is_verified ? "true" : "false"}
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
                disabled={loading}
                onClick={() => setIsEditOpen(false)}
                className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-600 text-xs font-bold transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 rounded-xl bg-zinc-900 hover:bg-primary text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all active:scale-95 shadow-sm disabled:opacity-50"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Shield size={14} />}
                Save Changes
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={() => {
          if (!selectedId) return
          deleteRecord(
            { resource: "profiles", id: selectedId },
            {
              onSuccess: () => {
                toast.success("User account revoked.")
                tableQuery?.refetch?.()
                ;(metricsResult as any)?.query?.refetch?.()
              },
              onError: (err: any) => {
                toast.error(
                  err?.message?.includes("foreign key") || err?.statusCode === 409
                    ? "Cannot delete user with existing bids or invoices."
                    : err?.message || "Failed to delete user."
                )
              },
            }
          )
        }}
        title="Revoke Access"
        message={`Are you sure you want to remove ${selectedProfile?.full_name || "this user"}? Users with existing invoices or bids cannot be deleted directly.`}
        confirmText="Revoke Account"
        variant="danger"
      />
    </div>
  )
}

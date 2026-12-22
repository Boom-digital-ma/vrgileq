'use client'

import React, { useEffect, useMemo, useState } from "react"
import { useForm } from "@refinedev/core"
import {
  Save,
  Loader2,
  Shield,
  Globe,
  Percent,
  Zap,
  Layers,
  RefreshCw,
  Users,
  AlertTriangle,
  Megaphone,
  Calculator,
  RotateCcw,
  CheckCircle2,
  Sparkles,
  Clock,
} from "lucide-react"
import { cn, calculateNextIncrement } from "@/lib/utils"
import { toast } from "sonner"
import { CategoryList } from "@/components/admin/CategoryList"
import { UserList } from "@/components/admin/UserList"
import { HolidayGarland } from "@/components/layout/HolidayGarland"
import { applyBiddingDefaultsToUnbidLots } from "@/app/actions/lots"

type SettingsTabId = "financials" | "bidding" | "security" | "communications" | "categories" | "team"

interface SettingsDraft {
  buyers_premium: string
  tax_rate: string
  default_deposit: string
  default_starting_bid: string
  min_bid_increment: string
  auto_extend_threshold_mins: string
  auto_extend_duration_mins: string
  maintenance_mode: boolean
  proxy_bidding_enabled: boolean
  maintenance_details: string
  support_email: string
  support_phone: string
  gtm_id: string
  global_announcement: string
  announcement_link: string
  announcement_text: string
  holiday_mode_enabled: boolean
}

const TAB_FIELD_KEYS: Record<Exclude<SettingsTabId, "categories" | "team">, (keyof SettingsDraft)[]> = {
  financials: ["buyers_premium", "tax_rate", "default_deposit"],
  bidding: [
    "default_starting_bid",
    "min_bid_increment",
    "auto_extend_threshold_mins",
    "auto_extend_duration_mins",
  ],
  security: ["maintenance_mode", "proxy_bidding_enabled", "maintenance_details"],
  communications: [
    "support_email",
    "support_phone",
    "gtm_id",
    "global_announcement",
    "announcement_link",
    "announcement_text",
    "holiday_mode_enabled",
  ],
}

function toDraft(settings: any): SettingsDraft {
  return {
    buyers_premium: settings?.buyers_premium != null ? String(settings.buyers_premium) : "15",
    tax_rate: settings?.tax_rate != null ? String(settings.tax_rate) : "0",
    default_deposit: settings?.default_deposit != null ? String(settings.default_deposit) : "0",
    default_starting_bid:
      settings?.default_starting_bid != null ? String(settings.default_starting_bid) : "0.50",
    min_bid_increment:
      settings?.min_bid_increment != null ? String(settings.min_bid_increment) : "0.50",
    auto_extend_threshold_mins:
      settings?.auto_extend_threshold_mins != null ? String(settings.auto_extend_threshold_mins) : "2",
    auto_extend_duration_mins:
      settings?.auto_extend_duration_mins != null ? String(settings.auto_extend_duration_mins) : "2",
    maintenance_mode: Boolean(settings?.maintenance_mode),
    proxy_bidding_enabled: Boolean(settings?.proxy_bidding_enabled),
    maintenance_details: settings?.maintenance_details || "",
    support_email: settings?.support_email || "",
    support_phone: settings?.support_phone || "",
    gtm_id: settings?.gtm_id || "",
    global_announcement: settings?.global_announcement || "",
    announcement_link: settings?.announcement_link || "",
    announcement_text: settings?.announcement_text || "",
    holiday_mode_enabled: Boolean(settings?.holiday_mode_enabled),
  }
}

function ToggleSwitch({
  checked,
  onChange,
  danger = false,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  danger?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-4",
        checked
          ? danger
            ? "bg-rose-600 focus:ring-rose-500/20"
            : "bg-primary focus:ring-primary/20"
          : "bg-zinc-200 focus:ring-zinc-900/10"
      )}
    >
      <span
        className={cn(
          "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
          checked ? "translate-x-5" : "translate-x-0"
        )}
      />
    </button>
  )
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTabId>("financials")
  const [applyingBulk, setApplyingBulk] = useState(false)

  const result = useForm({
    resource: "site_settings",
    action: "edit",
    id: "global",
    redirect: false,
    onMutationSuccess: () => toast.success("Settings saved successfully"),
    onMutationError: (err) => toast.error("Update failed: " + err.message),
  })

  const { onFinish, formLoading } = result
  const queryResult = (result as any).queryResult || (result as any).query
  const settings = (queryResult as any)?.data?.data
  const isInitialLoading = (queryResult as any)?.isLoading

  const savedDraft = useMemo(() => toDraft(settings), [settings])
  const [draft, setDraft] = useState<SettingsDraft>(() => toDraft(settings))

  useEffect(() => {
    if (settings) {
      setDraft(toDraft(settings))
    }
  }, [settings])

  const updateField = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }))
  }

  const isFormTab = activeTab !== "categories" && activeTab !== "team"
  const activeFieldKeys = isFormTab ? TAB_FIELD_KEYS[activeTab] : []

  const isDirty = useMemo(() => {
    if (!isFormTab) return false
    return activeFieldKeys.some((key) => draft[key] !== savedDraft[key])
  }, [isFormTab, activeFieldKeys, draft, savedDraft])

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!isFormTab) return

    const payload: Record<string, any> = {}
    const numericKeys = new Set<keyof SettingsDraft>([
      "buyers_premium",
      "tax_rate",
      "default_deposit",
      "default_starting_bid",
      "min_bid_increment",
      "auto_extend_threshold_mins",
      "auto_extend_duration_mins",
    ])

    for (const key of activeFieldKeys) {
      if (numericKeys.has(key)) {
        const parsed = Number(draft[key])
        payload[key] = Number.isFinite(parsed) ? parsed : 0
      } else {
        payload[key] = draft[key]
      }
    }

    await onFinish(payload)
  }

  const handleReset = () => {
    setDraft((prev) => {
      const next = { ...prev }
      for (const key of activeFieldKeys) {
        ;(next as any)[key] = savedDraft[key]
      }
      return next
    })
  }

  const handleBulkApply = async () => {
    const startVal = Math.max(0, Number(draft.default_starting_bid) || 0.5)
    const incVal = Math.max(0.01, Number(draft.min_bid_increment) || 0.5)

    if (
      !confirm(
        `Update all unbid lots in Draft, Coming Soon, Scheduled & Live events to $${startVal.toFixed(2)} starting bid (min step $${incVal.toFixed(2)})?`
      )
    ) {
      return
    }

    setApplyingBulk(true)
    try {
      // Save bidding settings first if modified so DB defaults match what we apply
      if (isDirty) {
        await handleSave()
      }
      const res = await applyBiddingDefaultsToUnbidLots(startVal, incVal)
      if (!res.success) {
        toast.error(res.error || "Failed to apply defaults")
      } else {
        toast.success(`Updated ${res.updatedCount} unbid lot(s) to $${startVal.toFixed(2)}`)
      }
    } finally {
      setApplyingBulk(false)
    }
  }

  // Live preview calculations
  const previewBp = Math.max(0, Number(draft.buyers_premium) || 0)
  const previewTax = Math.max(0, Number(draft.tax_rate) || 0)
  const sampleHammer = 100
  const sampleBpAmount = Math.round(sampleHammer * (previewBp / 100) * 100) / 100
  const sampleTaxAmount = Math.round((sampleHammer + sampleBpAmount) * (previewTax / 100) * 100) / 100
  const sampleInvoiceTotal = Math.round((sampleHammer + sampleBpAmount + sampleTaxAmount) * 100) / 100

  const bidLadder = useMemo(() => {
    const start = Math.max(0, Number(draft.default_starting_bid) || 0.5)
    const floor = Math.max(0.01, Number(draft.min_bid_increment) || 0.5)
    const steps: number[] = [start]
    let current = start
    for (let i = 0; i < 6; i++) {
      const inc = calculateNextIncrement(current, floor)
      current = Math.round((current + inc) * 100) / 100
      steps.push(current)
    }
    return steps
  }, [draft.default_starting_bid, draft.min_bid_increment])

  const navGroups: Array<{
    label: string
    items: Array<{ id: SettingsTabId; label: string; desc: string; icon: any; badge?: string }>
  }> = [
    {
      label: "Platform",
      items: [
        { id: "financials", label: "Financials", desc: "BP, Tax & Deposit", icon: Percent },
        { id: "bidding", label: "Bidding Engine", desc: "Bids, Steps & Sniping", icon: Zap },
        {
          id: "security",
          label: "Security & Access",
          desc: "Maintenance & Proxy",
          icon: Shield,
          badge: draft.maintenance_mode ? "ON" : undefined,
        },
        { id: "communications", label: "Communications", desc: "Contact, GTM & Banner", icon: Globe },
      ],
    },
    {
      label: "Organization",
      items: [
        { id: "categories", label: "Categories", desc: "Catalog Taxonomy", icon: Layers },
        { id: "team", label: "Team & Roles", desc: "Admin & Staff Access", icon: Users },
      ],
    },
  ]

  const inputBase =
    "w-full h-10 bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 text-sm outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all font-semibold text-zinc-900 placeholder:text-zinc-400"
  const labelBase = "text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5 block"

  return (
    <div className="space-y-4 text-zinc-900 font-sans pb-16">
      {/* Compact Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200/80 pb-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className="text-2xl font-black uppercase tracking-tight">Settings</h1>
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
            Platform Configuration, Categories &amp; Team
          </span>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          {draft.maintenance_mode && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-black uppercase tracking-wider">
              <AlertTriangle size={12} /> Maintenance Active
            </span>
          )}
          <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-zinc-200 rounded-full text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Engine Active
          </div>
        </div>
      </div>

      {queryResult?.isError && (
        <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-semibold flex items-center gap-2">
          <Shield size={14} />
          Site Settings table unavailable — displaying fallback defaults.
        </div>
      )}

      {/* Mobile Horizontal Nav */}
      <div className="lg:hidden bg-white border border-zinc-200 p-1.5 rounded-2xl shadow-sm flex items-center gap-1 overflow-x-auto">
        {navGroups.flatMap((g) => g.items).map((item) => {
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
                isActive ? "bg-zinc-900 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
              )}
            >
              <item.icon size={13} className={isActive ? "text-primary" : "text-zinc-400"} />
              {item.label}
            </button>
          )
        })}
      </div>

      {/* Main 2-Column Stripe-Style Layout */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Vertical Navigation Rail (Desktop) */}
        <aside className="hidden lg:block w-56 shrink-0 sticky top-4 space-y-4">
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400">
                {group.label}
              </p>
              <nav className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = activeTab === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={cn(
                        "w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all",
                        isActive
                          ? "bg-zinc-900 text-white shadow-sm"
                          : "text-zinc-600 hover:bg-white hover:text-zinc-900"
                      )}
                    >
                      <item.icon
                        size={15}
                        className={cn("shrink-0", isActive ? "text-primary" : "text-zinc-400")}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold truncate">{item.label}</span>
                          {item.badge && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[8px] font-black uppercase">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <span
                          className={cn(
                            "text-[10px] block truncate",
                            isActive ? "text-white/60" : "text-zinc-400"
                          )}
                        >
                          {item.desc}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </nav>
            </div>
          ))}
        </aside>

        {/* Right Full-Width Content Canvas */}
        <div className="flex-1 min-w-0 w-full">
          {activeTab === "categories" ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
              <CategoryList embedded />
            </div>
          ) : activeTab === "team" ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
              <UserList audience="team" embedded />
            </div>
          ) : isInitialLoading ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-16 text-center flex flex-col items-center gap-3">
              <Loader2 className="h-7 w-7 text-primary animate-spin" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                Loading Configuration...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              {/* FINANCIALS TAB */}
              {activeTab === "financials" && (
                <>
                  <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-5">
                    <div className="border-b border-zinc-100 pb-3.5">
                      <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900">
                        Fees, Sales Tax & Registration Deposit
                      </h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Controls automatic invoice calculations and default authorization hold for new events.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className={labelBase}>Buyer&apos;s Premium</label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={draft.buyers_premium}
                            onChange={(e) => updateField("buyers_premium", e.target.value)}
                            className={cn(inputBase, "pr-9 tabular-nums")}
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-zinc-400">
                            %
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-1">Applied on top of hammer price.</p>
                      </div>

                      <div>
                        <label className={labelBase}>Sales Tax Rate</label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={draft.tax_rate}
                            onChange={(e) => updateField("tax_rate", e.target.value)}
                            className={cn(inputBase, "pr-9 tabular-nums")}
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-zinc-400">
                            %
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-1">Calculated on Hammer + Premium.</p>
                      </div>

                      <div>
                        <label className={labelBase}>Default Deposit Hold</label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-zinc-400">
                            $
                          </span>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            value={draft.default_deposit}
                            onChange={(e) => updateField("default_deposit", e.target.value)}
                            className={cn(inputBase, "pl-8 tabular-nums")}
                          />
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-1">Pre-filled when creating events.</p>
                      </div>
                    </div>
                  </div>

                  {/* Live Invoice Breakdown Preview */}
                  <div className="bg-zinc-900 text-white rounded-2xl p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div className="flex items-center gap-2">
                        <Calculator size={15} className="text-primary" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-white/80">
                          Live Invoice Breakdown Preview
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-white/40 uppercase">
                        Sample $100.00 Hammer
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-white/40 block">
                          Hammer Price
                        </span>
                        <span className="text-base font-black tabular-nums mt-0.5 block">$100.00</span>
                      </div>
                      <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-white/40 block">
                          Buyer&apos;s Premium ({previewBp}%)
                        </span>
                        <span className="text-base font-black tabular-nums text-white mt-0.5 block">
                          +${sampleBpAmount.toFixed(2)}
                        </span>
                      </div>
                      <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-white/40 block">
                          Sales Tax ({previewTax}%)
                        </span>
                        <span className="text-base font-black tabular-nums text-white mt-0.5 block">
                          +${sampleTaxAmount.toFixed(2)}
                        </span>
                      </div>
                      <div className="bg-primary/20 border border-primary/40 rounded-xl p-3">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-primary block">
                          Client Pays
                        </span>
                        <span className="text-base font-black tabular-nums text-white mt-0.5 block">
                          ${sampleInvoiceTotal.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* BIDDING ENGINE TAB */}
              {activeTab === "bidding" && (
                <>
                  {/* Card 1: Opening Bids & Increments */}
                  <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-5">
                    <div className="border-b border-zinc-100 pb-3.5">
                      <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900">
                        Opening Bids & Minimum Increment
                      </h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Sets the global starting bid for new imports/lots and the minimum bidding step under $3.00.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className={labelBase}>Default Starting Bid</label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-zinc-400">
                            $
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={draft.default_starting_bid}
                            onChange={(e) => updateField("default_starting_bid", e.target.value)}
                            className={cn(inputBase, "pl-8 tabular-nums")}
                          />
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-1">
                          Used automatically in Excel import override and New Lot modal.
                        </p>
                      </div>

                      <div>
                        <label className={labelBase}>Minimum Bid Increment (&lt; $3.00)</label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-zinc-400">
                            $
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={draft.min_bid_increment}
                            onChange={(e) => updateField("min_bid_increment", e.target.value)}
                            className={cn(inputBase, "pl-8 tabular-nums")}
                          />
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-1">
                          Enforced live in both UI and PostgreSQL bidding RPC.
                        </p>
                      </div>
                    </div>

                    {/* Live Bid Progression Ladder */}
                    <div className="bg-zinc-50 border border-zinc-200/80 rounded-xl p-3.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-zinc-500 mb-2">
                        <Sparkles size={12} className="text-primary" /> Live Bid Progression Preview
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {bidLadder.map((val, idx) => (
                          <React.Fragment key={idx}>
                            <span
                              className={cn(
                                "px-2.5 py-1 rounded-lg text-xs font-black tabular-nums border",
                                idx === 0
                                  ? "bg-zinc-900 text-white border-zinc-900"
                                  : "bg-white text-zinc-700 border-zinc-200"
                              )}
                            >
                              ${val.toFixed(2)}
                            </span>
                            {idx < bidLadder.length - 1 && (
                              <span className="text-zinc-300 font-bold text-xs">→</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Anti-Sniping */}
                  <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
                    <div className="border-b border-zinc-100 pb-3.5">
                      <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900">
                        Anti-Sniping Auto-Extend
                      </h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Automatically extends a lot&apos;s closing timer when last-second bids arrive.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className={labelBase}>Trigger Window</label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            value={draft.auto_extend_threshold_mins}
                            onChange={(e) => updateField("auto_extend_threshold_mins", e.target.value)}
                            className={cn(inputBase, "pr-14 tabular-nums")}
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[10px] font-black uppercase text-zinc-400">
                            mins
                          </span>
                        </div>
                      </div>
                      <div>
                        <label className={labelBase}>Extension Duration</label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            value={draft.auto_extend_duration_mins}
                            onChange={(e) => updateField("auto_extend_duration_mins", e.target.value)}
                            className={cn(inputBase, "pr-14 tabular-nums")}
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[10px] font-black uppercase text-zinc-400">
                            mins
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-500 bg-zinc-50 border border-zinc-200/70 rounded-xl px-3.5 py-2.5">
                      <Clock size={14} className="text-primary shrink-0" />
                      <span>
                        Any bid placed in the final{" "}
                        <strong className="text-zinc-900">{draft.auto_extend_threshold_mins || 0} min</strong>{" "}
                        resets the countdown to{" "}
                        <strong className="text-zinc-900">{draft.auto_extend_duration_mins || 0} min</strong>.
                      </span>
                    </div>
                  </div>

                  {/* Card 3: Bulk Apply to Existing Unbid Lots */}
                  <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-black uppercase tracking-tight text-zinc-900">
                        Apply to Existing Unbid Lots
                      </h3>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Updates all lots with 0 bids across Draft, Coming Soon, Scheduled &amp; Live events to{" "}
                        <strong className="text-zinc-900">
                          ${(Number(draft.default_starting_bid) || 0.5).toFixed(2)}
                        </strong>{" "}
                        (never touches lots with bids or closed events).
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={applyingBulk || formLoading}
                      onClick={handleBulkApply}
                      className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-primary text-white text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
                    >
                      {applyingBulk ? <Loader2 className="animate-spin" size={14} /> : <RefreshCw size={14} />}
                      Apply ${(Number(draft.default_starting_bid) || 0.5).toFixed(2)} to Unbid Lots
                    </button>
                  </div>
                </>
              )}

              {/* SECURITY & ACCESS TAB */}
              {activeTab === "security" && (
                <div className="space-y-4">
                  {/* Maintenance Mode Card */}
                  <div
                    className={cn(
                      "rounded-2xl border p-5 shadow-sm transition-all space-y-4",
                      draft.maintenance_mode
                        ? "bg-rose-50/70 border-rose-300"
                        : "bg-white border-zinc-200"
                    )}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900">
                            Maintenance Mode
                          </h2>
                          {draft.maintenance_mode && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider">
                              Public Locked
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500">
                          Immediately redirects public visitors to the maintenance screen while keeping Admins logged in.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={draft.maintenance_mode}
                        onChange={(v) => updateField("maintenance_mode", v)}
                        danger
                      />
                    </div>

                    <div className="pt-2 border-t border-zinc-200/70">
                      <label className={labelBase}>Maintenance Notice Message</label>
                      <input
                        type="text"
                        placeholder="e.g. Scheduled platform upgrade — back online at 10:00 PM EST."
                        value={draft.maintenance_details}
                        onChange={(e) => updateField("maintenance_details", e.target.value)}
                        className={inputBase}
                      />
                    </div>
                  </div>

                  {/* Proxy Bidding Card */}
                  <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900">
                        Automated Proxy Bidding (Max Bid)
                      </h2>
                      <p className="text-xs text-zinc-500">
                        Allows bidders to enter a maximum ceiling while the engine automatically bids on their behalf up to that limit.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={draft.proxy_bidding_enabled}
                      onChange={(v) => updateField("proxy_bidding_enabled", v)}
                    />
                  </div>
                </div>
              )}

              {/* COMMUNICATIONS TAB */}
              {activeTab === "communications" && (
                <>
                  {/* Holiday / Christmas Mode Card */}
                  <div
                    className={cn(
                      "rounded-2xl border p-5 shadow-sm transition-all space-y-4",
                      draft.holiday_mode_enabled
                        ? "bg-teal-50/40 border-primary/40"
                        : "bg-white border-zinc-200"
                    )}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Sparkles size={15} className="text-amber-500" />
                          <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900">
                            Holiday Ornaments Garland
                          </h2>
                          {draft.holiday_mode_enabled && (
                            <span className="px-2 py-0.5 rounded-md bg-primary text-white text-[9px] font-black uppercase tracking-wider">
                              Active Live
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500">
                          Displays stylish hanging Nordic baubles &amp; gold stars across the top of the public header (and pre-enables it in Email Campaigns). Turn off anytime in one click.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={draft.holiday_mode_enabled}
                        onChange={(v) => updateField("holiday_mode_enabled", v)}
                      />
                    </div>

                    {/* Full-width Header Live Preview */}
                    <div className="relative rounded-xl bg-white border border-zinc-200/80 overflow-hidden">
                      {draft.holiday_mode_enabled && <HolidayGarland variant="header" />}
                      <div
                        className={cn(
                          "px-5 flex items-center justify-between gap-4 transition-all",
                          draft.holiday_mode_enabled ? "pt-10 pb-3.5" : "py-4"
                        )}
                      >
                        <div className="h-8 w-36 shrink-0">
                          <img
                            src="/images/logo-virginia-transparent.png"
                            alt="Virginia Liquidation Preview"
                            className="h-full w-full object-contain object-left"
                          />
                        </div>
                        <div className="hidden sm:flex items-center gap-4 text-[10px] font-bold text-zinc-400">
                          <span>Auctions</span>
                          <span>How It Works</span>
                          <span>Pickup</span>
                          <span>Contact</span>
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 shrink-0">
                          {draft.holiday_mode_enabled ? "Holiday ornaments ON" : "Standard header"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Support & Analytics */}
                  <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
                    <div className="border-b border-zinc-100 pb-3.5">
                      <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900">
                        Public Contact &amp; Analytics
                      </h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Displayed in footers, invoices, emails, and Google Tag Manager tracking.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className={labelBase}>Support Email</label>
                        <input
                          type="email"
                          value={draft.support_email}
                          onChange={(e) => updateField("support_email", e.target.value)}
                          placeholder="support@virginialiquidation.com"
                          className={inputBase}
                        />
                      </div>
                      <div>
                        <label className={labelBase}>Support Phone</label>
                        <input
                          type="text"
                          value={draft.support_phone}
                          onChange={(e) => updateField("support_phone", e.target.value)}
                          placeholder="+1 (703) 000-0000"
                          className={inputBase}
                        />
                      </div>
                      <div>
                        <label className={labelBase}>Google Tag Manager ID</label>
                        <input
                          type="text"
                          value={draft.gtm_id}
                          onChange={(e) => updateField("gtm_id", e.target.value)}
                          placeholder="GTM-XXXXXXX"
                          className={cn(inputBase, "font-mono")}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Announcement Banner */}
                  <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm space-y-4">
                    <div className="border-b border-zinc-100 pb-3.5">
                      <h2 className="text-sm font-black uppercase tracking-tight text-zinc-900">
                        Global Header Announcement Banner
                      </h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Leave headline empty to hide the announcement bar across the public marketplace.
                      </p>
                    </div>

                    {/* Live Banner Preview */}
                    {draft.global_announcement.trim() && (
                      <div className="rounded-xl bg-secondary text-white px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <Megaphone size={13} className="text-primary shrink-0" />
                          <span className="font-semibold truncate">{draft.global_announcement}</span>
                        </div>
                        {(draft.announcement_text.trim() || draft.announcement_link.trim()) && (
                          <span className="px-2 py-0.5 rounded bg-white/15 text-[10px] font-black uppercase tracking-wider shrink-0">
                            {draft.announcement_text.trim() ? "Details Popup" : "Open Link →"}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="space-y-3.5">
                      <div>
                        <label className={labelBase}>Banner Headline</label>
                        <input
                          type="text"
                          value={draft.global_announcement}
                          onChange={(e) => updateField("global_announcement", e.target.value)}
                          placeholder="e.g. New Home Depot liquidation drop opening Friday!"
                          className={inputBase}
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className={labelBase}>Action Link (Optional)</label>
                          <input
                            type="text"
                            value={draft.announcement_link}
                            onChange={(e) => updateField("announcement_link", e.target.value)}
                            placeholder="/how-it-works or https://..."
                            className={inputBase}
                          />
                        </div>
                        <div>
                          <label className={labelBase}>Popup Modal Text (Overrides Link)</label>
                          <input
                            type="text"
                            value={draft.announcement_text}
                            onChange={(e) => updateField("announcement_text", e.target.value)}
                            placeholder="Detailed message shown when clicking Details..."
                            className={inputBase}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Smart Bottom Save Bar */}
              <div
                className={cn(
                  "sticky bottom-4 z-20 rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-all shadow-lg",
                  isDirty
                    ? "bg-zinc-900 border-zinc-800 text-white"
                    : "bg-white border-zinc-200 text-zinc-600"
                )}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  {isDirty ? (
                    <>
                      <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                      <span>You have unsaved changes</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} className="text-emerald-500" />
                      <span className="text-zinc-500">All changes saved and active</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  {isDirty && (
                    <button
                      type="button"
                      disabled={formLoading}
                      onClick={handleReset}
                      className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all"
                    >
                      <RotateCcw size={13} /> Reset
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={formLoading || !isDirty}
                    className={cn(
                      "px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-40",
                      isDirty
                        ? "bg-primary hover:bg-teal-500 text-white shadow-sm"
                        : "bg-zinc-100 text-zinc-400 cursor-default"
                    )}
                  >
                    {formLoading ? <Loader2 className="animate-spin" size={14} /> : <Save size={14} />}
                    Save Changes
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

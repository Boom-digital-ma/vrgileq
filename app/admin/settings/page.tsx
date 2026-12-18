'use client'

import React from "react"
import { useForm } from "@refinedev/core"
import { Save, Loader2, Shield, Globe, Percent, Zap, Layers, RefreshCw, Users } from "lucide-react"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { CategoryList } from "@/components/admin/CategoryList"
import { UserList } from "@/components/admin/UserList"
import { applyBiddingDefaultsToUnbidLots } from "@/app/actions/lots"

type SettingsTabId = "financials" | "bidding" | "security" | "communications" | "categories" | "team"

export default function SettingsPage() {
  const [activeTab, setActiveTab] = React.useState<SettingsTabId>("financials")
  const [applyingBulk, setApplyingBulk] = React.useState(false)
  const result = useForm({
    resource: "site_settings",
    action: "edit",
    id: "global",
    redirect: false,
    onMutationSuccess: () => toast.success("Configuration updated successfully"),
    onMutationError: (err) => toast.error("Update failed: " + err.message),
  })

  const { onFinish, formLoading } = result
  const queryResult = (result as any).queryResult || (result as any).query
  const settings = (queryResult as any)?.data?.data || {}

  const inputClasses =
    "w-full h-10 bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 text-sm outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all font-medium text-zinc-900 font-sans disabled:opacity-50"
  const labelClasses = "text-[10px] font-black uppercase tracking-widest text-zinc-400 ml-1 mb-1 block font-sans"

  const sections: Array<{
    id: Exclude<SettingsTabId, "categories" | "team">
    title: string
    icon: any
    description: string
    fields: Array<{
      label: string
      name: string
      type: string
      step?: string
      placeholder?: string
      defaultValue: any
      info?: string
    }>
  }> = [
    {
      id: "financials",
      title: "Financials",
      icon: Percent,
      description: "Fees, Tax & Deposits",
      fields: [
        { label: "Buyer's Premium (%)", name: "buyers_premium", type: "number", step: "0.01", defaultValue: settings.buyers_premium },
        { label: "Sales Tax Rate (%)", name: "tax_rate", type: "number", step: "0.01", defaultValue: settings.tax_rate },
        { label: "Default Registration Deposit ($)", name: "default_deposit", type: "number", defaultValue: settings.default_deposit },
      ],
    },
    {
      id: "bidding",
      title: "Bidding",
      icon: Zap,
      description: "Opening Bids, Increments & Anti-Sniping",
      fields: [
        {
          label: "Default Starting Bid ($)",
          name: "default_starting_bid",
          type: "number",
          step: "0.01",
          placeholder: "0.50",
          defaultValue: settings.default_starting_bid ?? 0.50,
          info: "Default opening bid for new lots & Excel imports.",
        },
        {
          label: "Minimum Bid Increment ($)",
          name: "min_bid_increment",
          type: "number",
          step: "0.01",
          placeholder: "0.50",
          defaultValue: settings.min_bid_increment ?? 0.50,
          info: "Minimum bid step for items under $3.00 (e.g. $0.50).",
        },
        { label: "Auto-Extend Trigger (Mins)", name: "auto_extend_threshold_mins", type: "number", defaultValue: settings.auto_extend_threshold_mins },
        { label: "Auto-Extend Duration (Mins)", name: "auto_extend_duration_mins", type: "number", defaultValue: settings.auto_extend_duration_mins },
      ],
    },
    {
      id: "security",
      title: "Security",
      icon: Shield,
      description: "Access Control & Bidding Engine",
      fields: [
        {
          label: "Maintenance Mode",
          name: "maintenance_mode",
          type: "checkbox",
          defaultValue: settings.maintenance_mode,
          info: "Restrict public access to Admins only.",
        },
        {
          label: "Proxy Bidding (Max Bid)",
          name: "proxy_bidding_enabled",
          type: "checkbox",
          defaultValue: settings.proxy_bidding_enabled,
          info: "Enable automated proxy bidding.",
        },
        {
          label: "Maintenance Details",
          name: "maintenance_details",
          type: "text",
          placeholder: "e.g. Server upgrade, estimated 2 hours.",
          defaultValue: settings.maintenance_details,
        },
      ],
    },
    {
      id: "communications",
      title: "Communications",
      icon: Globe,
      description: "Public Contact, GTM & Banner",
      fields: [
        { label: "Public Support Email", name: "support_email", type: "email", defaultValue: settings.support_email },
        { label: "Contact Phone", name: "support_phone", type: "text", defaultValue: settings.support_phone },
        { label: "Google Tag Manager ID", name: "gtm_id", type: "text", placeholder: "e.g. GTM-XXXXXXX", defaultValue: settings.gtm_id },
        { label: "Global Header Announcement", name: "global_announcement", type: "text", placeholder: "e.g. System Maintenance tonight at 10 PM", defaultValue: settings.global_announcement },
        { label: "Announcement Details Link", name: "announcement_link", type: "text", placeholder: "e.g. /guides/maintenance or https://...", defaultValue: settings.announcement_link },
        { label: "Announcement Popup Text", name: "announcement_text", type: "text", placeholder: "If provided, 'Details' opens a popup instead of following the link.", defaultValue: settings.announcement_text },
      ],
    },
  ]

  const currentSection = sections.find((s) => s.id === activeTab)

  return (
    <div className="space-y-4 text-zinc-900 font-sans pb-10">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-black uppercase tracking-tight">System Settings</h1>
          <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
            Configuration, Policy, Categories & Team
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
          <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Engine Active
        </div>
      </div>

      {queryResult?.isError && (
        <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-semibold flex items-center gap-2">
          <Shield size={14} />
          Site Settings table unavailable — displaying preview mode.
        </div>
      )}

      {/* Compact Horizontal Tabs (Settings + Categories) */}
      <div className="bg-white border border-zinc-200 p-1.5 rounded-2xl shadow-sm flex items-center gap-1 overflow-x-auto">
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            onClick={() => setActiveTab(section.id)}
            className={cn(
              "flex items-center gap-2 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
              activeTab === section.id
                ? "bg-zinc-900 text-white shadow-sm"
                : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
            )}
          >
            <section.icon size={14} className={cn(activeTab === section.id ? "text-primary" : "text-zinc-400")} />
            {section.title}
          </button>
        ))}

        <div className="h-5 w-px bg-zinc-200 mx-1 shrink-0" />

        <button
          type="button"
          onClick={() => setActiveTab("categories")}
          className={cn(
            "flex items-center gap-2 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
            activeTab === "categories"
              ? "bg-zinc-900 text-white shadow-sm"
              : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
          )}
        >
          <Layers size={14} className={cn(activeTab === "categories" ? "text-primary" : "text-zinc-400")} />
          Categories
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("team")}
          className={cn(
            "flex items-center gap-2 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap",
            activeTab === "team"
              ? "bg-zinc-900 text-white shadow-sm"
              : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
          )}
        >
          <Users size={14} className={cn(activeTab === "team" ? "text-primary" : "text-zinc-400")} />
          Team
        </button>
      </div>

      {/* Tab Body */}
      {activeTab === "categories" ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
          <CategoryList embedded />
        </div>
      ) : activeTab === "team" ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
          <UserList audience="team" embedded />
        </div>
      ) : (
        currentSection && (
          <form
            key={currentSection.id}
            onSubmit={(e) => {
              e.preventDefault()
              const formData = new FormData(e.currentTarget)
              const data: any = Object.fromEntries(formData.entries())
              // Only update checkboxes when on the security tab so other tabs never reset them
              if (currentSection.id === "security") {
                data.maintenance_mode = formData.get("maintenance_mode") === "on"
                data.proxy_bidding_enabled = formData.get("proxy_bidding_enabled") === "on"
              }
              onFinish(data)
            }}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Active Section Card */}
              <div className="lg:col-span-8 bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
                <div className="flex items-center gap-3 mb-5 pb-4 border-b border-zinc-100">
                  <div className="h-10 w-10 bg-zinc-900 rounded-xl flex items-center justify-center shrink-0">
                    {React.createElement(currentSection.icon, { size: 18, className: "text-primary" })}
                  </div>
                  <div>
                    <h2 className="text-base font-black uppercase tracking-tight text-zinc-900">
                      {currentSection.title}
                    </h2>
                    <p className="text-[11px] font-medium text-zinc-400">{currentSection.description}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {currentSection.fields.map((field) => (
                    <div
                      key={field.name}
                      className={cn(
                        field.type === "text" &&
                          (field.name === "maintenance_details" || field.name.includes("announcement"))
                          ? "md:col-span-2"
                          : ""
                      )}
                    >
                      <label className={labelClasses}>{field.label}</label>
                      {field.type === "checkbox" ? (
                        <label className="flex items-center gap-3 px-3.5 py-2.5 bg-zinc-50 rounded-xl border border-zinc-200/80 hover:border-primary/30 transition-all cursor-pointer">
                          <input
                            name={field.name}
                            type="checkbox"
                            key={String(field.defaultValue)}
                            defaultChecked={!!field.defaultValue}
                            className="h-4 w-4 rounded border-zinc-300 text-primary focus:ring-primary/20 cursor-pointer"
                          />
                          <span className="text-xs font-semibold text-zinc-600">{field.info}</span>
                        </label>
                      ) : (
                        <>
                          <input
                            name={field.name}
                            type={field.type}
                            step={field.step}
                            placeholder={field.placeholder}
                            defaultValue={field.defaultValue ?? ""}
                            key={`${field.name}-${field.defaultValue ?? ""}`}
                            className={inputClasses}
                          />
                          {field.info && (
                            <p className="text-[10px] text-zinc-400 font-medium mt-1 ml-1">{field.info}</p>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Compact Save Card */}
              <div className="lg:col-span-4 bg-zinc-900 rounded-2xl p-5 text-white shadow-md space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 bg-white/10 rounded-lg flex items-center justify-center">
                    <Save className="text-primary" size={16} />
                  </div>
                  <div>
                    <h2 className="text-xs font-black uppercase tracking-wider">Save Configuration</h2>
                    <p className="text-[10px] text-white/50">Applies immediately across the platform</p>
                  </div>
                </div>

                <p className="text-[11px] text-white/60 leading-relaxed">
                  Changes to fees, bidding rules, or maintenance mode take effect immediately for all active users.
                </p>

                <button
                  type="submit"
                  disabled={formLoading}
                  className="w-full bg-white text-zinc-900 py-3 rounded-xl font-black uppercase tracking-wider text-xs hover:bg-primary hover:text-white transition-all flex items-center justify-center gap-2 active:scale-95"
                >
                  {formLoading ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : (
                    <Zap size={15} className="fill-current" />
                  )}
                  Save {currentSection.title}
                </button>

                {currentSection.id === "bidding" && (
                  <div className="pt-3 border-t border-white/10 space-y-2">
                    <p className="text-[10px] text-white/50 leading-relaxed">
                      Need to update existing unbid lots in Draft, Coming Soon, Scheduled, or Live events?
                    </p>
                    <button
                      type="button"
                      disabled={applyingBulk}
                      onClick={async () => {
                        const startVal = Number(settings.default_starting_bid ?? 0.50)
                        const incVal = Number(settings.min_bid_increment ?? 0.50)
                        if (!confirm(`Update all unbid lots in active/upcoming/coming soon/draft events to $${startVal.toFixed(2)} starting bid (min step $${incVal.toFixed(2)})?`)) return
                        setApplyingBulk(true)
                        try {
                          const res = await applyBiddingDefaultsToUnbidLots(startVal, incVal)
                          if (!res.success) {
                            toast.error(res.error || "Failed to apply defaults")
                          } else {
                            toast.success(`Updated ${res.updatedCount} unbid lot(s) to $${startVal.toFixed(2)}`)
                          }
                        } finally {
                          setApplyingBulk(false)
                        }
                      }}
                      className="w-full bg-white/10 hover:bg-white/20 text-white py-2.5 px-3 rounded-xl font-bold uppercase tracking-wider text-[10px] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {applyingBulk ? <Loader2 className="animate-spin" size={13} /> : <RefreshCw size={13} />}
                      Apply ${Number(settings.default_starting_bid ?? 0.50).toFixed(2)} to Unbid Lots
                    </button>
                  </div>
                )}
              </div>
            </div>
          </form>
        )
      )}
    </div>
  )
}

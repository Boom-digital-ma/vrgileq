'use client'

import { useEffect, useState } from "react"
import { Modal } from "./Modal"
import {
  CampaignAudience,
  CampaignAudienceSummary,
  getCampaignAudienceSummary,
  sendEmailCampaignAction,
} from "@/app/actions/campaigns"
import {
  Send,
  Loader2,
  Eye,
  Edit3,
  Sparkles,
  Users,
  CreditCard,
  UserPlus,
  Trophy,
  MailCheck,
  Calendar,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

interface EmailCampaignModalProps {
  isOpen: boolean
  onClose: () => void
}

const DEFAULT_BODY = `Hello {first_name},

A new curated Home Depot & overstock liquidation auction is now ready at Virginia Liquidation. Every lot starts low with transparent local pickup in Beltsville, MD.

Browse the catalog early, save your favorite items to your Watchlist, and get ready to bid!`

export function EmailCampaignModal({ isOpen, onClose }: EmailCampaignModalProps) {
  const [summary, setSummary] = useState<CampaignAudienceSummary | null>(null)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [tab, setTab] = useState<"compose" | "preview">("compose")

  const [audience, setAudience] = useState<CampaignAudience>("all")
  const [selectedEventId, setSelectedEventId] = useState("")
  const [subject, setSubject] = useState("New Liquidation Auction Drop at Virginia Liquidation")
  const [eyebrow, setEyebrow] = useState("NEW AUCTION ALERT")
  const [headline, setHeadline] = useState("New Liquidation Inventory Just Landed")
  const [body, setBody] = useState(DEFAULT_BODY)
  const [ctaLabel, setCtaLabel] = useState("Browse Auction Catalog")
  const [ctaUrl, setCtaUrl] = useState("")
  const [imageUrl, setImageUrl] = useState("")

  const [sendingTest, setSendingTest] = useState(false)
  const [sendingLive, setSendingLive] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    let active = true
    setLoadingSummary(true)

    const origin = typeof window !== "undefined" ? window.location.origin : "https://virginialiquidation.vercel.app"
    setCtaUrl((prev) => prev || origin)

    getCampaignAudienceSummary()
      .then((res) => {
        if (!active) return
        if (res.data) setSummary(res.data)
        else if (res.error) toast.error(res.error)
      })
      .finally(() => {
        if (active) setLoadingSummary(false)
      })

    return () => {
      active = false
    }
  }, [isOpen])

  const handleSelectEvent = (eventId: string) => {
    setSelectedEventId(eventId)
    if (!eventId || !summary) {
      setImageUrl("")
      return
    }
    const ev = summary.events.find((e) => e.id === eventId)
    if (!ev) return

    const origin = typeof window !== "undefined" ? window.location.origin : "https://virginialiquidation.vercel.app"
    const isComingSoon = ev.status === "coming_soon"

    setSubject(isComingSoon ? `Preview Now: ${ev.title}` : `Now Open for Bidding: ${ev.title}`)
    setEyebrow(isComingSoon ? "CATALOG PREVIEW NOW OPEN" : "LIVE AUCTION NOW OPEN")
    setHeadline(ev.title)
    setCtaLabel(isComingSoon ? "Preview Catalog & Notify Me" : "Enter Auction Room")
    setCtaUrl(`${origin}/events/${ev.slug || ev.id}`)
    setImageUrl(ev.image_url || "")
    setBody(
      isComingSoon
        ? `Hello {first_name},\n\nThe catalog for "${ev.title}" is now open for early preview! Browse all inspected lots, add your favorites to your Watchlist, and click "Notify Me" so you don't miss the opening bell.\n\nLocal pickup in Beltsville, MD.`
        : `Hello {first_name},\n\nBidding is officially LIVE for "${ev.title}"! Don't miss out on inspected Home Depot returns, tools, and home essentials starting low.\n\nPlace your bids now before the staggered closing begins.`
    )
  }

  const targetCount = summary?.counts[audience] ?? 0

  const handleSendTest = async () => {
    setSendingTest(true)
    try {
      const res = await sendEmailCampaignAction({
        audience,
        subject,
        eyebrow,
        headline,
        body,
        ctaLabel,
        ctaUrl,
        imageUrl,
        testOnly: true,
      })
      if (res.success) {
        toast.success(`Test email sent to ${res.testEmail}`)
      } else {
        toast.error(res.error || "Failed to send test email")
      }
    } finally {
      setSendingTest(false)
    }
  }

  const handleSendCampaign = async () => {
    if (targetCount === 0) {
      toast.error("No eligible recipients in this audience.")
      return
    }
    if (
      !confirm(
        `Send this email campaign to ${targetCount} customer(s) via Resend?\n\nSubject: "${subject}"`
      )
    ) {
      return
    }
    setSendingLive(true)
    try {
      const res = await sendEmailCampaignAction({
        audience,
        subject,
        eyebrow,
        headline,
        body,
        ctaLabel,
        ctaUrl,
        imageUrl,
        testOnly: false,
      })
      if (res.success) {
        toast.success(
          `Campaign sent to ${res.sent} customer(s)${res.failed ? ` (${res.failed} failed)` : ""}!`
        )
        onClose()
      } else {
        toast.error(res.error || "Failed to send campaign")
      }
    } finally {
      setSendingLive(false)
    }
  }

  const audienceOptions: Array<{ id: CampaignAudience; label: string; icon: any; count: number }> = [
    { id: "all", label: "All Customers", icon: Users, count: summary?.counts.all ?? 0 },
    { id: "card_ready", label: "Card on File", icon: CreditCard, count: summary?.counts.card_ready ?? 0 },
    { id: "no_card", label: "No Card Yet", icon: UserPlus, count: summary?.counts.no_card ?? 0 },
    { id: "past_buyers", label: "Past Buyers", icon: Trophy, count: summary?.counts.past_buyers ?? 0 },
  ]

  const inputClasses =
    "w-full h-10 bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 text-xs font-semibold text-zinc-900 outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all"
  const labelClasses = "text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-1 block"

  const previewBody = body.replace(/\{first_name\}/gi, "Sarah")

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !(sendingTest || sendingLive) && onClose()}
      title="Email Campaign (Resend)"
      maxWidth="max-w-3xl"
    >
      <div className="p-6 space-y-4 font-sans not-italic text-zinc-900">
        {/* Top Mode Switcher + Event Quick-Fill */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-zinc-50 border border-zinc-200/80 rounded-2xl p-2.5">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-zinc-200 self-start">
            <button
              type="button"
              onClick={() => setTab("compose")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all",
                tab === "compose" ? "bg-zinc-900 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-900"
              )}
            >
              <Edit3 size={12} /> Compose
            </button>
            <button
              type="button"
              onClick={() => setTab("preview")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 transition-all",
                tab === "preview" ? "bg-zinc-900 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-900"
              )}
            >
              <Eye size={12} /> Live Preview
            </button>
          </div>

          {summary && summary.events.length > 0 && (
            <div className="flex items-center gap-1.5 min-w-0">
              <Calendar size={13} className="text-primary shrink-0" />
              <select
                value={selectedEventId}
                onChange={(e) => handleSelectEvent(e.target.value)}
                className="h-8 bg-white border border-zinc-200 rounded-lg px-2.5 text-[11px] font-bold text-zinc-700 outline-none max-w-[260px]"
              >
                <option value="">Quick-fill from an Event...</option>
                {summary.events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    [{ev.status.replace("_", " ").toUpperCase()}] {ev.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Audience Selector */}
        <div>
          <label className={labelClasses}>Target Audience</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {audienceOptions.map((opt) => {
              const active = audience === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAudience(opt.id)}
                  className={cn(
                    "p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2",
                    active
                      ? "bg-zinc-900 text-white border-zinc-900 shadow-sm"
                      : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <opt.icon size={12} className={active ? "text-primary" : "text-zinc-400"} />
                      <span className="text-[10px] font-black uppercase tracking-wider truncate">
                        {opt.label}
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums shrink-0",
                      active ? "bg-white/15 text-primary" : "bg-zinc-100 text-zinc-600"
                    )}
                  >
                    {loadingSummary ? "…" : opt.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {tab === "compose" ? (
          <div className="space-y-3.5 max-h-[380px] overflow-y-auto pr-1">
            <div>
              <label className={labelClasses}>Email Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. New Home Depot Liquidation Drop!"
                className={inputClasses}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClasses}>Eyebrow Tag (Optional)</label>
                <input
                  type="text"
                  value={eyebrow}
                  onChange={(e) => setEyebrow(e.target.value)}
                  placeholder="NEW AUCTION ALERT"
                  className={inputClasses}
                />
              </div>
              <div>
                <label className={labelClasses}>Headline</label>
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Main email heading..."
                  className={inputClasses}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Message Body
                </label>
                <span className="text-[10px] font-semibold text-primary inline-flex items-center gap-1">
                  <Sparkles size={10} /> Use {"{first_name}"} to personalize
                </span>
              </div>
              <textarea
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 text-xs font-medium text-zinc-900 outline-none focus:bg-white focus:ring-4 focus:ring-zinc-900/5 focus:border-zinc-900 transition-all leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClasses}>Button Label (Optional)</label>
                <input
                  type="text"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Browse Auction Catalog"
                  className={inputClasses}
                />
              </div>
              <div>
                <label className={labelClasses}>Button URL</label>
                <input
                  type="url"
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  placeholder="https://virginialiquidation.vercel.app/..."
                  className={inputClasses}
                />
              </div>
            </div>
          </div>
        ) : (
          /* LIVE BRANDED EMAIL PREVIEW */
          <div className="border border-zinc-200 rounded-2xl overflow-hidden bg-zinc-100 p-4 max-h-[380px] overflow-y-auto">
            <div className="max-w-[520px] mx-auto bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-sm">
              <div className="bg-secondary px-6 py-5 text-center">
                <span className="text-white font-black uppercase tracking-[0.2em] text-sm">
                  Virginia Liquidation
                </span>
              </div>
              {imageUrl && (
                <div className="h-40 w-full bg-zinc-100 overflow-hidden">
                  <img src={imageUrl} alt="" className="w-full h-full object-cover" />
                </div>
              )}
              <div className="p-6 space-y-3">
                {eyebrow && (
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                    {eyebrow}
                  </p>
                )}
                <h3 className="text-xl font-black text-secondary leading-tight">{headline || "Headline"}</h3>
                <div className="space-y-2.5 text-xs text-zinc-600 leading-relaxed whitespace-pre-line">
                  {previewBody}
                </div>
                {ctaLabel && ctaUrl && (
                  <div className="pt-3 text-center">
                    <span className="inline-block bg-primary text-white px-6 py-3 rounded-xl text-[11px] font-black uppercase tracking-wider">
                      {ctaLabel}
                    </span>
                  </div>
                )}
              </div>
              <div className="px-6 py-3 border-t border-zinc-100 text-center text-[10px] text-zinc-400">
                Virginia Liquidation • 6415 Virginia Manor Rd, Beltsville, MD 20705
              </div>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-zinc-100">
          <button
            type="button"
            disabled={sendingTest || sendingLive || !subject.trim() || !body.trim()}
            onClick={handleSendTest}
            className="px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-40"
          >
            {sendingTest ? <Loader2 size={14} className="animate-spin" /> : <MailCheck size={14} />}
            Send Test{summary?.adminEmail ? ` (${summary.adminEmail})` : ""}
          </button>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              disabled={sendingTest || sendingLive}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-50 text-zinc-600 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={sendingLive || sendingTest || targetCount === 0 || !subject.trim() || !body.trim()}
              onClick={handleSendCampaign}
              className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-primary text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-40"
            >
              {sendingLive ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              Send Campaign ({targetCount})
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

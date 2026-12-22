'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Mail,
  Send,
  Loader2,
  Sparkles,
  Users,
  CreditCard,
  UserPlus,
  Trophy,
  Activity,
  Calendar,
  FileSpreadsheet,
  History,
  Save,
  MailCheck,
  Monitor,
  Smartphone,
  Clock,
  Upload,
  X,
  Database,
  Layers,
  CheckCircle2,
  RefreshCw,
  ArrowLeft,
  Rocket,
  Flame,
  Eye,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { optimizeImageForUpload } from '@/lib/image-optimization'
import { ConfirmModal } from '../Modal'
import {
  CampaignAudience,
  CampaignAudienceSummary,
  EmailCampaignRecord,
  getCampaignAudienceSummary,
  saveCampaignDraftAction,
  sendEmailCampaignAction,
} from '@/app/actions/campaigns'
import { CsvImportCompareTab } from './CsvImportCompareTab'
import { CampaignHistoryTab } from './CampaignHistoryTab'
import { HolidayGarland } from '@/components/layout/HolidayGarland'

type StudioTab = 'compose' | 'csv' | 'history'

interface TemplatePreset {
  id: string
  label: string
  description: string
  audienceBadge: string
  recommendedAudience: CampaignAudience
  icon: any
  subject: string
  previewText: string
  eyebrow: string
  headline: string
  body: string
  ctaLabel: string
  ctaPath: string
}

const TEMPLATE_PRESETS: TemplatePreset[] = [
  {
    id: 'invite_signup',
    label: 'Invite to Sign Up',
    description: 'Convert non-registered CSV leads into bidder accounts',
    audienceBadge: 'CSV Not Registered',
    recommendedAudience: 'csv_unregistered',
    icon: UserPlus,
    subject: 'You’re Invited: Save up to 70% at Virginia Liquidation',
    previewText: 'Create your free bidder account and browse Beltsville MD liquidation auctions.',
    eyebrow: 'EXCLUSIVE BIDDER INVITATION',
    headline: 'Join Virginia Liquidation — Free Bidder Account',
    body: `Hello {first_name},

You’re invited to join Virginia Liquidation, our local online liquidation auction marketplace in Beltsville, MD.

Every week we release inspected Home Depot returns, power tools, appliances, and home improvement overstock starting at a fraction of retail prices — with transparent local pickup and no guesswork.

Create your free bidder account in under 60 seconds to browse upcoming catalogs, save favorites to your Watchlist, and start bidding!`,
    ctaLabel: 'Create Free Bidder Account',
    ctaPath: '/auth/signup',
  },
  {
    id: 'add_card',
    label: 'Add Payment Card',
    description: 'Nudge registered users with no card on file to get bid-ready',
    audienceBadge: 'No Card Yet',
    recommendedAudience: 'no_card',
    icon: CreditCard,
    subject: 'One Quick Step: Add Your Card to Bid Instantly',
    previewText: 'Get bid-ready before our next liquidation drop — $0 charged today.',
    eyebrow: 'COMPLETE YOUR BIDDER PROFILE',
    headline: 'Add Your Card Now & Bid in One Click',
    body: `Hello {first_name},

Thanks for creating your Virginia Liquidation account! You’re just one quick step away from being 100% bid-ready for our upcoming liquidation auctions.

Adding a payment card on file takes less than 30 seconds via encrypted Stripe checkout:
• $0 charged today — your card is only used to verify bidder eligibility and settle winning lots.
• Instant 1-click bidding with automatic Proxy Max Bids so you never lose a lot at the last second.
• Fast checkout and scheduled warehouse pickup in Beltsville, MD.

Add your card now so you’re ready the moment the next auction opens!`,
    ctaLabel: 'Add Card & Get Bid-Ready',
    ctaPath: '/profile#payment',
  },
  {
    id: 'event_launch',
    label: 'Event Launch (LIVE)',
    description: 'Announce live bidding opening for an auction event',
    audienceBadge: 'All Customers',
    recommendedAudience: 'all',
    icon: Rocket,
    subject: 'NOW LIVE: Bidding Has Officially Opened at Virginia Liquidation!',
    previewText: 'Inspected tools, appliances & home essentials are open for bidding now.',
    eyebrow: 'LIVE AUCTION NOW OPEN',
    headline: 'Bidding Is Officially LIVE!',
    body: `Hello {first_name},

The wait is over — bidding is officially LIVE at Virginia Liquidation!

Browse hundreds of inspected Home Depot returns, power tools, appliances, and home improvement lots all starting low. Set your Proxy Max Bids early so our bidding engine automatically defends your lead while you’re away.

Convenient local pickup in Beltsville, MD right after the event closes.`,
    ctaLabel: 'Enter Live Auction Room',
    ctaPath: '',
  },
  {
    id: 'coming_soon',
    label: 'Catalog Preview',
    description: 'Early look & Watchlist / Notify Me push before launch',
    audienceBadge: 'All Customers',
    recommendedAudience: 'all',
    icon: Eye,
    subject: 'Early Catalog Preview: Upcoming Liquidation Auction',
    previewText: 'Inspect lots early and save your favorites before bidding opens.',
    eyebrow: 'CATALOG PREVIEW NOW OPEN',
    headline: 'Preview Upcoming Liquidation Lots Early',
    body: `Hello {first_name},

Our next auction catalog is now open for early preview! Browse all inspected lots, check retail values, add your favorites to your Watchlist, and click "Notify Me" so you don’t miss the opening bell.

Convenient local pickup in Beltsville, MD.`,
    ctaLabel: 'Preview Catalog & Notify Me',
    ctaPath: '',
  },
  {
    id: 'closing_soon',
    label: 'Last Call / Closing',
    description: 'Final hours urgency before staggered closing begins',
    audienceBadge: 'All Customers',
    recommendedAudience: 'all',
    icon: Flame,
    subject: 'Final Hours: Auction Lots Closing Soon!',
    previewText: 'Place your max bids now before staggered closing begins.',
    eyebrow: 'FINAL HOURS TO BID',
    headline: 'Don’t Miss Out — Lots Begin Closing Soon',
    body: `Hello {first_name},

Bidding is entering its final stretch! Many inspected tools, appliances, and home improvement lots are still sitting well below retail value.

Set your Proxy Max Bids now so you don’t get outbid during the staggered closing.`,
    ctaLabel: 'Place Your Max Bids Now',
    ctaPath: '',
  },
]

export function EmailCampaignStudio() {
  const supabase = useMemo(() => createClient(), [])
  const bannerInputRef = useRef<HTMLInputElement>(null)

  const [activeTab, setActiveTab] = useState<StudioTab>('compose')
  const [summary, setSummary] = useState<CampaignAudienceSummary | null>(null)
  const [loadingSummary, setLoadingSummary] = useState(true)

  // Composer State
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null)
  const [activeTemplateId, setActiveTemplateId] = useState<string>('event_launch')
  const [campaignName, setCampaignName] = useState('')
  const [audience, setAudience] = useState<CampaignAudience>('all')
  const [selectedEventId, setSelectedEventId] = useState('')
  const [customRecipients, setCustomRecipients] = useState<
    Array<{ email: string; full_name?: string }>
  >([])
  const [customRecipientsLabel, setCustomRecipientsLabel] = useState('')

  const [subject, setSubject] = useState(TEMPLATE_PRESETS[2].subject)
  const [previewText, setPreviewText] = useState(TEMPLATE_PRESETS[2].previewText)
  const [eyebrow, setEyebrow] = useState(TEMPLATE_PRESETS[2].eyebrow)
  const [headline, setHeadline] = useState(TEMPLATE_PRESETS[2].headline)
  const [body, setBody] = useState(TEMPLATE_PRESETS[2].body)
  const [ctaLabel, setCtaLabel] = useState(TEMPLATE_PRESETS[2].ctaLabel)
  const [ctaUrl, setCtaUrl] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [holidayGarland, setHolidayGarland] = useState(false)
  const holidaySyncedRef = useRef(false)

  const [deliveryMode, setDeliveryMode] = useState<'now' | 'schedule'>('now')
  const [scheduledAt, setScheduledAt] = useState('')
  const [testEmail, setTestEmail] = useState('')
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop')

  // Loading states
  const [uploadingBanner, setUploadingBanner] = useState(false)
  const [sendingTest, setSendingTest] = useState(false)
  const [sendingLive, setSendingLive] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [confirmSendOpen, setConfirmSendOpen] = useState(false)

  const fetchSummary = useCallback(async () => {
    setLoadingSummary(true)
    try {
      const res = await getCampaignAudienceSummary()
      if (res.data) {
        setSummary(res.data)
        setTestEmail((prev) => prev || res.data?.adminEmail || '')
        if (!holidaySyncedRef.current) {
          setHolidayGarland(Boolean(res.data.holidayModeEnabled))
          holidaySyncedRef.current = true
        }
      } else if (res.error) {
        toast.error(res.error)
      }
    } finally {
      setLoadingSummary(false)
    }
  }, [])

  useEffect(() => {
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://virginialiquidation.vercel.app'
    setCtaUrl((prev) => prev || origin)
    fetchSummary()
  }, [fetchSummary])

  const selectedEvent = useMemo(
    () => summary?.events.find((e) => e.id === selectedEventId) || null,
    [summary, selectedEventId]
  )

  const targetCount = useMemo(() => {
    if (audience === 'custom_list') return customRecipients.length
    if (audience === 'event_audience') return selectedEvent?.audience_count ?? 0
    return summary?.counts[audience] ?? 0
  }, [audience, customRecipients.length, selectedEvent, summary])

  const sentCampaignsCount = useMemo(
    () => (summary?.campaigns || []).filter((c) => c.status === 'sent' || c.status === 'partial').length,
    [summary]
  )

  const previewRenderedBody = useMemo(
    () =>
      body
        .replace(/\{first_name\}/gi, 'Sarah')
        .replace(/\{full_name\}/gi, 'Sarah Johnson')
        .replace(/\{email\}/gi, 'sarah@example.com'),
    [body]
  )

  const previewRenderedHeadline = useMemo(
    () =>
      (headline || 'Headline')
        .replace(/\{first_name\}/gi, 'Sarah')
        .replace(/\{full_name\}/gi, 'Sarah Johnson'),
    [headline]
  )

  const previewRenderedSubject = useMemo(
    () =>
      (subject || 'Email Subject')
        .replace(/\{first_name\}/gi, 'Sarah')
        .replace(/\{full_name\}/gi, 'Sarah Johnson'),
    [subject]
  )

  const applyPreset = (preset: TemplatePreset, preserveCustomAudience = false) => {
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://virginialiquidation.vercel.app'

    setActiveTemplateId(preset.id)

    // Auto-select recommended audience (unless keeping a custom CSV selection from the CSV tab)
    if (!preserveCustomAudience) {
      if (preset.id === 'invite_signup' && customRecipients.length > 0 && audience === 'custom_list') {
        // Keep active custom CSV list
      } else {
        setAudience(preset.recommendedAudience)
      }
    }

    // If launching an event or previewing a catalog, auto-use selected event (or first matching event)
    if (preset.id === 'event_launch' || preset.id === 'coming_soon' || preset.id === 'closing_soon') {
      const targetEv =
        selectedEvent ||
        (preset.id === 'coming_soon'
          ? summary?.events.find((e) => e.status === 'coming_soon' || e.status === 'scheduled')
          : summary?.events.find((e) => e.status === 'live')) ||
        null

      if (targetEv) {
        setSelectedEventId(targetEv.id)
        const eventUrl = `${origin}/events/${targetEv.slug || targetEv.id}`
        setImageUrl(targetEv.image_url || '')
        setCtaUrl(eventUrl)

        if (preset.id === 'event_launch') {
          setSubject(`NOW LIVE: ${targetEv.title} — Bidding Is Open!`)
          setPreviewText(`Live bidding has started for ${targetEv.title} at Virginia Liquidation.`)
          setEyebrow('LIVE AUCTION NOW OPEN')
          setHeadline(targetEv.title)
          setCtaLabel('Enter Live Auction Room')
          setBody(
            `Hello {first_name},\n\nBidding is officially LIVE for "${targetEv.title}"!\n\nBrowse inspected Home Depot returns, power tools, appliances, and home essentials starting low. Place your Proxy Max Bids early so our system automatically defends your lead.\n\nLocal pickup in Beltsville, MD right after the event closes.`
          )
          toast.success(`Loaded "Event Launch" for ${targetEv.title}`)
          return
        }

        if (preset.id === 'coming_soon') {
          setSubject(`Preview Now: ${targetEv.title}`)
          setPreviewText(`Early catalog preview for ${targetEv.title} — save your favorite lots.`)
          setEyebrow('CATALOG PREVIEW NOW OPEN')
          setHeadline(targetEv.title)
          setCtaLabel('Preview Catalog & Notify Me')
          setBody(
            `Hello {first_name},\n\nThe catalog for "${targetEv.title}" is now open for early preview! Browse all inspected lots, add your favorites to your Watchlist, and click "Notify Me" so you don’t miss the opening bell.\n\nLocal pickup in Beltsville, MD.`
          )
          toast.success(`Loaded "Catalog Preview" for ${targetEv.title}`)
          return
        }

        if (preset.id === 'closing_soon') {
          setSubject(`Final Hours: ${targetEv.title} Closing Soon!`)
          setPreviewText(`Last chance to place your max bids on ${targetEv.title}.`)
          setEyebrow('FINAL HOURS TO BID')
          setHeadline(`${targetEv.title} — Closing Soon`)
          setCtaLabel('Place Your Max Bids Now')
          setBody(
            `Hello {first_name},\n\nBidding for "${targetEv.title}" is entering its final stretch! Many inspected tools, appliances, and home improvement lots are still sitting well below retail value.\n\nSet your Proxy Max Bids now so you don’t get outbid during the staggered closing.`
          )
          toast.success(`Loaded "Last Call / Closing" for ${targetEv.title}`)
          return
        }
      }
    }

    setSubject(preset.subject)
    setPreviewText(preset.previewText)
    setEyebrow(preset.eyebrow)
    setHeadline(preset.headline)
    setBody(preset.body)
    setCtaLabel(preset.ctaLabel)
    setCtaUrl(`${origin}${preset.ctaPath}`)
    if (preset.id === 'invite_signup' || preset.id === 'add_card') {
      setImageUrl('')
    }
    toast.success(`Loaded "${preset.label}" template (Audience: ${preset.audienceBadge})`)
  }

  const handleQuickFillEvent = (eventId: string) => {
    setSelectedEventId(eventId)
    if (!eventId || !summary) return
    const ev = summary.events.find((e) => e.id === eventId)
    if (!ev) return

    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://virginialiquidation.vercel.app'
    const isComingSoon = ev.status === 'coming_soon' || ev.status === 'scheduled'
    setActiveTemplateId(isComingSoon ? 'coming_soon' : 'event_launch')

    setSubject(isComingSoon ? `Preview Now: ${ev.title}` : `Now Open for Bidding: ${ev.title}`)
    setPreviewText(
      isComingSoon
        ? `Early catalog preview for ${ev.title} — save your favorite lots.`
        : `Live bidding is open for ${ev.title} at Virginia Liquidation.`
    )
    setEyebrow(isComingSoon ? 'CATALOG PREVIEW NOW OPEN' : 'LIVE AUCTION NOW OPEN')
    setHeadline(ev.title)
    setCtaLabel(isComingSoon ? 'Preview Catalog & Notify Me' : 'Enter Auction Room')
    setCtaUrl(`${origin}/events/${ev.slug || ev.id}`)
    setImageUrl(ev.image_url || '')
    setBody(
      isComingSoon
        ? `Hello {first_name},\n\nThe catalog for "${ev.title}" is now open for early preview! Browse all inspected lots, add your favorites to your Watchlist, and click "Notify Me" so you don't miss the opening bell.\n\nLocal pickup in Beltsville, MD.`
        : `Hello {first_name},\n\nBidding is officially LIVE for "${ev.title}"! Don't miss out on inspected Home Depot returns, tools, and home essentials starting low.\n\nPlace your bids now before the staggered closing begins.`
    )
  }

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingBanner(true)
    try {
      const optimized = await optimizeImageForUpload(file)
      const ext = optimized.name.split('.').pop() || 'webp'
      const fileName = `campaign-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const { error } = await supabase.storage
        .from('auction-images')
        .upload(fileName, optimized, {
          contentType: optimized.type || undefined,
          cacheControl: '31536000',
        })
      if (error) throw error
      const {
        data: { publicUrl },
      } = supabase.storage.from('auction-images').getPublicUrl(fileName)
      setImageUrl(publicUrl)
      toast.success('Banner image uploaded')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload image')
    } finally {
      setUploadingBanner(false)
      if (bannerInputRef.current) bannerInputRef.current.value = ''
    }
  }

  const insertToken = (token: string) => {
    setBody((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') || !prev ? '' : ' '}${token}`)
  }

  const handleSendTest = async () => {
    if (!subject.trim() || !headline.trim() || !body.trim()) {
      toast.error('Subject, headline, and message body are required.')
      return
    }
    setSendingTest(true)
    try {
      const res = await sendEmailCampaignAction({
        audience,
        subject,
        previewText,
        eyebrow,
        headline,
        body,
        ctaLabel,
        ctaUrl,
        imageUrl,
        holidayGarland,
        testOnly: true,
        testEmail: testEmail.trim() || summary?.adminEmail,
      })
      if (res.success) {
        toast.success(`Test email sent to ${res.testEmail}`)
      } else {
        toast.error(res.error || 'Failed to send test email')
      }
    } finally {
      setSendingTest(false)
    }
  }

  const handleSaveDraft = async () => {
    setSavingDraft(true)
    try {
      const res = await saveCampaignDraftAction({
        id: activeDraftId || undefined,
        name: campaignName || subject,
        audience,
        audienceMeta: { eventId: selectedEventId || null },
        subject,
        eyebrow,
        headline,
        body,
        ctaLabel,
        ctaUrl,
        imageUrl,
      })
      if (res.success && res.campaign) {
        setActiveDraftId(res.campaign.id)
        toast.success('Draft saved')
        await fetchSummary()
      } else {
        toast.error(res.error || 'Failed to save draft')
      }
    } finally {
      setSavingDraft(false)
    }
  }

  const handleConfirmSendCampaign = async () => {
    setConfirmSendOpen(false)
    setSendingLive(true)
    try {
      const res = await sendEmailCampaignAction({
        draftId: activeDraftId || undefined,
        name: campaignName || subject,
        audience,
        eventId: audience === 'event_audience' ? selectedEventId : undefined,
        customRecipients: audience === 'custom_list' ? customRecipients : undefined,
        subject,
        previewText,
        eyebrow,
        headline,
        body,
        ctaLabel,
        ctaUrl,
        imageUrl,
        holidayGarland,
        scheduledAt: deliveryMode === 'schedule' ? scheduledAt : undefined,
        testOnly: false,
      })
      if (res.success) {
        toast.success(
          res.scheduled
            ? `Campaign scheduled via Resend for ${res.sent} recipient(s)!`
            : `Campaign sent to ${res.sent} recipient(s)${res.failed ? ` (${res.failed} failed)` : ''}!`
        )
        setActiveDraftId(null)
        await fetchSummary()
      } else {
        toast.error(res.error || 'Failed to send campaign')
      }
    } finally {
      setSendingLive(false)
    }
  }

  const handleTargetFromCsv = (
    recipients: Array<{ email: string; full_name?: string }>,
    label: string,
    useInviteTemplate?: boolean
  ) => {
    setCustomRecipients(recipients)
    setCustomRecipientsLabel(label)
    setAudience('custom_list')
    if (useInviteTemplate) {
      const invitePreset = TEMPLATE_PRESETS.find((p) => p.id === 'invite_signup')
      if (invitePreset) applyPreset(invitePreset, true)
    }
    setActiveTab('compose')
    toast.success(`Targeted ${recipients.length} recipient(s) in Composer`)
  }

  const handleLoadFromHistory = (
    campaign: EmailCampaignRecord,
    mode: 'edit_draft' | 'duplicate'
  ) => {
    setActiveDraftId(mode === 'edit_draft' ? campaign.id : null)
    setCampaignName(
      mode === 'duplicate' ? `${campaign.name || campaign.subject} (Copy)` : campaign.name || ''
    )
    const validAudience = (
      [
        'all',
        'card_ready',
        'no_card',
        'past_buyers',
        'active_7d',
        'event_audience',
        'csv_unregistered',
        'csv_all',
        'combined_all',
      ] as CampaignAudience[]
    ).includes(campaign.audience as CampaignAudience)
      ? (campaign.audience as CampaignAudience)
      : 'all'
    setAudience(validAudience)
    if (campaign.audience_meta?.eventId) {
      setSelectedEventId(campaign.audience_meta.eventId)
    }
    setSubject(campaign.subject)
    setEyebrow(campaign.eyebrow || '')
    setHeadline(campaign.headline)
    setBody(campaign.body)
    setCtaLabel(campaign.cta_label || '')
    setCtaUrl(campaign.cta_url || '')
    setImageUrl(campaign.image_url || '')
    setActiveTab('compose')
    toast.success(mode === 'edit_draft' ? 'Draft loaded into composer' : 'Campaign duplicated into composer')
  }

  const platformAudiences: Array<{
    id: CampaignAudience
    label: string
    icon: any
    count: number
    sub?: string
  }> = [
    { id: 'all', label: 'All Customers', icon: Users, count: summary?.counts.all ?? 0 },
    { id: 'card_ready', label: 'Card on File', icon: CreditCard, count: summary?.counts.card_ready ?? 0 },
    { id: 'no_card', label: 'No Card Yet', icon: UserPlus, count: summary?.counts.no_card ?? 0 },
    { id: 'past_buyers', label: 'Past Buyers', icon: Trophy, count: summary?.counts.past_buyers ?? 0 },
    { id: 'active_7d', label: 'Active (7d)', icon: Activity, count: summary?.counts.active_7d ?? 0 },
    {
      id: 'event_audience',
      label: 'Event Audience',
      icon: Calendar,
      count: selectedEvent?.audience_count ?? 0,
      sub: 'Registrants & Reminders',
    },
  ]

  const csvAudiences: Array<{
    id: CampaignAudience
    label: string
    icon: any
    count: number
    sub: string
  }> = [
    {
      id: 'csv_unregistered',
      label: 'CSV Not Registered',
      icon: UserPlus,
      count: summary?.counts.csv_unregistered ?? 0,
      sub: 'Saved leads not in DB',
    },
    {
      id: 'csv_all',
      label: 'All Saved CSV',
      icon: Database,
      count: summary?.counts.csv_all ?? 0,
      sub: 'Full imported library',
    },
    {
      id: 'combined_all',
      label: 'Customers + CSV',
      icon: Layers,
      count: summary?.counts.combined_all ?? 0,
      sub: 'Deduped master list',
    },
  ]

  const inputClasses =
    'w-full h-10 bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 text-xs font-semibold text-zinc-900 outline-none focus:bg-white focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all'
  const labelClasses = 'text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-1 block'

  return (
    <div className="space-y-5 pb-12 text-zinc-900 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-black uppercase tracking-tight">Email Campaigns</h1>
            <span className="px-2 py-0.5 rounded-md bg-teal-50 text-primary border border-teal-200/80 text-[10px] font-black uppercase tracking-widest">
              Resend Studio
            </span>
          </div>
          <p className="text-xs font-medium text-zinc-500">
            Design branded campaigns, import &amp; compare CSV contact lists against customers, and send via Resend Batch API.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            href="/admin/users"
            className="bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-200 px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-all"
          >
            <ArrowLeft size={14} /> Customers
          </Link>
          <button
            type="button"
            onClick={fetchSummary}
            disabled={loadingSummary}
            className="bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-200 px-3 py-2 rounded-xl text-xs font-bold shadow-sm inline-flex items-center gap-1.5 transition-all disabled:opacity-50"
          >
            <RefreshCw size={13} className={cn(loadingSummary && 'animate-spin')} /> Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-teal-50 text-primary flex items-center justify-center shrink-0">
            <Users size={18} />
          </div>
          <div>
            <p className="text-xl font-black text-zinc-900 leading-none tabular-nums">
              {loadingSummary ? '—' : (summary?.counts.all ?? 0).toLocaleString()}
            </p>
            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400 mt-1">
              Registered Customers
            </p>
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <CreditCard size={18} />
          </div>
          <div>
            <p className="text-xl font-black text-zinc-900 leading-none tabular-nums">
              {loadingSummary ? '—' : (summary?.counts.card_ready ?? 0).toLocaleString()}
            </p>
            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400 mt-1">
              Card-Ready Bidders
            </p>
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <FileSpreadsheet size={18} />
          </div>
          <div>
            <p className="text-xl font-black text-zinc-900 leading-none tabular-nums">
              {loadingSummary ? '—' : (summary?.counts.csv_unregistered ?? 0).toLocaleString()}
            </p>
            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400 mt-1">
              Unregistered CSV Leads
            </p>
          </div>
        </div>

        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <p className="text-xl font-black text-zinc-900 leading-none tabular-nums">
              {loadingSummary ? '—' : sentCampaignsCount.toLocaleString()}
            </p>
            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-400 mt-1">
              Campaigns Sent
            </p>
          </div>
        </div>
      </div>

      {/* Main Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white border border-zinc-200 rounded-2xl p-1.5 shadow-sm w-fit">
        {(
          [
            { id: 'compose', label: 'Compose & Send', icon: Mail },
            { id: 'csv', label: 'CSV Import & Compare', icon: FileSpreadsheet },
            {
              id: 'history',
              label: 'History & Drafts',
              icon: History,
              badge: summary?.campaigns.length ?? 0,
            },
          ] as Array<{ id: StudioTab; label: string; icon: any; badge?: number }>
        ).map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 transition-all',
                active
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50'
              )}
            >
              <tab.icon size={14} className={active ? 'text-primary' : 'text-zinc-400'} />
              {tab.label}
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span
                  className={cn(
                    'px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums',
                    active ? 'bg-white/15 text-primary' : 'bg-zinc-100 text-zinc-600'
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* TAB 1: COMPOSE & SEND */}
      {activeTab === 'compose' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT: Campaign Builder (7 cols) */}
          <div className="xl:col-span-7 space-y-4">
            {/* Quick Templates + Event Quick-Fill */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  Quick Templates &amp; Event Auto-Fill
                </span>
                {activeDraftId && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                    Editing Draft
                    <button
                      type="button"
                      onClick={() => setActiveDraftId(null)}
                      className="hover:text-amber-950"
                      title="Detach draft"
                    >
                      <X size={11} />
                    </button>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {TEMPLATE_PRESETS.map((preset) => {
                  const isActive = activeTemplateId === preset.id
                  const Icon = preset.icon
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className={cn(
                        'p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 group',
                        isActive
                          ? 'bg-zinc-900 text-white border-zinc-900 shadow-sm'
                          : 'bg-zinc-50/70 hover:bg-white text-zinc-800 border-zinc-200 hover:border-primary/50'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Icon
                            size={14}
                            className={cn(
                              'shrink-0',
                              isActive ? 'text-primary' : 'text-primary/80 group-hover:text-primary'
                            )}
                          />
                          <span className="text-[11px] font-black tracking-tight truncate">
                            {preset.label}
                          </span>
                        </div>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider shrink-0',
                            isActive
                              ? 'bg-white/15 text-primary'
                              : 'bg-white border border-zinc-200 text-zinc-500'
                          )}
                        >
                          {preset.audienceBadge}
                        </span>
                      </div>
                      <p
                        className={cn(
                          'text-[10px] font-medium leading-snug',
                          isActive ? 'text-zinc-300' : 'text-zinc-500'
                        )}
                      >
                        {preset.description}
                      </p>
                    </button>
                  )
                })}
              </div>

              {summary && summary.events.length > 0 && (
                <div className="flex items-center gap-2 pt-2 border-t border-zinc-100">
                  <Calendar size={14} className="text-primary shrink-0" />
                  <select
                    value={selectedEventId}
                    onChange={(e) => handleQuickFillEvent(e.target.value)}
                    className="flex-1 h-9 bg-zinc-50 border border-zinc-200 rounded-xl px-3 text-xs font-bold text-zinc-700 outline-none focus:bg-white focus:border-primary"
                  >
                    <option value="">Auto-fill copy, CTA &amp; banner from an Auction Event...</option>
                    {summary.events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        [{ev.status.replace('_', ' ').toUpperCase()}] {ev.title} ({ev.audience_count} interested)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Audience Selector */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  1. Target Audience
                </label>
                <span className="text-xs font-black text-primary tabular-nums">
                  {targetCount.toLocaleString()} recipient(s) selected
                </span>
              </div>

              {/* Active Custom CSV Selection Banner */}
              {customRecipients.length > 0 && (
                <div
                  className={cn(
                    'p-3 rounded-xl border flex items-center justify-between gap-2 transition-all',
                    audience === 'custom_list'
                      ? 'bg-secondary text-white border-secondary'
                      : 'bg-teal-50/70 text-teal-900 border-teal-200'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setAudience('custom_list')}
                    className="flex items-center gap-2 text-left min-w-0 flex-1"
                  >
                    <FileSpreadsheet
                      size={15}
                      className={audience === 'custom_list' ? 'text-primary' : 'text-teal-700'}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate">
                        {customRecipientsLabel || 'Custom CSV Selection'}
                      </p>
                      <p
                        className={cn(
                          'text-[10px] font-semibold',
                          audience === 'custom_list' ? 'text-white/75' : 'text-teal-700'
                        )}
                      >
                        Loaded from CSV Import &amp; Compare ({customRecipients.length} recipients)
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomRecipients([])
                      setCustomRecipientsLabel('')
                      if (audience === 'custom_list') setAudience('all')
                    }}
                    className={cn(
                      'p-1.5 rounded-lg transition-colors',
                      audience === 'custom_list'
                        ? 'hover:bg-white/10 text-white/80'
                        : 'hover:bg-teal-100 text-teal-700'
                    )}
                    title="Clear custom CSV selection"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {/* Platform Customers Segments */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {platformAudiences.map((opt) => {
                  const active = audience === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAudience(opt.id)}
                      className={cn(
                        'p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2',
                        active
                          ? 'bg-zinc-900 text-white border-zinc-900 shadow-sm'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <opt.icon size={12} className={active ? 'text-primary' : 'text-zinc-400'} />
                          <span className="text-[10px] font-black uppercase tracking-wider truncate">
                            {opt.label}
                          </span>
                        </div>
                        {opt.sub && (
                          <p className={cn('text-[9px] mt-0.5 truncate', active ? 'text-zinc-400' : 'text-zinc-400')}>
                            {opt.sub}
                          </p>
                        )}
                      </div>
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums shrink-0',
                          active ? 'bg-white/15 text-primary' : 'bg-zinc-100 text-zinc-600'
                        )}
                      >
                        {loadingSummary ? '…' : opt.count}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Event Selector when Event Audience is active */}
              {audience === 'event_audience' && (
                <div className="pt-1">
                  <label className={labelClasses}>Select Target Event (Registrants + Reminders)</label>
                  <select
                    value={selectedEventId}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    className={inputClasses}
                  >
                    <option value="">Choose an event...</option>
                    {(summary?.events || []).map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title} — {ev.audience_count} registered/reminded user(s)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* CSV / Imported Audiences */}
              <div className="pt-2 border-t border-zinc-100 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Imported CSV Audiences
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('csv')}
                    className="text-[11px] font-bold text-primary hover:underline"
                  >
                    + Upload / Compare CSV
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {csvAudiences.map((opt) => {
                    const active = audience === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAudience(opt.id)}
                        className={cn(
                          'p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2',
                          active
                            ? 'bg-secondary text-white border-secondary shadow-sm'
                            : 'bg-zinc-50/70 text-zinc-700 border-zinc-200 hover:bg-zinc-100/70'
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <opt.icon size={12} className={active ? 'text-primary' : 'text-zinc-400'} />
                            <span className="text-[10px] font-black uppercase tracking-wider truncate">
                              {opt.label}
                            </span>
                          </div>
                          <p className={cn('text-[9px] mt-0.5 truncate', active ? 'text-white/70' : 'text-zinc-400')}>
                            {opt.sub}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums shrink-0',
                            active ? 'bg-white/15 text-primary' : 'bg-white text-zinc-600'
                          )}
                        >
                          {loadingSummary ? '…' : opt.count}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Email Content Editor */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  2. Email Content
                </span>
                <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 cursor-pointer select-none transition-colors">
                  <input
                    type="checkbox"
                    checked={holidayGarland}
                    onChange={(e) => setHolidayGarland(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-primary"
                  />
                  <Sparkles size={12} className="text-amber-500" />
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-700">
                    Holiday Ornaments Header
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClasses}>Email Subject *</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. New Home Depot Liquidation Drop!"
                    className={inputClasses}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Inbox Preview Text (Optional)</label>
                  <input
                    type="text"
                    value={previewText}
                    onChange={(e) => setPreviewText(e.target.value)}
                    placeholder="Short snippet shown in Gmail/Apple Mail..."
                    className={inputClasses}
                  />
                </div>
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
                  <label className={labelClasses}>Headline *</label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="Main email heading..."
                    className={inputClasses}
                  />
                </div>
              </div>

              {/* Banner Image */}
              <div>
                <label className={labelClasses}>Banner Image (Optional URL or Upload)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://... or upload an image"
                    className={inputClasses}
                  />
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadBanner}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingBanner}
                    onClick={() => bannerInputRef.current?.click()}
                    className="h-10 px-3.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-all disabled:opacity-50"
                  >
                    {uploadingBanner ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Upload size={14} />
                    )}
                    Upload
                  </button>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="h-10 w-10 rounded-xl bg-zinc-100 hover:bg-rose-50 hover:text-rose-600 text-zinc-500 flex items-center justify-center shrink-0"
                      title="Remove banner image"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>

              {/* Message Body */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Message Body *
                  </label>
                  <div className="flex items-center gap-1">
                    <Sparkles size={11} className="text-primary" />
                    {['{first_name}', '{full_name}', '{email}'].map((token) => (
                      <button
                        key={token}
                        type="button"
                        onClick={() => insertToken(token)}
                        className="px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 text-teal-800 text-[10px] font-bold transition-colors"
                      >
                        + {token}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={6}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 text-xs font-medium text-zinc-900 outline-none focus:bg-white focus:ring-4 focus:ring-primary/10 focus:border-primary transition-all leading-relaxed"
                />
              </div>

              {/* CTA */}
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

            {/* Delivery & Actions Card */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  3. Test &amp; Delivery (Resend)
                </span>
                <div className="flex items-center gap-1 bg-zinc-100 p-1 rounded-xl self-start">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('now')}
                    className={cn(
                      'px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all',
                      deliveryMode === 'now' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
                    )}
                  >
                    Send Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('schedule')}
                    className={cn(
                      'px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 transition-all',
                      deliveryMode === 'schedule' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500'
                    )}
                  >
                    <Clock size={11} /> Schedule
                  </button>
                </div>
              </div>

              {deliveryMode === 'schedule' && (
                <div>
                  <label className={labelClasses}>Scheduled Send Date &amp; Time (Local)</label>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className={inputClasses}
                  />
                </div>
              )}

              {/* Test Send Bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="Test recipient email address..."
                  className="flex-1 h-9 bg-white border border-zinc-200 rounded-lg px-3 text-xs font-semibold text-zinc-800 outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={sendingTest || sendingLive || !subject.trim() || !body.trim()}
                  onClick={handleSendTest}
                  className="h-9 px-4 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-zinc-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 shrink-0"
                >
                  {sendingTest ? <Loader2 size={14} className="animate-spin" /> : <MailCheck size={14} className="text-primary" />}
                  Send Test Email
                </button>
              </div>

              {/* Primary Footer Buttons */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  disabled={savingDraft || sendingLive || !summary?.tablesReady.campaigns}
                  title={!summary?.tablesReady.campaigns ? 'Apply latest SQL migration to save drafts' : ''}
                  onClick={handleSaveDraft}
                  className="px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-40"
                >
                  {savingDraft ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  {activeDraftId ? 'Update Draft' : 'Save Draft'}
                </button>

                <button
                  type="button"
                  disabled={
                    sendingLive ||
                    sendingTest ||
                    targetCount === 0 ||
                    !subject.trim() ||
                    !headline.trim() ||
                    !body.trim() ||
                    (deliveryMode === 'schedule' && !scheduledAt)
                  }
                  onClick={() => setConfirmSendOpen(true)}
                  className="px-6 py-2.5 rounded-xl bg-zinc-900 hover:bg-primary text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-40"
                >
                  {sendingLive ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : deliveryMode === 'schedule' ? (
                    <Clock size={14} />
                  ) : (
                    <Send size={14} />
                  )}
                  {deliveryMode === 'schedule'
                    ? `Schedule Campaign (${targetCount.toLocaleString()})`
                    : `Send Campaign (${targetCount.toLocaleString()})`}
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT: Sticky Live Branded Preview (5 cols) */}
          <div className="xl:col-span-5 xl:sticky xl:top-5 space-y-3">
            <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
              {/* Preview Header Bar */}
              <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between gap-2 bg-zinc-50/70">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Live Email Preview
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-600 truncate max-w-[260px]">
                    Sample: Sarah Johnson
                  </p>
                </div>
                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-zinc-200">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    className={cn(
                      'p-1.5 rounded-lg transition-colors',
                      previewViewport === 'desktop'
                        ? 'bg-zinc-900 text-white'
                        : 'text-zinc-400 hover:text-zinc-800'
                    )}
                    title="Desktop view"
                  >
                    <Monitor size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    className={cn(
                      'p-1.5 rounded-lg transition-colors',
                      previewViewport === 'mobile'
                        ? 'bg-zinc-900 text-white'
                        : 'text-zinc-400 hover:text-zinc-800'
                    )}
                    title="Mobile view"
                  >
                    <Smartphone size={14} />
                  </button>
                </div>
              </div>

              {/* Inbox Envelope Header */}
              <div className="px-4 py-3 border-b border-zinc-100 bg-white space-y-1 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 w-14">
                    From
                  </span>
                  <span className="font-semibold text-zinc-700 truncate">
                    Virginia Liquidation &lt;noreplay@virginialiquidation.com&gt;
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 w-14">
                    Subject
                  </span>
                  <span className="font-bold text-zinc-900 truncate">{previewRenderedSubject}</span>
                </div>
                {previewText && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 w-14">
                      Preview
                    </span>
                    <span className="text-zinc-400 truncate">{previewText}</span>
                  </div>
                )}
              </div>

              {/* Rendered Email Canvas */}
              <div className="bg-zinc-100 p-4 flex justify-center">
                <div
                  className={cn(
                    'w-full bg-white rounded-2xl border border-zinc-200 overflow-hidden shadow-sm transition-all',
                    previewViewport === 'mobile' ? 'max-w-[340px]' : 'max-w-[560px]'
                  )}
                >
                  {holidayGarland ? (
                    <div className="bg-white w-full">
                      <HolidayGarland variant="email" />
                    </div>
                  ) : (
                    <div className="h-1 w-full bg-primary" />
                  )}
                  <div
                    className={cn(
                      'bg-white px-6 text-center border-b border-zinc-100',
                      holidayGarland ? 'pt-1.5 pb-5' : 'py-5'
                    )}
                  >
                    <img
                      src="/images/logo-virginia-transparent.png"
                      alt="Virginia Liquidation"
                      className="h-9 w-auto mx-auto object-contain"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                      }}
                    />
                  </div>
                  {imageUrl && (
                    <div className="h-44 w-full bg-zinc-100 overflow-hidden">
                      <img src={imageUrl} alt="" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="p-6 space-y-3">
                    {eyebrow && (
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
                        {eyebrow}
                      </p>
                    )}
                    <h3 className="text-xl font-black text-secondary leading-tight">
                      {previewRenderedHeadline}
                    </h3>
                    <div className="space-y-2.5 text-xs text-zinc-600 leading-relaxed whitespace-pre-line">
                      {previewRenderedBody}
                    </div>
                    {ctaLabel && ctaUrl && (
                      <div className="pt-3 text-center">
                        <span className="inline-block bg-primary text-white px-6 py-3 rounded-xl text-[11px] font-black uppercase tracking-wider">
                          {ctaLabel}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="px-6 py-3.5 border-t border-zinc-100 text-center text-[10px] text-zinc-400 space-y-0.5">
                    <p className="font-bold text-zinc-500">
                      Virginia Liquidation • 6415 Virginia Manor Rd, Beltsville, MD 20705
                    </p>
                    <p>&copy; {new Date().getFullYear()} Virginia Liquidation</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CSV IMPORT & COMPARE */}
      {activeTab === 'csv' && (
        <CsvImportCompareTab
          savedContacts={summary?.savedContacts || []}
          contactsTableReady={summary?.tablesReady.contacts ?? false}
          onRefreshData={fetchSummary}
          onTargetInCampaign={handleTargetFromCsv}
        />
      )}

      {/* TAB 3: HISTORY & DRAFTS */}
      {activeTab === 'history' && (
        <CampaignHistoryTab
          campaigns={summary?.campaigns || []}
          campaignsTableReady={summary?.tablesReady.campaigns ?? false}
          onLoadCampaign={handleLoadFromHistory}
          onRefreshData={fetchSummary}
        />
      )}

      {/* Send Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmSendOpen}
        onClose={() => setConfirmSendOpen(false)}
        onConfirm={handleConfirmSendCampaign}
        title={deliveryMode === 'schedule' ? 'Schedule Email Campaign' : 'Send Email Campaign'}
        message={
          deliveryMode === 'schedule'
            ? `Schedule "${subject}" via Resend to ${targetCount.toLocaleString()} recipient(s) for ${scheduledAt ? new Date(scheduledAt).toLocaleString() : ''}?`
            : `Send "${subject}" immediately via Resend Batch API to ${targetCount.toLocaleString()} recipient(s)?`
        }
        confirmText={
          deliveryMode === 'schedule'
            ? `Schedule (${targetCount.toLocaleString()})`
            : `Send Now (${targetCount.toLocaleString()})`
        }
        variant="primary"
      />
    </div>
  )
}

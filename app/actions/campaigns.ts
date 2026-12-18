'use server'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { campaignEmailTemplate } from '@/lib/emails/templates/campaign'

export type CampaignAudience = 'all' | 'card_ready' | 'no_card' | 'past_buyers'

const FROM_EMAIL =
  process.env.NEXT_PUBLIC_RESEND_FROM || 'Virginia Liquidation <noreplay@virginialiquidation.com>'

async function verifyAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, full_name, email')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'admin') {
    return { error: 'Forbidden: admin access required' }
  }

  return {
    user,
    adminEmail: profile.email || user.email || '',
    adminName: profile.full_name || 'Admin',
  }
}

export interface CampaignAudienceSummary {
  adminEmail: string
  counts: Record<CampaignAudience, number>
  events: Array<{
    id: string
    slug: string | null
    title: string
    status: string
    image_url: string | null
    start_at: string | null
  }>
}

export async function getCampaignAudienceSummary(): Promise<{
  data?: CampaignAudienceSummary
  error?: string
}> {
  try {
    const auth = await verifyAdmin()
    if (auth.error) return { error: auth.error }

    const adminSupabase = createAdminClient()

    const [clientsRes, paidSalesRes, eventsRes] = await Promise.all([
      adminSupabase
        .from('profiles')
        .select('id, email, default_payment_method_id')
        .eq('role', 'client'),
      adminSupabase
        .from('sales')
        .select('winner_id')
        .eq('status', 'paid'),
      adminSupabase
        .from('auction_events')
        .select('id, slug, title, status, image_url, start_at')
        .in('status', ['live', 'coming_soon', 'scheduled'])
        .order('start_at', { ascending: true }),
    ])

    const clients = (clientsRes.data || []).filter((c: any) => Boolean(c.email && c.email.includes('@')))
    const buyerIds = new Set((paidSalesRes.data || []).map((s: any) => s.winner_id))

    const counts: Record<CampaignAudience, number> = {
      all: clients.length,
      card_ready: clients.filter((c: any) => Boolean(c.default_payment_method_id)).length,
      no_card: clients.filter((c: any) => !c.default_payment_method_id).length,
      past_buyers: clients.filter((c: any) => buyerIds.has(c.id)).length,
    }

    return {
      data: {
        adminEmail: auth.adminEmail || '',
        counts,
        events: eventsRes.data || [],
      },
    }
  } catch (err: any) {
    console.error('CAMPAIGN SUMMARY ERROR:', err?.message || err)
    return { error: err?.message || 'Failed to load campaign audience' }
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function sendEmailCampaignAction(params: {
  audience: CampaignAudience
  subject: string
  eyebrow?: string
  headline: string
  body: string
  ctaLabel?: string
  ctaUrl?: string
  imageUrl?: string
  testOnly?: boolean
}) {
  try {
    const auth = await verifyAdmin()
    if (auth.error) return { success: false, error: auth.error }

    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) {
      return { success: false, error: 'RESEND_API_KEY is not configured on the server.' }
    }

    const subject = params.subject.trim()
    const headline = params.headline.trim()
    const body = params.body.trim()
    if (!subject || !headline || !body) {
      return { success: false, error: 'Subject, headline, and message body are required.' }
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'

    // 1. Test email mode: send 1 email strictly to logged-in admin
    if (params.testOnly) {
      if (!auth.adminEmail) {
        return { success: false, error: 'No admin email found on your account.' }
      }
      const firstName = (auth.adminName || 'Admin').split(' ')[0]
      const html = campaignEmailTemplate({
        firstName,
        eyebrow: params.eyebrow,
        headline,
        body,
        ctaLabel: params.ctaLabel,
        ctaUrl: params.ctaUrl,
        imageUrl: params.imageUrl,
        siteUrl,
      })

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          from: FROM_EMAIL,
          to: auth.adminEmail,
          subject: `[TEST] ${subject}`,
          html,
        }),
      })

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        return { success: false, error: errBody?.message || `Resend returned ${res.status}` }
      }

      return { success: true, sent: 1, failed: 0, testEmail: auth.adminEmail }
    }

    // 2. Live Campaign Mode: resolve target audience recipients
    const adminSupabase = createAdminClient()

    const [clientsRes, paidSalesRes] = await Promise.all([
      adminSupabase
        .from('profiles')
        .select('id, full_name, email, default_payment_method_id')
        .eq('role', 'client'),
      params.audience === 'past_buyers'
        ? adminSupabase.from('sales').select('winner_id').eq('status', 'paid')
        : Promise.resolve({ data: [] as any[] }),
    ])

    const buyerIds = new Set((paidSalesRes.data || []).map((s: any) => s.winner_id))
    const seenEmails = new Set<string>()
    const recipients: Array<{ email: string; firstName: string }> = []

    for (const c of clientsRes.data || []) {
      const email = (c.email || '').trim().toLowerCase()
      if (!email || !email.includes('@') || seenEmails.has(email)) continue

      if (params.audience === 'card_ready' && !c.default_payment_method_id) continue
      if (params.audience === 'no_card' && c.default_payment_method_id) continue
      if (params.audience === 'past_buyers' && !buyerIds.has(c.id)) continue

      seenEmails.add(email)
      const firstName = (c.full_name || '').trim().split(/\s+/)[0] || 'Valued Bidder'
      recipients.push({ email, firstName })
    }

    if (recipients.length === 0) {
      return { success: false, error: 'No eligible recipients found for the selected audience.' }
    }

    // 3. Send via Resend Batch API (max 100 emails per batch, 600ms pacing for rate limits)
    let sent = 0
    let failed = 0
    const BATCH_SIZE = 100

    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const chunk = recipients.slice(i, i + BATCH_SIZE)
      const payload = chunk.map((r) => ({
        from: FROM_EMAIL,
        to: r.email,
        subject,
        html: campaignEmailTemplate({
          firstName: r.firstName,
          eyebrow: params.eyebrow,
          headline,
          body,
          ctaLabel: params.ctaLabel,
          ctaUrl: params.ctaUrl,
          imageUrl: params.imageUrl,
          siteUrl,
        }),
      }))

      try {
        const res = await fetch('https://api.resend.com/emails/batch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payload),
        })

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}))
          console.error('RESEND CAMPAIGN BATCH ERROR:', errBody)
          failed += chunk.length
        } else {
          sent += chunk.length
        }
      } catch (batchErr: any) {
        console.error('RESEND CAMPAIGN BATCH EXCEPTION:', batchErr?.message)
        failed += chunk.length
      }

      if (i + BATCH_SIZE < recipients.length) {
        await wait(600)
      }
    }

    return {
      success: sent > 0,
      sent,
      failed,
      total: recipients.length,
      error: sent === 0 ? 'All email batches failed to send. Check Resend logs.' : undefined,
    }
  } catch (err: any) {
    console.error('SEND CAMPAIGN ERROR:', err?.message || err)
    return { success: false, error: err?.message || 'Failed to send email campaign' }
  }
}

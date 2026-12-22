'use server'

import crypto from 'crypto'
import { revalidatePath } from 'next/cache'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import {
  campaignEmailTemplate,
  interpolateCampaignText,
} from '@/lib/emails/templates/campaign'

export type CampaignAudience =
  | 'all'
  | 'card_ready'
  | 'no_card'
  | 'past_buyers'
  | 'active_7d'
  | 'event_audience'
  | 'csv_unregistered'
  | 'csv_all'
  | 'combined_all'
  | 'custom_list'

const FROM_EMAIL =
  process.env.NEXT_PUBLIC_RESEND_FROM ||
  'Virginia Liquidation <noreplay@virginialiquidation.com>'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function verifyAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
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

export interface CampaignEventOption {
  id: string
  slug: string | null
  title: string
  status: string
  image_url: string | null
  start_at: string | null
  audience_count: number
}

export interface SavedMarketingContact {
  id: string
  email: string
  full_name: string | null
  phone: string | null
  address_line: string | null
  city: string | null
  state: string | null
  zip_code: string | null
  source_tag: string | null
  converted_profile_id: string | null
  converted_at: string | null
  created_at: string
  is_registered: boolean
  existing_profile?: {
    id: string
    full_name: string | null
    is_verified: boolean
    has_card: boolean
  } | null
}

export interface EmailCampaignRecord {
  id: string
  name: string | null
  audience: string
  audience_meta: Record<string, any> | null
  subject: string
  eyebrow: string | null
  headline: string
  body: string
  cta_label: string | null
  cta_url: string | null
  image_url: string | null
  status: 'draft' | 'scheduled' | 'sent' | 'partial' | 'failed'
  scheduled_at: string | null
  total_recipients: number
  sent_count: number
  failed_count: number
  error_message: string | null
  created_at: string
  sent_at: string | null
}

export interface CampaignAudienceSummary {
  adminEmail: string
  holidayModeEnabled: boolean
  counts: {
    all: number
    card_ready: number
    no_card: number
    past_buyers: number
    active_7d: number
    csv_all: number
    csv_unregistered: number
    combined_all: number
  }
  events: CampaignEventOption[]
  campaigns: EmailCampaignRecord[]
  savedContacts: SavedMarketingContact[]
  tablesReady: {
    campaigns: boolean
    contacts: boolean
  }
}

export interface CsvContactInput {
  email: string
  full_name?: string
  phone?: string
  address_line?: string
  city?: string
  state?: string
  zip_code?: string
  source_tag?: string
}

export interface ComparedCsvRow {
  rowIndex: number
  email: string
  full_name: string
  phone: string
  address_line: string
  city: string
  state: string
  zip_code: string
  status: 'registered' | 'not_registered' | 'duplicate' | 'invalid'
  reason?: string
  existingProfile?: {
    id: string
    full_name: string | null
    email: string
    role: string
    phone: string | null
    is_verified: boolean
    has_card: boolean
    created_at: string | null
    bids_count: number
    sales_count: number
  }
}

export interface CsvComparisonResult {
  rows: ComparedCsvRow[]
  summary: {
    total: number
    registered: number
    not_registered: number
    duplicates: number
    invalid: number
  }
}

function isMissingTableError(error: any): boolean {
  const msg = String(error?.message || '').toLowerCase()
  const code = String(error?.code || '')
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  )
}

export async function getCampaignAudienceSummary(): Promise<{
  data?: CampaignAudienceSummary
  error?: string
}> {
  try {
    const auth = await verifyAdmin()
    if (auth.error) return { error: auth.error }

    const adminSupabase = createAdminClient()

    const [
      clientsRes,
      paidSalesRes,
      eventsRes,
      registrationsRes,
      remindersRes,
      campaignsRes,
      contactsRes,
      settingsRes,
    ] = await Promise.all([
      adminSupabase
        .from('profiles')
        .select('id, email, full_name, is_verified, default_payment_method_id, last_sign_in_at')
        .eq('role', 'client'),
      adminSupabase.from('sales').select('winner_id').eq('status', 'paid'),
      adminSupabase
        .from('auction_events')
        .select('id, slug, title, status, image_url, start_at')
        .in('status', ['live', 'coming_soon', 'scheduled', 'closed'])
        .order('start_at', { ascending: false })
        .limit(30),
      adminSupabase.from('event_registrations').select('event_id, user_id'),
      adminSupabase.from('event_reminders').select('event_id, user_id'),
      adminSupabase
        .from('email_campaigns')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
      adminSupabase
        .from('marketing_contacts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5000),
      adminSupabase
        .from('site_settings')
        .select('holiday_mode_enabled')
        .eq('id', 'global')
        .maybeSingle(),
    ])

    const clients = (clientsRes.data || []).filter((c: any) =>
      Boolean(c.email && EMAIL_REGEX.test(c.email.trim()))
    )
    const clientByEmail = new Map<string, any>()
    for (const c of clients) {
      clientByEmail.set(c.email.trim().toLowerCase(), c)
    }

    const buyerIds = new Set((paidSalesRes.data || []).map((s: any) => s.winner_id))
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000

    // Event audience sets (registrations + reminders per event)
    const eventUsersMap = new Map<string, Set<string>>()
    for (const r of registrationsRes.data || []) {
      if (!r.event_id || !r.user_id) continue
      if (!eventUsersMap.has(r.event_id)) eventUsersMap.set(r.event_id, new Set())
      eventUsersMap.get(r.event_id)!.add(r.user_id)
    }
    for (const r of remindersRes.data || []) {
      if (!r.event_id || !r.user_id) continue
      if (!eventUsersMap.has(r.event_id)) eventUsersMap.set(r.event_id, new Set())
      eventUsersMap.get(r.event_id)!.add(r.user_id)
    }

    const events: CampaignEventOption[] = (eventsRes.data || []).map((ev: any) => ({
      id: ev.id,
      slug: ev.slug || null,
      title: ev.title,
      status: ev.status,
      image_url: ev.image_url || null,
      start_at: ev.start_at || null,
      audience_count: eventUsersMap.get(ev.id)?.size ?? 0,
    }))

    const campaignsTableReady = !campaignsRes.error || !isMissingTableError(campaignsRes.error)
    const contactsTableReady = !contactsRes.error || !isMissingTableError(contactsRes.error)

    const rawContacts = contactsTableReady ? contactsRes.data || [] : []
    const savedContacts: SavedMarketingContact[] = rawContacts.map((c: any) => {
      const normalized = (c.email || '').trim().toLowerCase()
      const matched = clientByEmail.get(normalized)
      return {
        id: c.id,
        email: normalized,
        full_name: c.full_name || null,
        phone: c.phone || null,
        address_line: c.address_line || null,
        city: c.city || null,
        state: c.state || null,
        zip_code: c.zip_code || null,
        source_tag: c.source_tag || null,
        converted_profile_id: c.converted_profile_id || matched?.id || null,
        converted_at: c.converted_at || null,
        created_at: c.created_at,
        is_registered: Boolean(matched),
        existing_profile: matched
          ? {
              id: matched.id,
              full_name: matched.full_name || null,
              is_verified: Boolean(matched.is_verified),
              has_card: Boolean(matched.default_payment_method_id),
            }
          : null,
      }
    })

    const csvUnregisteredCount = savedContacts.filter((c) => !c.is_registered).length
    const combinedUniqueEmails = new Set<string>(clientByEmail.keys())
    for (const c of savedContacts) {
      if (EMAIL_REGEX.test(c.email)) combinedUniqueEmails.add(c.email)
    }

    const counts = {
      all: clientByEmail.size,
      card_ready: clients.filter((c: any) => Boolean(c.default_payment_method_id)).length,
      no_card: clients.filter((c: any) => !c.default_payment_method_id).length,
      past_buyers: clients.filter((c: any) => buyerIds.has(c.id)).length,
      active_7d: clients.filter(
        (c: any) => c.last_sign_in_at && new Date(c.last_sign_in_at).getTime() >= sevenDaysAgo
      ).length,
      csv_all: savedContacts.length,
      csv_unregistered: csvUnregisteredCount,
      combined_all: combinedUniqueEmails.size,
    }

    return {
      data: {
        adminEmail: auth.adminEmail || '',
        holidayModeEnabled: Boolean(settingsRes.data?.holiday_mode_enabled),
        counts,
        events,
        campaigns: campaignsTableReady ? ((campaignsRes.data || []) as EmailCampaignRecord[]) : [],
        savedContacts,
        tablesReady: {
          campaigns: campaignsTableReady,
          contacts: contactsTableReady,
        },
      },
    }
  } catch (err: any) {
    console.error('CAMPAIGN SUMMARY ERROR:', err?.message || err)
    return { error: err?.message || 'Failed to load campaign audience' }
  }
}

export async function compareCsvContactsAction(
  contacts: CsvContactInput[]
): Promise<{ data?: CsvComparisonResult; error?: string }> {
  try {
    const auth = await verifyAdmin()
    if (auth.error) return { error: auth.error }

    if (!Array.isArray(contacts) || contacts.length === 0) {
      return { error: 'No contacts provided to compare.' }
    }

    const adminSupabase = createAdminClient()
    const { data: profiles, error } = await adminSupabase
      .from('profiles')
      .select(
        'id, email, full_name, role, phone, is_verified, default_payment_method_id, created_at, bids(count), sales(count)'
      )

    if (error) return { error: error.message }

    const profileMap = new Map<string, any>()
    for (const p of profiles || []) {
      const normalized = (p.email || '').trim().toLowerCase()
      if (normalized) profileMap.set(normalized, p)
    }

    const seenInCsv = new Set<string>()
    const rows: ComparedCsvRow[] = []
    let registered = 0
    let notRegistered = 0
    let duplicates = 0
    let invalid = 0

    contacts.forEach((raw, idx) => {
      const email = (raw.email || '').trim().toLowerCase()
      const full_name = (raw.full_name || '').trim()
      const phone = (raw.phone || '').trim()
      const address_line = (raw.address_line || '').trim()
      const city = (raw.city || '').trim()
      const state = (raw.state || '').trim()
      const zip_code = (raw.zip_code || '').trim()

      if (!email || !EMAIL_REGEX.test(email)) {
        invalid++
        rows.push({
          rowIndex: idx + 1,
          email: raw.email || '',
          full_name,
          phone,
          address_line,
          city,
          state,
          zip_code,
          status: 'invalid',
          reason: !email ? 'Missing email address' : 'Invalid email format',
        })
        return
      }

      if (seenInCsv.has(email)) {
        duplicates++
        rows.push({
          rowIndex: idx + 1,
          email,
          full_name,
          phone,
          address_line,
          city,
          state,
          zip_code,
          status: 'duplicate',
          reason: 'Duplicate email in CSV file',
        })
        return
      }

      seenInCsv.add(email)
      const matched = profileMap.get(email)

      if (matched) {
        registered++
        rows.push({
          rowIndex: idx + 1,
          email,
          full_name: full_name || matched.full_name || '',
          phone: phone || matched.phone || '',
          address_line,
          city,
          state,
          zip_code,
          status: 'registered',
          existingProfile: {
            id: matched.id,
            full_name: matched.full_name || null,
            email: matched.email,
            role: matched.role || 'client',
            phone: matched.phone || null,
            is_verified: Boolean(matched.is_verified),
            has_card: Boolean(matched.default_payment_method_id),
            created_at: matched.created_at || null,
            bids_count: matched.bids?.[0]?.count ?? 0,
            sales_count: matched.sales?.[0]?.count ?? 0,
          },
        })
      } else {
        notRegistered++
        rows.push({
          rowIndex: idx + 1,
          email,
          full_name,
          phone,
          address_line,
          city,
          state,
          zip_code,
          status: 'not_registered',
        })
      }
    })

    return {
      data: {
        rows,
        summary: {
          total: contacts.length,
          registered,
          not_registered: notRegistered,
          duplicates,
          invalid,
        },
      },
    }
  } catch (err: any) {
    console.error('COMPARE CSV ERROR:', err?.message || err)
    return { error: err?.message || 'Failed to compare CSV contacts' }
  }
}

export async function saveMarketingContactsAction(
  contacts: CsvContactInput[],
  sourceTag?: string
): Promise<{ success: boolean; saved?: number; error?: string }> {
  try {
    const auth = await verifyAdmin()
    if (auth.error) return { success: false, error: auth.error }

    const deduped = new Map<string, CsvContactInput>()
    for (const c of contacts) {
      const email = (c.email || '').trim().toLowerCase()
      if (!email || !EMAIL_REGEX.test(email)) continue
      if (!deduped.has(email)) {
        deduped.set(email, { ...c, email })
      }
    }

    if (deduped.size === 0) {
      return { success: false, error: 'No valid contacts to save.' }
    }

    const adminSupabase = createAdminClient()
    const tag = (sourceTag || '').trim() || `CSV Import ${new Date().toISOString().slice(0, 10)}`
    const now = new Date().toISOString()

    // Fetch existing marketing_contacts emails to perform clean update vs insert
    const { data: existingRows, error: fetchErr } = await adminSupabase
      .from('marketing_contacts')
      .select('id, email')

    if (fetchErr) {
      if (isMissingTableError(fetchErr)) {
        return {
          success: false,
          error:
            'The marketing_contacts table is not created yet. Run the latest Supabase migration to enable persistent CSV contact lists.',
        }
      }
      return { success: false, error: fetchErr.message }
    }

    const existingMap = new Map<string, string>()
    for (const r of existingRows || []) {
      existingMap.set((r.email || '').trim().toLowerCase(), r.id)
    }

    const toInsert: any[] = []
    const toUpdate: Array<{ id: string; payload: any }> = []

    for (const [email, c] of deduped.entries()) {
      const existingId = existingMap.get(email)
      if (existingId) {
        const payload: Record<string, any> = { updated_at: now }
        if (c.full_name?.trim()) payload.full_name = c.full_name.trim()
        if (c.phone?.trim()) payload.phone = c.phone.trim()
        if (c.address_line?.trim()) payload.address_line = c.address_line.trim()
        if (c.city?.trim()) payload.city = c.city.trim()
        if (c.state?.trim()) payload.state = c.state.trim()
        if (c.zip_code?.trim()) payload.zip_code = c.zip_code.trim()
        payload.source_tag = c.source_tag?.trim() || tag
        toUpdate.push({ id: existingId, payload })
      } else {
        toInsert.push({
          email,
          full_name: c.full_name?.trim() || null,
          phone: c.phone?.trim() || null,
          address_line: c.address_line?.trim() || null,
          city: c.city?.trim() || null,
          state: c.state?.trim() || null,
          zip_code: c.zip_code?.trim() || null,
          source_tag: c.source_tag?.trim() || tag,
          created_at: now,
          updated_at: now,
        })
      }
    }

    // Batch inserts in chunks of 200
    for (let i = 0; i < toInsert.length; i += 200) {
      const chunk = toInsert.slice(i, i + 200)
      const { error } = await adminSupabase.from('marketing_contacts').insert(chunk)
      if (error) return { success: false, error: error.message }
    }

    // Batch updates in chunks of 20
    for (let i = 0; i < toUpdate.length; i += 20) {
      const chunk = toUpdate.slice(i, i + 20)
      await Promise.all(
        chunk.map((item) =>
          adminSupabase
            .from('marketing_contacts')
            .update(item.payload)
            .eq('id', item.id)
        )
      )
    }

    revalidatePath('/admin/campaigns')
    return { success: true, saved: deduped.size }
  } catch (err: any) {
    console.error('SAVE CONTACTS ERROR:', err?.message || err)
    return { success: false, error: err?.message || 'Failed to save contacts' }
  }
}

export async function deleteMarketingContactsAction(ids: string[]) {
  try {
    const auth = await verifyAdmin()
    if (auth.error) return { success: false, error: auth.error }
    if (!ids.length) return { success: false, error: 'No contacts selected.' }

    const adminSupabase = createAdminClient()
    const { error } = await adminSupabase
      .from('marketing_contacts')
      .delete()
      .in('id', ids)

    if (error) return { success: false, error: error.message }

    revalidatePath('/admin/campaigns')
    return { success: true, deleted: ids.length }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete contacts' }
  }
}

export async function convertCsvToCustomersAction(
  contacts: CsvContactInput[],
  options?: { sendWelcomeEmail?: boolean; sourceTag?: string }
): Promise<{
  success: boolean
  created: number
  skipped: number
  failed: number
  emailed: number
  errors: Array<{ email: string; error: string }>
  error?: string
}> {
  try {
    const auth = await verifyAdmin()
    if (auth.error) {
      return {
        success: false,
        created: 0,
        skipped: 0,
        failed: 0,
        emailed: 0,
        errors: [],
        error: auth.error,
      }
    }

    const adminSupabase = createAdminClient()
    const { data: existingProfiles, error: fetchErr } = await adminSupabase
      .from('profiles')
      .select('email')

    if (fetchErr) {
      return {
        success: false,
        created: 0,
        skipped: 0,
        failed: 0,
        emailed: 0,
        errors: [],
        error: fetchErr.message,
      }
    }

    const existingEmails = new Set(
      (existingProfiles || [])
        .map((p: any) => (p.email || '').trim().toLowerCase())
        .filter(Boolean)
    )

    const seen = new Set<string>()
    const toCreate: CsvContactInput[] = []
    let skipped = 0

    for (const c of contacts) {
      const email = (c.email || '').trim().toLowerCase()
      if (!email || !EMAIL_REGEX.test(email) || seen.has(email)) {
        skipped++
        continue
      }
      seen.add(email)
      if (existingEmails.has(email)) {
        skipped++
        continue
      }
      toCreate.push({ ...c, email })
    }

    if (toCreate.length === 0) {
      return {
        success: true,
        created: 0,
        skipped,
        failed: 0,
        emailed: 0,
        errors: [],
      }
    }

    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'
    const resendApiKey = process.env.RESEND_API_KEY
    const shouldSendWelcome = Boolean(options?.sendWelcomeEmail && resendApiKey)

    let created = 0
    let failed = 0
    let emailed = 0
    const errors: Array<{ email: string; error: string }> = []
    const welcomePayloads: Array<{
      from: string
      to: string
      subject: string
      html: string
    }> = []

    const CONCURRENCY = 5
    for (let i = 0; i < toCreate.length; i += CONCURRENCY) {
      const batch = toCreate.slice(i, i + CONCURRENCY)

      await Promise.all(
        batch.map(async (contact) => {
          const email = contact.email
          const fallbackName = email
            .split('@')[0]
            .replace(/[._-]+/g, ' ')
            .replace(/\b\w/g, (l) => l.toUpperCase())
          const fullName = (contact.full_name || '').trim() || fallbackName
          const randomPassword = crypto.randomBytes(12).toString('base64url') + 'A1!'

          try {
            const { data: authData, error: authErr } =
              await adminSupabase.auth.admin.createUser({
                email,
                password: randomPassword,
                email_confirm: true,
                user_metadata: {
                  full_name: fullName,
                  role: 'client',
                  phone: contact.phone?.trim() || undefined,
                  address_line: contact.address_line?.trim() || undefined,
                  city: contact.city?.trim() || undefined,
                  state: contact.state?.trim() || undefined,
                  zip_code: contact.zip_code?.trim() || undefined,
                  country: 'USA',
                },
              })

            if (authErr || !authData?.user) {
              const msg = authErr?.message || 'Failed to create auth user'
              if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('exists')) {
                skipped++
              } else {
                failed++
                errors.push({ email, error: msg })
              }
              return
            }

            // Ensure profile has all mapped fields cleanly updated
            await adminSupabase
              .from('profiles')
              .update({
                role: 'client',
                full_name: fullName,
                email,
                phone: contact.phone?.trim() || null,
                address_line: contact.address_line?.trim() || null,
                city: contact.city?.trim() || null,
                state: contact.state?.trim() || null,
                zip_code: contact.zip_code?.trim() || null,
                country: 'USA',
                updated_at: new Date().toISOString(),
              })
              .eq('id', authData.user.id)

            // Best-effort mark marketing_contacts as converted
            try {
              await adminSupabase
                .from('marketing_contacts')
                .update({
                  converted_profile_id: authData.user.id,
                  converted_at: new Date().toISOString(),
                })
                .ilike('email', email)
            } catch {
              // Ignore if table not yet migrated
            }

            created++

            if (shouldSendWelcome) {
              const { data: linkData } = await adminSupabase.auth.admin.generateLink({
                type: 'recovery',
                email,
                options: {
                  redirectTo: `${siteUrl}/auth/reset-password`,
                },
              })

              const activationUrl =
                linkData?.properties?.action_link || `${siteUrl}/auth/signin`
              const firstName = fullName.split(/\s+/)[0] || 'Valued Bidder'

              welcomePayloads.push({
                from: FROM_EMAIL,
                to: email,
                subject: 'Your Virginia Liquidation Bidder Account is Ready',
                html: campaignEmailTemplate({
                  firstName,
                  fullName,
                  email,
                  eyebrow: 'WELCOME TO VIRGINIA LIQUIDATION',
                  headline: 'Activate Your Bidder Account',
                  body: `Hello {first_name},\n\nWe have created your bidder account on Virginia Liquidation so you can bid on inspected Home Depot returns, tools, appliances, and overstock inventory with convenient local pickup in Beltsville, MD.\n\nClick the button below to set your password and start browsing upcoming liquidation auctions.`,
                  ctaLabel: 'Set Your Password & Browse',
                  ctaUrl: activationUrl,
                  siteUrl,
                }),
              })
            }
          } catch (rowErr: any) {
            failed++
            errors.push({ email, error: rowErr?.message || 'Unexpected error' })
          }
        })
      )
    }

    // Send welcome emails in Resend batches of 100 if opted in
    if (shouldSendWelcome && welcomePayloads.length > 0 && resendApiKey) {
      for (let i = 0; i < welcomePayloads.length; i += 100) {
        const chunk = welcomePayloads.slice(i, i + 100)
        try {
          const res = await fetch('https://api.resend.com/emails/batch', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify(chunk),
          })
          if (res.ok) emailed += chunk.length
        } catch {
          // Non-fatal
        }
        if (i + 100 < welcomePayloads.length) await wait(600)
      }
    }

    revalidatePath('/admin/users')
    revalidatePath('/admin/campaigns')

    return {
      success: created > 0 || (failed === 0 && skipped > 0),
      created,
      skipped,
      failed,
      emailed,
      errors: errors.slice(0, 25),
    }
  } catch (err: any) {
    console.error('CONVERT CSV TO CUSTOMERS ERROR:', err?.message || err)
    return {
      success: false,
      created: 0,
      skipped: 0,
      failed: 0,
      emailed: 0,
      errors: [],
      error: err?.message || 'Failed to convert contacts to customers',
    }
  }
}

export async function saveCampaignDraftAction(params: {
  id?: string
  name?: string
  audience: CampaignAudience
  audienceMeta?: Record<string, any>
  subject: string
  eyebrow?: string
  headline: string
  body: string
  ctaLabel?: string
  ctaUrl?: string
  imageUrl?: string
}) {
  try {
    const auth = await verifyAdmin()
    if (auth.error) return { success: false, error: auth.error }

    const adminSupabase = createAdminClient()
    const payload = {
      name: params.name?.trim() || params.subject.trim() || 'Untitled Draft',
      audience: params.audience,
      audience_meta: params.audienceMeta || {},
      subject: params.subject.trim() || 'Untitled Campaign',
      eyebrow: params.eyebrow?.trim() || null,
      headline: params.headline.trim() || 'Untitled Headline',
      body: params.body.trim() || '',
      cta_label: params.ctaLabel?.trim() || null,
      cta_url: params.ctaUrl?.trim() || null,
      image_url: params.imageUrl?.trim() || null,
      status: 'draft' as const,
      updated_at: new Date().toISOString(),
    }

    if (params.id) {
      const { data, error } = await adminSupabase
        .from('email_campaigns')
        .update(payload)
        .eq('id', params.id)
        .select('*')
        .single()

      if (error) {
        if (isMissingTableError(error)) {
          return {
            success: false,
            error: 'Run the latest Supabase migration to enable saving drafts.',
          }
        }
        return { success: false, error: error.message }
      }
      revalidatePath('/admin/campaigns')
      return { success: true, campaign: data as EmailCampaignRecord }
    } else {
      const { data, error } = await adminSupabase
        .from('email_campaigns')
        .insert({
          ...payload,
          created_by: auth.user?.id || null,
        })
        .select('*')
        .single()

      if (error) {
        if (isMissingTableError(error)) {
          return {
            success: false,
            error: 'Run the latest Supabase migration to enable saving drafts.',
          }
        }
        return { success: false, error: error.message }
      }
      revalidatePath('/admin/campaigns')
      return { success: true, campaign: data as EmailCampaignRecord }
    }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save draft' }
  }
}

export async function deleteCampaignAction(id: string) {
  try {
    const auth = await verifyAdmin()
    if (auth.error) return { success: false, error: auth.error }

    const adminSupabase = createAdminClient()
    const { error } = await adminSupabase
      .from('email_campaigns')
      .delete()
      .eq('id', id)

    if (error) return { success: false, error: error.message }

    revalidatePath('/admin/campaigns')
    return { success: true }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete campaign' }
  }
}

export async function sendEmailCampaignAction(params: {
  draftId?: string
  name?: string
  audience: CampaignAudience
  eventId?: string
  customRecipients?: Array<{ email: string; full_name?: string }>
  subject: string
  previewText?: string
  eyebrow?: string
  headline: string
  body: string
  ctaLabel?: string
  ctaUrl?: string
  imageUrl?: string
  holidayGarland?: boolean
  scheduledAt?: string
  testOnly?: boolean
  testEmail?: string
}) {
  try {
    const auth = await verifyAdmin()
    if (auth.error) return { success: false, error: auth.error }

    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) {
      return {
        success: false,
        error: 'RESEND_API_KEY is not configured on the server.',
      }
    }

    const subject = params.subject.trim()
    const headline = params.headline.trim()
    const body = params.body.trim()
    if (!subject || !headline || !body) {
      return {
        success: false,
        error: 'Subject, headline, and message body are required.',
      }
    }

    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL || 'https://virginialiquidation.vercel.app'

    // 1. Test Email Mode
    if (params.testOnly) {
      const targetEmail = (params.testEmail || auth.adminEmail || '').trim()
      if (!targetEmail || !EMAIL_REGEX.test(targetEmail)) {
        return {
          success: false,
          error: 'Please enter a valid test email address.',
        }
      }

      const fullName = auth.adminName || 'Admin'
      const firstName = fullName.split(' ')[0] || 'Admin'
      const renderedSubject = interpolateCampaignText(subject, {
        firstName,
        fullName,
        email: targetEmail,
      })

      const html = campaignEmailTemplate({
        firstName,
        fullName,
        email: targetEmail,
        eyebrow: params.eyebrow,
        headline,
        body,
        previewText: params.previewText,
        ctaLabel: params.ctaLabel,
        ctaUrl: params.ctaUrl,
        imageUrl: params.imageUrl,
        holidayGarland: params.holidayGarland,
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
          to: targetEmail,
          subject: `[TEST] ${renderedSubject}`,
          html,
        }),
      })

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        return {
          success: false,
          error: errBody?.message || `Resend returned ${res.status}`,
        }
      }

      return { success: true, sent: 1, failed: 0, testEmail: targetEmail }
    }

    // 2. Resolve Live Campaign Recipients
    const adminSupabase = createAdminClient()
    const seenEmails = new Set<string>()
    const recipients: Array<{ email: string; firstName: string; fullName: string }> = []

    const pushRecipient = (emailRaw?: string | null, fullNameRaw?: string | null) => {
      const email = (emailRaw || '').trim().toLowerCase()
      if (!email || !EMAIL_REGEX.test(email) || seenEmails.has(email)) return
      seenEmails.add(email)
      const fullName = (fullNameRaw || '').trim()
      const firstName = fullName.split(/\s+/)[0] || 'Valued Bidder'
      recipients.push({ email, firstName, fullName: fullName || firstName })
    }

    if (params.audience === 'custom_list') {
      for (const r of params.customRecipients || []) {
        pushRecipient(r.email, r.full_name)
      }
    } else if (
      params.audience === 'csv_all' ||
      params.audience === 'csv_unregistered' ||
      params.audience === 'combined_all'
    ) {
      const [clientsRes, contactsRes] = await Promise.all([
        adminSupabase
          .from('profiles')
          .select('id, full_name, email')
          .eq('role', 'client'),
        adminSupabase
          .from('marketing_contacts')
          .select('email, full_name')
          .limit(5000),
      ])

      const registeredEmails = new Set(
        (clientsRes.data || [])
          .map((c: any) => (c.email || '').trim().toLowerCase())
          .filter(Boolean)
      )

      if (params.audience === 'combined_all') {
        for (const c of clientsRes.data || []) {
          pushRecipient(c.email, c.full_name)
        }
      }

      // Use saved marketing_contacts if available; also include customRecipients fallback if provided
      const csvSource =
        !contactsRes.error && contactsRes.data && contactsRes.data.length > 0
          ? contactsRes.data
          : params.customRecipients || []

      for (const c of csvSource) {
        const email = (c.email || '').trim().toLowerCase()
        if (params.audience === 'csv_unregistered' && registeredEmails.has(email)) {
          continue
        }
        pushRecipient(c.email, c.full_name)
      }
    } else if (params.audience === 'event_audience') {
      if (!params.eventId) {
        return { success: false, error: 'Please select an event for this audience.' }
      }
      const [regRes, remRes] = await Promise.all([
        adminSupabase
          .from('event_registrations')
          .select('user_id')
          .eq('event_id', params.eventId),
        adminSupabase
          .from('event_reminders')
          .select('user_id')
          .eq('event_id', params.eventId),
      ])
      const userIds = Array.from(
        new Set([
          ...(regRes.data || []).map((r: any) => r.user_id),
          ...(remRes.data || []).map((r: any) => r.user_id),
        ])
      ).filter(Boolean)

      if (userIds.length > 0) {
        const { data: eventProfiles } = await adminSupabase
          .from('profiles')
          .select('email, full_name')
          .in('id', userIds)
        for (const p of eventProfiles || []) {
          pushRecipient(p.email, p.full_name)
        }
      }
    } else {
      const [clientsRes, paidSalesRes] = await Promise.all([
        adminSupabase
          .from('profiles')
          .select('id, full_name, email, default_payment_method_id, last_sign_in_at')
          .eq('role', 'client'),
        params.audience === 'past_buyers'
          ? adminSupabase.from('sales').select('winner_id').eq('status', 'paid')
          : Promise.resolve({ data: [] as any[] }),
      ])

      const buyerIds = new Set((paidSalesRes.data || []).map((s: any) => s.winner_id))
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000

      for (const c of clientsRes.data || []) {
        if (params.audience === 'card_ready' && !c.default_payment_method_id) continue
        if (params.audience === 'no_card' && c.default_payment_method_id) continue
        if (params.audience === 'past_buyers' && !buyerIds.has(c.id)) continue
        if (
          params.audience === 'active_7d' &&
          (!c.last_sign_in_at || new Date(c.last_sign_in_at).getTime() < sevenDaysAgo)
        ) {
          continue
        }
        pushRecipient(c.email, c.full_name)
      }
    }

    if (recipients.length === 0) {
      return {
        success: false,
        error: 'No eligible recipients found for the selected audience.',
      }
    }

    // Validate optional scheduledAt
    let scheduledAtIso: string | undefined
    if (params.scheduledAt?.trim()) {
      const parsed = new Date(params.scheduledAt)
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now() + 60_000) {
        return {
          success: false,
          error: 'Scheduled time must be at least 2 minutes in the future.',
        }
      }
      scheduledAtIso = parsed.toISOString()
    }

    // 3. Send via Resend Batch API (max 100 emails per batch, 600ms pacing)
    let sent = 0
    let failed = 0
    let lastErrorMessage = ''
    const BATCH_SIZE = 100

    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const chunk = recipients.slice(i, i + BATCH_SIZE)
      const payload = chunk.map((r) => {
        const renderedSubject = interpolateCampaignText(subject, {
          firstName: r.firstName,
          fullName: r.fullName,
          email: r.email,
        })
        const emailObj: Record<string, any> = {
          from: FROM_EMAIL,
          to: r.email,
          subject: renderedSubject,
          html: campaignEmailTemplate({
            firstName: r.firstName,
            fullName: r.fullName,
            email: r.email,
            eyebrow: params.eyebrow,
            headline,
            body,
            previewText: params.previewText,
            ctaLabel: params.ctaLabel,
            ctaUrl: params.ctaUrl,
            imageUrl: params.imageUrl,
            holidayGarland: params.holidayGarland,
            siteUrl,
          }),
        }
        if (scheduledAtIso) {
          emailObj.scheduled_at = scheduledAtIso
        }
        return emailObj
      })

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
          lastErrorMessage = errBody?.message || `Resend HTTP ${res.status}`
          failed += chunk.length
        } else {
          sent += chunk.length
        }
      } catch (batchErr: any) {
        console.error('RESEND CAMPAIGN BATCH EXCEPTION:', batchErr?.message)
        lastErrorMessage = batchErr?.message || 'Network error calling Resend'
        failed += chunk.length
      }

      if (i + BATCH_SIZE < recipients.length) {
        await wait(600)
      }
    }

    // 4. Persist Campaign Record (best-effort; succeeds even before SQL migration is pushed)
    const finalStatus: EmailCampaignRecord['status'] =
      sent === 0
        ? 'failed'
        : scheduledAtIso
          ? 'scheduled'
          : failed > 0
            ? 'partial'
            : 'sent'

    try {
      const recordPayload = {
        name: params.name?.trim() || subject,
        audience: params.audience,
        audience_meta: {
          eventId: params.eventId || null,
          customCount: params.customRecipients?.length || 0,
        },
        subject,
        eyebrow: params.eyebrow?.trim() || null,
        headline,
        body,
        cta_label: params.ctaLabel?.trim() || null,
        cta_url: params.ctaUrl?.trim() || null,
        image_url: params.imageUrl?.trim() || null,
        status: finalStatus,
        scheduled_at: scheduledAtIso || null,
        total_recipients: recipients.length,
        sent_count: sent,
        failed_count: failed,
        error_message: lastErrorMessage || null,
        sent_at: sent > 0 ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      }

      if (params.draftId) {
        await adminSupabase
          .from('email_campaigns')
          .update(recordPayload)
          .eq('id', params.draftId)
      } else {
        await adminSupabase.from('email_campaigns').insert({
          ...recordPayload,
          created_by: auth.user?.id || null,
        })
      }
    } catch {
      // Non-fatal if table not migrated yet
    }

    revalidatePath('/admin/campaigns')

    return {
      success: sent > 0,
      sent,
      failed,
      total: recipients.length,
      scheduled: Boolean(scheduledAtIso),
      error:
        sent === 0
          ? lastErrorMessage || 'All email batches failed to send. Check Resend logs.'
          : undefined,
    }
  } catch (err: any) {
    console.error('SEND CAMPAIGN ERROR:', err?.message || err)
    return {
      success: false,
      error: err?.message || 'Failed to send email campaign',
    }
  }
}

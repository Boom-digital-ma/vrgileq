'use server'

import { createAdminClient } from '@/lib/supabase/server'

const FROM_EMAIL =
  process.env.NEXT_PUBLIC_RESEND_FROM || 'Virginia Liquidation <noreplay@virginialiquidation.com>'

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export async function submitContactMessage(input: {
  name: string
  email: string
  subject: string
  message: string
  website?: string
}) {
  // Honeypot anti-spam check
  if (input.website && input.website.trim().length > 0) {
    return { success: true }
  }

  const name = (input.name || '').trim()
  const email = (input.email || '').trim()
  const subject = (input.subject || '').trim()
  const message = (input.message || '').trim()

  if (!name || name.length < 2) {
    return { success: false, error: 'Please enter your full name.' }
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, error: 'Please enter a valid email address.' }
  }
  if (!subject) {
    return { success: false, error: 'Please select a subject.' }
  }
  if (!message || message.length < 5) {
    return { success: false, error: 'Please enter a message.' }
  }
  if (message.length > 5000) {
    return { success: false, error: 'Message is too long (max 5000 characters).' }
  }

  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    return {
      success: false,
      error: 'Email service is temporarily unavailable. Please email support@virginialiquidation.com directly.',
    }
  }

  let supportEmail = 'support@virginialiquidation.com'
  try {
    const adminSupabase = createAdminClient()
    const { data: settings } = await adminSupabase
      .from('site_settings')
      .select('support_email')
      .eq('id', 'global')
      .maybeSingle()
    if (settings?.support_email && settings.support_email.includes('@')) {
      supportEmail = settings.support_email.trim()
    }
  } catch {
    // Fallback to default support email
  }

  const safeName = escapeHtml(name)
  const safeEmail = escapeHtml(email)
  const safeSubject = escapeHtml(subject)
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br/>')

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #18181b;">
      <div style="background: #0B2B53; color: #ffffff; padding: 24px 28px; border-radius: 16px 16px 0 0;">
        <p style="margin: 0; font-size: 11px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: #049A9E;">
          Virginia Liquidation • Website Contact
        </p>
        <h2 style="margin: 6px 0 0; font-size: 20px; font-weight: 800;">
          ${safeSubject}
        </h2>
      </div>
      <div style="background: #ffffff; border: 1px solid #e4e4e7; border-top: none; padding: 24px 28px; border-radius: 0 0 16px 16px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px;">
          <tr>
            <td style="padding: 6px 0; color: #71717a; font-weight: 600; width: 90px;">From</td>
            <td style="padding: 6px 0; font-weight: 700; color: #18181b;">${safeName}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #71717a; font-weight: 600;">Email</td>
            <td style="padding: 6px 0;"><a href="mailto:${safeEmail}" style="color: #049A9E; font-weight: 600; text-decoration: none;">${safeEmail}</a></td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #71717a; font-weight: 600;">Subject</td>
            <td style="padding: 6px 0; font-weight: 600; color: #18181b;">${safeSubject}</td>
          </tr>
        </table>
        <div style="background: #fafafa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 16px; font-size: 14px; line-height: 1.6; color: #27272a;">
          ${safeMessage}
        </div>
        <p style="margin: 18px 0 0; font-size: 11px; color: #a1a1aa;">
          Reply directly to this email to respond to ${safeName}.
        </p>
      </div>
    </div>
  `

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: supportEmail,
        reply_to: email,
        subject: `[Contact] ${subject} — ${name}`,
        html,
      }),
    })

    if (!response.ok) {
      const errBody = await response.text().catch(() => '')
      console.error('[Contact] Resend error:', response.status, errBody)
      return {
        success: false,
        error: 'Unable to send your message right now. Please try again or email support@virginialiquidation.com.',
      }
    }

    return { success: true }
  } catch (err) {
    console.error('[Contact] Exception sending email:', err)
    return {
      success: false,
      error: 'Network error while sending message. Please try again.',
    }
  }
}

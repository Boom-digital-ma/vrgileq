function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface CampaignTemplateParams {
  firstName: string
  fullName?: string
  email?: string
  eyebrow?: string
  headline: string
  body: string
  previewText?: string
  ctaLabel?: string
  ctaUrl?: string
  imageUrl?: string
  holidayGarland?: boolean
  siteUrl?: string
}

export function interpolateCampaignText(
  text: string,
  vars: { firstName: string; fullName?: string; email?: string }
): string {
  const safeFirst = vars.firstName.trim() || 'Valued Bidder'
  const safeFull = (vars.fullName || '').trim() || safeFirst
  const safeEmail = (vars.email || '').trim()

  return text
    .replace(/\{first_name\}/gi, safeFirst)
    .replace(/\{full_name\}/gi, safeFull)
    .replace(/\{email\}/gi, safeEmail)
}

export function campaignEmailTemplate({
  firstName,
  fullName,
  email,
  eyebrow,
  headline,
  body,
  previewText,
  ctaLabel,
  ctaUrl,
  imageUrl,
  holidayGarland = false,
  siteUrl = 'https://virginialiquidation.com',
}: CampaignTemplateParams): string {
  const vars = { firstName, fullName, email }
  const interpolatedBody = interpolateCampaignText(body, vars)
  const interpolatedHeadline = interpolateCampaignText(headline.trim(), vars)

  const paragraphsHtml = interpolatedBody
    .split(/\n{2,}/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map(
      (para) =>
        `<p style="color:#3f3f46;line-height:1.65;font-size:15px;margin:0 0 16px 0;">${escapeHtml(para).replace(/\n/g, '<br />')}</p>`
    )
    .join('')

  const safeEyebrow = eyebrow?.trim() ? escapeHtml(eyebrow.trim()) : ''
  const safeHeadline = escapeHtml(interpolatedHeadline)
  const safeCtaLabel = ctaLabel?.trim() ? escapeHtml(ctaLabel.trim()) : ''
  const safeCtaUrl = ctaUrl?.trim() || ''
  const safeImageUrl = imageUrl?.trim() || ''
  const safePreviewText = previewText?.trim()
    ? escapeHtml(interpolateCampaignText(previewText.trim(), vars))
    : ''

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  ${
    safePreviewText
      ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${safePreviewText}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>`
      : ''
  }
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border-radius:18px;border:1px solid #e4e4e7;overflow:hidden;">
          ${
            holidayGarland
              ? `<tr>
            <td style="background-color:#ffffff;padding:0;text-align:center;">
              <img src="https://xiqvzoedklamiwpgizfy.supabase.co/storage/v1/object/public/auction-images/images/holiday-garland.png?v=6" alt="Happy Holidays" width="600" style="display:block;width:100%;height:auto;border:0;" />
            </td>
          </tr>`
              : `<tr>
            <td style="background-color:#049A9E;height:4px;font-size:0;line-height:0;">&nbsp;</td>
          </tr>`
          }
          <tr>
            <td style="background-color:#ffffff;padding:${holidayGarland ? '8px 32px 24px 32px' : '26px 32px'};text-align:center;border-bottom:1px solid #f4f4f5;">
              <img src="https://xiqvzoedklamiwpgizfy.supabase.co/storage/v1/object/public/auction-images/images/logo-virginia-white.png" alt="Virginia Liquidation" width="180" style="display:block;margin:0 auto;border:0;" />
            </td>
          </tr>
          ${
            safeImageUrl
              ? `<tr>
            <td style="padding:0;background-color:#f8fafc;">
              <img src="${escapeHtml(safeImageUrl)}" alt="${safeHeadline}" width="600" style="display:block;width:100%;max-height:260px;object-fit:cover;border:0;" />
            </td>
          </tr>`
              : ''
          }
          <tr>
            <td style="padding:36px 32px 28px 32px;">
              ${
                safeEyebrow
                  ? `<p style="margin:0 0 10px 0;font-size:11px;font-weight:800;letter-spacing:2.2px;text-transform:uppercase;color:#049A9E;">${safeEyebrow}</p>`
                  : ''
              }
              <h1 style="margin:0 0 22px 0;font-size:24px;line-height:1.25;font-weight:800;color:#0B2B53;">${safeHeadline}</h1>
              ${paragraphsHtml}
              ${
                safeCtaLabel && safeCtaUrl
                  ? `<div style="text-align:center;margin:28px 0 8px 0;">
                <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;background-color:#049A9E;color:#ffffff;padding:14px 30px;text-decoration:none;border-radius:12px;font-weight:800;text-transform:uppercase;font-size:13px;letter-spacing:1.2px;">${safeCtaLabel}</a>
              </div>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px 28px 32px;border-top:1px solid #f4f4f5;text-align:center;color:#a1a1aa;font-size:12px;line-height:1.5;">
              <p style="margin:0 0 6px 0;font-weight:700;color:#71717a;">Virginia Liquidation • 6415 Virginia Manor Rd, Beltsville, MD 20705</p>
              <p style="margin:0;">&copy; ${new Date().getFullYear()} Virginia Liquidation. <a href="${escapeHtml(siteUrl)}" style="color:#049A9E;text-decoration:none;">Visit Marketplace</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

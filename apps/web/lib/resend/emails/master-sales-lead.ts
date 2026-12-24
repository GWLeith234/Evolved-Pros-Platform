import { Resend } from 'resend'
import type { CleanMssLead } from '@/lib/academy/masterSalesLead'
import { mssLeadNotifyRecipient } from '@/lib/academy/masterSalesLead'

const FROM_ADDRESS = process.env.RESEND_FROM_EMAIL ?? 'Evolved Pros <onboarding@resend.dev>'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export async function sendMasterSalesLeadEmail(lead: CleanMssLead): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return false
  const to = mssLeadNotifyRecipient()
  try {
    const resend = new Resend(apiKey)
    const lines = [
      `Name: ${lead.name}`,
      `Email: ${lead.email}`,
      `Company: ${lead.company ?? ''}`,
      `Role: ${lead.role_type}`,
      `Team size: ${lead.team_size}`,
      `Qualified: ${lead.qualified ? 'yes' : 'no'}`,
      `Note: ${lead.note ?? ''}`,
    ]
    const { error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to,
      reply_to: lead.email,
      subject: `Master Sales Series lead: ${lead.name}`,
      text: lines.join('\n'),
      html: `<p>${lines.map(escapeHtml).join('<br/>')}</p>`,
    })
    return !error
  } catch {
    return false
  }
}

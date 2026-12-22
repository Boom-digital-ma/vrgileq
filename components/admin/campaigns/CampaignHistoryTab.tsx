'use client'

import React, { useState } from 'react'
import { format } from 'date-fns'
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileEdit,
  Copy,
  Trash2,
  Send,
  Calendar,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { ConfirmModal } from '../Modal'
import {
  EmailCampaignRecord,
  deleteCampaignAction,
} from '@/app/actions/campaigns'

interface CampaignHistoryTabProps {
  campaigns: EmailCampaignRecord[]
  campaignsTableReady: boolean
  onLoadCampaign: (campaign: EmailCampaignRecord, mode: 'edit_draft' | 'duplicate') => void
  onRefreshData: () => Promise<void>
}

const AUDIENCE_LABELS: Record<string, string> = {
  all: 'All Customers',
  card_ready: 'Card on File',
  no_card: 'No Card Yet',
  past_buyers: 'Past Buyers',
  active_7d: 'Active (7 Days)',
  event_audience: 'Event Audience',
  csv_unregistered: 'CSV Not Registered',
  csv_all: 'All CSV Contacts',
  combined_all: 'Customers + CSV',
  custom_list: 'Custom CSV Selection',
}

export function CampaignHistoryTab({
  campaigns,
  campaignsTableReady,
  onLoadCampaign,
  onRefreshData,
}: CampaignHistoryTabProps) {
  const [deleteTarget, setDeleteTarget] = useState<EmailCampaignRecord | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | 'sent' | 'draft' | 'scheduled'>('all')

  const filtered = campaigns.filter((c) => {
    if (statusFilter === 'all') return true
    if (statusFilter === 'sent') return c.status === 'sent' || c.status === 'partial' || c.status === 'failed'
    return c.status === statusFilter
  })

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await deleteCampaignAction(deleteTarget.id)
      if (res.success) {
        toast.success('Campaign deleted')
        setDeleteTarget(null)
        await onRefreshData()
      } else {
        toast.error(res.error || 'Failed to delete campaign')
      }
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      {!campaignsTableReady && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 space-y-1">
            <p className="font-black uppercase tracking-wider">Database Migration Pending</p>
            <p className="font-medium">
              The <code className="bg-amber-100 px-1.5 py-0.5 rounded">email_campaigns</code> table is not applied yet. Sending emails via Resend already works immediately; apply migration <code className="bg-amber-100 px-1.5 py-0.5 rounded">20261222000000_add_email_campaigns_and_contacts.sql</code> to store campaign history and drafts.
            </p>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-zinc-200 rounded-2xl p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `All (${campaigns.length})`],
              ['sent', `Sent (${campaigns.filter((c) => ['sent', 'partial', 'failed'].includes(c.status)).length})`],
              ['scheduled', `Scheduled (${campaigns.filter((c) => c.status === 'scheduled').length})`],
              ['draft', `Drafts (${campaigns.filter((c) => c.status === 'draft').length})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all border',
                statusFilter === val
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-[11px] font-semibold text-zinc-400">
          Duplicate any sent campaign or resume a draft in one click.
        </p>
      </div>

      {/* Campaigns List */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
        {filtered.length === 0 ? (
          <div className="p-14 text-center space-y-2">
            <Send size={28} className="mx-auto text-zinc-300" />
            <p className="text-sm font-black text-zinc-700">No campaigns found</p>
            <p className="text-xs text-zinc-400">
              Sent campaigns, scheduled drops, and saved drafts will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-zinc-50 border-b border-zinc-200">
                <tr>
                  <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Campaign / Subject
                  </th>
                  <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Audience
                  </th>
                  <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Status
                  </th>
                  <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Delivery
                  </th>
                  <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Date
                  </th>
                  <th className="py-3 px-4 text-[10px] font-black uppercase tracking-widest text-zinc-400 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50/70 transition-colors">
                    <td className="py-3.5 px-4 max-w-xs">
                      <p className="font-bold text-zinc-900 truncate">{c.subject}</p>
                      <p className="text-[11px] text-zinc-500 truncate mt-0.5">{c.headline}</p>
                      {c.error_message && (
                        <p className="text-[10px] text-rose-600 mt-0.5 truncate">{c.error_message}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 text-zinc-700 text-[10px] font-bold">
                        <Users size={11} className="text-zinc-400" />
                        {AUDIENCE_LABELS[c.audience] || c.audience}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {c.status === 'sent' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-black uppercase">
                          <CheckCircle2 size={11} /> Sent
                        </span>
                      )}
                      {c.status === 'scheduled' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-[10px] font-black uppercase">
                          <Calendar size={11} /> Scheduled
                        </span>
                      )}
                      {c.status === 'draft' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200 text-[10px] font-black uppercase">
                          <FileEdit size={11} /> Draft
                        </span>
                      )}
                      {c.status === 'partial' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-black uppercase">
                          <AlertTriangle size={11} /> Partial
                        </span>
                      )}
                      {c.status === 'failed' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black uppercase">
                          <XCircle size={11} /> Failed
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 tabular-nums">
                      {c.status === 'draft' ? (
                        <span className="text-zinc-400">—</span>
                      ) : (
                        <div>
                          <span className="font-black text-zinc-900">{c.sent_count.toLocaleString()}</span>
                          <span className="text-zinc-400"> / {c.total_recipients.toLocaleString()}</span>
                          {c.failed_count > 0 && (
                            <span className="ml-1.5 text-[10px] font-bold text-rose-600">
                              ({c.failed_count} failed)
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[11px] text-zinc-500 whitespace-nowrap">
                      {c.scheduled_at && c.status === 'scheduled' ? (
                        <span className="inline-flex items-center gap-1 text-sky-700 font-semibold">
                          <Clock size={11} /> {format(new Date(c.scheduled_at), 'MMM d, yyyy h:mm a')}
                        </span>
                      ) : c.sent_at ? (
                        format(new Date(c.sent_at), 'MMM d, yyyy h:mm a')
                      ) : (
                        format(new Date(c.created_at), 'MMM d, yyyy h:mm a')
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {c.status === 'draft' ? (
                          <button
                            type="button"
                            onClick={() => onLoadCampaign(c, 'edit_draft')}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-primary text-white text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 transition-all"
                          >
                            <FileEdit size={11} /> Resume
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onLoadCampaign(c, 'duplicate')}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-[10px] font-bold inline-flex items-center gap-1 transition-all"
                          >
                            <Copy size={11} /> Duplicate
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Delete campaign"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Campaign Record"
        message={`Delete "${deleteTarget?.subject}" from your campaign history? This only removes the log/draft record and does not unsend already delivered emails.`}
        confirmText={deleting ? 'Deleting...' : 'Delete'}
        variant="danger"
      />
    </div>
  )
}

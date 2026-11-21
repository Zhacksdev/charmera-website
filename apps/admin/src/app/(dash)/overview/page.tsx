'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { adminSend } from '../../../lib/supabase'
import { Badge, Loading, PageHeader } from '../../../components/ui'

interface Stats {
  total_sessions: number
  completed_sessions: number
  revenue_today: number
  revenue_week: number
  revenue_month: number
  active_frames: number
  booth_online: boolean
  sync_pending: number
}

const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`

export default function OverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const load = () => adminSend<Stats>('/api/admin/stats').then((d) => { setStats(d); setError(null) }).catch(() => setError('Gagal memuat ringkasan'))
    void load()
    const t = setInterval(() => { if (!document.hidden) void load() }, 15000)
    return () => clearInterval(t)
  }, [])

  if (error && !stats) return <div className="text-cherry">{error}</div>
  if (!stats) return <Loading />

  const cards = [
    { label: '24 jam terakhir', value: rp(stats.revenue_today), tone: 'text-cherry' },
    { label: '7 hari terakhir', value: rp(stats.revenue_week), tone: 'text-cherry' },
    { label: '30 hari terakhir', value: rp(stats.revenue_month), tone: 'text-cherry' },
    { label: 'Sesi selesai', value: `${stats.completed_sessions} / ${stats.total_sessions}`, tone: '' },
    { label: 'Frame aktif', value: String(stats.active_frames), tone: '' },
  ]

  return (
    <div>
      <PageHeader title="Ringkasan" hint="Kondisi booth dan pendapatan sekilas. Diperbarui otomatis." />

      <Link href="/device" className="card mb-4 flex items-center justify-between hover:bg-cream/50">
        <div className="flex items-center gap-3">
          <span className={`h-3 w-3 rounded-full ${stats.booth_online ? 'bg-emerald-500' : 'bg-cherry'}`} />
          <div>
            <div className="font-bold">Booth {stats.booth_online ? 'online' : 'offline'}</div>
            <div className="text-xs text-char/60">{stats.booth_online ? 'Terhubung ke cloud' : 'Tidak ada sinyal dari booth dalam 5 menit terakhir'}</div>
          </div>
        </div>
        {stats.sync_pending > 0 && <Badge tone="warn">{stats.sync_pending} item menunggu sinkron</Badge>}
      </Link>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="card">
            <div className="text-xs text-char/60">{c.label}</div>
            <div className={`mt-1 text-xl font-extrabold ${c.tone}`}>{c.value}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

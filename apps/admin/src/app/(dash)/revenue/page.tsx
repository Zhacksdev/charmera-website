'use client'

import { useCallback, useEffect, useState } from 'react'
import { adminSend, errorMessage } from '../../../lib/supabase'
import { Loading, PageHeader, useNotice, useSettings } from '../../../components/ui'

interface Period { label: string; value: number; count: number }

const rp = (n: number) => `Rp ${n.toLocaleString('id-ID')}`
const iso = (d: Date) => d.toLocaleDateString('sv-SE')
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86400000))

export default function RevenuePage() {
  const { data: settings, save } = useSettings()
  const [price, setPrice] = useState(0)
  const [priceNotice, setPriceNotice] = useNotice()
  const [reportNotice, setReportNotice] = useNotice()
  const [saving, setSaving] = useState(false)

  const [from, setFrom] = useState(daysAgo(29))
  const [to, setTo] = useState(iso(new Date()))
  const [report, setReport] = useState<{ periods: Period[]; total: number } | null>(null)

  useEffect(() => { if (settings) setPrice(settings.base_price || 0) }, [settings])

  const load = useCallback(async () => {
    const q = new URLSearchParams()
    // batas hari memakai WIB, sama dengan pengelompokan hari di server (REPORT_TZ)
    if (from) q.set('from', `${from}T00:00:00+07:00`)
    if (to) q.set('to', `${to}T23:59:59.999+07:00`)
    try {
      setReport(await adminSend(`/api/admin/revenue?${q}`))
    } catch (err) {
      setReportNotice(false, `Gagal memuat pendapatan: ${errorMessage(err, 'unknown')}`)
    }
  }, [from, to, setReportNotice])

  useEffect(() => { void load() }, [load])

  const savePrice = async () => {
    setSaving(true)
    try {
      await save({ base_price: price })
      setPriceNotice(true, 'Harga disimpan. Berlaku di booth dalam ±1 menit.')
    } catch (err) {
      setPriceNotice(false, `Gagal menyimpan: ${errorMessage(err, 'unknown')}`)
    } finally {
      setSaving(false)
    }
  }

  if (!report && !settings) return <Loading />

  const periods = report?.periods || []
  const sessions = periods.reduce((a, p) => a + p.count, 0)
  const max = Math.max(1, ...periods.map((p) => p.value))

  return (
    <div>
      <PageHeader title="Pendapatan & Harga" hint="Atur harga per sesi dan pantau pendapatan dari sesi yang selesai." />

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="card">
          <h2 className="font-bold">Harga per sesi</h2>
          <p className="mb-3 mt-1 text-xs text-char/60">Harga dasar tiap sesi foto. Frame tertentu bisa punya tambahan harga di menu Frame.</p>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold">Rp</span>
            <input type="number" min={0} step={1000} className="input" value={price} onChange={(e) => setPrice(Math.max(0, parseInt(e.target.value) || 0))} />
          </div>
          <button onClick={savePrice} disabled={saving || !settings} className="btn mt-3 w-full">{saving ? 'Menyimpan...' : 'Simpan harga'}</button>
          {priceNotice}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="card"><div className="text-xs text-char/60">Total pendapatan</div><div className="mt-1 text-2xl font-extrabold text-cherry">{rp(report?.total || 0)}</div></div>
          <div className="card"><div className="text-xs text-char/60">Sesi selesai</div><div className="mt-1 text-2xl font-extrabold">{sessions}</div></div>
          <div className="card"><div className="text-xs text-char/60">Rata-rata per sesi</div><div className="mt-1 text-2xl font-extrabold">{rp(sessions ? Math.round((report?.total || 0) / sessions) : 0)}</div></div>
        </div>
      </div>

      <div className="card mt-4">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-bold">Pendapatan per hari</h2>
          <button className="btn btn-ghost btn-sm" onClick={() => { setFrom(daysAgo(6)); setTo(iso(new Date())) }}>7 hari</button>
          <button className="btn btn-ghost btn-sm" onClick={() => { setFrom(daysAgo(29)); setTo(iso(new Date())) }}>30 hari</button>
          <input type="date" className="input w-auto" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Dari tanggal" />
          <span className="text-sm">–</span>
          <input type="date" className="input w-auto" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Sampai tanggal" />
        </div>
        {reportNotice}

        {periods.slice().reverse().map((p) => (
          <div key={p.label} className="flex items-center gap-3 border-b border-line py-2 text-sm last:border-0">
            <span className="w-28 shrink-0">{new Date(`${p.label}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-cream"><div className="h-full rounded-full bg-cherry" style={{ width: `${(p.value / max) * 100}%` }} /></div>
            <span className="w-14 shrink-0 text-right text-xs text-char/60">{p.count} sesi</span>
            <span className="w-28 shrink-0 text-right font-bold">{rp(p.value)}</span>
          </div>
        ))}
        {periods.length === 0 && <div className="py-8 text-center text-char/50">Tidak ada pendapatan pada rentang ini</div>}
      </div>
    </div>
  )
}

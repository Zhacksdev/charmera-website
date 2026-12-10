'use client'

import { Fragment, useCallback, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { adminFetch, adminSend, errorMessage } from '../../../lib/supabase'
import { sendCommandAndWait } from '../../../lib/commands'
import { Badge, Loading, PageHeader, useNotice } from '../../../components/ui'

interface Output { type: string; status: string }
interface Session {
  id: string
  public_code: string
  status: string
  sync_status: string
  price: number
  started_at: string
  completed_at?: string
  outputs?: Output[]
}
interface FileItem { type: string; url: string | null; download_url: string | null }

type Tone = 'ok' | 'warn' | 'err' | 'info' | 'gray'

// "realtime" = polling tiap 5 dtk (cukup untuk dashboard; Supabase Realtime butuh sesi MFA aal2 di sisi browser)
const POLL_MS = 5000
// halaman download di domain yang sama dengan dashboard bila tidak diisi
const DOWNLOAD_BASE = process.env.NEXT_PUBLIC_DOWNLOAD_BASE_URL || ''

const STATUS: Record<string, [string, Tone]> = {
  processing: ['Diproses', 'warn'],
  completed: ['Selesai', 'ok'],
  failed: ['Gagal', 'err'],
  abandoned: ['Dibatalkan', 'gray'],
}
const SYNC: Record<string, [string, Tone]> = {
  synced: ['Terkirim', 'ok'],
  syncing: ['Mengirim', 'warn'],
  pending: ['Menunggu', 'gray'],
  failed: ['Gagal kirim', 'err'],
}
const FILE_GROUPS = [
  { label: 'Strip', types: ['strip'] },
  { label: 'GIF', types: ['gif'] },
  { label: 'Live', types: ['live_h264', 'live_h265'] },
  // foto satuan photo_1..N — photo_1 ada = foto satuan sudah terkirim
  { label: 'Foto', types: ['photo_1'] },
]
const FILE_LABEL: Record<string, string> = {
  strip: 'Foto Strip', gif: 'GIF', live_h264: 'Live Photo (H.264)', live_h265: 'Live Photo (H.265)',
}
const fileLabel = (type: string) => FILE_LABEL[type] || (type.startsWith('photo_') ? `Foto ${type.slice(6)}` : type)

export default function SessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [offline, setOffline] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await adminFetch('/api/admin/sessions?limit=200')
      if (!res.ok) throw new Error(String(res.status))
      setSessions(await res.json())
      setUpdatedAt(new Date())
      setOffline(false)
    } catch {
      setOffline(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const tick = () => { if (!document.hidden) void load() }
    const timer = setInterval(tick, POLL_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [load])

  const shown = sessions.filter((s) =>
    (statusFilter === 'all' || s.status === statusFilter) &&
    (!search || s.public_code.toLowerCase().includes(search.toLowerCase()))
  )

  if (loading) return <Loading />

  return (
    <div>
      <PageHeader title="Sesi" hint="Setiap sesi foto beserta file hasil dan kode QR unduhnya. Klik baris untuk melihat detail.">
        <span className="flex items-center gap-2 text-xs text-char/70" role="status">
          <span className={`inline-block h-2.5 w-2.5 rounded-full ${offline ? 'bg-cherry' : 'animate-pulse bg-emerald-500'}`} />
          {offline ? 'Terputus, mencoba lagi...' : `Live · diperbarui ${updatedAt?.toLocaleTimeString('id-ID')}`}
        </span>
      </PageHeader>

      <div className="mb-4 flex flex-wrap gap-3">
        <input className="input max-w-[220px]" placeholder="Cari kode sesi..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input max-w-[200px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">Semua status</option>
          <option value="processing">Diproses</option>
          <option value="completed">Selesai</option>
          <option value="failed">Gagal</option>
        </select>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-cream/60 text-left text-xs uppercase tracking-wide text-char/70">
              <th className="px-4 py-3">Kode</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">File</th>
              <th className="px-4 py-3">Harga</th>
              <th className="px-4 py-3">Mulai</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((s) => {
              const [label, tone] = STATUS[s.status] || [s.status, 'gray' as Tone]
              const open = openId === s.id
              return (
                <Fragment key={s.id}>
                  <tr
                    onClick={() => setOpenId(open ? null : s.id)}
                    className={`cursor-pointer border-b border-line hover:bg-cream/50 ${open ? 'bg-cream/50' : ''}`}
                  >
                    <td className="px-4 py-3 font-mono font-bold">{open ? '▾' : '▸'} {s.public_code}</td>
                    <td className="px-4 py-3"><Badge tone={tone}>{label}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        {FILE_GROUPS.map((g) => {
                          const done = (s.outputs || []).some((o) => g.types.includes(o.type) && o.status === 'done')
                          return <Badge key={g.label} tone={done ? 'ok' : 'gray'}>{done ? '✓' : '…'} {g.label}</Badge>
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3">Rp {s.price.toLocaleString('id-ID')}</td>
                    <td className="px-4 py-3 text-xs">{new Date(s.started_at).toLocaleString('id-ID')}</td>
                  </tr>
                  {open && (
                    <tr className="border-b border-line bg-cream/30">
                      <td colSpan={5} className="p-4"><SessionDetail session={s} /></td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
        {shown.length === 0 && <div className="py-10 text-center text-char/50">Belum ada sesi</div>}
      </div>
    </div>
  )
}

function SessionDetail({ session }: { session: Session }) {
  const doneKey = (session.outputs || []).filter((o) => o.status === 'done').map((o) => o.type).sort().join(',')
  const [files, setFiles] = useState<FileItem[] | null>(null)
  const [qr, setQr] = useState('')
  const [reprinting, setReprinting] = useState(false)
  const [notice, setNotice] = useNotice()
  const link = `${DOWNLOAD_BASE || window.location.origin}/download/${session.public_code}`

  useEffect(() => {
    QRCode.toDataURL(link, { width: 320, margin: 1 }).then(setQr).catch(() => setQr(''))
  }, [link])

  // dimuat ulang tiap ada file baru selesai, jadi detail ikut "live"
  useEffect(() => {
    adminSend<FileItem[]>(`/api/admin/sessions/${session.id}/files`).then(setFiles).catch(() => setFiles([]))
  }, [session.id, doneKey])

  const reprint = async () => {
    setReprinting(true)
    try {
      const r = await sendCommandAndWait('reprint', session.id)
      if (r.status === 'done') setNotice(true, 'Masuk antrean cetak booth')
      else if (r.status === 'failed') setNotice(false, r.error || 'Booth gagal mencetak ulang')
      else setNotice(false, 'Booth tidak merespons dalam 1 menit. Pastikan booth menyala dan online.')
    } catch (err) {
      setNotice(false, `Gagal mengirim perintah: ${errorMessage(err, 'unknown')}`)
    } finally {
      setReprinting(false)
    }
  }

  const [syncLabel, syncTone] = SYNC[session.sync_status] || [session.sync_status, 'gray' as Tone]

  return (
    <div className="grid gap-6 md:grid-cols-[220px_1fr]">
      <div>
        <div className="rounded-xl border border-line bg-white p-3 text-center">
          {qr ? <img src={qr} alt={`QR unduh ${session.public_code}`} className="mx-auto h-44 w-44" /> : <div className="py-16 text-xs text-char/50">Membuat QR...</div>}
          <p className="mt-2 font-mono text-sm font-bold">{session.public_code}</p>
        </div>
        <a href={link} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm mt-3 w-full">Buka halaman unduh ↗</a>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-char/70">
          Sinkron ke cloud: <Badge tone={syncTone}>{syncLabel}</Badge>
        </div>
        <button onClick={reprint} disabled={reprinting} className="btn btn-sm mt-3 w-full">{reprinting ? 'Menunggu booth...' : 'Cetak ulang'}</button>
        {notice}
      </div>

      <div>
        <h3 className="mb-3 text-sm font-bold">File hasil</h3>
        {files === null ? <Loading /> : files.length === 0 ? (
          <p className="text-sm text-char/60">Belum ada file yang terunggah. Muncul otomatis begitu booth selesai mengirim.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {files.map((f) => (
              <div key={f.type} className="rounded-xl border border-line bg-white p-3">
                <div className="mb-2 text-xs font-bold">{fileLabel(f.type)}</div>
                {f.url && (f.type === 'strip' || f.type === 'gif' || f.type.startsWith('photo_')) && <img src={f.url} alt={fileLabel(f.type)} className="mb-2 max-h-56 w-full rounded-lg object-contain" />}
                {f.url && f.type === 'live_h264' && <video src={f.url} controls loop muted playsInline className="mb-2 max-h-56 w-full rounded-lg" />}
                {f.download_url && <a href={f.download_url} className="btn btn-ghost btn-sm w-full">Unduh</a>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

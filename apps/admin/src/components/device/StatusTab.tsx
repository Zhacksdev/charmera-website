'use client'

import { useEffect, useState } from 'react'
import { adminSend, errorMessage } from '../../lib/supabase'
import { sendCommandAndWait } from '../../lib/commands'
import { Badge, Loading, useNotice } from '../ui'

interface Health {
  booth_online: boolean
  printer_status: string
  disk_free_gb: number
  outbox_pending: number
  app_version: string
  last_heartbeat?: string | null
  preflight?: Record<string, { status: string; message?: string }> | null
}

const TONE: Record<string, 'ok' | 'warn' | 'err' | 'gray'> = { ok: 'ok', warning: 'warn', error: 'err' }
const PRE_LABEL: Record<string, string> = { disk: 'Penyimpanan', printer: 'Printer', camera: 'Kamera', config: 'Konfigurasi' }

export function StatusTab() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [notice, setNotice] = useNotice()

  useEffect(() => {
    const load = () => adminSend<Health>('/api/admin/health').then((d) => { setHealth(d); setError(false) }).catch(() => setError(true))
    void load()
    const t = setInterval(() => { if (!document.hidden) void load() }, 10000)
    return () => clearInterval(t)
  }, [])

  const retrySync = async () => {
    setSyncing(true)
    try {
      const r = await sendCommandAndWait('retry_sync')
      if (r.status === 'done') setNotice(true, 'Sinkronisasi diulang di booth')
      else if (r.status === 'failed') setNotice(false, r.error || 'Booth gagal mengulang sinkronisasi')
      else setNotice(false, 'Booth tidak merespons dalam 1 menit. Pastikan booth menyala dan online.')
    } catch (err) {
      setNotice(false, `Gagal mengirim perintah: ${errorMessage(err, 'unknown')}`)
    } finally {
      setSyncing(false)
    }
  }

  if (!health) return error ? <div className="text-cherry">Gagal memuat status perangkat</div> : <Loading />

  const diskTone = health.disk_free_gb < 5 ? 'err' : health.disk_free_gb < 10 ? 'warn' : 'ok'

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card">
          <div className="text-xs text-char/60">Booth</div>
          <div className="mt-1"><Badge tone={health.booth_online ? 'ok' : 'err'}>{health.booth_online ? 'Online' : 'Offline'}</Badge></div>
          <div className="mt-2 text-xs text-char/60">{health.last_heartbeat ? `Terakhir aktif ${new Date(health.last_heartbeat).toLocaleString('id-ID')}` : 'Belum pernah terhubung'}</div>
        </div>
        <div className="card">
          <div className="text-xs text-char/60">Penyimpanan laptop</div>
          <div className="mt-1 text-xl font-extrabold">{health.disk_free_gb} GB <Badge tone={diskTone}>{diskTone === 'ok' ? 'Cukup' : diskTone === 'warn' ? 'Menipis' : 'Kritis'}</Badge></div>
        </div>
        <div className="card">
          <div className="text-xs text-char/60">Antrean kirim ke cloud</div>
          <div className="mt-1 text-xl font-extrabold">{health.outbox_pending} <span className="text-sm font-semibold text-char/60">item</span></div>
        </div>
        <div className="card">
          <div className="text-xs text-char/60">Versi aplikasi booth</div>
          <div className="mt-1 text-xl font-extrabold">{health.app_version}</div>
        </div>
      </div>

      {health.preflight && Object.keys(health.preflight).length > 0 && (
        <div className="card mt-4">
          <h2 className="mb-3 font-bold">Pemeriksaan perangkat</h2>
          <ul className="space-y-2">
            {Object.entries(health.preflight).map(([key, v]) => (
              <li key={key} className="flex items-center gap-3 text-sm">
                <Badge tone={TONE[v.status] || 'gray'}>{v.status === 'ok' ? 'OK' : v.status === 'warning' ? 'Perhatian' : v.status === 'error' ? 'Masalah' : v.status}</Badge>
                <span className="font-bold">{PRE_LABEL[key] || key}</span>
                <span className="text-char/70">{v.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">Kirim ulang ke cloud</h2>
          <p className="text-sm text-char/70">Pakai bila ada sesi yang QR-nya belum bisa dibuka. Booth mencoba mengirim ulang semua yang gagal.</p>
        </div>
        <button onClick={retrySync} disabled={syncing} className="btn">{syncing ? 'Menunggu booth...' : 'Kirim ulang'}</button>
      </div>
      {notice}
    </div>
  )
}

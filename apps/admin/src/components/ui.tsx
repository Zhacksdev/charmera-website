'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { adminSend, errorMessage } from '../lib/supabase'

export function PageHeader({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="page-title">{title}</h1>
        {hint && <p className="page-hint">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1 block text-sm font-bold text-char">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-char/60">{hint}</span>}
    </label>
  )
}

type Tone = 'ok' | 'warn' | 'err' | 'info' | 'gray'
export function Badge({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function Loading() {
  return <div className="text-sm text-char/60">Memuat...</div>
}

/** Pesan hasil simpan/aksi di halaman (menggantikan alert()). Sukses hilang sendiri setelah 4 detik. */
export function useNotice() {
  const [n, set] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => {
    if (!n?.ok) return
    const t = setTimeout(() => set(null), 4000)
    return () => clearTimeout(t)
  }, [n])
  const node = n ? <div role="status" className={`notice ${n.ok ? 'notice-ok' : 'notice-err'}`}>{n.ok ? '✓ ' : '✕ '}{n.text}</div> : null
  return [node, (ok: boolean, text: string) => set({ ok, text })] as const
}

/** Baca & simpan pengaturan booth (/api/admin/settings). save() melempar Error berisi pesan server. */
export function useSettings() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    adminSend('/api/admin/settings')
      .then(setData)
      .catch((err) => setError(errorMessage(err, 'Gagal memuat pengaturan')))
      .finally(() => setLoading(false))
  }, [])

  const save = useCallback(async (patch: Record<string, unknown>) => {
    const next = await adminSend('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(patch) })
    setData(next)
    return next
  }, [])

  return { data, loading, error, save }
}

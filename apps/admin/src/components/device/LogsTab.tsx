'use client'

import { useEffect, useState } from 'react'
import { adminSend } from '../../lib/supabase'
import { Badge, Loading } from '../ui'

interface Log { id: string; level: string; source: string; event: string; message: string; created_at: string }

const TONE: Record<string, 'err' | 'warn' | 'info' | 'gray'> = { error: 'err', warn: 'warn', info: 'info' }

export function LogsTab() {
  const [logs, setLogs] = useState<Log[] | null>(null)
  const [level, setLevel] = useState('all')

  useEffect(() => {
    const load = () => adminSend<Log[]>(`/api/admin/logs?level=${level}`).then(setLogs).catch(() => setLogs((cur) => cur ?? []))
    void load()
    const t = setInterval(() => { if (!document.hidden) void load() }, 10000)
    return () => clearInterval(t)
  }, [level])

  if (!logs) return <Loading />

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <select className="input max-w-[200px]" value={level} onChange={(e) => { setLogs(null); setLevel(e.target.value) }}>
          <option value="all">Semua level</option>
          <option value="error">Hanya error</option>
          <option value="warn">Peringatan</option>
          <option value="info">Info</option>
        </select>
        <span className="text-xs text-char/60">100 log terbaru, diperbarui otomatis</span>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-char/70">
              <th className="px-3 py-2">Waktu</th><th className="px-3 py-2">Level</th><th className="px-3 py-2">Kejadian</th><th className="px-3 py-2">Pesan</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-line align-top last:border-0">
                <td className="whitespace-nowrap px-3 py-2 text-xs">{new Date(l.created_at).toLocaleString('id-ID')}</td>
                <td className="px-3 py-2"><Badge tone={TONE[l.level] || 'gray'}>{l.level}</Badge></td>
                <td className="px-3 py-2"><span className="font-bold">{l.event}</span><br /><span className="text-xs text-char/60">{l.source}</span></td>
                <td className="px-3 py-2">{l.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {logs.length === 0 && <div className="py-8 text-center text-char/50">Tidak ada log</div>}
      </div>
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { errorMessage } from '../../lib/supabase'
import { sendCommandAndWait } from '../../lib/commands'
import { Badge, Field, Loading, useNotice, useSettings } from '../ui'

export function PrinterTab() {
  const { data, loading, save } = useSettings()
  const [mode, setMode] = useState('digital_only')
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState(100)
  const [copies, setCopies] = useState(1)
  const [debug, setDebug] = useState<boolean | null>(null)
  const [notice, setNotice] = useNotice()
  const [testNotice, setTestNotice] = useNotice()
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    if (!data) return
    setMode(data.print_mode || 'digital_only')
    setName(data.printer_name && data.printer_name !== 'default' ? data.printer_name : '')
    setCapacity(data.media_capacity || 100)
    setCopies(data.copies || 1)
    // null = kolom print_debug belum ada (migrasi 20260101000003 belum dijalankan)
    setDebug(typeof data.print_debug === 'boolean' ? data.print_debug : null)
  }, [data])

  const onSave = async () => {
    setSaving(true)
    try {
      await save({ print_mode: mode, printer_name: name, media_capacity: capacity, copies })
      setNotice(true, 'Printer disimpan. Berlaku di booth dalam ±1 menit.')
    } catch (err) {
      setNotice(false, `Gagal menyimpan: ${errorMessage(err, 'unknown')}`)
    } finally {
      setSaving(false)
    }
  }

  const toggleDebug = async () => {
    try {
      await save({ print_debug: !debug })
      setDebug(!debug)
    } catch (err) {
      setNotice(false, `Gagal mengubah mode debug: ${errorMessage(err, 'unknown')}`)
    }
  }

  const testPrint = async () => {
    setTesting(true)
    try {
      const r = await sendCommandAndWait('test_print')
      if (r.status === 'done') setTestNotice(true, 'Test print terkirim ke printer booth')
      else if (r.status === 'failed') setTestNotice(false, r.error || 'Test print gagal di booth')
      else setTestNotice(false, 'Booth tidak merespons dalam 1 menit. Pastikan booth menyala dan online.')
    } catch (err) {
      setTestNotice(false, `Gagal mengirim perintah: ${errorMessage(err, 'unknown')}`)
    } finally {
      setTesting(false)
    }
  }

  if (loading) return <Loading />

  return (
    <div className="grid max-w-4xl gap-4 md:grid-cols-2">
      <div className="card">
        <h2 className="mb-3 font-bold">Pengaturan cetak</h2>
        <Field label="Mode cetak">
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="digital_only">Digital saja (tidak mencetak)</option>
            <option value="local">Cetak di printer laptop booth</option>
          </select>
        </Field>
        {mode !== 'digital_only' && (
          <>
            <Field label="Nama printer" hint="Kosongkan untuk memakai printer default laptop. Ganti printer juga bisa dari panel operator di booth.">
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Salinan per sesi" hint="1 sampai 10.">
              <input type="number" min={1} max={10} className="input" value={copies} onChange={(e) => setCopies(Math.min(10, Math.max(1, parseInt(e.target.value) || 1)))} />
            </Field>
            <Field label="Kapasitas kertas (lembar)" hint="Dipakai untuk peringatan kertas hampir habis.">
              <input type="number" min={1} className="input" value={capacity} onChange={(e) => setCapacity(parseInt(e.target.value) || 1)} />
            </Field>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <button onClick={onSave} disabled={saving} className="btn">{saving ? 'Menyimpan...' : 'Simpan'}</button>
          {mode !== 'digital_only' && <button onClick={testPrint} disabled={testing} className="btn btn-dark">{testing ? 'Menunggu booth...' : 'Test print'}</button>}
        </div>
        {notice}
        {testNotice}
      </div>

      <div className="card h-fit">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-bold">Mode debug cetak</h2>
            <p className="mt-1 text-sm text-char/70">Tombol Print di kiosk menampilkan preview kertas dulu sebelum mencetak. Nyalakan saat menyetel printer, matikan saat event.</p>
          </div>
          <button role="switch" aria-checked={debug === true} onClick={toggleDebug} disabled={debug === null} className={`btn btn-sm shrink-0 ${debug ? '' : 'btn-ghost'}`}>{debug ? 'Aktif' : 'Nonaktif'}</button>
        </div>
        {debug === null && <p className="mt-3 text-sm text-cherry">Kolom print_debug belum ada di database. Jalankan supabase/migrations/20260101000003_print_debug.sql.</p>}
        <p className="mt-3 text-xs text-char/60">Berlaku di booth ±1 menit setelah diubah.</p>
        {debug && <div className="mt-3"><Badge tone="warn">Jangan lupa matikan saat event</Badge></div>}
      </div>
    </div>
  )
}

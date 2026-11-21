'use client'

import { useEffect, useState } from 'react'
import { errorMessage } from '../../../lib/supabase'
import { Field, Loading, PageHeader, useNotice, useSettings } from '../../../components/ui'

export default function OutputPage() {
  const { data, loading, save } = useSettings()
  const [notice, setNotice] = useNotice()
  const [saving, setSaving] = useState(false)
  const [mode, setMode] = useState<'photo_only' | 'full'>('full')
  const [gifMs, setGifMs] = useState(800)
  const [clipSec, setClipSec] = useState(5)
  const [codec, setCodec] = useState<'h265' | 'h264'>('h265')

  useEffect(() => {
    if (!data) return
    setMode(data.output_mode || 'full')
    setGifMs(data.gif_config?.frame_duration_ms || 800)
    setClipSec(data.live_config?.clip_sec || 5)
    setCodec(data.live_config?.codec || 'h265')
  }, [data])

  const onSave = async () => {
    setSaving(true)
    try {
      // digabung dengan nilai lama supaya max_width GIF dan preview_h264 tidak hilang
      await save({
        output_mode: mode,
        gif_config: { ...data?.gif_config, frame_duration_ms: gifMs },
        live_config: { ...data?.live_config, clip_sec: clipSec, codec },
      })
      setNotice(true, 'Output disimpan. Berlaku di booth dalam ±1 menit.')
    } catch (err) {
      setNotice(false, `Gagal menyimpan: ${errorMessage(err, 'unknown')}`)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Loading />

  return (
    <div>
      <PageHeader title="Output" hint="File apa saja yang tamu dapat setelah berfoto." />

      <div className="card max-w-xl">
        <Field label="Jenis hasil" hint="Mode lengkap membuat proses lebih lama karena GIF dan Live Photo dirender di laptop booth.">
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value as 'photo_only' | 'full')}>
            <option value="photo_only">Foto strip saja (paling cepat)</option>
            <option value="full">Foto strip + GIF + Live Photo</option>
          </select>
        </Field>

        {mode === 'full' && (
          <>
            <Field label="Kecepatan GIF (ms per foto)" hint="Makin kecil makin cepat berganti. 800 = hampir 1 detik per foto.">
              <input type="number" min={100} step={100} className="input" value={gifMs} onChange={(e) => setGifMs(parseInt(e.target.value) || 800)} />
            </Field>
            <Field label="Durasi klip Live Photo (detik)" hint="3 sampai 10 detik.">
              <input type="number" min={3} max={10} className="input" value={clipSec} onChange={(e) => setClipSec(Math.min(10, Math.max(3, parseInt(e.target.value) || 5)))} />
            </Field>
            <Field label="Format video Live Photo">
              <select className="input" value={codec} onChange={(e) => setCodec(e.target.value as 'h265' | 'h264')}>
                <option value="h265">H.265: file lebih kecil (preview tetap H.264)</option>
                <option value="h264">H.264: paling kompatibel di semua HP</option>
              </select>
            </Field>
          </>
        )}

        <button onClick={onSave} disabled={saving} className="btn">{saving ? 'Menyimpan...' : 'Simpan'}</button>
        {notice}
      </div>
    </div>
  )
}

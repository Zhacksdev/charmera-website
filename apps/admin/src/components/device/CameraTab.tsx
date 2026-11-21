'use client'

import { useEffect, useState } from 'react'
import { errorMessage } from '../../lib/supabase'
import { Field, Loading, useNotice, useSettings } from '../ui'

const PRESETS = [
  { w: 1280, h: 720, label: 'HD 1280 x 720 (ringan)' },
  { w: 1920, h: 1080, label: 'Full HD 1920 x 1080 (disarankan)' },
  { w: 3840, h: 2160, label: '4K 3840 x 2160 (berat)' },
]

export function CameraTab() {
  const { data, loading, save } = useSettings()
  const [res, setRes] = useState('1920x1080')
  const [mirror, setMirror] = useState(true)
  const [notice, setNotice] = useNotice()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!data?.camera) return
    setRes(`${data.camera.width}x${data.camera.height}`)
    setMirror(data.camera.mirror_preview !== false)
  }, [data])

  const onSave = async () => {
    const [width, height] = res.split('x').map(Number)
    setSaving(true)
    try {
      await save({ camera: { ...data?.camera, width, height, mirror_preview: mirror } })
      setNotice(true, 'Kamera disimpan. Berlaku di booth dalam ±1 menit.')
    } catch (err) {
      setNotice(false, `Gagal menyimpan: ${errorMessage(err, 'unknown')}`)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Loading />

  // resolusi lama di luar daftar tetap tampil agar tidak berubah diam-diam
  const options = PRESETS.some((p) => `${p.w}x${p.h}` === res) ? PRESETS : [...PRESETS, { w: Number(res.split('x')[0]), h: Number(res.split('x')[1]), label: `Kustom ${res.replace('x', ' x ')}` }]

  return (
    <div className="card max-w-xl">
      <Field label="Resolusi kamera" hint="Makin tinggi makin tajam, tapi upload dan render lebih lambat. Kamera tablet memilih yang paling mendekati.">
        <select className="input" value={res} onChange={(e) => setRes(e.target.value)}>
          {options.map((p) => <option key={`${p.w}x${p.h}`} value={`${p.w}x${p.h}`}>{p.label}</option>)}
        </select>
      </Field>
      <label className="mb-4 flex items-start gap-3">
        <input type="checkbox" className="mt-1" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
        <span className="text-sm"><b>Cermin pada preview</b><br /><span className="text-xs text-char/60">Tamu melihat dirinya seperti di cermin. Tidak mengubah hasil foto.</span></span>
      </label>
      <button onClick={onSave} disabled={saving} className="btn">{saving ? 'Menyimpan...' : 'Simpan'}</button>
      {notice}
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { errorMessage } from '../../../lib/supabase'
import { Field, Loading, PageHeader, useNotice, useSettings } from '../../../components/ui'

const GROUPS = [
  {
    title: 'Waktu per tahap (detik)',
    fields: [
      { key: 'frame', label: 'Pilih frame', hint: 'Habis waktu = frame pertama dipilih otomatis.', min: 10 },
      { key: 'action', label: 'Sesi foto', hint: 'Total waktu untuk semua jepretan dan retake.', min: 30 },
      { key: 'preview', label: 'Preview', hint: 'Habis waktu = hasil langsung diproses dan dicetak.', min: 10 },
      { key: 'qr', label: 'Layar QR', hint: 'Setelah ini kiosk langsung reset dan kembali ke Home. Disarankan 10.', min: 5 },
    ],
  },
  {
    title: 'Jepretan',
    fields: [
      { key: 'countdown', label: 'Hitung mundur foto (detik)', hint: '3 sampai 8 detik.', min: 3, max: 8 },
      { key: 'max_retake', label: 'Maksimal retake per foto', hint: 'Berapa kali tamu boleh mengulang satu foto.', min: 0 },
    ],
  },
]

export default function TimersPage() {
  const { data, loading, save } = useSettings()
  const [timers, setTimers] = useState<Record<string, number>>({})
  const [notice, setNotice] = useNotice()
  const [saving, setSaving] = useState(false)

  useEffect(() => { if (data?.timers) setTimers(data.timers) }, [data])

  const onSave = async () => {
    setSaving(true)
    try {
      const next = { ...timers }
      delete next.closing // layar closing sudah tidak ada; QR langsung kembali ke Home
      await save({ timers: next })
      setNotice(true, 'Timer disimpan. Berlaku di booth dalam ±1 menit.')
    } catch (err) {
      setNotice(false, `Gagal menyimpan: ${errorMessage(err, 'unknown')}`)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Loading />

  return (
    <div>
      <PageHeader title="Timer" hint="Berapa lama tamu punya waktu di setiap tahap." />

      <div className="grid max-w-4xl gap-4 md:grid-cols-2">
        {GROUPS.map((g) => (
          <div key={g.title} className="card">
            <h2 className="mb-3 font-bold">{g.title}</h2>
            {g.fields.map((f) => (
              <Field key={f.key} label={f.label} hint={f.hint}>
                <input
                  type="number"
                  min={f.min}
                  max={'max' in f ? f.max : undefined}
                  className="input"
                  value={timers[f.key] ?? ''}
                  onChange={(e) => setTimers({ ...timers, [f.key]: parseInt(e.target.value) || 0 })}
                />
              </Field>
            ))}
          </div>
        ))}
      </div>

      <button onClick={onSave} disabled={saving} className="btn mt-4">{saving ? 'Menyimpan...' : 'Simpan'}</button>
      {notice}
    </div>
  )
}

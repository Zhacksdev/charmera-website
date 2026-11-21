'use client'

import { useEffect, useState } from 'react'
import { adminFetch, adminSend, errorMessage } from '../../../lib/supabase'
import { applyCategory, frameCategory, shotCount, CATEGORY_HINT, CATEGORY_LABEL, type FrameCategory, type LayoutSlot } from '../../../lib/slot-numbering'
import { TextAreaEditor, type TextArea } from '../../../components/TextAreaEditor'
import { Loading, PageHeader, useNotice } from '../../../components/ui'

interface Frame {
  id: string
  name: string
  orientation: string
  extra_price: number
  is_active: boolean
  sort_order: number
  slot_count?: number
  canvas_w?: number
  canvas_h?: number
  image_url?: string | null
  layout?: { slots?: LayoutSlot[]; text_area?: TextArea; canvas?: { w: number; h: number }; category?: FrameCategory; [key: string]: unknown }
}

export default function FramesPage() {
  const [frames, setFrames] = useState<Frame[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  // jenis frame untuk upload berikutnya (cut = dua strip dipotong, non-cut = satu lembar utuh)
  const [uploadCategory, setUploadCategory] = useState<FrameCategory>('cut')
  const [editingText, setEditingText] = useState<Frame | null>(null)
  const [savingText, setSavingText] = useState(false)
  const [notice, setNotice] = useNotice()
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')

  const handleRename = async (frame: Frame) => {
    const name = draftName.trim()
    setRenamingId(null)
    if (!name || name === frame.name) return
    try {
      await adminSend(`/api/admin/frames/${frame.id}`, { method: 'PATCH', body: JSON.stringify({ name }) })
      setFrames((cur) => cur.map((f) => (f.id === frame.id ? { ...f, name } : f)))
      setNotice(true, 'Nama frame diubah')
    } catch (err) {
      setNotice(false, `Gagal mengubah nama: ${errorMessage(err, 'unknown')}`)
    }
  }

  // tampil di kiosk mengikuti urutan ini; disimpan sekaligus supaya tidak ada urutan ganda
  const handleMove = async (index: number, dir: -1 | 1) => {
    const j = index + dir
    if (j < 0 || j >= frames.length) return
    const before = frames
    const next = [...frames]
    ;[next[index], next[j]] = [next[j], next[index]]
    setFrames(next)
    try {
      await adminSend('/api/admin/frames/order', { method: 'PUT', body: JSON.stringify({ ids: next.map((f) => f.id) }) })
      setNotice(true, 'Urutan disimpan. Berlaku di kiosk dalam ±1 menit.')
    } catch (err) {
      setFrames(before)
      setNotice(false, `Gagal menyimpan urutan: ${errorMessage(err, 'unknown')}`)
    }
  }

  const handleSaveTextArea = async (frame: Frame, layout: { slots: LayoutSlot[]; text_area?: TextArea }) => {
    setSavingText(true)
    try {
      // text_area kosong = dihapus (JSON.stringify membuang undefined)
      await adminSend(`/api/admin/frames/${frame.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ layout: { ...frame.layout, slots: layout.slots, text_area: layout.text_area } })
      })
      setEditingText(null)
      fetchFrames()
    } catch (err) {
      alert(`Gagal menyimpan area teks: ${errorMessage(err, 'unknown')}`)
    } finally {
      setSavingText(false)
    }
  }

  useEffect(() => {
    fetchFrames()
  }, [])

  async function fetchFrames() {
    try {
      const res = await adminFetch('/api/admin/frames')
      if (res.ok) {
        const data: Frame[] = await res.json()
        setFrames(data.sort((a, b) => a.sort_order - b.sort_order))
      }
    } catch (err) {
      console.error('Failed to fetch frames:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    
    setUploading(true)
    
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve((reader.result as string).split(',')[1])
        reader.onerror = () => reject(new Error('File tidak bisa dibaca'))
        reader.readAsDataURL(file)
      })

      const analysis = await adminSend('/api/admin/frames/analyze', {
        method: 'POST',
        body: JSON.stringify({ image: base64 })
      })

      if (!analysis.slots?.length) {
        throw new Error('Tidak ada slot hijau terdeteksi di frame ini')
      }

      // simpan frame: PNG keyed (slot transparan) diunggah ke storage lalu ditarik booth
      await adminSend('/api/admin/frames', {
        method: 'POST',
        body: JSON.stringify({
          name: file.name.replace(/\.[^.]+$/, ''),
          orientation: analysis.orientation,
          canvas_w: analysis.canvas?.w,
          canvas_h: analysis.canvas?.h,
          // kategori dipilih admin sebelum upload: cut = 1 2 3 · 1 2 3, non-cut = foto berbeda tiap slot
          layout: applyCategory(analysis.layout, uploadCategory),
          sort_order: Math.max(-1, ...frames.map((f) => f.sort_order)) + 1,
          image_base64: analysis.keyed_preview
        })
      })

      alert(`Frame ${CATEGORY_LABEL[uploadCategory]} tersimpan: ${analysis.slots.length} slot terdeteksi, ${shotCount(applyCategory(analysis.layout, uploadCategory).slots)} foto per sesi`)
      fetchFrames()
    } catch (err) {
      console.error('Upload failed:', err)
      alert(`Upload gagal: ${errorMessage(err, 'unknown')}`)
    } finally {
      setUploading(false)
      input.value = ''
    }
  }

  const handleCategory = async (frame: Frame, category: FrameCategory) => {
    const slots = frame.layout?.slots
    if (!slots?.length) return
    try {
      await adminSend(`/api/admin/frames/${frame.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ layout: applyCategory({ ...frame.layout, slots }, category) })
      })
      fetchFrames()
    } catch (err) {
      alert(`Gagal mengubah kategori frame: ${errorMessage(err, 'unknown')}`)
    }
  }

  const [deletingId, setDeletingId] = useState<string | null>(null)

  const handleDelete = async (frame: Frame) => {
    const ok = window.confirm(
      `Hapus frame "${frame.name}"?\n\nFrame hilang dari pilihan kiosk dalam ±1 menit. Sesi lama yang memakai frame ini tetap tersimpan. Tindakan ini tidak bisa dibatalkan — pilih Nonaktif bila hanya ingin menyembunyikannya.`
    )
    if (!ok) return
    setDeletingId(frame.id)
    try {
      await adminSend(`/api/admin/frames/${frame.id}`, { method: 'DELETE' })
      if (editingText?.id === frame.id) setEditingText(null)
      setFrames((current) => current.filter((f) => f.id !== frame.id))
    } catch (err) {
      alert(`Gagal menghapus frame: ${errorMessage(err, 'unknown')}`)
    } finally {
      setDeletingId(null)
    }
  }

  const handleToggleActive = async (frame: Frame) => {
    try {
      await adminFetch(`/api/admin/frames/${frame.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !frame.is_active })
      })
      fetchFrames()
    } catch (err) {
      console.error('Failed to toggle frame:', err)
    }
  }

  if (loading) return <Loading />

  return (
    <div>
      <PageHeader title="Frame" hint="Atur urutan tampil di kiosk, ganti nama, dan lihat hasil frame yang diupload. Kotak-kotak = bagian transparan tempat foto muncul.">
        <div className="flex flex-wrap items-center gap-3">
          {/* kategori dipilih sebelum memilih file — menentukan urutan foto di slot */}
          <div role="radiogroup" aria-label="Jenis frame" className="flex items-center gap-1 rounded-lg bg-line p-1 text-sm">
            <span className="px-2 font-semibold text-char opacity-75">Jenis</span>
            {(['cut', 'non_cut'] as const).map((category) => (
              <button
                key={category}
                role="radio"
                aria-checked={uploadCategory === category}
                title={CATEGORY_HINT[category]}
                onClick={() => setUploadCategory(category)}
                className={`rounded-md px-3 py-1 font-semibold ${uploadCategory === category ? 'bg-cherry text-cream' : 'text-char'}`}
                style={{ minHeight: 0 }}
              >
                {CATEGORY_LABEL[category]}
              </button>
            ))}
          </div>
          <label className="bg-cherry text-cream px-4 py-2 rounded-lg cursor-pointer">
            {uploading ? 'Uploading...' : `Upload Frame ${CATEGORY_LABEL[uploadCategory]}`}
            <input
              type="file"
              accept="image/png"
              onChange={handleUpload}
              className="hidden"
              disabled={uploading}
            />
          </label>
        </div>
      </PageHeader>
      <p className="mb-4 text-sm text-char opacity-75">Upload berikutnya: {CATEGORY_HINT[uploadCategory]}.</p>
      {notice}
      <div className="mb-4" />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {frames.map((frame, index) => (
          <div key={frame.id} className="card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="rounded-full bg-cherry px-3 py-1 text-xs font-bold text-cream">Urutan {index + 1}</span>
              <div className="flex gap-1">
                <button onClick={() => handleMove(index, -1)} disabled={index === 0} aria-label={`Naikkan urutan ${frame.name}`} className="btn btn-ghost btn-sm" style={{ minHeight: 0 }}>↑ Naik</button>
                <button onClick={() => handleMove(index, 1)} disabled={index === frames.length - 1} aria-label={`Turunkan urutan ${frame.name}`} className="btn btn-ghost btn-sm" style={{ minHeight: 0 }}>↓ Turun</button>
              </div>
            </div>

            <div
              className="mb-3 overflow-hidden rounded-lg border border-line"
              style={{ backgroundImage: 'repeating-conic-gradient(#FFF4E3 0% 25%, #E9D9C0 0% 50%)', backgroundSize: '16px 16px' }}
            >
              {frame.image_url ? (
                <img src={frame.image_url} alt={`Frame ${frame.name}`} loading="lazy" className="mx-auto max-h-72 w-auto object-contain" />
              ) : (
                <div className="py-10 text-center text-xs text-char/60">Gambar belum tersedia (storage belum dikonfigurasi)</div>
              )}
            </div>

            <div className="flex justify-between items-start mb-3">
              <div className="min-w-0 flex-1 pr-2">
                {renamingId === frame.id ? (
                  <input
                    autoFocus
                    className="input mb-1 py-1"
                    value={draftName}
                    maxLength={60}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={() => handleRename(frame)}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
                    aria-label="Nama frame"
                  />
                ) : (
                  <h3 className="truncate font-bold">
                    {frame.name}{' '}
                    <button onClick={() => { setRenamingId(frame.id); setDraftName(frame.name) }} className="text-xs font-semibold text-cherry underline" style={{ minHeight: 0 }}>Ubah nama</button>
                  </h3>
                )}
                <p className="text-sm text-char opacity-75">
                  {CATEGORY_LABEL[frameCategory(frame.layout)]} · {frame.slot_count || '?'} slot · {frame.layout?.slots?.length ? shotCount(frame.layout.slots) : '?'} foto
                </p>
              </div>
              <button
                onClick={() => handleToggleActive(frame)}
                className={`px-3 py-1 text-xs rounded ${
                  frame.is_active ? 'bg-sky text-char' : 'bg-line text-char'
                }`}
              >
                {frame.is_active ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>
            
            {(frame.layout?.slots?.length ?? 0) > 1 && (
              <div className="mb-3">
                <p className="text-xs font-semibold text-char opacity-75 mb-1">Kategori frame</p>
                <div className="flex gap-2">
                  {(['cut', 'non_cut'] as const).map((category) => {
                    const active = frameCategory(frame.layout) === category
                    return (
                      <button
                        key={category}
                        onClick={() => !active && handleCategory(frame, category)}
                        title={CATEGORY_HINT[category]}
                        className={`flex-1 rounded px-2 py-1 text-xs ${active ? 'bg-cherry text-cream' : 'bg-line text-char'}`}
                      >
                        {CATEGORY_LABEL[category]}{category === 'cut' ? ' (1 2 3 · 1 2 3)' : ` (1 – ${frame.layout!.slots!.length})`}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs text-char opacity-75">
                Custom text: {frame.layout?.text_area ? 'ada' : 'tidak ada (tamu tidak diminta mengisi)'}
              </p>
              <button
                onClick={() => setEditingText(frame)}
                disabled={!frame.image_url || !frame.layout?.slots?.length}
                title={frame.image_url ? undefined : 'Gambar frame belum tersedia (storage belum dikonfigurasi)'}
                className="rounded bg-line px-2 py-1 text-xs text-char"
                style={{ minHeight: 0 }}
              >
                Atur area teks
              </button>
            </div>

            {frame.extra_price > 0 && (
              <p className="text-sm text-cherry font-semibold">
                +Rp {frame.extra_price.toLocaleString('id-ID')}
              </p>
            )}

            <div className="mt-3 flex justify-end border-t border-line pt-3">
              <button
                onClick={() => handleDelete(frame)}
                disabled={deletingId === frame.id}
                className="rounded px-3 py-1 text-xs font-semibold text-cherry hover:bg-rose/40 disabled:opacity-50"
                style={{ minHeight: 0 }}
              >
                {deletingId === frame.id ? 'Menghapus...' : 'Hapus frame'}
              </button>
            </div>
          </div>
        ))}

        {frames.length === 0 && (
          <div className="col-span-full text-center py-12 text-char opacity-50">
            Belum ada frame. Upload frame green screen untuk mulai.
          </div>
        )}
      </div>

      {editingText?.image_url && editingText.layout?.slots && (
        <TextAreaEditor
          imageUrl={editingText.image_url}
          canvas={editingText.layout.canvas || { w: editingText.canvas_w || 1200, h: editingText.canvas_h || 1800 }}
          slots={editingText.layout.slots}
          textArea={editingText.layout.text_area}
          saving={savingText}
          onSave={(layout) => handleSaveTextArea(editingText, layout)}
          onCancel={() => setEditingText(null)}
        />
      )}
    </div>
  )
}

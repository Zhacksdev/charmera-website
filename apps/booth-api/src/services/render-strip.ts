import sharp from 'sharp'
import { join } from 'path'
import { readFile, writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import type { Layout, Slot } from '@chamera/shared'
import { photoForSlot, slotsForShot } from './slot-photo.js'
import { textOverlay } from './text-overlay.js'
import { applySharpFilter, type PhotoFilter } from './photo-filter.js'

const OUTPUTS_DIR = process.env.DATA_DIR 
  ? join(process.env.DATA_DIR, 'outputs') 
  : join(process.cwd(), 'data', 'outputs')

export interface RenderStripOptions {
  sessionId: string
  photos: Array<{ slot_index: number; path: string }>
  frameKeyedPath: string
  layout: Layout
  customText?: string
  filter?: PhotoFilter
}

export async function ensureOutputsDir() {
  if (!existsSync(OUTPUTS_DIR)) {
    await mkdir(OUTPUTS_DIR, { recursive: true })
  }
}

export async function renderStrip(options: RenderStripOptions): Promise<string> {
  const { sessionId, photos, frameKeyedPath, layout, customText, filter } = options
  
  await ensureOutputsDir()
  
  const { canvas, slots, text_area } = layout

  const base = sharp({
    create: {
      width: canvas.w,
      height: canvas.h,
      channels: 3,
      background: '#FFFFFF'
    }
  })

  const composites: sharp.OverlayOptions[] = []

  const sortedPhotos = [...photos].sort((a, b) => a.slot_index - b.slot_index)

  for (const photo of sortedPhotos) {
    for (const slot of slotsForShot(slots, photo.slot_index)) {
      composites.push(await photoForSlot(photo.path, slot, canvas, filter))
    }
  }

  const frameKeyedBuffer = await readFile(frameKeyedPath)
  composites.push({
    input: frameKeyedBuffer,
    left: 0,
    top: 0
  })

  // satu kali composite: panggilan composite() berikutnya menggantikan, bukan menambah layer
  const text = await textOverlay(customText, text_area)
  if (text) composites.push(text)

  const outputPath = join(OUTPUTS_DIR, `${sessionId}_strip.jpg`)

  await base
    .composite(composites)
    // 4:4:4 = tepi merah frame & teks tetap tajam (4:2:0 membuatnya luntur); 300 DPI = 4x6 inci saat dicetak
    .jpeg({ quality: 95, mozjpeg: true, chromaSubsampling: '4:4:4' })
    .withMetadata({ density: 300 })
    .toFile(outputPath)
  
  return outputPath
}

/**
 * Foto satuan untuk halaman download: tiap jepretan di resolusi asli kamera (tanpa frame), filter sesi
 * ikut diterapkan. Output bertipe photo_1..photo_N, urut jepretan.
 */
export async function renderPhotos(options: {
  sessionId: string
  photos: Array<{ slot_index: number; path: string }>
  filter?: PhotoFilter
}): Promise<Array<{ type: string; path: string }>> {
  await ensureOutputsDir()
  const sorted = [...options.photos].sort((a, b) => a.slot_index - b.slot_index)
  return Promise.all(sorted.map(async (photo, i) => {
    // perantara PNG lossless: toBuffer() tanpa format = JPEG q80 (kualitas turun sebelum filter)
    const { data, info } = await sharp(photo.path).rotate().png({ compressionLevel: 0 }).toBuffer({ resolveWithObject: true })
    const outputPath = join(OUTPUTS_DIR, `${options.sessionId}_photo_${i + 1}.jpg`)
    await (await applySharpFilter(data, options.filter, info.width))
      .jpeg({ quality: 95, mozjpeg: true, chromaSubsampling: '4:4:4' })
      .toFile(outputPath)
    return { type: `photo_${i + 1}`, path: outputPath }
  }))
}

export async function renderTestStrip(): Promise<Buffer> {
  const testLayout: Layout = {
    canvas: { w: 1200, h: 1800 },
    slots: [
      { n: 1, x: 90, y: 120, w: 1020, h: 380 },
      { n: 2, x: 90, y: 540, w: 1020, h: 380 }
    ]
  }
  
  return sharp({
    create: {
      width: 1200,
      height: 1800,
      channels: 3,
      background: '#FFFFFF'
    }
  })
  .jpeg({ quality: 95 })
  .toBuffer()
}

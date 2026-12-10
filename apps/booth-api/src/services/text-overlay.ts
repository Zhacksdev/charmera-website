import sharp from 'sharp'
import { join } from 'path'

export interface TextArea {
  x: number
  y: number
  w: number
  h: number
}

// font dibawa repo (OFL) — laptop booth tidak perlu memasang Nunito; kiosk memakai file yang sama
const FONT_FILE = join(__dirname, '..', '..', 'assets', 'fonts', 'Nunito-Regular.ttf')
const COLOR = '#26211F'

/** Custom text tamu di text_area frame — dipakai strip dan live photo agar tampilannya sama. */
export async function textOverlay(
  text: string | null | undefined,
  textArea: TextArea | undefined
): Promise<sharp.OverlayOptions | null> {
  if (!text || !textArea) return null
  const w = Math.round(textArea.w)
  const h = Math.round(textArea.h)

  // dpi 72: ukuran font Pango (pt) = px, sama dengan font-size SVG di kiosk
  let { data, info } = await sharp({
    text: {
      text: `<span foreground="${COLOR}">${escapeXml(text)}</span>`,
      font: `Nunito ${textFontSize(textArea)}`,
      fontfile: FONT_FILE,
      dpi: 72,
      rgba: true
    }
  }).png().toBuffer({ resolveWithObject: true })

  // teks lebih lebar dari kotak (huruf lebar semua) — perkecil agar tidak keluar area
  if (info.width > w || info.height > h) {
    ({ data, info } = await sharp(data).resize(w, h, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true }))
  }

  return {
    input: data,
    left: Math.round(textArea.x + (w - info.width) / 2),
    top: Math.round(textArea.y + (h - info.height) / 2)
  }
}

/** 55% tinggi kotak, dibatasi lebar kotak agar 30 karakter tetap muat */
export function textFontSize(textArea: TextArea): number {
  return Math.max(12, Math.round(Math.min(textArea.h * 0.55, textArea.w / 12)))
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

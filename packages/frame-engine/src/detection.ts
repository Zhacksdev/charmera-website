import sharp from 'sharp'
import {
  GREEN_SCREEN_TOLERANCE,
  SLOT_MIN_SIZE,
  type Slot,
  type Layout
} from '@chamera/shared'

export interface DetectionResult {
  slots: Slot[]
  canvas: { w: number; h: number }
  orientation: 'portrait' | 'landscape'
}

export interface ConnectedComponent {
  label: number
  pixels: Set<string>
  minX: number
  minY: number
  maxX: number
  maxY: number
  pixelCount: number
}

function isGreenPixel(r: number, g: number, b: number, tolerance: number = GREEN_SCREEN_TOLERANCE): boolean {
  return r <= tolerance && g >= 255 - tolerance && b <= tolerance
}

async function getGreenMask(image: sharp.Sharp, tolerance: number = GREEN_SCREEN_TOLERANCE): Promise<Buffer> {
  const { data, info } = await image
    .clone()
    .raw()
    .toBuffer({ resolveWithObject: true })
  
  const { width, height, channels } = info
  const mask = Buffer.alloc(width * height)
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * channels
      const r = data[idx]
      const g = data[idx + 1]
      const b = data[idx + 2]
      mask[y * width + x] = isGreenPixel(r, g, b, tolerance) ? 1 : 0
    }
  }
  
  return mask
}

function findConnectedComponents(mask: Buffer, width: number, height: number): ConnectedComponent[] {
  const labels = new Uint32Array(width * height)
  const parent: number[] = []
  
  function find(x: number): number {
    if (parent[x] !== x) {
      parent[x] = find(parent[x])
    }
    return parent[x]
  }
  
  function union(a: number, b: number): void {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA !== rootB) {
      parent[rootB] = rootA
    }
  }
  
  let nextLabel = 1
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      if (mask[idx] === 0) continue
      
      const neighbors: number[] = []
      
      if (x > 0 && mask[idx - 1] === 1) {
        neighbors.push(labels[idx - 1])
      }
      if (y > 0 && mask[idx - width] === 1) {
        neighbors.push(labels[idx - width])
      }
      
      if (neighbors.length === 0) {
        labels[idx] = nextLabel
        parent[nextLabel] = nextLabel
        nextLabel++
      } else {
        const minLabel = Math.min(...neighbors)
        labels[idx] = minLabel
        for (const label of neighbors) {
          if (label !== minLabel) {
            union(minLabel, label)
          }
        }
      }
    }
  }
  
  const components = new Map<number, ConnectedComponent>()
  
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x
      if (mask[idx] === 0) continue
      
      const root = find(labels[idx])
      
      if (!components.has(root)) {
        components.set(root, {
          label: root,
          pixels: new Set(),
          minX: x,
          minY: y,
          maxX: x,
          maxY: y,
          pixelCount: 0
        })
      }
      
      const comp = components.get(root)!
      comp.pixels.add(`${x},${y}`)
      comp.minX = Math.min(comp.minX, x)
      comp.minY = Math.min(comp.minY, y)
      comp.maxX = Math.max(comp.maxX, x)
      comp.maxY = Math.max(comp.maxY, y)
      comp.pixelCount++
    }
  }
  
  return Array.from(components.values())
}

export async function detectSlots(
  imageBuffer: Buffer,
  tolerance: number = GREEN_SCREEN_TOLERANCE,
  minSize: number = SLOT_MIN_SIZE
): Promise<DetectionResult> {
  const image = sharp(imageBuffer)
  const metadata = await image.metadata()
  
  const { width, height } = metadata
  if (!width || !height) {
    throw new Error('Unable to read image dimensions')
  }
  
  const orientation: 'portrait' | 'landscape' = height > width ? 'portrait' : 'landscape'
  
  const validPortrait = width === 1200 && height === 1800
  const validLandscape = width === 1800 && height === 1200
  
  if (!validPortrait && !validLandscape) {
    throw new Error(`Invalid canvas size: ${width}x${height}. Expected 1200x1800 (portrait) or 1800x1200 (landscape)`)
  }
  
  const mask = await getGreenMask(image, tolerance)
  const components = findConnectedComponents(mask, width, height)
  
  const validComponents = components.filter(comp => {
    const compWidth = comp.maxX - comp.minX + 1
    const compHeight = comp.maxY - comp.minY + 1
    return Math.min(compWidth, compHeight) >= minSize
  })
  
  validComponents.sort((a, b) => {
    if (Math.abs(a.minY - b.minY) < 50) {
      return a.minX - b.minX
    }
    return a.minY - b.minY
  })
  
  const slots: Slot[] = validComponents.map((comp, index) => ({
    n: index + 1,
    x: comp.minX,
    y: comp.minY,
    w: comp.maxX - comp.minX + 1,
    h: comp.maxY - comp.minY + 1
  }))
  
  return {
    slots,
    canvas: { w: width, h: height },
    orientation: orientation as 'portrait' | 'landscape'
  }
}

// lebar pita tepi anti-alias di sekitar slot hijau (px)
const EDGE_RADIUS = 2
// jarak warna minimum frame↔hijau agar alpha tepi bisa dihitung
const MIN_KEY_DISTANCE = 60
// toleransi noise/kompresi saat memeriksa piksel tepi = campuran hijau + warna frame
const MAX_MIX_RESIDUAL = 40

export async function createKeyedImage(
  sourceBuffer: Buffer,
  tolerance: number = GREEN_SCREEN_TOLERANCE,
  despill: boolean = true
): Promise<Buffer> {
  const { data, info } = await sharp(sourceBuffer)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const { width, height } = info
  const n = width * height
  const output = Buffer.alloc(n * 4)

  // 0 = frame, 1 = hijau penuh (transparan), 2 = tepi anti-alias (campuran hijau + warna frame)
  const kind = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (isGreenPixel(data[i * 3], data[i * 3 + 1], data[i * 3 + 2], tolerance)) kind[i] = 1
  }

  // tetangga terurut dari yang terdekat — dipakai mencari piksel hijau / piksel frame terdekat
  const R = EDGE_RADIUS + 2
  const offsets: Array<[number, number]> = []
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx || dy) offsets.push([dx, dy])
  offsets.sort((a, b) => a[0] ** 2 + a[1] ** 2 - (b[0] ** 2 + b[1] ** 2))
  const nearest = (x: number, y: number, radius: number, match: (j: number) => boolean): number => {
    for (const [dx, dy] of offsets) {
      if (Math.abs(dx) > radius || Math.abs(dy) > radius) continue
      const nx = x + dx
      const ny = y + dy
      if (nx >= 0 && ny >= 0 && nx < width && ny < height && match(ny * width + nx)) return ny * width + nx
    }
    return -1
  }

  if (despill) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x
        if (kind[i] === 0 && nearest(x, y, EDGE_RADIUS, (j) => kind[j] === 1) >= 0) kind[i] = 2
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      let r = data[i * 3]
      let g = data[i * 3 + 1]
      let b = data[i * 3 + 2]
      let alpha = 255

      if (kind[i] === 1) {
        r = g = b = alpha = 0
      } else if (kind[i] === 2) {
        // piksel tepi = campuran hijau G dan warna frame C (piksel frame terdekat yang bukan tepi).
        // Alpha = posisinya di garis G→C, warnanya diganti C → tepi halus tanpa pinggiran hijau
        const c = nearest(x, y, R, (j) => kind[j] === 0)
        let unmixed = false
        if (c >= 0) {
          const cr = data[c * 3], cg = data[c * 3 + 1] - 255, cb = data[c * 3 + 2]
          const len2 = cr * cr + cg * cg + cb * cb
          // warna frame yang sendiri kehijauan tidak bisa dipisahkan dari hijau — biarkan apa adanya
          if (len2 <= MIN_KEY_DISTANCE ** 2) {
            unmixed = true
          } else {
            const t = Math.min(1, Math.max(0, (r * cr + (g - 255) * cg + b * cb) / len2))
            // piksel benar-benar di garis G→C? (bukan, mis. garis tepi tipis berwarna lain)
            const residual = Math.hypot(r - t * cr, g - 255 - t * cg, b - t * cb)
            if (residual <= MAX_MIX_RESIDUAL) {
              alpha = Math.round(t * 255)
              r = data[c * 3]; g = data[c * 3 + 1]; b = data[c * 3 + 2]
              unmixed = true
            }
          }
        }
        if (!unmixed) {
          // campuran hijau dengan warna netral/gelap (garis tepi tipis): sisa hijau = 1 - alpha
          const spill = g - Math.max(r, b)
          if (spill > 0) {
            alpha = Math.round(255 * (1 - spill / 255))
            g = Math.max(r, b)
          }
        }
      }

      output[i * 4] = r
      output[i * 4 + 1] = g
      output[i * 4 + 2] = b
      output[i * 4 + 3] = alpha
    }
  }

  return sharp(output, {
    raw: {
      width,
      height,
      channels: 4
    }
  })
  .png()
  .toBuffer()
}

export function createLayout(
  slots: Slot[],
  canvasW: number,
  canvasH: number,
  textArea?: { x: number; y: number; w: number; h: number }
): Layout {
  const layout: Layout = {
    canvas: { w: canvasW, h: canvasH },
    slots
  }
  
  if (textArea) {
    layout.text_area = textArea
  }
  
  return layout
}

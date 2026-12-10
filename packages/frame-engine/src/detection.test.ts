import { describe, it, expect } from 'vitest'
import sharp from 'sharp'
import { detectSlots, createKeyedImage } from '../src/detection.js'

describe('detectSlots', () => {
  it('should detect two horizontal slots in portrait frame', async () => {
    const testImage = await sharp({
      create: {
        width: 1200,
        height: 1800,
        channels: 3,
        background: '#FFFFFF'
      }
    })
      .composite([
        {
          input: Buffer.from(
            `<svg width="1020" height="380">
              <rect width="1020" height="380" fill="#00FF00"/>
            </svg>`
          ),
          left: 90,
          top: 120
        },
        {
          input: Buffer.from(
            `<svg width="1020" height="380">
              <rect width="1020" height="380" fill="#00FF00"/>
            </svg>`
          ),
          left: 90,
          top: 540
        }
      ])
      .png()
      .toBuffer()
    
    const result = await detectSlots(testImage)
    
    expect(result.orientation).toBe('portrait')
    expect(result.slots).toHaveLength(2)
    expect(result.canvas).toEqual({ w: 1200, h: 1800 })
    expect(result.slots[0].n).toBe(1)
    expect(result.slots[1].n).toBe(2)
  })
  
  it('should reject invalid canvas size', async () => {
    const testImage = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 3,
        background: '#FFFFFF'
      }
    })
      .png()
      .toBuffer()
    
    await expect(detectSlots(testImage)).rejects.toThrow()
  })
  
  it('should filter out slots smaller than minimum', async () => {
    const testImage = await sharp({
      create: {
        width: 1200,
        height: 1800,
        channels: 3,
        background: '#FFFFFF'
      }
    })
      .composite([
        {
          input: Buffer.from(
            `<svg width="100" height="100">
              <rect width="100" height="100" fill="#00FF00"/>
            </svg>`
          ),
          left: 100,
          top: 100
        }
      ])
      .png()
      .toBuffer()
    
    const result = await detectSlots(testImage, 32, 200)
    expect(result.slots).toHaveLength(0)
  })
})

describe('createKeyedImage', () => {
  it('should make green pixels transparent', async () => {
    const testImage = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: '#00FF00'
      }
    })
      .png()
      .toBuffer()
    
    const keyed = await createKeyedImage(testImage)
    const { info, data } = await sharp(keyed)
      .raw()
      .toBuffer({ resolveWithObject: true })
    
    expect(info.channels).toBe(4)
    
    const alpha = data[3]
    expect(alpha).toBe(0)
  })
  
  it('should preserve non-green pixels', async () => {
    const testImage = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: '#FF0000'
      }
    })
      .png()
      .toBuffer()
    
    const keyed = await createKeyedImage(testImage)
    const { info, data } = await sharp(keyed)
      .raw()
      .toBuffer({ resolveWithObject: true })
    
    expect(info.channels).toBe(4)
    expect(data[0]).toBe(255)
    expect(data[3]).toBe(255)
  })

  it('keys anti-aliased slot edges softly without green fringe, keeps thin dark outline', async () => {
    // frame merah, slot hijau bundar (tepi anti-alias) dengan garis tepi hitam 1.5px
    const svg = `<svg width="200" height="200" xmlns="http://www.w3.org/2000/svg">
      <rect width="200" height="200" fill="#C8102E"/>
      <circle cx="70" cy="100" r="50" fill="#00FF00"/>
      <circle cx="150" cy="100" r="35" fill="#00FF00" stroke="#111111" stroke-width="1.5"/>
    </svg>`
    const keyed = await createKeyedImage(await sharp(Buffer.from(svg)).png().toBuffer())
    const { data } = await sharp(keyed).raw().toBuffer({ resolveWithObject: true })

    let partial = 0
    let darkOutline = 0
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]]
      if (a > 0) expect(g - Math.max(r, b)).toBeLessThanOrEqual(10) // tidak ada sisa hijau
      if (a > 0 && a < 255) partial++
      if (a > 128 && r < 60 && g < 60 && b < 60) darkOutline++
    }
    expect(partial).toBeGreaterThan(50) // tepi halus, bukan 0/255 saja
    expect(darkOutline).toBeGreaterThan(100) // garis tepi tipis tidak hilang
  })
})

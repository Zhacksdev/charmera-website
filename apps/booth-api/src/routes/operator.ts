import { Router } from 'express'
import { db } from '../db/index.js'
import { logger } from '../services/logger.js'
import crypto from 'crypto'
import { ZodError } from 'zod'
import { testPrint, queueReprint } from '../services/print-worker.js'
import { retryFailedOutbox } from '../services/sync-worker.js'
import { getPrinterSettings, savePrinterSettings, listPrinters, getPrinterHealth, printerSettingsSchema, renderPrintPreview, createTestPrintImage } from '../services/printer.js'

const router = Router()

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex')

// OPERATOR_PIN_HASH (sha256 hex) diutamakan; OPERATOR_PIN plaintext sebagai alternatif praktis
const OPERATOR_PIN_HASH = (process.env.OPERATOR_PIN_HASH || '').toLowerCase() ||
  (process.env.OPERATOR_PIN ? sha256(process.env.OPERATOR_PIN) : '')

if (!OPERATOR_PIN_HASH) {
  logger.warn('OPERATOR_PIN / OPERATOR_PIN_HASH belum diset — panel operator tidak bisa dibuka')
}

function verifyPin(pin: string): boolean {
  if (!OPERATOR_PIN_HASH) return false
  return crypto.timingSafeEqual(Buffer.from(sha256(pin)), Buffer.from(OPERATOR_PIN_HASH))
}

// 5 PIN salah dari satu IP = diblok 60 dtk (PIN 6 digit bisa ditebak lewat wifi booth tanpa ini)
const pinFails = new Map<string, { n: number; until: number }>()

router.use((req, res, next) => {
  const ip = req.ip || 'unknown'
  const fail = pinFails.get(ip) || { n: 0, until: 0 }
  if (fail.until > Date.now()) return res.status(429).json({ error: 'Terlalu banyak percobaan, coba lagi sebentar' })

  const pin = req.headers['x-operator-pin'] || req.body?.pin

  if (!pin || !verifyPin(String(pin))) {
    fail.n += 1
    if (fail.n >= 5) { fail.n = 0; fail.until = Date.now() + 60000 }
    pinFails.set(ip, fail)
    return res.status(401).json({ error: 'Invalid PIN' })
  }

  pinFails.delete(ip)
  next()
})

async function printerState() {
  const settings = getPrinterSettings()
  let printers: Awaited<ReturnType<typeof listPrinters>> = []
  let listError: string | null = null
  try {
    printers = await listPrinters(true)
  } catch (err: any) {
    listError = err?.message || 'Gagal membaca daftar printer'
  }
  return { settings, printers, list_error: listError, health: await getPrinterHealth(settings) }
}

router.get('/printer', async (req, res) => {
  try {
    res.json(await printerState())
  } catch (err) {
    logger.error({ err }, 'Failed to read printer state')
    res.status(500).json({ error: 'Gagal membaca status printer' })
  }
})

router.put('/printer', async (req, res) => {
  try {
    savePrinterSettings(req.body)
    res.json(await printerState())
  } catch (err) {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: 'Pengaturan printer tidak valid', details: err.errors })
    }
    logger.error({ err }, 'Failed to save printer settings')
    res.status(500).json({ error: 'Gagal menyimpan pengaturan printer' })
  }
})

router.post('/test-print', async (req, res) => {
  try {
    const result = await testPrint()
    
    if (result.ok) {
      res.json({ status: 'success', message: 'Test print terkirim ke printer' })
    } else {
      res.status(500).json({ error: result.error || 'Test print gagal' })
    }
  } catch (err) {
    logger.error({ err }, 'Test print error')
    res.status(500).json({ error: 'Test print failed' })
  }
})

// Preview halaman uji dengan pengaturan di form (belum disimpan): atur geser/skala tanpa buang kertas
router.post('/print-preview', async (req, res) => {
  try {
    const parsed = printerSettingsSchema.safeParse({ ...getPrinterSettings(), ...(req.body || {}) })
    if (!parsed.success) return res.status(400).json({ error: 'Pengaturan printer tidak valid' })
    const { png, layout } = await renderPrintPreview(await createTestPrintImage(), parsed.data)
    res.json({ image: `data:image/png;base64,${png.toString('base64')}`, layout })
  } catch (err) {
    logger.error({ err }, 'Print preview error')
    res.status(500).json({ error: 'Gagal membuat preview cetak' })
  }
})

router.post('/retry-sync', (req, res) => {
  try {
    const requeued = retryFailedOutbox()
    const pending = db.prepare(`
      SELECT COUNT(*) as count FROM outbox WHERE status = 'pending'
    `).get() as { count: number }
    
    res.json({ 
      message: 'Sync retry triggered',
      requeued,
      pending_items: pending.count
    })
  } catch (err) {
    logger.error({ err }, 'Retry sync failed')
    res.status(500).json({ error: 'Retry sync failed' })
  }
})

router.post('/reprint/:sessionId', (req, res) => {
  try {
    const { sessionId } = req.params
    // sesi yang belum pernah dicetak dibuatkan job baru (sama dengan Reprint dari dashboard)
    const result = queueReprint(sessionId)
    res.json({ status: 'queued', message: 'Reprint queued', ...result })
  } catch (err: any) {
    logger.error({ err }, 'Reprint failed')
    res.status(400).json({ error: err?.message || 'Reprint failed' })
  }
})

export { router as operatorRouter }

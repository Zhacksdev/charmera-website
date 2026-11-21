import { Router } from 'express'
import crypto from 'crypto'
import { getSupabase, isSupabaseConfigured } from '../lib/supabase.js'
import { presignGet, isS3Configured } from '../lib/s3.js'
import { logger } from '../middlewares/index.js'

const router = Router()

router.get('/download/:code', async (req, res) => {
  try {
    const ip = req.ip || 'unknown'

    const { code } = req.params

    if (!code || code.length !== 12) {
      return res.status(400).json({ error: 'Invalid code' })
    }

    if (!isSupabaseConfigured()) {
      return res.status(503).json({ error: 'Cloud not configured' })
    }

    const db = getSupabase()

    const { data: session, error } = await db
      .from('sessions')
      .select('id, status, sync_status')
      .eq('public_code', code)
      .single()

    if (error || !session) {
      return res.status(404).json({
        error: 'Not found',
        message: 'Sedang diproses, coba lagi sebentar'
      })
    }

    if (session.sync_status !== 'synced') {
      return res.status(202).json({
        status: 'processing',
        message: 'Sedang diproses, coba lagi sebentar',
        files: []
      })
    }

    const { data: outputs } = await db
      .from('outputs')
      .select('type, s3_key')
      .eq('session_id', session.id)
      .eq('status', 'done')

    await db.from('downloads').insert({
      session_id: session.id,
      output_type: 'access',
      ip_hash: crypto.createHash('sha256').update(ip).digest('hex')
    })

    logger.info({ code, ip }, 'Download page accessed')

    // url = tampil di halaman (preview), download_url = langsung terunduh dengan nama file rapi
    const files = await Promise.all((outputs || []).map(async (o: any) => {
      const ext = o.s3_key.split('.').pop() || 'bin'
      const name = `chamera-${code}-${o.type.replace(/_h26[45]$/, '')}.${ext}`
      return {
        type: o.type,
        s3_key: o.s3_key,
        url: isS3Configured() ? await presignGet(o.s3_key, 3600) : null,
        download_url: isS3Configured() ? await presignGet(o.s3_key, 3600, name) : null
      }
    }))

    res.json({
      status: 'ready',
      // false selama booth masih merender/mengunggah file lain (GIF, Live) — halaman download terus memuat ulang
      complete: session.status !== 'processing',
      public_code: code,
      files,
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    })
  } catch (err) {
    logger.error({ err }, 'Download endpoint error')
    res.status(500).json({ error: 'Server error' })
  }
})

export { router as publicRouter }

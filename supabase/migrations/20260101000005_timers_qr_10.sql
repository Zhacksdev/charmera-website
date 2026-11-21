-- Layar QR 10 detik lalu kiosk langsung kembali ke Home; layar closing (timers.closing) dihapus.
ALTER TABLE settings
  ALTER COLUMN timers SET DEFAULT '{"frame":30,"action":120,"preview":45,"qr":10,"reminder_sec":15,"max_retake":3,"countdown":5}'::jsonb;

-- booth yang masih memakai QR lebih dari 10 detik diturunkan ke 10; nilai yang sudah lebih kecil tidak diubah
UPDATE settings
SET timers = (timers - 'closing') || jsonb_build_object('qr', LEAST(COALESCE((timers->>'qr')::int, 10), 10)),
    config_version = config_version + 1,
    updated_at = NOW();

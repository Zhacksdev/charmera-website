-- Foto satuan per jepretan (photo_1..photo_N) untuk halaman download, di samping strip/GIF/Live
ALTER TABLE public.outputs DROP CONSTRAINT IF EXISTS outputs_type_check;
ALTER TABLE public.outputs ADD CONSTRAINT outputs_type_check
  CHECK (type IN ('strip', 'gif', 'live_h265', 'live_h264', 'zip') OR type ~ '^photo_[0-9]{1,2}$');

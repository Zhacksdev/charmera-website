-- raw_user_meta_data diisi sendiri oleh pendaftar (signUp options.data), jadi siapa pun bisa mengaku admin.
-- raw_app_meta_data hanya bisa ditulis service role / dashboard Supabase.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.raw_app_meta_data->>'role' = 'admin' THEN
    INSERT INTO public.admin_users (user_id, role)
    VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  WHEN (NEW.raw_app_meta_data->>'role' = 'admin')
  EXECUTE FUNCTION public.handle_new_user();

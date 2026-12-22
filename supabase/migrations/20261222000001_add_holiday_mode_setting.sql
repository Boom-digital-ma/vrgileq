-- Add toggleable Holiday / Christmas lantern ornament setting to site_settings
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS holiday_mode_enabled BOOLEAN NOT NULL DEFAULT false;

NOTIFY pgrst, 'reload schema';

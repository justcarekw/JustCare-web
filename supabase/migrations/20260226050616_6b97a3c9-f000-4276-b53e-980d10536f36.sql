
-- Create sequence for booking references, starting at 2801
CREATE SEQUENCE public.booking_ref_seq START WITH 2801;

-- Advance the sequence past existing bookings
DO $$
DECLARE
  existing_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO existing_count FROM public.bookings;
  FOR i IN 1..existing_count LOOP
    PERFORM nextval('public.booking_ref_seq');
  END LOOP;
END $$;

-- Update existing bookings with sequential references
WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at ASC) AS rn
  FROM public.bookings
)
UPDATE public.bookings b
SET reference_number = 'HC-#' || (2800 + n.rn)::text
FROM numbered n
WHERE b.id = n.id;

-- Create trigger function to auto-set reference on new bookings
CREATE OR REPLACE FUNCTION public.set_booking_reference()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  NEW.reference_number := 'HC-#' || nextval('public.booking_ref_seq')::text;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_set_booking_reference
  BEFORE INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_booking_reference();

-- Create site_settings table for configurable values like WhatsApp number
CREATE TABLE public.site_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view site_settings"
  ON public.site_settings FOR SELECT
  USING (true);

CREATE POLICY "Admins can manage site_settings"
  ON public.site_settings FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Seed default WhatsApp number
INSERT INTO public.site_settings (key, value) VALUES ('booking_whatsapp_number', '+96551502510');

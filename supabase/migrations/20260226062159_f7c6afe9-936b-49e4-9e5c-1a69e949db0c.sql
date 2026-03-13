
-- Add booking_source column to bookings (default 'online' for existing/website orders)
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS booking_source text NOT NULL DEFAULT 'online';

-- Create a table for custom booking sources that admin can manage
CREATE TABLE IF NOT EXISTS public.booking_sources (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL UNIQUE,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.booking_sources ENABLE ROW LEVEL SECURITY;

-- Only admins can manage sources
CREATE POLICY "Admins can manage booking_sources" ON public.booking_sources
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Admins can read sources
CREATE POLICY "Admins can view booking_sources" ON public.booking_sources
  FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));

-- Insert default sources
INSERT INTO public.booking_sources (name) VALUES ('offline') ON CONFLICT (name) DO NOTHING;

-- Update the create_public_booking function to include booking_source
CREATE OR REPLACE FUNCTION public.create_public_booking(
  p_customer_name text,
  p_whatsapp_number text,
  p_service_id uuid,
  p_cleaner_id uuid,
  p_booking_date date,
  p_booking_time time without time zone,
  p_price numeric,
  p_worker_count integer,
  p_notes text DEFAULT NULL,
  p_address text DEFAULT NULL,
  p_cleaner_ids uuid[] DEFAULT ARRAY[]::uuid[],
  p_booking_source text DEFAULT 'online'
)
RETURNS TABLE(booking_id uuid, reference_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_booking_id uuid;
  v_reference text;
BEGIN
  IF COALESCE(trim(p_customer_name), '') = '' THEN
    RAISE EXCEPTION 'customer_name is required';
  END IF;

  IF COALESCE(trim(p_whatsapp_number), '') = '' THEN
    RAISE EXCEPTION 'whatsapp_number is required';
  END IF;

  IF p_service_id IS NULL OR p_booking_date IS NULL OR p_booking_time IS NULL THEN
    RAISE EXCEPTION 'service, date, and time are required';
  END IF;

  INSERT INTO public.bookings (
    customer_name, whatsapp_number, service_id, cleaner_id,
    booking_date, booking_time, price, worker_count, notes, address, booking_source
  )
  VALUES (
    trim(p_customer_name), trim(p_whatsapp_number), p_service_id, p_cleaner_id,
    p_booking_date, p_booking_time, p_price,
    GREATEST(COALESCE(p_worker_count, 1), 1),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    NULLIF(trim(COALESCE(p_address, '')), ''),
    COALESCE(NULLIF(trim(p_booking_source), ''), 'online')
  )
  RETURNING id, bookings.reference_number INTO v_booking_id, v_reference;

  IF COALESCE(array_length(p_cleaner_ids, 1), 0) > 0 THEN
    INSERT INTO public.booking_workers (booking_id, cleaner_id)
    SELECT v_booking_id, cleaner_id
    FROM (SELECT DISTINCT unnest(p_cleaner_ids) AS cleaner_id) deduped
    WHERE cleaner_id IS NOT NULL;
  END IF;

  booking_id := v_booking_id;
  reference_number := v_reference;
  RETURN NEXT;
END;
$function$;

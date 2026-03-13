-- Create a secure public booking API that returns the generated reference without exposing bookings SELECT access
CREATE OR REPLACE FUNCTION public.create_public_booking(
  p_customer_name text,
  p_whatsapp_number text,
  p_service_id uuid,
  p_cleaner_id uuid,
  p_booking_date date,
  p_booking_time time,
  p_price numeric,
  p_worker_count integer,
  p_notes text DEFAULT NULL,
  p_address text DEFAULT NULL,
  p_cleaner_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS TABLE (booking_id uuid, reference_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
    customer_name,
    whatsapp_number,
    service_id,
    cleaner_id,
    booking_date,
    booking_time,
    price,
    worker_count,
    notes,
    address
  )
  VALUES (
    trim(p_customer_name),
    trim(p_whatsapp_number),
    p_service_id,
    p_cleaner_id,
    p_booking_date,
    p_booking_time,
    p_price,
    GREATEST(COALESCE(p_worker_count, 1), 1),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    NULLIF(trim(COALESCE(p_address, '')), '')
  )
  RETURNING id, bookings.reference_number INTO v_booking_id, v_reference;

  IF COALESCE(array_length(p_cleaner_ids, 1), 0) > 0 THEN
    INSERT INTO public.booking_workers (booking_id, cleaner_id)
    SELECT v_booking_id, cleaner_id
    FROM (
      SELECT DISTINCT unnest(p_cleaner_ids) AS cleaner_id
    ) deduped
    WHERE cleaner_id IS NOT NULL;
  END IF;

  booking_id := v_booking_id;
  reference_number := v_reference;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking(
  text,
  text,
  uuid,
  uuid,
  date,
  time,
  numeric,
  integer,
  text,
  text,
  uuid[]
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_public_booking(
  text,
  text,
  uuid,
  uuid,
  date,
  time,
  numeric,
  integer,
  text,
  text,
  uuid[]
) TO anon, authenticated;
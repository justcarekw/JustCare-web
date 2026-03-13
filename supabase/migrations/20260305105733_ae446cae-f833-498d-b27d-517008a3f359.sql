
CREATE OR REPLACE FUNCTION public.get_busy_slots(p_date date)
RETURNS TABLE(cleaner_id uuid, start_hour integer, end_hour integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- Workers from booking_workers table
  SELECT DISTINCT
    bw.cleaner_id,
    EXTRACT(HOUR FROM b.booking_time)::integer,
    (EXTRACT(HOUR FROM b.booking_time) + CEIL(COALESCE(s.duration_per_visit, s.duration_hours)))::integer
  FROM bookings b
  JOIN services s ON s.id = b.service_id
  JOIN booking_workers bw ON bw.booking_id = b.id
  WHERE b.booking_date = p_date
    AND b.status NOT IN ('completed', 'canceled')

  UNION

  -- Fallback: cleaner_id from bookings without booking_workers entries
  SELECT DISTINCT
    b.cleaner_id,
    EXTRACT(HOUR FROM b.booking_time)::integer,
    (EXTRACT(HOUR FROM b.booking_time) + CEIL(COALESCE(s.duration_per_visit, s.duration_hours)))::integer
  FROM bookings b
  JOIN services s ON s.id = b.service_id
  WHERE b.booking_date = p_date
    AND b.status NOT IN ('completed', 'canceled')
    AND b.cleaner_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM booking_workers bw2 WHERE bw2.booking_id = b.id)

  UNION

  -- Subscription visit dates (from booking_visits)
  SELECT DISTINCT
    bw.cleaner_id,
    EXTRACT(HOUR FROM bv.visit_time)::integer,
    (EXTRACT(HOUR FROM bv.visit_time) + CEIL(COALESCE(s.duration_per_visit, s.duration_hours)))::integer
  FROM booking_visits bv
  JOIN bookings b ON b.id = bv.booking_id
  JOIN services s ON s.id = b.service_id
  JOIN booking_workers bw ON bw.booking_id = b.id
  WHERE bv.visit_date = p_date
    AND bv.status NOT IN ('completed', 'canceled')
    AND b.status NOT IN ('completed', 'canceled')
    AND b.booking_date != p_date
$$;

GRANT EXECUTE ON FUNCTION public.get_busy_slots(date) TO anon, authenticated;

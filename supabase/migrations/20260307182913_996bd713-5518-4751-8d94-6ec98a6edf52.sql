
CREATE OR REPLACE FUNCTION public.get_direct_expanded_visits()
RETURNS TABLE(
  id uuid,
  booking_id uuid,
  customer_name text,
  whatsapp_number text,
  service_name text,
  service_type text,
  cleaner_name text,
  cleaner_id uuid,
  booking_date date,
  booking_time time,
  visit_date date,
  visit_time time,
  visit_status text,
  price numeric,
  address text,
  notes text,
  reference_number text,
  booking_source text,
  is_seen boolean,
  created_at timestamptz,
  worker_count integer,
  is_visit boolean
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  -- Daily/single-visit bookings: each = 1 visit
  SELECT 
    b.id,
    b.id as booking_id,
    b.customer_name,
    b.whatsapp_number,
    s.name as service_name,
    s.service_type,
    c.name as cleaner_name,
    b.cleaner_id,
    b.booking_date,
    b.booking_time,
    b.booking_date as visit_date,
    b.booking_time as visit_time,
    b.status as visit_status,
    b.price,
    b.address,
    b.notes,
    b.reference_number,
    b.booking_source,
    b.is_seen,
    b.created_at,
    b.worker_count,
    false as is_visit
  FROM bookings b
  JOIN services s ON s.id = b.service_id
  LEFT JOIN cleaners c ON c.id = b.cleaner_id
  WHERE b.booking_source = 'Direct'
    AND (s.service_type = 'daily' OR s.visits_count <= 1)

  UNION ALL

  -- Subscription bookings: each booking_visit = 1 row
  SELECT 
    bv.id,
    b.id as booking_id,
    b.customer_name,
    b.whatsapp_number,
    s.name as service_name,
    s.service_type,
    c.name as cleaner_name,
    b.cleaner_id,
    b.booking_date,
    b.booking_time,
    bv.visit_date,
    bv.visit_time,
    bv.status as visit_status,
    b.price,
    b.address,
    b.notes,
    b.reference_number,
    b.booking_source,
    b.is_seen,
    b.created_at,
    b.worker_count,
    true as is_visit
  FROM booking_visits bv
  JOIN bookings b ON b.id = bv.booking_id
  JOIN services s ON s.id = b.service_id
  LEFT JOIN cleaners c ON c.id = b.cleaner_id
  WHERE b.booking_source = 'Direct'
    AND s.service_type != 'daily'
    AND s.visits_count > 1

  ORDER BY created_at DESC;
$$;

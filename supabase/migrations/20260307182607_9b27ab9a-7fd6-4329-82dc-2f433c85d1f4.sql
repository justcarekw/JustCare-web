
CREATE OR REPLACE FUNCTION public.get_direct_visits_count()
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT (
    (SELECT COUNT(*)::integer 
     FROM bookings b 
     JOIN services s ON s.id = b.service_id 
     WHERE b.booking_source = 'Direct' 
       AND (s.service_type = 'daily' OR s.visits_count <= 1))
    +
    (SELECT COUNT(*)::integer 
     FROM booking_visits bv 
     JOIN bookings b ON b.id = bv.booking_id 
     WHERE b.booking_source = 'Direct'
       AND EXISTS (SELECT 1 FROM services s WHERE s.id = b.service_id AND s.service_type != 'daily' AND s.visits_count > 1))
  )::integer
$$;

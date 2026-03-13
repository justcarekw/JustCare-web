
CREATE OR REPLACE FUNCTION public.get_order_count()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE((SELECT last_value FROM public.booking_ref_seq), 2800)::integer;
$$;


-- Replace the set_booking_reference function with MAX+1 logic instead of sequence
CREATE OR REPLACE FUNCTION public.set_booking_reference()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  next_num integer;
BEGIN
  SELECT COALESCE(MAX(
    CAST(REPLACE(REPLACE(reference_number, 'HC-#', ''), 'HC-', '') AS integer)
  ), 0) + 1
  INTO next_num
  FROM public.bookings;
  
  NEW.reference_number := 'HC-#' || next_num::text;
  RETURN NEW;
END;
$function$;

-- Reset the old sequence to 1 (keep it around but it won't be used anymore)
ALTER SEQUENCE public.booking_ref_seq RESTART WITH 1;

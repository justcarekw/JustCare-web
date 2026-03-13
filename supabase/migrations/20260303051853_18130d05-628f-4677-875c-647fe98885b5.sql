
CREATE OR REPLACE FUNCTION public.set_booking_reference()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  next_num integer;
BEGIN
  -- Skip if reference_number is already provided (e.g. from bulk upload)
  IF NEW.reference_number IS NOT NULL AND NEW.reference_number <> '' THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(MAX(
    CAST(REPLACE(REPLACE(reference_number, 'HC-#', ''), 'HC-', '') AS integer)
  ), 0) + 1
  INTO next_num
  FROM public.bookings;
  
  NEW.reference_number := 'HC-#' || next_num::text;
  RETURN NEW;
END;
$function$;

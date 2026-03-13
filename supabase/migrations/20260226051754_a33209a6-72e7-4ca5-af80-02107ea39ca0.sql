
-- Fix bookings INSERT policy: change from RESTRICTIVE to PERMISSIVE
DROP POLICY "Anyone can create bookings" ON public.bookings;
CREATE POLICY "Anyone can create bookings"
  ON public.bookings FOR INSERT
  WITH CHECK (true);

-- Fix booking_workers INSERT policy too
DROP POLICY "Anyone can create booking_workers" ON public.booking_workers;
CREATE POLICY "Anyone can create booking_workers"
  ON public.booking_workers FOR INSERT
  WITH CHECK (true);

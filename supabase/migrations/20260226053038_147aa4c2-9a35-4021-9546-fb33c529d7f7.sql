-- Remove overly permissive INSERT policies since booking is now handled by SECURITY DEFINER function
DROP POLICY IF EXISTS "Anyone can create bookings" ON public.bookings;
DROP POLICY IF EXISTS "Anyone can create booking_workers" ON public.booking_workers;
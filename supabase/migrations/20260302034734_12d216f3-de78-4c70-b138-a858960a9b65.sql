-- Allow authenticated sub-users to SELECT booking_sources (needed for bookings view)
CREATE POLICY "Authenticated users can view booking_sources"
ON public.booking_sources
FOR SELECT
TO authenticated
USING (true);

-- Allow authenticated sub-users to SELECT booking_workers (needed for bookings view)
CREATE POLICY "Authenticated users can view booking_workers"
ON public.booking_workers
FOR SELECT
TO authenticated
USING (true);

-- Allow authenticated sub-users to SELECT services (all authenticated users)
CREATE POLICY "Authenticated users can view all services"
ON public.services
FOR SELECT
TO authenticated
USING (true);

-- Allow authenticated sub-users to SELECT all cleaners (including inactive, for admin views)
CREATE POLICY "Authenticated users can view all cleaners"
ON public.cleaners
FOR SELECT
TO authenticated
USING (true);

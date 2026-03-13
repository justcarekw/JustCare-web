-- Allow anonymous users to read a single booking by ID for the review page
CREATE POLICY "Anyone can view booking by id for review"
  ON public.bookings
  FOR SELECT
  USING (true);

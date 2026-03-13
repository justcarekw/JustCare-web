
-- Add subscription fields to services table
ALTER TABLE public.services 
  ADD COLUMN IF NOT EXISTS service_type text NOT NULL DEFAULT 'daily',
  ADD COLUMN IF NOT EXISTS visits_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS duration_per_visit numeric,
  ADD COLUMN IF NOT EXISTS default_worker_count integer NOT NULL DEFAULT 1;

-- Create booking_visits table for subscription visit tracking
CREATE TABLE public.booking_visits (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  visit_date date NOT NULL,
  visit_time time without time zone NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.booking_visits ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Admins can manage booking_visits" ON public.booking_visits
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Anyone can view booking_visits" ON public.booking_visits
  FOR SELECT USING (true);

CREATE POLICY "Anyone can insert booking_visits" ON public.booking_visits
  FOR INSERT WITH CHECK (true);

-- Update trigger for updated_at
CREATE TRIGGER update_booking_visits_updated_at
  BEFORE UPDATE ON public.booking_visits
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Index for fast lookup
CREATE INDEX idx_booking_visits_booking_id ON public.booking_visits(booking_id);

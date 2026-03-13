
-- Teams table
CREATE TABLE public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage teams" ON public.teams FOR ALL USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Anyone can view teams" ON public.teams FOR SELECT USING (true);

-- Add team_id to cleaners
ALTER TABLE public.cleaners ADD COLUMN team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL;

-- Service worker pricing (per service, per worker count)
CREATE TABLE public.service_worker_pricing (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  worker_count integer NOT NULL CHECK (worker_count BETWEEN 2 AND 4),
  price_per_worker numeric NOT NULL,
  is_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(service_id, worker_count)
);
ALTER TABLE public.service_worker_pricing ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage pricing" ON public.service_worker_pricing FOR ALL USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Anyone can view pricing" ON public.service_worker_pricing FOR SELECT USING (true);

-- Add worker_count to bookings
ALTER TABLE public.bookings ADD COLUMN worker_count integer NOT NULL DEFAULT 1;

-- Booking workers junction (for multi-worker bookings)
CREATE TABLE public.booking_workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  cleaner_id uuid NOT NULL REFERENCES public.cleaners(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.booking_workers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage booking_workers" ON public.booking_workers FOR ALL USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Anyone can create booking_workers" ON public.booking_workers FOR INSERT WITH CHECK (true);

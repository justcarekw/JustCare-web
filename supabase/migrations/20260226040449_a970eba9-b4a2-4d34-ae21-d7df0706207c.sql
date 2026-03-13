
CREATE TABLE public.business_hours (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  day_of_week integer NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_time time without time zone NOT NULL DEFAULT '07:00',
  end_time time without time zone NOT NULL DEFAULT '22:00',
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(day_of_week)
);

-- Enable RLS
ALTER TABLE public.business_hours ENABLE ROW LEVEL SECURITY;

-- Admins can manage
CREATE POLICY "Admins can manage business_hours" ON public.business_hours FOR ALL USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Anyone can view
CREATE POLICY "Anyone can view business_hours" ON public.business_hours FOR SELECT USING (true);

-- Seed default hours (0=Sunday, 1=Monday...6=Saturday)
-- Sun-Thu & Sat: 7am-11:30pm, Fri: 7am-11pm
INSERT INTO public.business_hours (day_of_week, start_time, end_time, is_enabled) VALUES
  (0, '07:00', '23:30', true),
  (1, '07:00', '23:30', true),
  (2, '07:00', '23:30', true),
  (3, '07:00', '23:30', true),
  (4, '07:00', '23:30', true),
  (5, '07:00', '23:00', true),
  (6, '07:00', '23:30', true);

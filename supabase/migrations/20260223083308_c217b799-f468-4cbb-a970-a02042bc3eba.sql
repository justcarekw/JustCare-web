
-- Create storage bucket for cleaner photos
INSERT INTO storage.buckets (id, name, public) VALUES ('cleaner-photos', 'cleaner-photos', true);

-- Storage policies for cleaner photos
CREATE POLICY "Anyone can view cleaner photos"
ON storage.objects FOR SELECT
USING (bucket_id = 'cleaner-photos');

CREATE POLICY "Admins can upload cleaner photos"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'cleaner-photos' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update cleaner photos"
ON storage.objects FOR UPDATE
USING (bucket_id = 'cleaner-photos' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete cleaner photos"
ON storage.objects FOR DELETE
USING (bucket_id = 'cleaner-photos' AND public.has_role(auth.uid(), 'admin'));

-- Create reviews table
CREATE TABLE public.reviews (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  cleaner_id UUID REFERENCES public.cleaners(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  reference_number TEXT NOT NULL,
  cleaner_name TEXT NOT NULL,
  service_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Anyone can view reviews
CREATE POLICY "Anyone can view reviews"
ON public.reviews FOR SELECT
USING (true);

-- Anyone can insert reviews (public review submission)
CREATE POLICY "Anyone can submit reviews"
ON public.reviews FOR INSERT
WITH CHECK (true);

-- Admins can manage reviews
CREATE POLICY "Admins can manage reviews"
ON public.reviews FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

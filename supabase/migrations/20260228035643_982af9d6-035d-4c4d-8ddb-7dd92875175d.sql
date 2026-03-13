ALTER TABLE public.services ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0;

-- Set initial order based on created_at
WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at) AS rn
  FROM public.services
)
UPDATE public.services s SET display_order = o.rn FROM ordered o WHERE s.id = o.id;
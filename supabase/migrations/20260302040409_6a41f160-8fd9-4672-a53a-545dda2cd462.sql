
-- Allow sub-users with change_status permission to update bookings (status field)
CREATE POLICY "Users with change_status can update bookings"
ON public.bookings
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.user_permissions
    WHERE user_id = auth.uid()
    AND permission = 'change_status'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.user_permissions
    WHERE user_id = auth.uid()
    AND permission = 'change_status'
  )
);

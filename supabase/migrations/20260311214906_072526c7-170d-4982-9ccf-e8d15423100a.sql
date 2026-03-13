
CREATE POLICY "Users with edit_bookings can insert booking_workers"
ON public.booking_workers
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM user_permissions
    WHERE user_permissions.user_id = auth.uid()
      AND user_permissions.permission = 'edit_bookings'
  )
);

CREATE POLICY "Users with edit_bookings can delete booking_workers"
ON public.booking_workers
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM user_permissions
    WHERE user_permissions.user_id = auth.uid()
      AND user_permissions.permission = 'edit_bookings'
  )
);

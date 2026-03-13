CREATE POLICY "Users with view_bookings can mark as seen"
ON public.bookings
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM user_permissions
    WHERE user_permissions.user_id = auth.uid()
    AND user_permissions.permission = 'view_bookings'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM user_permissions
    WHERE user_permissions.user_id = auth.uid()
    AND user_permissions.permission = 'view_bookings'
  )
);
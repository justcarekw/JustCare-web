
-- Allow authenticated users to read their own permissions
CREATE POLICY "Users can read own permissions"
ON public.user_permissions
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- Allow authenticated users to read their own managed_users record
CREATE POLICY "Users can read own managed_users record"
ON public.managed_users
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

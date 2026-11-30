-- This function is intended to run only as the auth.users insert trigger.
-- Remove exposed RPC execution for client roles while retaining service role permission.
revoke execute on function public.handle_new_simp_atik_user() from public, anon, authenticated;
grant execute on function public.handle_new_simp_atik_user() to service_role;

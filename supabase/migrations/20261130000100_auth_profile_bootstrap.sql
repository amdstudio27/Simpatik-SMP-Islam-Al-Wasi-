-- HISTORICAL / NEUTRALIZED MIGRATION.
-- Do not replay this file: the former public.handle_new_simp_atik_user()
-- trigger used a role value that is incompatible with the current role
-- constraints and was intentionally removed from the live Supabase project.
-- Current auth/profile provisioning is maintained by the live private trigger
-- and later project migrations. This no-op preserves the original filename
-- for migration-history traceability without recreating the unsafe trigger.
select 1;

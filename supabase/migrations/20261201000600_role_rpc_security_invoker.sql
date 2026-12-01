-- Keep staff role RPC under the caller's privileges; admin policies on both
-- tables remain the authorization boundary and are evaluated for every update.
alter function public.admin_ubah_peran_staf(uuid, text) security invoker;
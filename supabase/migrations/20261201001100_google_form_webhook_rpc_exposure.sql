-- PostgREST RPC is called by the webhook with service_role; wrapper exposes no client execute privilege.
create or replace function public.consume_google_form_result(
  p_token_hash text,p_form_id text,p_response_id text,p_score numeric,p_total numeric,p_submitted_at timestamptz
)
returns jsonb language sql security definer set search_path=''
as $$
  select private.consume_google_form_result(p_token_hash,p_form_id,p_response_id,p_score,p_total,p_submitted_at);
$$;
revoke execute on function public.consume_google_form_result(text,text,text,numeric,numeric,timestamptz) from public,anon,authenticated;
grant execute on function public.consume_google_form_result(text,text,text,numeric,numeric,timestamptz) to service_role;

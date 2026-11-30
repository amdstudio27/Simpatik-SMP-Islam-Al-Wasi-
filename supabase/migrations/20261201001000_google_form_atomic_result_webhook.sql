-- Atomically consume a Google Forms participant token and persist one result.
create or replace function private.consume_google_form_result(
  p_token_hash text,
  p_form_id text,
  p_response_id text,
  p_score numeric,
  p_total numeric,
  p_submitted_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_token public.google_form_participant_tokens%rowtype;
  v_control public.google_form_exam_participants%rowtype;
  v_student public.siswa%rowtype;
  v_exam public.google_form_exams%rowtype;
  v_existing public.google_form_results%rowtype;
  v_result_id text;
begin
  if p_score is null or p_total is null or p_total <= 0 or p_score < 0 or p_score > p_total or p_response_id is null or p_response_id = '' then
    raise exception 'Invalid result payload';
  end if;
  select * into v_token from public.google_form_participant_tokens
    where token_hash=p_token_hash and form_id=p_form_id for update;
  if not found then raise exception 'Invalid participant token'; end if;
  if v_token.used_at is not null then
    if v_token.response_id=p_response_id then
      return jsonb_build_object('success',true,'alreadyProcessed',true);
    end if;
    raise exception 'Participant token already consumed';
  end if;
  if v_token.expires_at <= pg_catalog.now() then raise exception 'Participant token expired'; end if;
  select * into v_exam from public.google_form_exams where id=v_token.exam_id and form_id=p_form_id;
  if not found then raise exception 'Exam not found'; end if;
  select * into v_student from public.siswa where id=v_token.student_id and status='disetujui';
  if not found then raise exception 'Student is not approved'; end if;
  select * into v_control from public.google_form_exam_participants
    where exam_id=v_token.exam_id and student_id=v_token.student_id for update;
  if not found or v_control.blocked or v_control.reset_version<>v_token.reset_version or v_control.owner_uid::text<>v_token.owner_uid then
    raise exception 'Participant access changed';
  end if;
  select * into v_existing from public.google_form_results where exam_id=v_token.exam_id and student_id=v_token.student_id;
  if found then
    if v_existing.response_id=p_response_id then
      update public.google_form_participant_tokens set used_at=pg_catalog.now(),response_id=p_response_id where token_hash=p_token_hash;
      return jsonb_build_object('success',true,'alreadyProcessed',true);
    end if;
    raise exception 'Student already has a result for this exam';
  end if;
  v_result_id=pg_catalog.gen_random_uuid()::text;
  insert into public.google_form_results(
    id,exam_id,form_id,response_id,student_id,student_name,nisn,class_name,subject,exam_title,score,total,submitted_at,metadata
  ) values(
    v_result_id,v_token.exam_id,v_token.form_id,p_response_id,v_token.student_id,v_token.student_name,v_token.nisn,v_token.student_class,
    v_exam.subject,v_exam.title,p_score,p_total,coalesce(p_submitted_at,pg_catalog.now()),jsonb_build_object('source','apps_script','token_hash',p_token_hash)
  );
  update public.google_form_participant_tokens set used_at=pg_catalog.now(),response_id=p_response_id where token_hash=p_token_hash;
  update public.google_form_exam_participants set completed_at=coalesce(p_submitted_at,pg_catalog.now()),updated_at=pg_catalog.now()
    where exam_id=v_token.exam_id and student_id=v_token.student_id;
  return jsonb_build_object('success',true,'resultId',v_result_id);
end;
$$;

revoke execute on function private.consume_google_form_result(text,text,text,numeric,numeric,timestamptz) from public, anon, authenticated;
grant execute on function private.consume_google_form_result(text,text,text,numeric,numeric,timestamptz) to service_role;

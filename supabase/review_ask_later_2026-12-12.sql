-- 2026-12-12 (boss): «나중에» on the dashboard review ask card is kept on the account, not only in one browser.
-- Before: the snooze lived only in localStorage, so the card came back on the customer's other browsers/devices.
alter table public.profiles add column if not exists review_ask_later_at timestamptz;

create or replace function public.snooze_review_ask()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_uid uuid := auth.uid(); v_at timestamptz := now(); v_n int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'login'); end if;
  update profiles set review_ask_later_at = v_at where id = v_uid;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', v_n > 0, 'at', v_at);
end $function$;

revoke all on function public.snooze_review_ask() from public, anon;
grant execute on function public.snooze_review_ask() to authenticated;

-- my_review_info: same as before, plus ask_later_at
create or replace function public.my_review_info(p_exam text default 'ea'::text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_uid uuid := auth.uid(); v_answered int; v_black boolean; v_has boolean; v_later timestamptz;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'login'); end if;
  v_answered := public.answered_count(v_uid, 'ea');
  select mail_blacklisted_at is not null, review_ask_later_at into v_black, v_later from profiles where id = v_uid;
  select exists (select 1 from customer_reviews where user_id = v_uid and exam = 'ea') into v_has;
  return jsonb_build_object(
    'ok', true, 'answered', v_answered, 'blackout', coalesce(v_black, false), 'has_review', v_has, 'next_pass_locked', (exists (select 1 from pro_passes g where g.used_by = v_uid and g.mode = 'gift') and not public.pass_ever_paid(v_uid)),
    'can_review', (not coalesce(v_black, false)) and (v_answered >= 100 or public.review_bypass()) and not v_has,
    'ask_later_at', v_later,
    'passes', coalesce((select jsonb_agg(jsonb_build_object(
                 'code', code, 'status', status, 'locked', public.pass_locked(code), 'expires_at', expires_at, 'used_at', used_at,
                 'mode', mode, 'applied_until', applied_until) order by issued_at desc)
               from pro_passes where issued_to = v_uid), '[]'::jsonb));
end $function$;

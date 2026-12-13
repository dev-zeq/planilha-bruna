
create function training_private.is_coach_admin(g uuid) returns boolean
language sql stable security definer set search_path=''
as $$ select (select auth.uid()) is not null and exists
 (select 1 from training_private.coach_admins a where a.group_id=g and a.user_id=(select auth.uid())) $$;
revoke all on function training_private.is_coach_admin(uuid) from public,anon;
grant execute on function training_private.is_coach_admin(uuid) to authenticated;

drop policy members_read on public.training_members;
create policy members_read on public.training_members for select to authenticated
using (training_private.is_member(group_id) and
 (user_id=(select auth.uid()) or training_private.is_coach_admin(group_id)));

drop policy sessions_read on public.training_sessions;
drop policy sessions_insert on public.training_sessions;
drop policy sessions_update on public.training_sessions;
drop policy sessions_delete on public.training_sessions;
create policy sessions_read on public.training_sessions for select to authenticated
using (training_private.is_member(group_id) and
 (training_private.is_coach_admin(group_id) or (select auth.uid())=any(target_user_ids)));
create policy sessions_insert on public.training_sessions for insert to authenticated
with check (training_private.is_member(group_id) and created_by=(select auth.uid()) and
 (training_private.is_coach_admin(group_id) or target_user_ids=array[(select auth.uid())]));
create policy sessions_update on public.training_sessions for update to authenticated
using (training_private.is_member(group_id) and
 (training_private.is_coach_admin(group_id) or target_user_ids=array[(select auth.uid())]))
with check (training_private.is_member(group_id) and
 (training_private.is_coach_admin(group_id) or target_user_ids=array[(select auth.uid())]));
create policy sessions_delete on public.training_sessions for delete to authenticated
using (training_private.is_member(group_id) and
 (training_private.is_coach_admin(group_id) or target_user_ids=array[(select auth.uid())]));

drop policy results_read on public.training_results;
create policy results_read on public.training_results for select to authenticated
using (exists (
 select 1 from public.training_sessions s
 where s.id=training_results.session_id and training_private.is_member(s.group_id)
 and (training_results.user_id=(select auth.uid()) or
   (training_private.is_coach_admin(s.group_id) and
    (training_results.source='manual' or exists (
      select 1 from public.training_members m
      where m.group_id=s.group_id and m.user_id=training_results.user_id
       and m.strava_shared_at is not null
    )))
  )
));

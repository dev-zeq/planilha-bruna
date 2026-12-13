-- Uma meta e uma próxima prova por aluno, acessíveis apenas ao próprio aluno e administradores.
create table public.training_athlete_goals (
 group_id uuid not null,
 user_id uuid not null,
 goal text not null default '' check (char_length(goal) <= 300),
 race_name text not null default '' check (char_length(race_name) <= 160),
 race_date date,
 version integer not null default 1 check (version > 0),
 updated_at timestamptz not null default now(),
 primary key (group_id, user_id),
 foreign key (group_id, user_id) references public.training_members(group_id,user_id) on delete cascade,
 check (race_date is null or length(btrim(race_name)) > 0)
);
alter table public.training_athlete_goals enable row level security;
revoke all on public.training_athlete_goals from public, anon, authenticated;
grant select,insert,update on public.training_athlete_goals to authenticated;
create policy athlete_goals_select on public.training_athlete_goals for select to authenticated
 using (training_private.is_member(group_id) and (user_id=(select auth.uid()) or training_private.is_coach_admin(group_id)));
create policy athlete_goals_insert on public.training_athlete_goals for insert to authenticated
 with check (training_private.is_member(group_id) and (user_id=(select auth.uid()) or training_private.is_coach_admin(group_id)));
create policy athlete_goals_update on public.training_athlete_goals for update to authenticated
 using (training_private.is_member(group_id) and (user_id=(select auth.uid()) or training_private.is_coach_admin(group_id)))
 with check (training_private.is_member(group_id) and (user_id=(select auth.uid()) or training_private.is_coach_admin(group_id)));

-- Invoker: as mesmas políticas de acesso continuam valendo, inclusive dentro da função.
create function public.save_training_athlete_goal(
 p_group uuid, p_user uuid, p_goal text, p_race_name text, p_race_date date, p_version integer
) returns integer language plpgsql security invoker set search_path = '' as $$
declare new_version integer;
begin
 if p_version is null or p_version < 0 then raise exception 'Versão inválida'; end if;
 if p_version = 0 then
  insert into public.training_athlete_goals(group_id,user_id,goal,race_name,race_date)
  values(p_group,p_user,btrim(coalesce(p_goal,'')),btrim(coalesce(p_race_name,'')),p_race_date)
  on conflict (group_id,user_id) do nothing returning version into new_version;
 else
  update public.training_athlete_goals
   set goal=btrim(coalesce(p_goal,'')),race_name=btrim(coalesce(p_race_name,'')),race_date=p_race_date,
       version=version+1,updated_at=now()
   where group_id=p_group and user_id=p_user and version=p_version
   returning version into new_version;
 end if;
 if new_version is null then raise exception 'CONFLICT: objetivo alterado ou sem acesso'; end if;
 return new_version;
end $$;
revoke all on function public.save_training_athlete_goal(uuid,uuid,text,text,date,integer) from public, anon;
grant execute on function public.save_training_athlete_goal(uuid,uuid,text,text,date,integer) to authenticated;

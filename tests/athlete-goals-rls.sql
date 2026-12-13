\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema training_private;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.training_members(group_id uuid not null,user_id uuid not null,primary key(group_id,user_id));
create table training_private.coach_admins(group_id uuid not null,user_id uuid not null,primary key(group_id,user_id));
create function training_private.is_member(g uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.training_members where group_id=g and user_id=auth.uid()) $$;
create function training_private.is_coach_admin(g uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from training_private.coach_admins where group_id=g and user_id=auth.uid()) $$;
grant usage on schema public,auth,training_private to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
grant execute on all functions in schema training_private to authenticated;
insert into public.training_members values
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011'),
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000012'),
 ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000013'),
 ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000014');
insert into training_private.coach_admins values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000013');
\ir ../supabase/athlete_goals.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000011',false);
select public.save_training_athlete_goal('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011','Correr 10 km','Prova A','2027-03-01',0);
do $$ begin
 if (select count(*) from public.training_athlete_goals) <> 1 then raise exception 'student cannot see own goal'; end if;
 begin
  perform public.save_training_athlete_goal('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000012','forged','',null,0);
  raise exception 'student inserted another goal';
 exception when insufficient_privilege then null; end;
 begin
  perform public.save_training_athlete_goal('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011','stale','',null,0);
  raise exception 'stale insert accepted';
 exception when raise_exception then if sqlerrm not like 'CONFLICT:%' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000012',false);
do $$ begin
 if (select count(*) from public.training_athlete_goals) <> 0 then raise exception 'student can see other student goal'; end if;
 begin
  perform public.save_training_athlete_goal('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011','forged','',null,1);
  raise exception 'student updated another goal';
 exception when raise_exception then if sqlerrm not like 'CONFLICT:%' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000013',false);
do $$ begin
 if (select count(*) from public.training_athlete_goals) <> 1 then raise exception 'admin cannot read goal'; end if;
 if public.save_training_athlete_goal('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011','Meia maratona','Prova A','2027-03-01',1) <> 2 then raise exception 'admin edit failed'; end if;
 begin
  perform public.save_training_athlete_goal('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000014','forged','',null,0);
  raise exception 'admin crossed groups';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
do $$ begin
 begin perform * from public.training_athlete_goals; raise exception 'anonymous read goal';
 exception when insufficient_privilege then null; end;
 begin perform public.save_training_athlete_goal('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000011','forged','',null,0);raise exception 'anonymous saved goal';
 exception when insufficient_privilege then null; end;
end $$;
reset role;

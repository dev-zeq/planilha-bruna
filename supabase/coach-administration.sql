
create table training_private.coach_admins (
  group_id uuid not null references public.training_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (group_id, user_id),
  foreign key (group_id, user_id) references public.training_members(group_id, user_id) on delete cascade
);
alter table training_private.coach_admins enable row level security;
revoke all on training_private.coach_admins from public, anon, authenticated;

do $$
declare g uuid; n int;
begin
 select group_id into g from training_private.authorizations
 where display_name in ('Ezequiel','Bruna','Renato Cirino') and claimed_by is not null
 group by group_id having count(*)=3;
 if g is null then raise exception 'Administradores não identificados em um único grupo'; end if;
 insert into training_private.coach_admins(group_id,user_id)
 select a.group_id,a.claimed_by from training_private.authorizations a
 join public.training_members m on m.group_id=a.group_id and m.user_id=a.claimed_by
 where a.group_id=g and a.display_name in ('Ezequiel','Bruna','Renato Cirino');
 get diagnostics n = row_count;
 if n <> 3 then raise exception 'É necessário identificar os três administradores'; end if;
end $$;

create function training_private.admin_group() returns uuid
language sql stable security definer set search_path = ''
as $$
 select a.group_id from training_private.coach_admins a
 where a.user_id = (select auth.uid())
 order by a.group_id limit 1
$$;
revoke all on function training_private.admin_group() from public, anon;
grant usage on schema training_private to authenticated;
grant execute on function training_private.admin_group() to authenticated;

create function public.training_is_admin() returns boolean
language sql stable security invoker set search_path = ''
as $$ select training_private.admin_group() is not null $$;
revoke all on function public.training_is_admin() from public, anon;
grant execute on function public.training_is_admin() to authenticated;

create function public.training_admin_students()
returns table(display_name text, user_id uuid, status text)
language plpgsql stable security definer set search_path = ''
as $$
declare g uuid := training_private.admin_group();
begin
 if g is null then raise exception 'Acesso negado'; end if;
 return query select a.display_name, a.claimed_by,
 case when a.claimed_by is null then 'pendente' else 'ativo' end
 from training_private.authorizations a where a.group_id=g order by a.display_name;
end $$;
revoke all on function public.training_admin_students() from public, anon;
grant execute on function public.training_admin_students() to authenticated;

create function public.training_admin_authorize_student(p_name text, p_email text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare g uuid := training_private.admin_group();
declare e text := lower(trim(p_email));
declare n text := trim(p_name);
begin
 if g is null then raise exception 'Acesso negado'; end if;
 if n is null or length(n) not between 2 and 80 then raise exception 'Nome inválido'; end if;
 if e is null or length(e)>254 or e !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'E-mail inválido'; end if;
 insert into training_private.authorizations(email,display_name,group_id)
 values(e,n,g) on conflict(email) do nothing;
 if not found then raise exception 'Este e-mail já possui autorização'; end if;
 return true;
end $$;
revoke all on function public.training_admin_authorize_student(text,text) from public, anon;
grant execute on function public.training_admin_authorize_student(text,text) to authenticated;

-- O cadastro de alunos fica bloqueado até a separação individual estar implantada e testada.
revoke execute on function public.training_admin_authorize_student(text,text) from authenticated;

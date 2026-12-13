begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('10000000-0000-4000-8000-000000000091','test-coach@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000092','test-student-a@example.invalid',now()),
 ('10000000-0000-4000-8000-000000000093','test-student-b@example.invalid',now());
insert into public.training_groups(id,name,owner_id) values
 ('20000000-0000-4000-8000-000000000091','Grupo de teste','10000000-0000-4000-8000-000000000091');
insert into public.training_members(group_id,user_id,display_name) values
 ('20000000-0000-4000-8000-000000000091','10000000-0000-4000-8000-000000000091','Treinador teste'),
 ('20000000-0000-4000-8000-000000000091','10000000-0000-4000-8000-000000000092','Aluno A'),
 ('20000000-0000-4000-8000-000000000091','10000000-0000-4000-8000-000000000093','Aluno B');
insert into training_private.coach_admins values
 ('20000000-0000-4000-8000-000000000091','10000000-0000-4000-8000-000000000091');
insert into public.training_sessions(id,group_id,training_date,title,created_by,target_user_ids) values
 ('40000000-0000-4000-8000-000000000092','20000000-0000-4000-8000-000000000091',current_date,'A','10000000-0000-4000-8000-000000000091',array['10000000-0000-4000-8000-000000000092'::uuid]),
 ('40000000-0000-4000-8000-000000000093','20000000-0000-4000-8000-000000000091',current_date,'B','10000000-0000-4000-8000-000000000091',array['10000000-0000-4000-8000-000000000093'::uuid]);
insert into public.training_results(session_id,user_id,status) values
 ('40000000-0000-4000-8000-000000000092','10000000-0000-4000-8000-000000000092','done'),
 ('40000000-0000-4000-8000-000000000093','10000000-0000-4000-8000-000000000093','done');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000092',true);
do $$ declare n int; begin
 if (select count(*) from public.training_members)<>1 then raise exception 'Aluno vê outros membros'; end if;
 if (select count(*) from public.training_sessions)<>1 then raise exception 'Aluno vê outros treinos'; end if;
 if (select count(*) from public.training_results)<>1 then raise exception 'Aluno vê outros resultados'; end if;
 update public.training_sessions set title='invasao' where id='40000000-0000-4000-8000-000000000093';
 get diagnostics n = row_count; if n<>0 then raise exception 'Aluno alterou treino de outra pessoa'; end if;
 begin
  update public.training_sessions set target_user_ids=array['10000000-0000-4000-8000-000000000093'::uuid] where id='40000000-0000-4000-8000-000000000092';
  raise exception 'Aluno alterou destinatário';
 exception when insufficient_privilege then null; when raise_exception then if sqlerrm <> 'Atleta não pertence ao grupo' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000091',true);
do $$ begin
 if (select count(*) from public.training_members)<>3 then raise exception 'Administrador não vê membros'; end if;
 if (select count(*) from public.training_sessions)<>2 then raise exception 'Administrador não vê treinos'; end if;
 if (select count(*) from public.training_results)<>2 then raise exception 'Administrador não vê resultados manuais'; end if;
end $$;
rollback;
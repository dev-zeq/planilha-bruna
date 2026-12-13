-- Teste de isolamento individual com papéis reais do Postgres (anon/authenticated) e identidades fictícias.
-- Como usar: executar no editor SQL do projeto. O bloco termina com RAISE EXCEPTION 'RELATORIO: ...',
-- o que desfaz TODAS as fixtures. Aprovado quando o relatório não contém "FALHA" e os números batem
-- com os valores esperados entre parênteses. Executado e aprovado em 2026-12-12.
do $$ declare r text:=''; n int;
 v_ga uuid:='20000000-0000-4000-8000-000000000091'; v_c uuid:='10000000-0000-4000-8000-000000000091';
 v_a uuid:='10000000-0000-4000-8000-000000000092'; v_b uuid:='10000000-0000-4000-8000-000000000093';
 v_o uuid:='10000000-0000-4000-8000-000000000094'; v_sa uuid:='40000000-0000-4000-8000-000000000092';
 v_sb uuid:='40000000-0000-4000-8000-000000000093'; v_se uuid:='40000000-0000-4000-8000-000000000095';
begin
insert into auth.users(id,email,email_confirmed_at) values (v_c,'t-coach@example.invalid',now()),(v_a,'t-a@example.invalid',now()),(v_b,'t-b@example.invalid',now()),(v_o,'t-o@example.invalid',now());
insert into public.training_groups(id,name,owner_id) values (v_ga,'Grupo teste',v_c);
insert into public.training_members(group_id,user_id,display_name) values (v_ga,v_c,'Coach'),(v_ga,v_a,'A'),(v_ga,v_b,'B');
insert into training_private.coach_admins values (v_ga,v_c);
insert into public.training_sessions(id,group_id,training_date,title,created_by,target_user_ids) values (v_sa,v_ga,current_date,'A',v_c,array[v_a]),(v_sb,v_ga,current_date,'B',v_c,array[v_b]),(v_se,v_ga,current_date,'E',v_c,'{}'::uuid[]);
insert into public.training_results(session_id,user_id,status) values (v_sa,v_a,'done'),(v_sb,v_b,'done');
execute 'set local role authenticated';
perform set_config('request.jwt.claim.sub',v_a::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_a,'role','authenticated')::text,true);
r:=r||'A: membros='||(select count(*) from public.training_members)||' sessoes='||(select count(*) from public.training_sessions)||' resultados='||(select count(*) from public.training_results)||' (esp 1/1/1); A é admin='||public.training_is_admin()||' (false); A lê sessão de B/vazia='||(select count(*) from public.training_sessions where id in (v_sb,v_se))||' (0); ';
update public.training_sessions set title='x' where id in (v_sb,v_se); get diagnostics n=row_count; r:=r||'A altera sessão alheia='||n||' (0); ';
delete from public.training_sessions where id in (v_sb,v_se); get diagnostics n=row_count; r:=r||'A apaga sessão alheia='||n||' (0); ';
update public.training_results set notes='x' where user_id=v_b; get diagnostics n=row_count; r:=r||'A altera resultado de B='||n||' (0); ';
delete from public.training_results where user_id=v_b; get diagnostics n=row_count; r:=r||'A apaga resultado de B='||n||' (0); ';
begin insert into public.training_sessions(group_id,training_date,title,created_by,target_user_ids) values (v_ga,current_date,'x',v_a,array[v_b]); r:=r||'FALHA A cria treino para B; '; exception when others then r:=r||'ok negado A cria treino para B; '; end;
begin insert into public.training_sessions(group_id,training_date,title,created_by,target_user_ids) values (v_ga,current_date,'x',v_a,'{}'::uuid[]); r:=r||'FALHA A cria treino para todos; '; exception when others then r:=r||'ok negado A cria treino para todos; '; end;
begin insert into public.training_results(session_id,user_id,status) values (v_sb,v_a,'done'); r:=r||'FALHA A grava resultado em sessão de B; '; exception when others then r:=r||'ok negado A resultado em sessão de B; '; end;
begin insert into public.training_results(session_id,user_id,status) values (v_se,v_a,'done'); r:=r||'FALHA A grava resultado em sessão sem destinatário; '; exception when others then r:=r||'ok negado A resultado em sessão sem destinatário; '; end;
begin insert into public.training_results(session_id,user_id,status) values (v_sa,v_b,'done'); r:=r||'FALHA A grava resultado como B; '; exception when others then r:=r||'ok negado A grava como B; '; end;
begin insert into public.training_members(group_id,user_id,display_name) values (v_ga,v_o,'Intruso'); r:=r||'FALHA auto-inclusão em membros; '; exception when others then r:=r||'ok negado inserir membro; '; end;
begin update public.training_members set display_name='x' where true; r:=r||'FALHA A altera membros; '; exception when others then r:=r||'ok negado alterar membros; '; end;
begin perform * from public.training_admin_students(); r:=r||'FALHA A lista alunos; '; exception when others then r:=r||'ok negado A admin_students ('||sqlerrm||'); '; end;
begin perform public.training_admin_authorize_student('Teste','t-x@example.invalid'); r:=r||'FALHA A autoriza aluno; '; exception when others then r:=r||'ok negado A authorize ('||sqlerrm||'); '; end;
begin perform public.apply_training_operation('30000000-0000-4000-8000-0000000000a1',('{"kind":"update","version":1,"data":{"id":"'||v_sb||'","training_date":"2026-12-13","period":"Manhã","title":"hack","description":"","planned_km":1,"state":"planned","target_user_ids":[]}}')::jsonb); r:=r||'FALHA RPC update em sessão de B; '; exception when others then r:=r||'ok negado RPC update B ('||left(sqlerrm,40)||'); '; end;
begin perform public.apply_training_operation('30000000-0000-4000-8000-0000000000a2',('{"kind":"create","data":{"id":"40000000-0000-4000-8000-0000000000a9","group_id":"'||v_ga||'","training_date":"2026-12-13","period":"Manhã","title":"x","target_user_ids":["'||v_b||'"]}}')::jsonb); r:=r||'FALHA RPC cria treino para B; '; exception when others then r:=r||'ok negado RPC cria para B; '; end;
execute 'set local role anon';
begin perform count(*) from public.training_sessions; r:=r||'FALHA anon lê treinos; '; exception when others then r:=r||'ok anon negado; '; end;
execute 'set local role authenticated';
perform set_config('request.jwt.claim.sub',v_o::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_o,'role','authenticated')::text,true);
r:=r||'Estranho: membros='||(select count(*) from public.training_members)||' sessoes='||(select count(*) from public.training_sessions)||' resultados='||(select count(*) from public.training_results)||' claim='||coalesce(public.claim_training_invitation()::text,'null')||' (0/0/0/null); ';
perform set_config('request.jwt.claim.sub',v_c::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_c,'role','authenticated')::text,true);
r:=r||'Admin: membros='||(select count(*) from public.training_members)||' sessoes='||(select count(*) from public.training_sessions)||' resultados='||(select count(*) from public.training_results)||' é admin='||public.training_is_admin()||' (3/3/2/true); ';
update public.training_sessions set title='ok admin' where id=v_sb; get diagnostics n=row_count; r:=r||'Admin altera sessão de B='||n||' (1); ';
raise exception 'RELATORIO: %', r;
end $$;

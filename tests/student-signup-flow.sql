-- Fluxo de cadastro do aluno: autorização pelo administrador, conta sem e confirmação de e-mail,
-- acesso à própria planilha e tentativa de um estranho. Identidades fictícias, tudo desfeito no fim
-- (RAISE EXCEPTION 'RELATORIO: ...'). Aprovado quando não há "FALHA" e os resultados batem com os
-- valores entre parênteses. Executado e aprovado em 2026-12-12 com o GRANT da função de autorização
-- aplicado dentro da própria transação. Nota: contagens na mesma expressão da chamada de
-- claim_training_invitation() usam o instantâneo anterior à chamada; a linha seguinte mostra o valor final.
do $$ declare r text:='';
 v_ga uuid:='20000000-0000-4000-8000-0000000000b1'; v_c uuid:='10000000-0000-4000-8000-0000000000b1';
 v_n uuid:='10000000-0000-4000-8000-0000000000b2'; v_o uuid:='10000000-0000-4000-8000-0000000000b3';
 v_s uuid:='40000000-0000-4000-8000-0000000000b1';
begin
insert into auth.users(id,email,email_confirmed_at) values (v_c,'t-coach2@example.invalid',now()),(v_o,'t-estranho@example.invalid',now());
insert into public.training_groups(id,name,owner_id) values (v_ga,'Grupo fluxo',v_c);
insert into public.training_members(group_id,user_id,display_name) values (v_ga,v_c,'Coach');
insert into training_private.coach_admins values (v_ga,v_c);
grant execute on function public.training_admin_authorize_student(text,text) to authenticated;
execute 'set local role authenticated';
perform set_config('request.jwt.claim.sub',v_c::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_c,'role','authenticated')::text,true);
r:=r||'autoriza='||public.training_admin_authorize_student('  Aluno Novo ','  T-Novo@Example.invalid ')||'; ';
begin perform public.training_admin_authorize_student('Outro','t-novo@example.invalid'); r:=r||'FALHA e-mail duplicado aceito; '; exception when others then r:=r||'ok duplicado negado ('||sqlerrm||'); '; end;
begin perform public.training_admin_authorize_student('Fulano','sem-arroba'); r:=r||'FALHA e-mail inválido aceito; '; exception when others then r:=r||'ok e-mail inválido negado; '; end;
begin perform public.training_admin_authorize_student('A','a@example.invalid'); r:=r||'FALHA nome curto aceito; '; exception when others then r:=r||'ok nome inválido negado; '; end;
r:=r||'lista='||(select count(*) from public.training_admin_students())||' status='||(select string_agg(status,',') from public.training_admin_students())||' (1 pendente); ';
perform set_config('request.jwt.claim.sub',v_o::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_o,'role','authenticated')::text,true);
begin perform public.training_admin_authorize_student('X','x-x@example.invalid'); r:=r||'FALHA estranho autoriza; '; exception when others then r:=r||'ok estranho negado ('||sqlerrm||'); '; end;
execute 'reset role'; insert into auth.users(id,email,email_confirmed_at) values (v_n,'t-novo@example.invalid',null);
execute 'set local role authenticated';
perform set_config('request.jwt.claim.sub',v_n::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_n,'role','authenticated')::text,true);
r:=r||'novo sem confirmar: claim='||coalesce(public.claim_training_invitation()::text,'null')||' membros='||(select count(*) from public.training_members)||' (null/0); ';
execute 'reset role'; update auth.users set email_confirmed_at=now() where id=v_n; execute 'set local role authenticated';
perform set_config('request.jwt.claim.sub',v_n::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_n,'role','authenticated')::text,true);
r:=r||'novo confirmado: claim='||(public.claim_training_invitation()=v_ga)||' sessoes='||(select count(*) from public.training_sessions)||' (true/0); ';
r:=r||'claim repetido='||(public.claim_training_invitation()=v_ga)||' membros='||(select count(*) from public.training_members)||' (true/1); ';
perform set_config('request.jwt.claim.sub',v_c::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_c,'role','authenticated')::text,true);
perform public.apply_training_operation('30000000-0000-4000-8000-0000000000b1',('{"kind":"create","data":{"id":"'||v_s||'","group_id":"'||v_ga||'","training_date":"2026-12-14","period":"Manhã","title":"Treino do aluno","planned_km":8,"target_user_ids":["'||v_n||'"]}}')::jsonb);
perform set_config('request.jwt.claim.sub',v_n::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_n,'role','authenticated')::text,true);
r:=r||'aluno vê treinos='||(select count(*) from public.training_sessions)||' (1); ';
perform public.apply_training_operation('30000000-0000-4000-8000-0000000000b2',('{"kind":"result","version":0,"data":{"session_id":"'||v_s||'","status":"done","actual_km":8,"duration_seconds":2400}}')::jsonb);
r:=r||'aluno resultados='||(select count(*) from public.training_results)||' (1); ';
perform set_config('request.jwt.claim.sub',v_c::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_c,'role','authenticated')::text,true);
r:=r||'admin vê resultados='||(select count(*) from public.training_results)||' (1) lista='||(select string_agg(status,',') from public.training_admin_students())||' (ativo); ';
perform set_config('request.jwt.claim.sub',v_o::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v_o,'role','authenticated')::text,true);
r:=r||'estranho claim='||coalesce(public.claim_training_invitation()::text,'null')||' sessoes='||(select count(*) from public.training_sessions)||' (null/0); ';
execute 'reset role'; r:=r||'gravado: '||(select email||' / '||display_name from training_private.authorizations where group_id=v_ga)||'; ';
raise exception 'RELATORIO: %', r;
end $$;

-- Libera o cadastro de alunos pela área administrativa.
-- Pré-condições validadas em 2026-12-12 (ver tests/student-isolation-rls.sql e tests/student-signup-flow.sql):
-- isolamento individual por RLS, bloqueio de escrita alheia, acesso negado a anon e a estranhos.
-- A função continua exigindo administrador no servidor (training_private.admin_group()).
grant execute on function public.training_admin_authorize_student(text, text) to authenticated;

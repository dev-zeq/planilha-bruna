# Treinos para Renato e alunos

Estado (2026-12-12): primeira versão publicada em https://treinos-renato.pages.dev/ com cadastro de alunos liberado para administradores; teste ponta a ponta com conta real pendente. Detalhes e pendências em `progress.md`.

## Objetivo

Reaproveitar o Treinos para um aplicativo com identidade do Renato, compartilhando o projeto Supabase planilha-treinos existente e preservando as planilhas e integrações atuais.

## Acessos

- Cada pessoa autenticada tem sua própria planilha e visualização individual.
- Ezequiel, Bruna e Renato também têm papel administrativo no aplicativo, para administrar alunos e seus treinos.
- Alunos comuns não podem ler nem alterar planilhas de outras pessoas.
- O papel administrativo é estabelecido no servidor, nunca por escolha no navegador ou por metadados editáveis pelo usuário.
- A administração deve funcionar de modo simples no celular; administrar no aplicativo não significa acesso ao painel Supabase.

## Primeira versão

1. Área administrativa com lista de alunos, cadastro/autorização de acesso, seleção da planilha de um aluno e criação/edição de treinos.
2. Conta comum abre somente a própria semana e pode registrar seus resultados.
3. Treinos com destinatários explícitos; nenhum aluno futuro recebe treinos antigos implicitamente.
4. Visualização administrativa é identificada para evitar editar o atleta errado.
5. Manter recursos existentes de uso próprio e avaliar separadamente ranking e compartilhamento Strava, inclusive permissões e regras aplicáveis.

## Migração e validação

- Inspecionar políticas, funções privilegiadas, tabelas e dados existentes antes de elaborar a migração.
- Preservar treinos e resultados existentes, inclusive treinos com vários destinatários; resolver destinatários anteriores de forma explícita.
- Tratar também escritas diretas, funções RPC, resultados, operações, listas de membros, armazenamento local e possíveis vazamentos pelo Strava.
- Validar com contas sintéticas: aluno A não vê nem altera dados de B; aluno não concede privilégios; cada administrador acessa os alunos; usuário anônimo não acessa dados; as contas já existentes continuam funcionando.
- Testar em ambiente isolado antes de qualquer mudança no banco em uso. Não usar dados reais de alunos para testes.
- Verificar e adaptar configuração de domínio, PWA e integrações antes de publicar uma cópia.
- Não cadastrar aluno real nem afirmar que as permissões estão prontas antes de implementar e testar.

## Situação observada

A main 2.9.0 usa grupo compartilhado: membros leem agendas do grupo, podem alterar planejamentos e há treinos cujo destinatário vazio significa todos, inclusive membros futuros. A interface atual carrega membros, sessões e resultados por grupo. Esses comportamentos precisam mudar tanto no servidor quanto na interface.

Data: 2026-12-12.

# Proposta visual "pista à noite" (branch `design/claude-premium`)

Versão 2.15.0. Só interface: banco, regras de acesso, sincronização, fila offline, Strava e login continuam iguais.

## Direção visual

- Base grafite quase preta, superfícies em três níveis e um único acento menta→turquesa (`--grad`), usado só no que é ação ou destaque (hoje, botão principal, progresso).
- Números grandes e tabulares (km, tempo, pace) para ler o treino de relance; rótulos pequenos em caixa alta.
- Estados com poucas cores: concluído em verde, "Hoje" com o acento, "A definir" em lilás discreto, pendência de envio em âmbar. Treino passado sem resultado aparece como **"Sem registro"**, neutro (antes: "Atrasado" em âmbar).
- Ícones de traço único em SVG (sprite no `index.html`), novo ícone do app no mesmo estilo.

## Principais mudanças

- **Semana**: cartão de destaque com a semana, km realizados, km planejados, barra de progresso e faixa dos 7 dias; banner da próxima prova com contagem regressiva; todos os dias aparecem (dias livres numa linha "Adicionar"); cartões com período, título, orientação recolhível ("Ver orientação completa") e resultado em três números (distância, tempo, pace); botão flutuante "Novo treino".
- **Planilha de aluno (admin)**: faixa fixa "Você está vendo — Planilha de …" com "Voltar à minha planilha". A troca de planilha só existe na área Alunos.
- **Alunos (admin)**: um cartão por pessoa, em ordem alfabética (o próprio primeiro), sem posições: treinos com resultado, km, pace médio, objetivo e prova, "Ver planilha". Busca por nome quando há mais de 6 pessoas. Autorização de novos alunos e convites pendentes no fim da mesma aba.
- **Evolução (aluno)**: números do período, gráfico de km das últimas 8 semanas, objetivo e próxima prova com contagem regressiva, histórico.
- **Pace**: estilos da aba restaurados (na `main` a aba estava sem CSS).
- **Strava**: cartão de conexão com status claro, interruptor de compartilhamento, texto longo de privacidade recolhido em "Como funciona".
- **Conta**: perfil com iniciais, ações em lista, instalação e backups em cartões.
- **Estados**: avisos flutuantes que somem sozinhos (erros ficam até tocar), faixa "Sem internet", esqueleto de carregamento, semana vazia com explicação.
- **Formulários**: no celular abrem como folha inferior com botões fixos no rodapé; campos curtos lado a lado.
- **Desktop**: menu lateral fixo, semana em colunas, cartões de alunos em duas colunas.
- Correção: o selo "Em dia" mostrava `âœ“` (caractere corrompido).

## Prévia com dados fictícios

`preview.html` é gerado do `index.html` por `npm run preview:build` e troca o Supabase por `preview/demo-backend.js` (dados em memória, nada é salvo, Strava real desativado). Perfis: `?perfil=aluno` (Mariana, aluna) e `?perfil=admin` (Renato, treinador). O `index.html` de produção não carrega nada da prévia; `app.js` só desliga o service worker quando a prévia está ativa.

## Abertura em vídeo (2.15.0)

- `media/intro.mp4` (o vídeo enviado, 720×1280, H.264) aparece por cima do app ao abrir e some com um esmaecimento.
- Toca só a parte animada (até ~2,9 s; o restante do arquivo é a logo parada), sempre sem som, uma vez por sessão.
- Toque em qualquer lugar ou Esc/Enter pula. `?intro=0` desliga e `?intro=1` força, para testes.
- Nunca trava o app: se o vídeo não começar em 1,6 s (rede lenta, sem internet, modo economia do iPhone), se der erro, ou se a pessoa preferir menos movimento ou economia de dados, o app aparece direto. Teto de 5 s.
- O vídeo não entra no cache de instalação (2,3 MB); o navegador guarda no cache comum depois da primeira vez. Sem internet, a abertura é pulada.
- No celular o vídeo cobre a tela; no computador fica inteiro, centralizado no mesmo fundo.

# Treinos • Serra

A semana abre na planilha da própria conta. O calendário leva ao treino do dia ou abre o formulário na data escolhida. Hoje e os próximos dias aparecem antes das datas anteriores. O resultado só é marcado como não realizado por escolha explícita.

Em Alunos, a busca aceita nomes sem acento. O resumo usa os registros permitidos pela função existente em `evolution.mjs`, que exclui o Strava de outras pessoas. A planilha mantém a visibilidade concedida pelo servidor. A conta do próprio administrador também tem um cartão, com evolução e histórico em uma seção expansível.

## Demonstração local

Na raiz da branch, execute `node tests/build-preview.mjs`. Sirva apenas a pasta de saída com `python -m http.server 5177 --bind 127.0.0.1 --directory test-results/previa/dist`. Abra [a prévia local](http://127.0.0.1:5177/). O botão Prévia troca entre Aluno e Admin, com dados reiniciados a cada carregamento.

O gerador usa o backend simulado dos testes. Remove o cliente remoto, a instalação e o service worker da demonstração e bloqueia conexões externas. A demonstração não serve para validar o login real, os redirecionamentos OAuth ou a instalação. Não substitua os arquivos do app pelos da demonstração.

## Validação

- `npm test` e `npm run check`
- `node tests/browser-smoke.mjs` com Chrome e a variável `CHROME_BIN` apontando para o executável quando necessário.
- Verificação local em Chrome com larguras de 320, 360, 390, 430, 768, 900 e 1440 px, incluindo título de 160 caracteres, nome de 80, objetivo de 300, prova de 160, formulários e ações de ambos os perfis.
- Reabertura offline em ambiente local, com o SDK substituído pelo simulador no HTML e na lista de cache. A alteração sobreviveu à segunda recarga e foi enviada uma vez ao reconectar.

## Identidade

Manrope variável hospedada no próprio app, com [licença OFL](../assets/manrope-OFL.txt). O símbolo é um T em movimento. A [ilustração da serra](../assets/serra.webp) foi gerada com a ferramenta integrada ImageGen e exportada em WebP. A imagem é decorativa e a interface exibe o texto como HTML.

### Prompt da ilustração

> Wide 2.5:1 landscape panoramic background illustration for the hero banner of a premium Brazilian running app, full bleed artwork ONLY, no text, no typography, no logos or UI. Art directed contemporary trail running poster with tactile fine grain screen print, superb elegant graphic shapes and atmospheric depth, cinematic, minimalist, not a photograph. Deep almost black blue-petrol night shadows fading from the dark left to luminous turquoise, jade and mint layered mountains of Serra da Mantiqueira on right, a large pale mint perfectly round rising sun in the right sky at x=77% y=40%, wispy bright diagonal streak clouds, hazy glowing valley. A single visible athletic adult runner in black silhouette in side profile, complete body, in shorts & singlet running in a dynamic long stride toward the right up a dark rocky ridgeline, backlit against the luminous sky and sun, on the RIGHT at exactly 76% across the frame, head at 24% from top, feet at 72%, compelling accurate running form and anatomy with crisp edge highlights. Layers of deep dark green textured tree silhouettes and brush at bottom. LEFT HALF is very dark almost black petroleum fading into the mountains, quiet negative space, no subjects, to support future text. Restricted cool duotone palette, punchy and vivid high contrast on the right third. No warm hues. No borders.

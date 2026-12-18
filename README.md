# Pró Volei 3.0

**[Jogar no navegador](https://tarikdsm.github.io/pro_volei/)** · [Guia de ataque em 32 s](https://github.com/tarikdsm/pro_volei/releases/download/v3.0.0/Pro-Volei-Guia-de-ataque.mp4) · [Ver uma jogada](https://github.com/tarikdsm/pro_volei/releases/download/v3.0.0/Pro-Volei-3.0.mp4) · [O que mudou](CHANGELOG.md)

Vôlei de quadra 6 × 6 contra a CPU. Jogue atrás da equipe azul, distribua a bola com o
direcional e escolha no ar como vencer o bloqueio. A partida funciona offline depois
que o navegador termina de baixar e instalar o jogo.

![Tainá sobe contra o bloqueio duplo em uma partida do Pró Volei](docs/release/3.0.0/replay.webp)

## Como jogar

Comece por **TREINO**. Cada ponto começa com um passe para a levantadora. Escolha uma ponta,
segure a ação na faixa verde e mire no espaço ao lado das mãos. A primeira equipe a cinco
vence. O mapa final deixa você selecionar cada ataque e comparar a mira, a velocidade e
o resultado. O treino não altera a Copa nem as estatísticas de carreira.

| Dispositivo | Mover e mirar | Ação | Pausar |
|---|---|---|---|
| Teclado | Setas | Espaço | Esc |
| Mouse | Aponte na quadra | Botão esquerdo | Botão direito |
| DualSense (PS5) | Analógico esquerdo ou cruzeta | × ou R2 | Options |
| Xbox | Analógico esquerdo ou direcional | A ou RT | Menu |
| Celular ou tablet | Direcional à direita | Botão à esquerda | Ⅱ ou gire a tela |

No controle, aperte um botão com a página em foco. O jogo usa a [Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API)
com mapeamento padrão em HTTPS ou localhost. O tipo de controle, a vibração e o desbloqueio
do áudio dependem do navegador e do sistema. Se o navegador pedir um gesto para ativar o som,
use o aviso na tela. No celular, a partida rápida começa na horizontal. Pause para abrir o menu.

### Do saque à cortada

1. **Saque.** Mire na outra quadra, segure a ação e solte na faixa verde.
2. **Recepção.** Leve a atleta marcada até a queda da bola. Assim que a linha aparecer,
   aponte para a colega. Soltar o direcional conserva a escolha. Use a ação no tempo
   da bola para dar precisão ao passe e ajudar a defender uma pancada forte.
3. **Levantamento.** Aponte à esquerda, para a frente ou à direita. Se a levantadora
   estiver na rede, o meio chama uma atacante do fundo, que salta de trás da linha
   de três metros. O passe e o levantamento saem só com a direção quando a atleta chega
   bem posicionada. Um toque levanta alto e segurar acelera a jogada.
4. **Cortada.** A câmera se aproxima e o tempo desacelera. Segure a ação na faixa verde
   e ajuste o alvo até o contato. Procure a paralela ou a diagonal livre. A borda amarela
   indica uma chance de explorar os dedos do bloqueio com potência. Um toque curto com
   direção coloca a bola. Sem direção, a atacante faz uma largada.
5. **Bloqueio.** Acompanhe a atacante junto à rede e segure a ação para fechar o ângulo.

| Direção do passe | Leitura do bloqueio |
|---|---|
| ![A linha aponta para a colega escolhida em tempo real](docs/release/3.0.0/passe.webp) | ![A mira mostra o destino do ataque em câmera lenta](docs/release/3.0.0/ataque.webp) |

Em **REVER LANCE**, arraste a barra ou vá direto à **BATIDA**. Alterne entre a rede,
a lateral e o fundo a 0,25×, 0,5× ou 1×. Em **OPÇÕES**, ajuste volumes, escala do placar,
contraste, paleta, tolerância de tempo e movimento. Com movimento reduzido, a câmera lenta,
o replay e o tremor de câmera ficam desativados.

### Conheça as jogadoras

Em **VISUAL → ELENCO 3D**, use as setas para alternar entre as 12 atletas. Arraste a
jogadora para girá-la ou use **GIRAR**. Aproxime o rosto, volte à visão de corpo inteiro
e experimente a comemoração. Os rostos, penteados, uniformes e movimentos também aparecem
em quadra.

![Tainá, número 6, no Elenco 3D](docs/release/3.0.0/elenco.webp)

### Partidas e Copa

- **Oficial** é o formato curto do jogo. Vence quem ganhar dois sets (11, 11 e 7 pontos).
  Vale a vantagem de dois até os tetos de 15, 15 e 11.
- **Rápida** tem um set a 15. **Clássica** é melhor de três sets a 25. Ambas exigem
  dois pontos de vantagem, sem teto.
- Há rodízio e até três toques por posse. O bloqueio não gasta um toque. A fita pode
  desviar a bola para qualquer um dos lados.
- **Copa** inclui quatro adversárias com estilos próprios, retomada entre partidas e quatro
  recompensas visuais. As dificuldades Fácil, Normal e Difícil mudam as decisões e a
  precisão da CPU. As regras físicas são as mesmas.

A Copa, as estatísticas e as preferências ficam neste navegador. Ao trocar de aparelho ou
limpar os dados do site, o progresso não é transferido. A 3.0.0 lê o save da 2.0.0.

## Instalação

Na [página do jogo](https://tarikdsm.github.io/pro_volei/), use a opção de instalar ou adicionar
à tela de início do navegador. Termine o primeiro carregamento com internet. Se já tiver
uma partida em andamento ao receber uma atualização, volte ao título para ativá-la.

A [versão web em ZIP](https://github.com/tarikdsm/pro_volei/releases/download/v3.0.0/Pro-Volei-3.0.0-web.zip) inclui
os arquivos do site. Descompacte em uma pasta vazia, sirva essa pasta com um servidor
HTTP local, por exemplo `python3 -m http.server 8000`, e acesse `http://localhost:8000`.
Cada endereço tem seu próprio progresso salvo.

## Desenvolvimento

Use Node.js 22 (`.nvmrc`) e o npm. A aplicação usa TypeScript, Three.js, WebGL 2 e Web Audio.
A [origem dos arquivos](assets-src/manifest.json) acompanha o projeto. O jogo carrega a
fonte, a capa, a arquibancada e a música *Virada* do próprio pacote.

```sh
npm ci
npm run dev          # abra o endereço local exibido pelo Vite
npm run dev:lan      # opcional para testar na rede local
```

```sh
npm run check        # workflow, tipos, lint, formatação e testes com cobertura
npx playwright install chromium firefox webkit
npm run test:e2e
npm run build
npm run test:e2e:smoke:prod
npm run test:e2e:offline
npm run test:e2e:matrix
npm run perf:release -- 1800   # mede o carregamento e uma sessão de 30 minutos
npm run preview      # serve dist/ localmente, com o service worker
```

Use `?touch=1` para conferir a interface de toque, `?fps` para ver a taxa de quadros e
`?debug=1&seed=10` para reproduzir uma partida com dados de depuração. O perfil
`PRO_VOLEI_E2E_GPU=1` permite usar a GPU local no Chromium com Linux e X11.

## Publicação e documentação

A cada push em main, o GitHub Actions executa `npm run check`, build, smoke de produção e
jornada offline. O Pages recebe o mesmo `dist/` aprovado. **OPÇÕES** exibe versão
e commit. A [rotina de publicação](docs/deployment/web.md) cobre verificação e restauração.

| Documento | Conteúdo |
|---|---|
| [CONTRIBUTING.md](CONTRIBUTING.md) | Preparação e fluxo de desenvolvimento |
| [CLAUDE.md](CLAUDE.md) | Convenções do repositório |
| [Arquitetura](docs/ARCHITECTURE.md) | Simulação, animação, controle, IA e áudio |
| [Roadmap](docs/ROADMAP.md) | Marcos e distribuição |
| [Verificação da 3.0.0](docs/release/3.0.0-verification.md) | Testes, desempenho e limitações |
| [Retomada](docs/RETOMADA.md) | Como reproduzir uma jogada e o que falta verificar em aparelhos físicos |
| [Planos históricos](docs/superpowers/plans/README.md) | Fundação da versão 2.0 |

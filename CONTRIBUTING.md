# Contribuindo com o Pró Volei

Guia de desenvolvimento. Para contexto de arquitetura, veja [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

A versão pública é a [3.0.0](docs/release/3.0.0-verification.md). A [retomada](docs/RETOMADA.md)
reúne o lance de referência e as verificações em dispositivos. Os
[planos anteriores](docs/superpowers/plans/README.md) preservam a história do projeto.

## Pré-requisitos

- **Node ≥ 20.19** (exigência do Vite 8). O repo fixa a versão em `.nvmrc` (Node 22).
  Com [nvm](https://github.com/nvm-sh/nvm): `nvm use`.
- **npm ≥ 10**.

## Setup

```bash
git clone https://github.com/tarikdsm/pro_volei.git
cd pro_volei
npm ci
npm run dev        # http://localhost:5173
```

> **Windows:** se o git acusar *dubious ownership* (comum ao trazer o repo de outra máquina),
> rode `git config --global --add safe.directory "<caminho do repo>"`.

## Fluxo de trabalho

1. Trabalhe na checkout de `main` e confirme `git status` antes de editar.
2. Desenvolva com testes e valide o comportamento real no browser quando aplicável.
3. Antes de commitar e fazer push, rode `npm run check` e os testes E2E do escopo.
4. Faça commits diretamente em `main`, pequenos e atômicos. O CI valida o SHA enviado.
5. Se o CI remoto falhar, interrompa trabalho novo e corrija ou reverta em novo commit.

A cada push para `main`, o CI roda `npm run check`, build, smoke e jornada offline em Chromium
com o `dist/` servido pelo `vite preview`. O job `deploy` publica esse mesmo pacote no Pages. Consulte
[docs/deployment/web.md](docs/deployment/web.md) para verificar workflow, ambiente, deployment,
URL pública e rollback.

As Fases 1C e 1D comprovaram rollback/restauração por SHA e removeram o caminho legado. O
repositório é literalmente main-only e não possui branch de deploy. Em produção, reverta somente
por rerun de workflow verde ou `git revert`, sem amend ou force-push.

## Scripts

```bash
npm run dev          # dev server com HMR
npm run build        # build de produção (dist/)
npm run preview      # serve o build localmente
npm run typecheck    # tsc --noEmit
npm run lint         # eslint .        (lint:fix aplica correções automáticas)
npm run format       # prettier --write .   (format:check só verifica)
npm run test         # vitest run      (test:watch para watch)
npm run test:coverage # cobertura V8 de todo src, com threshold inicial de 30%
npm run workflow:check # valida sintaxe/schema de .github/workflows/ci.yml
npx playwright install chromium firefox webkit
npm run test:e2e     # controle, partidas, interface, recuperação e mobile
npm run test:e2e:smoke:prod # smoke Chromium do dist servido por vite preview
npm run test:e2e:offline    # instalação, partida e recarga offline
npm run test:e2e:matrix     # três navegadores e dois perfis móveis
npm run perf:release -- 1800 # abertura e sessão de 30 min
npm run check        # workflow + typecheck + lint + format:check + cobertura
```

## Estilo de código

- **TypeScript strict**, ES2022, ESM. Nada de `noEmit` desligado.
- **Formatação é do Prettier** (aspas simples, ponto e vírgula, 100 colunas, 2 espaços,
  trailing comma). Não formate à mão nem discuta estilo — rode `npm run format`.
- **LF** em todo o repo (`.gitattributes` normaliza). Não commite CRLF.
- **Domínio em pt-BR:** termos de vôlei (saque, cortada, bloqueio, rodízio) nos comentários e
  identificadores de domínio. Siga o padrão do arquivo que você está editando.
- **Tuning em `core/constants.ts`:** ajuste de gameplay é editar constantes, não espalhar
  números mágicos pelo código.
- **Offline-first:** nunca carregue asset por URL remota. Assets locais originais/licenciados
  podem ser adicionados com manifesto de autoria/licença, compressão, orçamento e fallback.
  Toda mudança de asset deve passar pelo teste `tests/docs/no-remote-assets.test.ts` e pelos
  gates de performance aplicáveis.

## Testes

- Vitest, ambiente Node, arquivos `src/**/*.test.ts` ao lado do código.
- **Priorize lógica pura:** física (`math3d`), regras (pontuação, rodízio, set/partida),
  seleção de alvo da IA. São determinísticas e baratas de testar.
- Ao refatorar `Match.ts`, escreva o teste de caracterização **antes** de mover o código
  (ver [ARCHITECTURE.md](docs/ARCHITECTURE.md#padrão-a-seguir-strangler-com-tdd)).
- Código que depende de DOM/WebGL: isole a lógica testável; deixe o render fino e sem regra.

## Commits

- O projeto usa commits diretamente em `main`, sem PR, amend ou force-push.
- Mensagens no imperativo, em pt-BR, explicando o **porquê** quando não for óbvio.
- Prefixos úteis: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`, `perf:`.
- Commits pequenos e coesos. Um commit não deve deixar o `main` quebrado.

## Debug

- `window.__match` expõe a partida no console do browser (em dev sempre; no build publicado só
  com `?debug` na URL).
- `?touch=1` na URL força os controles de toque no desktop.
- Para investigar bug de comportamento, use a skill `superpowers:systematic-debugging`
  (achar a causa raiz antes de propor conserto).

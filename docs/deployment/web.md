# Deploy — Web

O alvo primário. Build estático, servível em qualquer host de arquivos.

## Build

```bash
npm ci
npm run check
npm run build     # gera dist/ com todos os recursos locais
npm run preview   # confere o build localmente
```

`vite.config.ts` usa `base: './'` — caminhos relativos, então funciona em subdiretório
(GitHub Pages em `/pro_volei/`) ou na raiz de um domínio.

## GitHub Pages (atual: GitHub Actions)

Cada push em `main` que passa pelo workflow `.github/workflows/ci.yml` publica automaticamente em
[o jogo no Pages](https://tarikdsm.github.io/pro_volei/). O job `check` executa qualidade,
cobertura, build, smoke e testes offline em Chromium com `dist/` servido por `vite preview`.
Se esses passos passarem, ele envia **esse mesmo diretório** ao Pages. O job privilegiado `deploy` depende de `check` e não faz checkout nem executa comandos do
repositório.

O pipeline usa as actions oficiais atuais:

- `actions/checkout@v7` e `actions/setup-node@v6` no job `check`;
- `actions/upload-pages-artifact@v5` após o smoke, com o artefato
  `github-pages-${{ github.run_attempt }}`;
- `actions/configure-pages@v6` e `actions/deploy-pages@v5` no job `deploy`.

O sufixo `run_attempt` isola o artefato de cada reexecução. Assim, um rerun recompila, testa e
publica o SHA original sem colidir com o artefato de uma tentativa anterior.

### Publicação da versão 3.0.0

Confira a [verificação da versão](../release/3.0.0-verification.md). A referência para o
pacote estático é o artefato `github-pages-${{ github.run_attempt }}` da execução verde de
`main`. Extraia o arquivo `artifact.tar` numa pasta limpa. O ZIP para distribuição deve
conter `index.html`, `sw.js` e `manifest.webmanifest` na raiz, com os mesmos arquivos
estáticos. O service worker depende de HTTPS ou de localhost.

Compare o commit no menu **OPÇÕES** com o `headSha` da execução, o SHA do deployment e o
commit da tag anotada. Para validar a atualização, abra uma 2.0.0 com dados de teste no
mesmo perfil, entre no menu e confira o progresso depois da substituição do cache. Termine
com uma recarga offline e o início de uma nova partida. O pacote preserva o save da 2.0.0.

### Evidência de deploy, rollback e restauração

| Operação | Run/attempt | SHA promovido | Deployment | Resultado |
|---|---|---|---|---|
| Primeiro deploy | `29201051491` attempt 1 | `c917145` | — | workflow e smoke público desktop/mobile verdes |
| Segundo deploy | `29201410995` attempt 1 | `da18cbd` | — | workflow e deployment verdes |
| Rollback | `29201051491` attempt 2 | `c917145` | `5414503098` | `success` e smoke público verde |
| Restauração | `29201410995` attempt 2 | `da18cbd` | `5414518284` | `success` e smoke público verde |

A prova promoveu primeiro o SHA anterior e depois restaurou o SHA mais recente. Ela valida o
controle operacional por SHA; não se baseia nem afirma diferença visual entre os builds, pois o
segundo SHA altera documentação que não entra no `dist/`. Com rollback e restauração comprovados,
a **Fase 1C está concluída**.

### Publicação da Fase 2B

O run `29206272786` aprovou qualidade e build, mas o smoke remoto expôs uma regressão real em
hardware lento: um `wall-cap` apagava a seta fisicamente mantida. O próximo commit (`959ef37`)
separou cancelamento de ação e movimento e adicionou ao smoke um stall forçado de 350 ms. O run
corretivo `29206518556` ficou verde e publicou o deployment `5415649743` do mesmo SHA.

No Pages público, o teste confirmou eixo direito preservado antes/depois do stall, incremento do
diagnóstico de tempo descartado, soltura da seta e início normal do rally. O remoto continuou
listando somente `refs/heads/main`.

### Publicação da Fase 2C

O run `29208396722` aprovou qualidade, cobertura, build e smoke de produção para o SHA `63aaf23`,
depois publicou o mesmo artefato no deployment `5416115597` (`success`). No Pages público, um
playtest real com setas + Espaço iniciou o rally e observou o AutoSelector travar o plano 2 na
atleta 0 com score `0.040951`, viável, zero trocas e status `locked`; a página não emitiu erros de
console. A API remota de branches retornou exclusivamente `main`.

### Publicação da Fase 2D

O run `29210820681` aprovou 494 testes, qualidade, build e smoke de produção para o SHA `e1a1b10`,
depois publicou o mesmo artefato no deployment `5416656576` (`success`). No Pages público, uma
partida real resolveu `quick-set` por hold com carga `0.4667`, `tip` por tap e `high-set` por tap
em três tokens distintos; o rally continuou e a página não emitiu erros de console. A API remota
de branches retornou exclusivamente `main`.

### Publicação do marco 3A–3C e pausa

As subfases 3A–3C entregaram simulação headless determinística, comportamento coletivo e decisões
estratégicas de saque, levantamento e ataque. O commit funcional final `e33ab54` passou 92 arquivos
de teste e 911 testes, build Vite e smoke Chromium local. O run `29244051320` repetiu qualidade,
build e smoke,
publicou o mesmo artefato no Pages e terminou verde.

O playtest do build exercitou rally CPU×CPU com as famílias de set/ataque dos dois lados; emulação
mobile confirmou pausa em portrait e retorno jogável em landscape. O desenvolvimento foi pausado
depois da 3C, sem iniciar tuning 3D ou qualquer fase seguinte. O remoto continua somente `main`.

### Conclusão main-only da Fase 1D

A capacidade local legada foi removida no SHA `dcba25b`. O run `29202163302` ficou verde e publicou
o deployment `5414657439`; o smoke público passou antes e depois da exclusão da branch operacional.
Após a exclusão:

- o remoto lista somente `main`;
- Pages continua em `build_type=workflow`, com HTTPS ativo;
- o ambiente `github-pages` autoriza somente `main`;
- não existe branch de deploy nem caminho concorrente de publicação.

O SHA histórico `15f9c244f7ab6fb58a4114a926d3c061a087a336` foi registrado como opção de recuperação durante a
operação, mas não foi usado: as verificações pós-exclusão permaneceram verdes. A **Fase 1D está
concluída** e o repositório é literalmente main-only.

### Verificação operacional

Use os comandos abaixo a partir de uma sessão autenticada do GitHub CLI:

```powershell
# Pages deve usar build_type=workflow e HTTPS
gh api 'repos/tarikdsm/pro_volei/pages' `
  --jq '{build_type, status, html_url, https_enforced, source}'

# O ambiente github-pages deve autorizar somente a branch main
gh api 'repos/tarikdsm/pro_volei/environments/github-pages/deployment-branch-policies' `
  --jq '.branch_policies[] | {id, type, name}'

# Workflow e jobs do run mais recente
gh run list --repo tarikdsm/pro_volei --workflow ci.yml --branch main --limit 5
gh run view RUN_ID --repo tarikdsm/pro_volei `
  --json headSha,attempt,status,conclusion,jobs,url

# Deployment mais recente e seu status
gh api 'repos/tarikdsm/pro_volei/deployments?environment=github-pages&per_page=1' `
  --jq '.[0] | {id, sha, ref, environment, created_at}'
gh api 'repos/tarikdsm/pro_volei/deployments/DEPLOYMENT_ID/statuses' `
  --jq '.[0] | {state, environment_url, created_at}'

# Resposta pública do Pages
curl.exe -I 'https://tarikdsm.github.io/pro_volei/'
```

Além dos comandos, abra a URL em contexto limpo, sem `?debug`, e confirme menu, início de partida,
console sem erros e carregamento dos assets relativos. A policy deve retornar exatamente uma
branch do tipo `branch`, com nome `main`.

### Rollback atual

Há somente dois mecanismos de produção:

1. **Promoção operacional por SHA:** reexecute integralmente um run verde anterior com
   `gh run rerun RUN_ID --repo tarikdsm/pro_volei`; o workflow preserva o `GITHUB_SHA` daquele run
   e publica seu artefato isolado por tentativa.
2. **Correção durável do código:** use `git revert SHA_PROBLEMATICO`, rode os gates e faça push do
   novo commit. Nunca use force-push, amend ou reescrita de histórico.

O rerun é uma promoção operacional por SHA; `git revert` é a correção durável do código. Após um
rollback por rerun, reexecute o run verde mais recente para restaurar a produção atual e repita o
smoke público. Não existe branch de deploy nem fallback concorrente.

## itch.io

Alternativa popular para jogos web: suba o `dist/` como zip (HTML5), marque como jogável no
browser, defina a resolução da janela. Bom para alcançar jogadores e receber feedback.

## Checklist de qualidade web

- [x] Exibir a tela de carregamento durante a inicialização do WebGL.
- [x] Servir o manifesto, os ícones e o service worker para instalação e cache offline.
- [x] Testar Chromium, Firefox e WebKit com Playwright.
- [x] Registrar o uso de memória em sessões longas com `npm run perf:release -- 1800`.
- [ ] Confirmar o perfil de desempenho nos aparelhos de referência e no Safari de iPhone.
- [ ] Jogar com DualSense e Xbox físicos por USB e Bluetooth.

> Este mesmo `dist/` é a base dos wrappers de [Desktop/Steam](desktop-steam.md) e
> [Mobile](mobile.md) — mantenha o build web saudável e todos se beneficiam.

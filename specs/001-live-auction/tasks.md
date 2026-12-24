---

description: "Tarefas de implementação do Leilão de Natal ao vivo"
---

# Tasks: Leilão de Natal ao vivo

**Input**: Design documents from `/specs/001-live-auction/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: obrigatórios (constituição, princípio II). Cada tarefa marcada com **TDD** inclui o teste e o código: escrever o
teste, vê-lo falhar pelo motivo esperado, implementar o mínimo e refatorar. Teste e código vão no mesmo commit. Só
configuração e estilo visual dispensam teste.

**Organization**: tarefas agrupadas por história, para entregar e testar uma de cada vez.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode ser feita em paralelo (arquivos diferentes, sem depender de tarefa aberta)
- **[Story]**: história da especificação (US1 a US4)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: criar o projeto e deixar testes, lint e build funcionando

- [X] T001 Criar `package.json` e `package-lock.json` com os scripts `dev` (`next dev`), `build` (`next build`), `lint` (`eslint`) e `test` (`vitest run`), `engines.node` `>=24.15` e as versões da seção 1 de `research.md`; em execução, só `next`, `react` e `react-dom`. Incluir `node_modules/`, `.next/`, `out/`, `next-env.d.ts` e `*.tsbuildinfo` no `.gitignore`
- [X] T002 Criar `tsconfig.json` com `strict: true` e `next.config.ts` com `output: "export"` e `basePath` lido de `process.env.BASE_PATH`, vazio por padrão
- [X] T003 [P] Criar `eslint.config.mjs` com `eslint-config-next/core-web-vitals` e `eslint-config-next/typescript`, ignorando `.next/`, `out/` e `next-env.d.ts`
- [ ] T004 [P] Criar `vitest.config.mts` (plugin React, ambiente `jsdom`, testes em `src/**/*.test.{ts,tsx}`) e `vitest.setup.ts` (jest-dom, limpeza da tela, dos relógios simulados e do `localStorage` após cada teste)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: base usada por todas as histórias

**⚠️ CRITICAL**: nenhuma história começa antes do fim desta fase

- [ ] T005 [P] TDD em `src/format/format.test.ts` e `src/format/format.ts`: `formatBRL` (`R$ 0`, `R$ 1.250`) e `formatClock`, que recebe milissegundos e mostra MM:SS arredondando para cima (60000 → `01:00`, 59001 → `01:00`, 1 → `00:01`, 0 → `00:00`, 5999000 → `99:59`)
- [ ] T006 [P] Criar em `src/settings/settings.ts` o tipo `Settings` e `DEFAULT_SETTINGS` = `{ bidValues: [5, 10, 20, 50], totalSeconds: 60 }`, sem validação ainda
- [ ] T007 [P] Criar `src/components/Garland.tsx` e `src/components/Garland.module.css` com o festão de `docs/design/Main.dc.html`: SVG repetido, `aria-hidden`, luzes piscando e paradas com `prefers-reduced-motion: reduce`
- [ ] T008 Criar `src/app/globals.css` (cores do protótipo em variáveis CSS, base e foco visível), `src/app/layout.tsx` (`lang="pt-BR"`, título "Leilão de Natal", Fraunces com eixo `opsz` e Inter por `next/font/google`, subconjunto `latin`) e `src/app/page.tsx` com o festão e o cabeçalho; confirmar que `npm test`, `npm run lint` e `npm run build` terminam sem erro a partir de T005

**Checkpoint**: o site abre com festão e cabeçalho, e as três verificações passam

---

## Phase 3: User Story 1 - Conduzir o leilão de um item (Priority: P1) 🎯 MVP

**Goal**: escrever o item, iniciar, dar lances e chegar ao encerramento com as configurações padrão

**Independent Test**: cenário 1 do `quickstart.md`, com o tempo padrão de 1 minuto

- [ ] T009 [US1] TDD em `src/auction/auction.test.ts` e `src/auction/auction.ts`: tipos `Timer`, `Auction` e `AppState`, estado inicial e reducer puro com `tick`, `start`, `pause` e `rename`, conforme as transições de `data-model.md`. Toda ação leva `now` e, antes de ser aplicada, passa de `running` para `ended` se `now >= endsAt`. Cobrir continuar do tempo pausado, `start` e `pause` sem efeito em `ended` e o fim depois de um longo intervalo sem `tick`
- [ ] T010 [US1] TDD em `src/auction/auction.test.ts` e `src/auction/auction.ts`: ação `bid`, que soma e põe a contagem para rodar do tempo total em `idle`, `running` e `paused`, e é recusada em `ended` e quando chega em `now >= endsAt` sem `tick` anterior
- [ ] T011 [US1] TDD em `src/auction/view.test.ts` e `src/auction/view.ts`: funções puras para lance atual, restante (entre 0 e o total), progresso, alerta com 10 segundos ou menos, rótulo do lance, rótulo do tempo e texto do botão principal em cada situação, com os textos de `contracts/ui.md`
- [ ] T012 [US1] TDD em `src/components/AuctionApp.test.tsx`, `src/components/AuctionApp.tsx` e `src/components/AuctionScreen.tsx`: ligar o reducer à tela, com `Date.now()` lido ao enviar cada ação e `tick` a cada 100 ms só com a contagem rodando e na volta da aba ao primeiro plano. Mostrar campo do item, lance, legenda, botões de lance, relógio, barra e botão principal, com nomes acessíveis e anúncios de `contracts/ui.md`. Testar com relógio simulado os sete cenários de aceitação da US1; usar o componente em `src/app/page.tsx`
- [ ] T013 [US1] Criar `src/components/AuctionApp.module.css` e `src/components/AuctionScreen.module.css` conforme `docs/design/Main.dc.html`: adaptação a telas estreitas, nomes longos quebrando linha, fonte do lance menor em valores longos e item, lance e tempo sem rolagem em 1280 × 720

**Checkpoint**: um item pode ser leiloado do começo ao fim

---

## Phase 4: User Story 2 - Corrigir um lance e passar ao próximo item (Priority: P2)

**Goal**: desfazer lances e resetar para o próximo item

**Independent Test**: cenário 2 do `quickstart.md`

- [ ] T014 [US2] TDD em `src/auction/auction.test.ts` e `src/auction/auction.ts`: `undo` remove o último lance sem mudar `timer`, não tem efeito sem lances e é recusado em `ended` ou com o tempo já vencido; `reset` funciona em qualquer situação, limpa nome e lances, volta a `idle` e não muda `settings`. Cobrir também o fim sem lances depois de desfazer todos
- [ ] T015 [US2] TDD em `src/components/AuctionApp.test.tsx`, `src/components/AuctionScreen.tsx` e `src/components/AuctionScreen.module.css`: botões "Desfazer" (indisponível sem lances ou no encerramento) e "Resetar leilão" (sempre disponível, sem confirmação), com o aviso "Apaga o item e o lance atual." visível e associado por `aria-describedby`. Testar os cinco cenários de aceitação da US2 e conferir que 1280 × 720 continua sem rolagem para item, lance e tempo

**Checkpoint**: vários itens podem ser leiloados em sequência

---

## Phase 5: User Story 3 - Ajustar os valores de lance e o tempo (Priority: P3)

**Goal**: configurar valores e tempo, salvos no navegador

**Independent Test**: cenários 3 e 4 do `quickstart.md`

- [ ] T016 [P] [US3] TDD em `src/settings/settings.test.ts` e `src/settings/settings.ts`: validação pura que devolve o valor ou o motivo da recusa. `bidValues`: "Inteiros de 1 a 999.999.999, sem repetição, em ordem crescente, com pelo menos um item". `totalSeconds`: "Inteiro de 1 a 5999 (00:01 a 99:59)", com minutos de 0 a 99 e segundos de 0 a 59. Aceitar só algarismos: recusar vazio, `-1`, `1,5`, `1.000`, `1e3` e letras. Incluir a validação de um objeto `Settings` de origem desconhecida
- [ ] T017 [US3] TDD em `src/settings/storage.test.ts` e `src/settings/storage.ts`: ler e gravar conforme `contracts/settings-storage.md`, na chave `leilao-de-natal:settings`; valem os padrões por inteiro com chave ausente, JSON ilegível, regra violada ou erro de acesso, e um erro ao gravar é ignorado (depende de T016)
- [ ] T018 [US3] TDD em `src/auction/auction.test.ts` e `src/auction/auction.ts`: ações `addBidValue`, `removeBidValue` e `setTotal`. Entradas inválidas e a remoção do último valor não têm efeito; `setTotal` com novo valor volta a `idle` mantendo nome e lances, não reabre `ended` e, nesse caso, vale no `reset`; com valor igual, não tem efeito. Cobrir desfazer um lance cujo valor foi removido e desfazer depois de mudar o tempo (depende de T016)
- [ ] T019 [US3] TDD em `src/components/AuctionApp.test.tsx` e `src/components/AuctionApp.tsx`: alternar telas pelo botão do cabeçalho, com `pause` ao abrir Configurações e foco no título da tela aberta; detectar a hidratação com `useSyncExternalStore`, montar o leilão com as configurações lidas e gravar cada mudança. Testar que item, lance e tempo sobrevivem à ida e volta, que a contagem só segue por ação do operador e que remontar mantém as configurações, mas não o leilão (depende de T017 e T018)
- [ ] T020 [US3] TDD em `src/components/SettingsScreen.test.tsx`, `src/components/SettingsScreen.tsx` e `src/components/AuctionApp.tsx`: seção "Valores de lance", com adicionar (botão e Enter), remover, foco no campo após remover, último valor protegido com aviso e as mensagens de erro de `contracts/ui.md` em `role="alert"`
- [ ] T021 [US3] TDD em `src/components/SettingsScreen.test.tsx`, `src/components/SettingsScreen.tsx` e `src/components/AuctionApp.tsx`: campos "Minutos" e "Segundos", aplicados ao sair do par ou com Enter, nunca ao passar de um para o outro; tempo inválido volta ao último válido com a mensagem; texto próprio com o leilão encerrado. Testar os cenários 5, 6 e 8 da US3 pela tela
- [ ] T022 [US3] Criar `src/components/SettingsScreen.module.css` conforme a tela Configurações de `docs/design/Main.dc.html`, com espaço reservado para as mensagens e adaptação a telas estreitas

**Checkpoint**: os ajustes mudam o leilão e continuam depois de recarregar

---

## Phase 6: User Story 4 - Não perder o leilão sem querer (Priority: P4)

**Goal**: pedir confirmação ao recarregar ou fechar com lance registrado

**Independent Test**: cenário 5 do `quickstart.md`, em um computador

- [ ] T023 [US4] TDD em `src/components/AuctionApp.test.tsx` e `src/components/AuctionApp.tsx`: ouvinte de `beforeunload` que chama `preventDefault()`, ativo só com lance atual maior que zero. Testar com lance, em "Arrematado!", na tela Configurações, sem lance, depois de desfazer tudo e depois de resetar

**Checkpoint**: as quatro histórias funcionam

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T024 [P] Escrever em `README.md`, em pt-BR, o que é o site, como usar no evento (inclusive a preferência por computador), como desenvolver e como gerar o site com `BASE_PATH=/leilao-de-natal`
- [ ] T025 Executar os comandos e todos os cenários e conferências de `specs/001-live-auction/quickstart.md`, incluindo teclado, movimento reduzido, uso sem internet a partir de `out/` e build com `BASE_PATH`; corrigir o que falhar, começando por um teste quando for comportamento

---

## Dependencies & Execution Order

### Entre fases

```text
Setup → Foundational → US1 (MVP) → US2
                               ├──→ US3
                               └──→ US4
                       US2, US3 e US4 → Polish
```

- US2, US3 e US4 dependem da tela e do reducer da US1, mas não umas das outras. Os casos que cruzam histórias (desfazer
  e resetar em T018 e T021; tela Configurações e resetar em T023) supõem a ordem de prioridade.
- US2, US3 e US4 mudam `auction.ts` ou `AuctionApp.tsx`; fazê-las em sequência evita conflitos.

### Dentro das fases

- T001 → T002 → T003 e T004
- T005, T006 e T007 → T008
- T009 → T010 → T011 → T012 → T013
- T014 → T015
- T016 → T017 e T018 → T019 → T020 → T021 → T022

### Oportunidades de paralelismo

- **Setup**: T003 e T004
- **Foundational**: T005, T006 e T007
- **US1, US2 e US4**: nenhuma; as tarefas se encadeiam ou mudam os mesmos arquivos
- **US3**: depois de T016, T017 e T018 mexem em arquivos diferentes
- **Polish**: T024 pode ser feita durante T025

### Exemplo: Foundational

```text
T005 em src/format/
T006 em src/settings/settings.ts
T007 em src/components/Garland.tsx
```

### Exemplo: US3, depois de T016

```text
T017 em src/settings/storage.ts
T018 em src/auction/auction.ts
```

---

## Implementation Strategy

1. **MVP**: Setup, Foundational e US1. Parar e validar um item completo com as configurações padrão.
2. **Uso no evento**: US2 permite corrigir erros e leiloar vários itens.
3. **Adaptação**: US3 traz valores e tempo próprios.
4. **Proteção**: US4 evita perder um lance ao recarregar.
5. **Fechamento**: README e validação completa.

Testes, lint e build passam ao fim de cada fase. Cada história que muda telas passa por revisão e depois pelo QA no
navegador.

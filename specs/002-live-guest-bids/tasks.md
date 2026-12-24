---

description: "Tarefas de implementação do Leilão de Natal v2"
---

# Tasks: Leilão de Natal v2, com lances pelo celular

**Input**: Design documents from `/specs/002-live-guest-bids/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: obrigatórios (constituição, princípio II). Cada tarefa marcada com **TDD** inclui o teste e o código: escrever o
teste, vê-lo falhar pelo motivo esperado, implementar o mínimo e refatorar. Teste e código vão no mesmo commit. Só
configuração e estilo visual dispensam teste. A suíte nunca usa a rede nem a chave real.

**Organization**: tarefas agrupadas por história, para entregar e testar uma de cada vez.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode ser feita em paralelo (arquivos diferentes, sem depender de tarefa aberta)
- **[Story]**: história da especificação (US1 a US4)

**Antes de começar**: a 001 precisa estar na `main`, e esta branch, atualizada com ela. Em todas as tarefas, os arquivos e os
testes da v1 em `src/` não podem ser alterados (FR-001 e FR-002).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: permitir código de servidor e o Ably sem mudar a v1

- [X] T001 Retirar `output: "export"` de `next.config.ts` e acrescentar o script `start` (`next start`) ao `package.json`. Confirmar que `npm run build` mostra `/` como estática (`○`) e que `npm test` passa sem mudar testes. Trocar o uso de `out/` por `npm run build` e `npm start` em `specs/001-live-auction/quickstart.md`
- [X] T002 Adicionar as dependências `@ably/pubsub-device` e `@ably/pubsub-server` 3.4 (no lugar do `ably` 2.30, recusado pela conta, conforme `research.md`) em `package.json` e `package-lock.json`, e a linha `ABLY_API_KEY=appId.keyId:keySecret` em `.env.example`, sem apagar o que já existir. Confirmar com `git check-ignore .env.local` que o arquivo real é ignorado, sem abri-lo

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: sala, mensagens, permissão e canal usados por todas as histórias

**⚠️ CRITICAL**: nenhuma história começa antes do fim desta fase

- [X] T003 [P] TDD em `src/v2/rules/roomCode.test.ts` e `src/v2/rules/roomCode.ts`: gerar, normalizar e validar o código, "4 caracteres de `ABCDEFGHJKMNPQRSTUVWXYZ23456789`; convertido para maiúsculas antes de validar", com `crypto.getRandomValues`
- [X] T004 [P] TDD em `src/v2/rules/messages.test.ts` e `src/v2/rules/messages.ts`: tipos `RoomState`, `BidRequest` e `Sync`, e validação de conteúdo desconhecido conforme `contracts/messages.md`, que devolve a mensagem ou nada. `requestId`: "Texto de 1 a 64 caracteres"; `turn`: "Inteiro maior ou igual a zero"; `name`: "De 1 a 20 caracteres depois de tirar os espaços das pontas"
- [X] T005 [P] TDD em `src/app/api/v2/ably-token/route.test.ts` e `src/app/api/v2/ably-token/route.ts`: `GET` conforme `contracts/token-route.md`. `clientId`: "de 1 a 64 caracteres entre letras, algarismos, `-` e `_`", o que recusa `*`. Cobrir 200, 400, 500 sem chave e com chave malformada, `Cache-Control: no-store` em todas, a permissão exata em `leilao:*` e a ausência do segredo nas respostas. Usar chave falsa e ambiente `node` no teste
- [X] T006 [P] TDD em `src/v2/storage.test.ts` e `src/v2/storage.ts`: `leilao-v2:guest-id` (`guest-` e UUID) e `leilao-v2:guest-name` no `localStorage`; `leilao-v2:host-id` (`host-` e UUID) no `sessionStorage`. Conteúdo ausente ou inválido é refeito, e erro de acesso não interrompe a página
- [X] T007 Criar em `src/v2/room/channel.ts` as interfaces do anfitrião (publicar estado; receber `bid` e `sync` com o `clientId` do autor; contar convidados; saber se há outro anfitrião) e do convidado (enviar `bid` e `sync`; receber estado e presença do anfitrião), ambas com situação da conexão, erro de permissão e encerramento. Criar em `src/v2/room/fakeChannel.ts` uma versão em memória que liga várias telas no mesmo teste e simula queda, atraso e repetição (depende de T004)
- [X] T008 TDD em `src/v2/room/ablyChannel.test.ts` e `src/v2/room/ablyChannel.ts`, com o módulo `@ably/pubsub-device` simulado: canais `leilao:<sala>:estado` e `leilao:<sala>:lances`, modos limitados ao papel, `authUrl` para `/api/v2/ably-token`, presença por papel, descarte de `state` cujo autor não comece com `host-`, `queueMessages: false` para não enfileirar sem conexão, e `sync` ao conectar sem retomar a sessão. Só este arquivo e a rota importam o SDK do Ably (depende de T007)

**Checkpoint**: regras, permissão e canal prontos e testados sem rede

---

## Phase 3: User Story 1 - Leilão com lances pelo celular (Priority: P1) 🎯 MVP

**Goal**: criar a sala, entrar pelo celular e disputar um item até o fim, com os valores e o tempo padrão

**Independent Test**: cenários 1 a 3 do `quickstart.md`, com um computador e dois celulares

- [X] T009 [P] [US1] TDD em `src/v2/rules/hostAuction.test.ts` e `src/v2/rules/hostAuction.ts`: estado `HostAuction` e reducer puro com `tick`, `start`, `rename` e `bid`, conforme `data-model.md`. Toda ação confere primeiro o fim do tempo. `bid` só vale com as quatro condições de aceitação. Cobrir dois pedidos com o mesmo `turn`, pedido repetido, valor fora da lista, pedido depois do fim, líder, "Os 10 últimos `requestId` aceitos" e as mudanças de `turn`. Incluir a função que monta o `RoomState`, com o tempo restante
- [X] T010 [P] [US1] TDD em `src/v2/rules/guestView.test.ts` e `src/v2/rules/guestView.ts`: receber `RoomState`, "aceito se a `session` for nova ou se `version` for maior que a atual"; término calculado no recebimento; pedido pendente aceito, recusado ou não confirmado "Depois de 3 segundos"; botões disponíveis e textos de `contracts/ui.md`. Cobrir relógio do celular errado e recusa quando o lance volta ao mesmo valor
- [X] T011 [US1] TDD em `src/v2/components/CreateRoom.test.tsx`, `src/v2/components/CreateRoom.tsx` e `src/app/v2/page.tsx`: botão "Criar leilão" que gera o código e leva a `/v2/host/[sala]` (depende de T003)
- [X] T012 [US1] TDD em `src/v2/components/HostApp.test.tsx`, `src/v2/components/HostApp.tsx`, `src/v2/components/HostScreen.tsx` e `src/app/v2/host/[sala]/page.tsx`: ligar reducer, relógio e canal; mostrar sala, endereço completo, número de convidados, item, lance, líder, tempo e "Iniciar leilão". Publicar o estado a cada mudança e em resposta a `sync`; nome do item e `sync` "no máximo uma publicação a cada 300 ms"; nada publicado só pela passagem do tempo. Código inválido mostra a mensagem e o link para `/v2` (depende de T007, T008 e T009)
- [X] T013 [US1] TDD em `src/v2/components/GuestApp.test.tsx`, `src/v2/components/GuestApp.tsx`, `src/v2/components/GuestScreen.tsx` e `src/app/v2/sala/[sala]/page.tsx`: entrada com "Seu nome", tela do leilão, envio do lance com `requestId` e `turn`, botões bloqueados durante o envio e avisos do resultado. O código inválido tem o mesmo tratamento de T012 (depende de T006, T007, T008 e T010)
- [X] T014 [US1] Escrever em `src/v2/components/room.test.tsx` os oito cenários de aceitação da US1 com um anfitrião e dois convidados no canal falso e relógio simulado; corrigir o que falhar (depende de T012 e T013)
- [X] T015 [US1] Criar `src/v2/components/CreateRoom.module.css`, `src/v2/components/HostScreen.module.css` e `src/v2/components/GuestScreen.module.css` com as cores e fontes da v1 e as medidas de `contracts/ui.md`: anfitrião sem rolagem em 1280 × 720; convidado sem rolagem em 375 × 667 e sem rolagem horizontal em 320 px; nomes longos sem cobrir outros elementos; contraste mínimo de 4,5:1, ou 3:1 em texto grande

**Checkpoint**: uma disputa completa entre celulares funciona

---

## Phase 4: User Story 2 - Conduzir vários itens (Priority: P2)

**Goal**: pausar, desfazer e resetar, com os celulares acompanhando

**Independent Test**: cenário 4 do `quickstart.md`

- [X] T016 [US2] TDD em `src/v2/rules/hostAuction.test.ts` e `src/v2/rules/hostAuction.ts`: `pause`, `undo` e `reset` conforme `data-model.md`. `undo` devolve o líder anterior e não muda o tempo; `reset` mantém os ajustes. Cobrir pedido em trânsito recusado depois de cada ação
- [X] T017 [US2] TDD em `src/v2/components/HostApp.test.tsx`, `src/v2/components/HostApp.tsx`, `src/v2/components/HostScreen.tsx` e `src/v2/components/HostScreen.module.css`: Pausar/Continuar, Desfazer e Resetar com textos e disponibilidade da v1, e confirmação do navegador ao sair só com lance registrado
- [X] T018 [US2] Acrescentar a `src/v2/components/room.test.tsx` os três cenários de aceitação da US2, conferindo as telas do anfitrião e dos convidados; corrigir o que falhar (depende de T017)

**Checkpoint**: vários itens podem ser leiloados na mesma sala

---

## Phase 5: User Story 3 - Recuperar-se de quedas de conexão (Priority: P3)

**Goal**: ninguém dá lances sem saber que não chegam, e quem volta vê a situação atual

**Independent Test**: cenários 5, 6, 7 e 9 do `quickstart.md`

- [X] T019 [US3] TDD em `src/v2/rules/guestView.test.ts`, `src/v2/rules/guestView.ts`, `src/v2/components/GuestApp.test.tsx`, `src/v2/components/GuestApp.tsx` e `src/v2/components/GuestScreen.tsx`: "Reconectando…", "Aguardando o anfitrião…" e erro de permissão, com lances indisponíveis; pedido pendente na queda não é reenviado; nome e identificador mantidos ao recarregar
- [X] T020 [US3] TDD em `src/v2/components/HostApp.test.tsx`, `src/v2/components/HostApp.tsx` e `src/v2/components/HostScreen.tsx`: perda de conexão pausa a contagem, com aviso; a volta publica o estado e não retoma sozinha; sala com outro `host-id` presente mostra "Tentar de novo" e não publica; recarregar a mesma aba não é tratado como outro anfitrião; erro de permissão com a mensagem do contrato
- [X] T021 [US3] Acrescentar a `src/v2/components/room.test.tsx` os cenários de aceitação 1 a 4 da US3 e os casos de borda de repetição, sala vazia e dois anfitriões; corrigir o que falhar (depende de T019 e T020)
- [X] T028 [US3] TDD em `src/v2/components/RoomQrCode.test.tsx`, `src/v2/components/RoomQrCode.tsx`, `src/v2/components/HostScreen.tsx` e `src/v2/components/HostScreen.module.css`: QR code do endereço da sala com `qrcode.react` 4.2 (acrescentar a `package.json` e `package-lock.json`), com as medidas, a margem e o nome acessível de `contracts/ui.md`. Testar o endereço codificado, o nome acessível e a troca de tamanho entre leilão parado e em disputa. Conferir, decodificando uma captura da tela em 1280 × 720 nos dois tamanhos, que ele abre `/v2/sala/[sala]` (depende de T020, que muda a mesma tela)

**Checkpoint**: quedas de qualquer lado não produzem lances errados

---

## Phase 6: User Story 4 - Ajustar valores e tempo (Priority: P4)

**Goal**: configurar a v2 sem afetar a v1

**Independent Test**: cenário 8 do `quickstart.md`

- [X] T022 [P] [US4] TDD em `src/v2/storage.test.ts` e `src/v2/storage.ts`: ler e gravar `leilao-v2:settings` com a validação e os padrões de `src/settings/settings.ts`, importados sem modificar
- [X] T023 [P] [US4] TDD em `src/v2/rules/hostAuction.test.ts` e `src/v2/rules/hostAuction.ts`: `addBidValue`, `removeBidValue` e `setTotal` com as regras da 001. Só uma mudança efetiva de tempo muda `turn`
- [X] T024 [US4] TDD em `src/v2/components/HostApp.test.tsx`, `src/v2/components/HostApp.tsx` e `src/v2/components/room.test.tsx`: abrir Configurações pausa a contagem e reaproveita `src/components/SettingsScreen.tsx` sem modificar; se as propriedades dele não servirem, criar `src/v2/components/HostSettings.tsx`. Cobrir os dois cenários da US4: botões novos nos celulares e ajustes separados dos da v1 (depende de T022 e T023)

**Checkpoint**: as quatro histórias funcionam

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T025 [P] Acrescentar ao `README.md`, em pt-BR, como usar a v2 no evento, como criar a chave do Ably, onde colocá-la (`.env.local` e variáveis de ambiente da Vercel) e o limite de segurança da seção 9 de `research.md`
- [X] T026 Executar as verificações automáticas de `specs/002-live-guest-bids/quickstart.md`, a busca pela chave nos arquivos do navegador e a conferência de que `/` continua estática e não carrega o Ably; repetir os cenários de `specs/001-live-auction/quickstart.md`
- [ ] T027 (dono) Validar com a chave real e ao menos dois celulares os cenários de `specs/002-live-guest-bids/quickstart.md`, em uma prévia da Vercel com `ABLY_API_KEY` cadastrada (login da prévia: ver a Preparação do quickstart), e conferir o consumo no painel do Ably

---

## Dependencies & Execution Order

### Entre fases

```text
001 na main → Setup → Foundational → US1 (MVP) → US2 → US3 → US4 → Polish
```

US2, US3 e US4 dependem só da US1, mas mudam os mesmos arquivos (`hostAuction.ts`, `HostApp.tsx` e `room.test.tsx`). Fazê-las
em sequência evita conflitos.

### Dentro das fases

- T001 → T002
- T004 → T007 → T008; T003, T005 e T006 são independentes
- T009 e T010 → T012 e T013 → T014 → T015; T011 depende só de T003
- T016 → T017 → T018
- T019 e T020 → T021; T020 → T028
- T022 e T023 → T024

### Oportunidades de paralelismo

- **Foundational**: T003, T004, T005 e T006
- **US1**: T009 e T010; depois, T011, T012 e T013 mexem em arquivos diferentes
- **US3**: T019 e T020 mexem em arquivos diferentes, mas a fase é mais simples em sequência
- **US4**: T022 e T023
- **US2**: nenhuma
- **Polish**: T025 durante T026

### Exemplo: Foundational

```text
T003 em src/v2/rules/roomCode.ts
T004 em src/v2/rules/messages.ts
T005 em src/app/api/v2/ably-token/route.ts
T006 em src/v2/storage.ts
```

---

## Implementation Strategy

1. **MVP**: Setup, Foundational e US1. Parar e testar com a chave real e dois celulares, porque a entrega de mensagens, a
   presença e a reconexão ainda não foram verificadas com o Ably de verdade.
2. **Uso no evento**: US2 e US3. Sem elas, não há como corrigir um lance nem lidar com celulares que perdem a rede.
3. **Adaptação**: US4 traz valores e tempo próprios.
4. **Fechamento**: README, regressão da v1 e validação do dono.

Testes, lint e build passam ao fim de cada fase. Cada história que muda telas passa por revisão e depois pelo QA no
navegador.

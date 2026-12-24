# Implementation Plan: Leilão de Natal v2, com lances pelo celular

**Branch**: `002-live-guest-bids` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-live-guest-bids/spec.md`

## Summary

A tela do anfitrião guarda o leilão e decide tudo. Os celulares enviam pedidos de lance por um canal do Ably e recebem o
estado completo por outro. O servidor só emite permissões temporárias para o Ably; não guarda dados do leilão. A v1
continua em `/`, sem mudança. Decisões e motivos em [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 6.0 estrito, Node.js 24 (24.15 ou mais novo), como na v1

**Primary Dependencies**: Next.js 16.5 (App Router), React 19.3 e, como dependências novas, o SDK do Ably
(`@ably/pubsub-device` 3.4 no navegador e `@ably/pubsub-server` 3.4 na rota de token) e `qrcode.react` 4.2 na tela do
anfitrião

**Storage**: `localStorage`, com chaves `leilao-v2:`; `sessionStorage` para identificar a aba do anfitrião. Sem banco

**Testing**: Vitest com jsdom, Testing Library e relógio simulado; canal falso no lugar do Ably; QA no navegador

**Target Platform**: anfitrião em TV ou notebook, convidados em navegadores de celular; hospedagem na Vercel

**Project Type**: aplicação web, com uma única rota de servidor

**Performance Goals**: lance aceito visível em todas as telas em até 1 s; estado atual em até 3 s para quem entra

**Constraints**: plano gratuito do Ably; chave só no servidor; nenhuma mudança na v1

**Scale/Scope**: uma festa, cerca de 30 convidados por sala, três telas e uma rota

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio (v2.0.0) | Situação |
|--------------------|----------|
| I. Static and Single-Device | OK pela exceção de `/v2`: uma rota que só emite tokens, sem dados do leilão no servidor |
| II. Test-First | OK: regras puras e canal falso permitem testar sem rede |
| III. Trustworthy Bids and Timer | OK: um só aparelho decide; tempo pelo relógio; regras sem React, DOM ou Ably |
| IV. Faithful and Accessible Interface | OK: cores, fontes e festão da v1. Não há protótipo do celular; o contrato de interface o substitui |
| V. Simplicity | OK: um SDK, em dois pacotes, justificado em [research.md](./research.md#2-ably) |
| Technical Constraints | OK: `/` continua estática e sem depender da internet depois de aberta |

A v2 contrariava a versão 1.1.0. O dono aprovou a emenda 2.0.0 em 2026-12-24; ela está nesta branch, na constituição e em
`.claude/kit.md`, e chega à `main` junto com a v2.

## Design

### Papéis e canais

| Canal | Quem publica | Quem recebe | Presença |
|-------|--------------|-------------|----------|
| `leilao:<sala>:estado` | Anfitrião | Convidados | Anfitrião entra; convidados observam |
| `leilao:<sala>:lances` | Convidados | Anfitrião | Convidados entram; anfitrião observa e conta |

Mensagens e regras de aceitação: [contracts/messages.md](./contracts/messages.md).

### Fluxo de um lance

1. O convidado toca no botão. O celular envia o valor, um identificador do pedido e o **turno** que estava vendo, e
   bloqueia os botões até a resposta.
2. O anfitrião aceita se a contagem está rodando, o valor está na lista e o turno ainda é o atual. O aceite soma o valor,
   muda o turno e reinicia a contagem.
3. O anfitrião publica o estado completo, com os últimos pedidos aceitos. O celular descobre aí se o lance entrou ou se
   outro chegou antes. Uma recusa não gera mensagem.
4. Sem resposta em 3 segundos, o celular libera os botões e avisa que o lance não foi confirmado.

O turno muda a cada lance, desfazer, resetar, iniciar, pausar, mudança de tempo e encerramento. Por isso, um pedido
repetido ou atrasado nunca é aceito, mesmo que o valor do lance volte a ser o mesmo depois de desfazer.

### Entrada, queda e volta

- Ao se conectar sem retomar a sessão anterior, o celular envia `sync`, e o anfitrião publica o estado de novo. Pedidos
  próximos são atendidos com uma só publicação.
- O celular também envia `sync` ao voltar a se conectar depois de uma queda e quando a página volta a ficar visível. Numa
  sessão retomada ou numa página congelada, o estado chega com atraso, e o término calculado a partir dele ficaria
  adiante do anfitrião (SC-004). A resposta, com versão maior, corrige o prazo.
- Limite aceito: numa trava curta da rede que o SDK não percebe, com a página visível, um `state` atrasado adianta o
  relógio do celular até a próxima publicação; só a exibição é afetada, porque o anfitrião decide o aceite e o fim.
- Limite aceito: um toque feito antes de o celular perceber a queda já foi entregue ao SDK, que o reenvia na volta. O turno
  o recusa se o leilão mudou; se nada mudou, ele entra quando chega, como qualquer lance que chega antes do fim.
- Cada tela mostra o estado da própria conexão. O celular bloqueia os lances sem conexão, sem anfitrião presente ou sem
  estado recebido, e nunca enfileira pedidos.
- Se o anfitrião percebe que perdeu a conexão com a contagem rodando, ela pausa. Na volta, o estado é publicado e a
  contagem não retoma sozinha. Sem conexão, ela não pode ser iniciada.
- Ao abrir, o anfitrião só entra em uma sala sem outro anfitrião; senão, mostra a sala ocupada, com "Tentar de novo".
- **Um só anfitrião conduz: entre dois, fica o que assumiu a sala por último.** A presença de cada um leva o horário em que
  assumiu (`since`), pela hora do Ably, porque os relógios dos aparelhos diferem.
  Quem volta de uma queda só publica depois de ver a presença atualizada e, se outro tiver assumido depois, sai da sala e mostra a sala ocupada; o leilão dele fica em memória, pausado. Se dois entrarem juntos, o mesmo
  critério deixa um só. Com horários iguais, decide o identificador.
- Quem conduz publica o estado de novo quando outro anfitrião entra ou sai da presença. Antes de perceber a queda, o SDK
  ainda aceita o que o anfitrião publica e reenvia na volta, mesmo com a fila desligada e antes de o canal anexar;
  a nova publicação corrige os celulares.
- Limite aceito: entre esse reenvio e a correção (a volta de quem caiu à presença mais o intervalo de 300 ms entre
  publicações), os celulares mostram o estado antigo e, se ele não for de contagem rodando, ficam sem dar lance.
- O identificador fica na aba, e uma recarga o mantém. A aba duplicada recebe uma cópia do armazenamento: enquanto a página
  está aberta, uma marca no `sessionStorage` indica o identificador em uso, e a cópia que a encontra cria outro. Se o
  navegador fechar a página sem avisar (travamento), a marca fica, e a volta mostra a sala ocupada até a presença antiga sair.
  Uma aba duplicada sem a marca (a original deixou a tela do anfitrião antes) usa o mesmo identificador; ainda assim, entre
  as duas fica a que assumiu a sala por último.

### Tempo

O anfitrião usa o relógio, como na v1. O estado leva o tempo restante, e cada celular calcula o próprio término ao
recebê-lo. Ao chegar a zero, o celular bloqueia os lances e espera o anfitrião confirmar o encerramento.

### Convivência com a v1

- `next.config.ts` perde `output: "export"`. No teste feito para este plano, `/` continuou estática e não carregou código
  do Ably.
- `package.json` ganha o script `start`, que substitui o uso de `out/` na conferência sem internet da v1.
- A v2 importa sem modificar: `Garland`, `format.ts`, a validação de `settings.ts` e as cores globais. As regras do leilão
  ficam em `src/v2/`, sem depender do reducer da v1.

## Project Structure

### Documentation (this feature)

```text
specs/002-live-guest-bids/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── messages.md
│   ├── token-route.md
│   └── ui.md
└── tasks.md             # criado por /speckit-tasks
```

### Source Code (repository root)

```text
.env.example                       # ABLY_API_KEY
next.config.ts                     # sem export estático
package.json                       # pacotes do Ably e script start
src/
├── app/
│   ├── api/v2/ably-token/route.ts # emite o TokenRequest
│   └── v2/
│       ├── page.tsx               # criar leilão
│       ├── host/[sala]/page.tsx
│       └── sala/[sala]/page.tsx
└── v2/
    ├── rules/                     # puro, sem React, DOM ou Ably
    │   ├── roomCode.ts            # gerar, normalizar e validar
    │   ├── hostAuction.ts         # reducer do anfitrião e aceitação de lances
    │   ├── guestView.ts           # estado recebido, pedido pendente e tempo local
    │   ├── messages.ts            # tipos e validação das mensagens
    │   ├── alert.ts               # tempo restante a partir do qual o relógio entra em alerta
    │   └── roomTexts.ts           # textos das telas da sala
    ├── room/
    │   ├── channel.ts             # interface usada pelas telas
    │   ├── ablyChannel.ts         # única parte que importa o Ably
    │   └── fakeChannel.ts         # usado só nos testes
    ├── storage.ts                 # chaves leilao-v2:
    └── components/                # telas, com CSS Modules
```

Os testes ficam ao lado de cada arquivo.

**Structure Decision**: tudo da v2 em `src/app/v2/`, `src/app/api/v2/` e `src/v2/`. A interface em `room/channel.ts` tem
dois usos presentes: o Ably e o canal falso dos testes.

## Complexity Tracking

Pontos que exigiram a emenda 2.0.0 ou que acrescentam complexidade:

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Serviço externo e vários aparelhos (I) | É o pedido: lances pelo celular em tempo real | Um só aparelho é a v1, que continua disponível |
| Rota de servidor (I) | A chave do Ably não pode ir para o navegador | Chave em `NEXT_PUBLIC_` ficaria pública, e o dono a proibiu |
| Fim do export estático | Rota de token e salas criadas em tempo de uso | Um projeto separado duplicaria o visual, e o dono pediu neste |
| SDK do Ably (`@ably/pubsub-device` e `@ably/pubsub-server`) | Conexão, reconexão e presença prontas | A Vercel não mantém conexão entre aparelhos sem outro serviço, e o dono escolheu o Ably |
| `qrcode.react` | QR code em SVG gerado no navegador, sem outras dependências | Escrever o gerador seria mais código; um serviço de imagens receberia o endereço da sala |

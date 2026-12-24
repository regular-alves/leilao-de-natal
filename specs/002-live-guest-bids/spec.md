# Feature Specification: Leilão de Natal v2, com lances pelo celular

**Feature Branch**: `002-live-guest-bids`

**Created**: 2026-12-24

**Status**: Implementada; falta a validação do dono (T027). Plano em [plan.md](./plan.md)

**Input**: pedido do dono: criar em `/v2` uma segunda versão do leilão, em que os convidados dão lances em tempo real
pelo celular, usando o Ably (plano gratuito) como canal de mensagens. A versão atual não pode mudar.

## Leia antes de começar

Hoje o site tem uma única versão, em `/`: uma pessoa conduz o leilão e registra os lances em um só aparelho. Na v2, a TV
ou o notebook do anfitrião mostra o leilão, e cada convidado dá lances no próprio celular.

O pedido define rotas, Ably, variáveis de ambiente e convivência com a v1. Ele **não** define as regras do leilão na v2.
Para essas, esta spec usa as da v1 com o mínimo de mudanças; cada escolha está em [Assumptions](#assumptions) e pode ser
revista com o dono.

### Conflitos com o projeto atual

1. **Constituição**: resolvido. A versão 1.1.0 proibia servidor, serviço externo e vários aparelhos. O dono aprovou em
   2026-12-24 a emenda 2.0.0, que abre exceção para `/v2` e mantém as regras da v1. Ela está nesta branch, assim como o
   ajuste em `.claude/kit.md`.
2. **`next.config.ts`** usa `output: "export"`, que só gera arquivos estáticos. A rota de token depende da requisição e
   os códigos de sala só existem em tempo de uso, então essa opção precisa sair. A página da v1 deve continuar gerada no
   build e funcionando sem internet depois de aberta. O build deixa de criar `out/`: revise o que depende dessa pasta,
   como o `quickstart.md` da 001.
3. **Dependência nova**: a SDK do Ably, justificada em [research.md](./research.md#2-ably).

### Estado do código em 2026-12-24

- Next.js 16 com App Router, TypeScript estrito, CSS Modules e Vitest. Código em inglês, textos da tela em pt-BR.
- A spec da v1 é `specs/001-live-auction/`. Nesta data, na branch `001-live-auction`, ela está completa (T001 a T025),
  inclusive desfazer, resetar, configurações e aviso ao sair. Comece a v2 depois do merge da 001.
- Úteis para a v2: `src/components/Garland.tsx` (festão), `src/format/format.ts` (reais e MM:SS), as cores em
  `src/app/globals.css` e, como modelo de regras puras, `src/auction/auction.ts`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Leilão com lances pelo celular (Priority: P1)

O anfitrião cria uma sala na TV. Os convidados abrem o endereço no celular, informam o nome e dão lances. Todos veem o
mesmo item, lance, líder e tempo, até o encerramento.

**Why this priority**: é a razão de existir da v2.

**Independent Test**: com um computador e dois celulares, criar a sala, entrar com dois nomes, disputar um item e conferir
o vencedor nas três telas.

**Acceptance Scenarios**:

1. **Given** a página `/v2`, **When** o anfitrião toca em "Criar leilão", **Then** um código curto é gerado e ele vai para
   `/v2/host/[sala]`, que mostra em destaque o código e o endereço para os convidados.
2. **Given** o endereço `/v2/sala/[sala]` aberto em um celular, **When** o convidado informa o nome e entra, **Then** vê o
   item, o lance atual, o líder, o tempo e os botões de lance, e o anfitrião vê o número de convidados aumentar.
3. **Given** o leilão parado, **When** o anfitrião toca em Iniciar, **Then** a contagem começa em todas as telas e os
   botões de lance ficam disponíveis nos celulares.
4. **Given** lance de R$ 20 e a contagem rodando, **When** Ana toca em R$ 30, **Then** todas as telas mostram R$ 30, "Ana"
   como líder e a contagem reiniciada no tempo total.
5. **Given** lance de R$ 20, **When** Ana e Beto tocam em R$ 25 quase juntos, **Then** só o primeiro lance a chegar ao
   anfitrião é aceito, o atual passa a R$ 25, e o outro convidado é avisado de que o lance mudou.
6. **Given** Ana na liderança com R$ 30, **When** o tempo acaba, **Then** todas as telas mostram "Arrematado por Ana!" e
   R$ 30, e nenhum lance é mais aceito.
7. **Given** nenhum lance, **When** o tempo acaba, **Then** todas as telas mostram "Encerrado sem lances".
8. **Given** um leilão em andamento, **When** um convidado entra na sala, **Then** ele vê a situação atual em até 3
   segundos, sem esperar o próximo lance.

---

### User Story 2 - Conduzir vários itens (Priority: P2)

O anfitrião pausa, continua, desfaz um lance e reseta para o próximo item, e os celulares acompanham.

**Why this priority**: permite corrigir erros e leiloar mais de um item na mesma sala.

**Independent Test**: com um celular conectado, usar cada controle do anfitrião e conferir as duas telas.

**Acceptance Scenarios**:

1. **Given** a contagem rodando, **When** o anfitrião pausa, **Then** os celulares mostram "Pausado" e não permitem lances.
2. **Given** lances de Ana (R$ 10) e depois Beto (R$ 15), **When** o anfitrião toca em Desfazer, **Then** voltam R$ 10 e
   Ana na liderança em todas as telas, sem mudar o tempo.
3. **Given** um leilão encerrado, **When** o anfitrião toca em Resetar leilão, **Then** item, lance e líder são limpos, o
   tempo volta ao total, parado, e os convidados continuam na sala.

---

### User Story 3 - Recuperar-se de quedas de conexão (Priority: P3)

Convidados e anfitrião sabem quando há problema de conexão, e quem volta recebe a situação atual. O QR code na tela do
anfitrião, pedido pelo dono em 2026-12-24, facilita a entrada e a volta à sala.

**Why this priority**: celulares bloqueiam a tela e mudam de rede; sem isso, alguém daria lances sem saber que não chegam.

**Independent Test**: desligar e religar a rede de um celular e, depois, a do anfitrião durante um leilão.

**Acceptance Scenarios**:

1. **Given** um celular sem rede, **When** a conexão cai, **Then** a tela avisa "Reconectando…" e os botões de lance ficam
   indisponíveis.
2. **Given** um celular que se reconecta, **When** a conexão volta, **Then** ele mostra a situação atual, e nenhum lance
   tocado durante a queda é enviado depois.
3. **Given** um celular recarregado, **When** o convidado volta à sala, **Then** o nome já está preenchido e ele é
   reconhecido como a mesma pessoa.
4. **Given** convidados na sala, **When** o anfitrião sai ou perde a conexão, **Then** os celulares avisam que o anfitrião
   está desconectado e não permitem lances.
5. **Given** a tela do anfitrião aberta, **When** um convidado aponta a câmera do celular para o QR code, **Then** o celular
   abre a sala, pedindo o nome.

---

### User Story 4 - Ajustar valores e tempo (Priority: P4)

O anfitrião define os incrementos dos lances e o tempo da contagem, como na v1.

**Why this priority**: os valores padrão já permitem usar a v2.

**Independent Test**: mudar valores e tempo, conferir os botões no celular, recarregar o anfitrião e conferir os ajustes.

**Acceptance Scenarios**:

1. **Given** os valores padrão e nenhum lance, **When** o anfitrião adiciona R$ 15, **Then** o botão R$ 15 aparece nos
   celulares.
2. **Given** ajustes feitos na v2, **When** o anfitrião abre a v1 no mesmo navegador, **Then** a v1 mantém os próprios
   ajustes, e vice-versa.

### Edge Cases

- **Lance que chega depois do fim**: vale a hora em que chega ao anfitrião. Se o tempo acabou, é recusado.
- **Toque duplo ou mensagem repetida**: o mesmo toque nunca conta duas vezes.
- **Relógio errado no celular**: a contagem mostrada não depende de o relógio do celular estar certo.
- **Anfitrião em segundo plano ou suspenso**: o tempo real decorrido conta, como na v1.
- **Anfitrião sem rede**: a contagem pausa sozinha, para o item não ser arrematado enquanto ninguém consegue dar lances.
- **Sala inexistente ou sem anfitrião**: o celular avisa que aguarda o anfitrião; não mostra um leilão vazio.
- **Dois anfitriões na mesma sala**: a segunda aba avisa que a sala já está sendo conduzida e não assume o controle.
- **Dois convidados com o mesmo nome**: são pessoas diferentes para o sistema.
- **Mensagem malformada, valor fora da lista ou nome longo demais**: é ignorada ou recusada, sem quebrar a tela.
- **Código de sala inválido no endereço**: mensagem em pt-BR com um caminho de volta para `/v2`.
- **Chave do Ably ausente ou limite do plano atingido**: as telas mostram um erro compreensível, sem dados internos.

## Requirements *(mandatory)*

### Functional Requirements

**Convivência com a v1 (definido pelo dono)**

- **FR-001**: O comportamento e o visual da versão atual MUST NOT mudar, e os testes dela MUST continuar passando sem
  alteração.
- **FR-002**: Páginas, componentes e regras da v2 MUST ficar em pastas próprias. Componentes visuais existentes podem ser
  reaproveitados, sem modificação.
- **FR-003**: Todas as chaves de `localStorage` da v2 MUST começar com `leilao-v2:`.
- **FR-004**: O código da v2 MUST seguir a estrutura, a linguagem e o estilo do projeto, com interface em pt-BR.

**Rotas (definido pelo dono)**

- **FR-005**: `/v2` MUST ter o botão "Criar leilão", que gera um código curto de sala e redireciona para o anfitrião.
- **FR-006**: `/v2/host/[sala]` MUST ser a tela para TV ou notebook, com os controles do leilão.
- **FR-007**: `/v2/sala/[sala]` MUST ser a tela do convidado, feita para celular.
- **FR-026**: Cada botão de lance do convidado MUST mostrar o total depois do lance, ou seja, o lance atual mais o
  incremento configurado, e acompanhar cada mudança do lance atual. Com R$ 10 e incrementos de 5, 10 e 20, os botões são
  R$ 15, R$ 20 e R$ 30.
- **FR-008**: `/api/v2/ably-token` MUST receber `clientId` e devolver um TokenRequest do Ably criado com `ABLY_API_KEY`, sem
  cache, com permissão de `publish`, `subscribe` e `presence` apenas em `leilao:*`.

**Segredo e ambiente (definido pelo dono)**

- **FR-009**: `ABLY_API_KEY` MUST ser lida só no servidor, em `/api/v2/ably-token`. MUST NOT existir variável
  `NEXT_PUBLIC_` para o Ably.
- **FR-010**: `.env.example` MUST conter `ABLY_API_KEY=appId.keyId:keySecret`, sem perder o que já existir.
- **FR-011**: Sem `ABLY_API_KEY`, a rota de token MUST responder com um erro claro, que não exponha segredos.
- **FR-012**: A rota de token MUST recusar `clientId` ausente, longo demais ou igual a `*`. No Ably, `*` permite assumir
  qualquer identidade.

**Regras do leilão**

- **FR-013**: A tela do anfitrião MUST ser a única a decidir o estado do leilão. Os celulares só enviam pedidos de lance
  e mostram o estado recebido.
- **FR-014**: Um lance MUST ser aceito só com a contagem rodando e se o lance atual ainda for o que o convidado via ao
  tocar. O lance aceito soma o incremento do botão, torna o convidado líder e reinicia a contagem.
- **FR-015**: O convidado MUST saber se o lance foi aceito ou recusado e, na recusa, o motivo.
- **FR-016**: O encerramento MUST mostrar "Arrematado por [nome]!" ou "Encerrado sem lances" em todas as telas.
- **FR-017**: O anfitrião MUST poder editar o item, iniciar, pausar, continuar, desfazer e resetar. Item, tempo, desfazer e
  resetar seguem as regras da 001, e desfazer devolve também o líder anterior.
- **FR-018**: O anfitrião MUST poder ajustar valores de lance e tempo com as validações e os padrões da 001. Só esses
  ajustes são salvos; o leilão em andamento não é.
- **FR-019**: Com lance registrado, o navegador do anfitrião MUST pedir confirmação antes de recarregar ou fechar.

**Sala e conexão**

- **FR-020**: A tela do anfitrião MUST mostrar o código, o endereço completo da sala e o número de convidados conectados.
- **FR-025**: A tela do anfitrião MUST mostrar um QR code que abre a tela do convidado daquela sala. Ele MUST ser gerado no
  navegador, sem enviar o endereço a outro serviço, e ficar maior com o leilão parado do que durante a disputa.
- **FR-021**: O convidado MUST informar um nome para entrar. O nome e um identificador aleatório ficam salvos no celular; o
  identificador, e não o nome, é o `clientId`.
- **FR-022**: Quem entra ou se reconecta MUST receber o estado completo em até 3 segundos.
- **FR-023**: As telas MUST mostrar quando estão sem conexão, e os celulares, quando o anfitrião está ausente. Nesses casos,
  os lances ficam indisponíveis e nenhum lance é guardado para envio posterior.
- **FR-024**: O tempo restante MUST ser calculado localmente em cada tela entre as mudanças de estado. A contagem MUST NOT
  gerar mensagens a cada segundo.

### Key Entities

- **Sala**: código curto, um anfitrião e os convidados conectados. Existe enquanto o anfitrião a mantém aberta.
- **Convidado**: identificador aleatório e nome.
- **Pedido de lance**: identificador único do pedido, convidado, incremento do botão e lance atual visto ao tocar.
- **Estado do leilão**: item, lance atual, líder, situação, tempo restante e valores disponíveis. É publicado pelo
  anfitrião por inteiro, com um número de versão, para que as telas descartem estados antigos.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Um convidado entra na sala e consegue dar um lance em até 30 segundos depois de abrir o endereço.
- **SC-002**: Em uma rede doméstica comum, um lance aceito aparece em todas as telas em até 1 segundo.
- **SC-003**: Em 100% dos testes com lances simultâneos, todas as telas terminam com o mesmo lance e o mesmo líder.
- **SC-004**: O tempo mostrado nos celulares difere do tempo do anfitrião em no máximo 1 segundo.
- **SC-005**: Uma festa com 30 convidados e 500 lances consome menos de 1% das mensagens mensais do plano gratuito e menos
  de 10% dos usuários ativos no mês.
- **SC-006**: A busca pelo valor da chave nos arquivos enviados ao navegador não encontra nada.
- **SC-007**: Todos os testes da v1 passam sem alteração.

## Notas técnicas

**Limites do plano gratuito**, consultados em 2026-12-24 ([limites](https://ably.com/docs/platform/pricing/limits),
[contagem](https://ably.com/docs/platform/pricing/message-counting)); confira de novo ao implementar:

- 500 usuários ativos por mês, contados por `clientId` ([plano gratuito](https://ably.com/docs/platform/pricing/free)).
- 6 milhões de mensagens por mês, 500 conexões, 500 canais e 200 membros de presença por canal.
- 500 mensagens por segundo na conta; 50 publicações por segundo por canal.
- Cada publicação conta uma vez, mais uma por assinante que a recebe. Presença também conta.

**Sugestões para o plano**, sem obrigação:

- Canais `leilao:<sala>:estado`, assinado por todos, e `leilao:<sala>:lances`, assinado só pelo anfitrião. Ambos são
  [cobertos por `leilao:*`](https://ably.com/docs/auth/capabilities). Assim, um lance com 30 convidados custa cerca de 35
  mensagens.
- Não dependa só do [`rewind`](https://ably.com/docs/channels/options/rewind) para quem entra depois: sem persistência, ele
  alcança 2 minutos. O anfitrião pode publicar o estado de novo quando alguém entra na presença.
- Envie o tempo restante, e não o horário de término, porque os relógios dos aparelhos diferem.
- A saída por queda abrupta leva [ao menos 15 segundos](https://ably.com/docs/presence-occupancy/presence) para aparecer na
  presença.
- O Ably hoje recomenda JWT para definir permissões, mas o dono pediu TokenRequest, que continua disponível.
- Pastas possíveis: `src/app/v2/`, `src/app/api/v2/ably-token/` e `src/v2/`.
- Regras em TypeScript puro, com testes antes do código e relógio simulado. Nos testes, substitua o Ably por um canal
  falso; a suíte não deve usar a rede nem a chave real.

**Ambiente**: `.env.local` já é ignorado pelo git, pela regra `.env*.local`. O arquivo `.env.example` traz a linha
de exemplo. O dono coloca o valor real no `.env.local` e nas variáveis de ambiente do projeto na Vercel.

## Assumptions

Escolhas feitas ao escrever a spec, por não constarem do pedido:

- **Lances só com a contagem rodando**. Na v1, um lance também inicia a contagem; na v2, um convidado poderia começar o
  leilão antes da hora.
- **O vencedor aparece pelo nome**, porque na v2 o sistema sabe quem deu o lance. Não há histórico de vencedores.
- **O líder pode aumentar o próprio lance**, como na v1, que não distingue quem oferta.
- **O anfitrião não dá lances** pela tela dele.
- **Recarregar o anfitrião começa um leilão novo na mesma sala**, como na v1.
- **Confiança entre convidados**: não há login, e o endereço do anfitrião não é protegido. Como todos os tokens têm a mesma
  permissão em `leilao:*`, alguém com conhecimento técnico poderia forjar mensagens ou gastar a cota. É aceitável em uma
  festa; para uso público, seriam necessárias permissões diferentes para anfitrião e convidado, emitidas pelo servidor.
- **Visual** igual ao da v1: cores, fontes e festão. Não há protótipo da tela de celular.
- **Fora do escopo**: login, pagamento, histórico, várias salas por anfitrião, banco de dados e notificações.

## Como começar

1. Confirme que a 001 foi concluída e está na `main`.
2. Atualize a branch `002-live-guest-bids` com a `main` e aponte `.specify/feature.json` para `specs/002-live-guest-bids`.
3. Revise as [Assumptions](#assumptions) com o dono e siga [tasks.md](./tasks.md), com `/kit:ciclo-story`.

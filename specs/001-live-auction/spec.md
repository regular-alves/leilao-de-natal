# Feature Specification: Leilão de Natal ao vivo

**Feature Branch**: `001-live-auction`

**Created**: 2026-12-24

**Status**: Draft

**Input**: Descrição do usuário: "Leilão de Natal: site em pt-BR para uma pessoa conduzir um leilão ao vivo em um único
aparelho, projetando a tela para o público." Referência visual: `docs/design/Main.dc.html` (telas Leilão e
Configurações). Onde o protótipo divergir desta especificação, vale esta especificação.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Conduzir o leilão de um item (Priority: P1)

O operador escreve o nome do item, inicia a contagem e registra cada lance do público tocando em um botão de valor. O
público acompanha na projeção o item, o lance atual e o tempo restante, até o leilão encerrar.

**Why this priority**: é o leilão em si. Com os valores e o tempo padrão, já permite conduzir um item do começo ao fim.

**Independent Test**: com as configurações padrão, escrever um item, dar lances, deixar o tempo acabar e conferir o lance
final e a mensagem de encerramento.

**Acceptance Scenarios**:

1. **Given** a página recém-aberta com as configurações padrão, **When** o operador olha a tela Leilão, **Then** vê o
   item vazio, o lance R$ 0, os botões + R$ 5, + R$ 10, + R$ 20 e + R$ 50, o tempo 01:00 parado e a barra cheia.
2. **Given** o leilão parado, **When** o operador toca em Iniciar, **Then** a contagem começa e o botão passa a Pausar.
3. **Given** lance de R$ 20 e 00:15 restantes, **When** o operador toca em + R$ 10, **Then** o lance passa a R$ 30 e a
   contagem recomeça em 01:00, rodando.
4. **Given** o leilão pausado em 00:40, **When** o operador toca em Continuar, **Then** a contagem segue de 00:40.
5. **Given** o leilão parado, ou pausado em 00:40, **When** o operador registra um lance, **Then** o valor é somado e a
   contagem passa a rodar a partir de 01:00.
6. **Given** um lance de R$ 30 e a contagem rodando, **When** o tempo chega a zero, **Then** aparece "Arrematado!", o
   lance continua visível e os botões de lance e de Iniciar/Pausar/Continuar ficam indisponíveis.
7. **Given** nenhum lance e a contagem rodando, **When** o tempo chega a zero, **Then** aparece "Encerrado sem lances" e
   nenhum lance é aceito.

---

### User Story 2 - Corrigir um lance e passar ao próximo item (Priority: P2)

O operador desfaz lances registrados por engano e, terminado um item, reseta o leilão para começar o próximo.

**Why this priority**: em um evento ao vivo, erros de toque são prováveis e há vários itens. Ainda assim, um item já pode
ser leiloado sem isso.

**Independent Test**: registrar lances de valores diferentes, desfazer um a um até zero e depois resetar o leilão.

**Acceptance Scenarios**:

1. **Given** lances de R$ 10 e depois R$ 50, **When** o operador toca em Desfazer duas vezes, **Then** o lance vai de
   R$ 60 para R$ 10 e depois para R$ 0, e Desfazer fica indisponível.
2. **Given** a contagem rodando em 00:35, **When** o operador toca em Desfazer, **Then** o lance diminui e a contagem
   segue de 00:35, sem reiniciar nem parar.
3. **Given** o leilão pausado, **When** o operador toca em Desfazer, **Then** o lance diminui e o leilão continua pausado
   no mesmo tempo.
4. **Given** o leilão encerrado, **When** o operador olha os controles, **Then** Desfazer está indisponível.
5. **Given** um leilão rodando, pausado ou encerrado, **When** o operador toca em Resetar leilão, **Then** o nome fica
   vazio, o lance volta a R$ 0, o tempo volta ao total, parado, e as configurações não mudam.

---

### User Story 3 - Ajustar os valores de lance e o tempo (Priority: P3)

O operador escolhe os valores dos botões e a duração da contagem. Os ajustes continuam valendo nas próximas visitas.

**Why this priority**: adapta o leilão ao evento, mas os valores padrão já permitem usá-lo.

**Independent Test**: mudar valores e tempo, voltar ao leilão, conferir os botões e a contagem, recarregar a página e
conferir que os ajustes continuam.

**Acceptance Scenarios**:

1. **Given** um leilão rodando com item, lance de R$ 30 e 00:25 restantes, **When** o operador abre Configurações e
   volta, **Then** item, lance e 00:25 continuam lá, em pausa, até ele tocar em Continuar ou registrar um lance.
2. **Given** os valores 5, 10, 20 e 50, **When** o operador adiciona 15, **Then** a lista e os botões do leilão mostram
   5, 10, 15, 20 e 50, nessa ordem.
3. **Given** a lista de valores, **When** o operador tenta adicionar zero, negativo, fração, texto vazio, um valor acima de
   R$ 999.999.999 ou um já existente, **Then** a lista não muda e uma mensagem explica o motivo.
4. **Given** um único valor na lista, **When** o operador tenta removê-lo, **Then** isso não é possível e a tela informa
   que é preciso manter pelo menos um valor.
5. **Given** um leilão não encerrado com item e lance de R$ 30, **When** o operador muda o tempo para 02:30, **Then** o
   item e o lance continuam, e a contagem fica em 02:30, parada.
6. **Given** a tela Configurações, **When** o operador informa 0 minuto e 0 segundo ou um valor fora dos limites,
   **Then** o último tempo válido é mantido e uma mensagem informa os limites.
7. **Given** valores e tempo alterados, **When** a página é recarregada, ou fechada e aberta de novo, **Then** os ajustes
   continuam valendo.
8. **Given** "Arrematado!" com lance de R$ 30, **When** o operador muda o tempo para 02:30 e volta ao leilão, **Then**
   "Arrematado!", o item e o lance continuam lá e nenhum lance é aceito; ao tocar em Resetar leilão, o tempo fica em
   02:30, parado.

---

### User Story 4 - Não perder o leilão sem querer (Priority: P4)

Se o operador recarregar ou fechar a página por engano com um lance registrado, o navegador pede confirmação.

**Why this priority**: protege contra um acidente raro, mas que perderia o lance diante do público.

**Independent Test**: em um computador, registrar um lance e tentar recarregar; repetir sem lance e depois de resetar.

**Acceptance Scenarios**:

1. **Given** um lance registrado, em qualquer das duas telas, **When** o operador tenta recarregar ou fechar a página,
   **Then** o navegador pede confirmação; se o operador cancelar, o leilão continua intacto.
2. **Given** "Arrematado!" na tela, **When** o operador tenta recarregar ou fechar a página, **Then** o navegador pede
   confirmação.
3. **Given** nenhum lance registrado, por não ter havido, por terem sido todos desfeitos ou por o leilão ter sido
   resetado, **When** o operador recarrega ou fecha a página, **Then** não há pedido de confirmação.
4. **Given** um leilão em andamento, **When** o operador confirma a recarga, **Then** começa um leilão novo, com item
   vazio, lance R$ 0 e tempo total parado.

### Edge Cases

- **Lance no instante em que o tempo acaba**: se o tempo já chegou a zero, o lance é recusado, mesmo que a tela ainda
  não tenha mostrado o encerramento.
- **Aba em segundo plano ou aparelho suspenso**: a contagem considera o tempo real decorrido. Se o tempo acabou nesse
  intervalo, o leilão aparece encerrado na volta.
- **Valor removido depois de usado**: Desfazer subtrai o valor do lance original, mesmo que ele não exista mais nas
  configurações.
- **Todos os lances desfeitos com a contagem rodando**: a contagem segue e, no fim, aparece "Encerrado sem lances".
- **Abrir Configurações com o leilão encerrado ou ainda não iniciado**: a situação do leilão não muda.
- **Mudar o tempo com o leilão encerrado**: o leilão continua encerrado, e o novo tempo vale depois de Resetar leilão.
- **Configurações salvas ausentes, ilegíveis ou inválidas**: valem os padrões iniciais.
- **Navegador que não permite salvar**: os ajustes valem até a página ser recarregada, e o leilão funciona normalmente.
- **Queda da internet depois de abrir a página**: o leilão continua funcionando.
- **Nome vazio, nome longo ou lance de muitos dígitos**: o leilão funciona sem nome, e nomes e lances grandes não cobrem
  outros elementos nem impedem o uso dos controles.

## Requirements *(mandatory)*

### Functional Requirements

**Tela Leilão**

- **FR-001**: A tela Leilão MUST mostrar o nome do item em um campo editável, o lance atual em destaque, um botão para
  cada valor configurado, o tempo restante com barra de progresso e os controles Iniciar/Pausar/Continuar, Desfazer e
  Resetar leilão.
- **FR-002**: Cada lance MUST somar o valor do botão ao lance atual e colocar a contagem para rodar a partir do tempo
  total configurado, esteja o leilão rodando, pausado ou parado.
- **FR-003**: O operador MUST poder iniciar, pausar e continuar a contagem. Continuar MUST seguir do tempo em que ela foi
  pausada.
- **FR-004**: O tempo restante MUST ser mostrado em minutos e segundos (MM:SS) e corresponder ao tempo real decorrido.
- **FR-005**: Quando o tempo chegar a zero, o leilão MUST encerrar, recusar novos lances e não poder ser continuado.
- **FR-006**: No encerramento, a tela MUST mostrar "Arrematado!" se o lance atual for maior que zero ou "Encerrado sem
  lances" se for zero, mantendo o item e o lance visíveis. O sistema MUST NOT registrar quem arrematou.
- **FR-007**: Desfazer MUST remover o último lance, sem alterar o tempo nem a situação da contagem, e poder ser repetido
  até o lance voltar a zero.
- **FR-008**: Desfazer MUST ficar indisponível quando não houver lance e depois do encerramento.
- **FR-009**: Resetar leilão MUST estar sempre disponível, limpar o nome do item e todos os lances e voltar o
  temporizador ao tempo total, parado, sem mudar as configurações.
- **FR-010**: A tela MUST avisar, junto ao controle Resetar leilão, que ele apaga o item e o lance.

**Tela Configurações**

- **FR-011**: Abrir as configurações MUST pausar a contagem, se estiver rodando, sem alterar o item, o lance nem o tempo
  restante.
- **FR-012**: Ao voltar, a contagem MUST seguir apenas quando o operador iniciá-la ou continuá-la, ou registrar um lance.
- **FR-013**: O operador MUST poder adicionar e remover valores de lance. A lista MUST conter só inteiros em reais
  de 1 a 999.999.999, sem repetição e em ordem crescente.
- **FR-014**: O sistema MUST impedir a remoção do último valor restante.
- **FR-015**: O operador MUST poder definir o tempo total em minutos e segundos, de 00:01 a 99:59.
- **FR-016**: Entradas inválidas de valor ou de tempo MUST ser recusadas com uma mensagem em pt-BR, mantendo a última
  configuração válida.
- **FR-017**: Com o leilão não encerrado, mudar o tempo MUST voltar a contagem ao novo total, parada, sem apagar o item
  nem os lances, que continuam podendo ser desfeitos.
- **FR-018**: Na primeira visita, os valores MUST ser R$ 5, 10, 20 e 50 e o tempo, 1 minuto.
- **FR-019**: Com o leilão encerrado, mudar o tempo MUST salvar o novo total sem reabrir o leilão: o encerramento, o item
  e o lance continuam na tela, e o novo tempo passa a valer depois de Resetar leilão.

**Persistência e proteção**

- **FR-020**: Os valores de lance e o tempo total MUST ficar salvos no navegador e continuar valendo depois de recarregar
  ou fechar a página.
- **FR-021**: Item, lances e tempo restante MUST NOT ser salvos. Recarregar a página MUST começar um leilão novo.
- **FR-022**: Enquanto o lance atual for maior que zero, inclusive depois de "Arrematado!" e na tela Configurações, o
  sistema MUST acionar o pedido de confirmação do navegador antes de recarregar ou fechar a página, com o texto padrão
  do navegador.
- **FR-023**: O sistema MUST NOT acionar esse pedido quando o lance atual for zero.

**Apresentação e acesso**

- **FR-024**: As telas MUST seguir a referência em `docs/design/Main.dc.html`, exceto onde esta especificação divergir.
- **FR-025**: Todos os textos MUST estar em pt-BR, e os valores em reais no formato brasileiro (ex.: R$ 1.250).
- **FR-026**: Todas as ações MUST funcionar pelo teclado, com foco visível, e todos os controles MUST ter nome acessível.
- **FR-027**: As animações decorativas MUST parar quando o usuário preferir movimento reduzido.
- **FR-028**: Depois de aberta, a página MUST permitir conduzir o leilão sem internet.

### Key Entities

- **Leilão**: o item em disputa no momento. Tem nome, lances em ordem, tempo restante e situação (parado, rodando, pausado
  ou encerrado). O lance atual é a soma dos lances. Existe um por vez e não é salvo.
- **Lance**: um acréscimo em reais, com o valor do botão no momento do toque. Não identifica o participante.
- **Configurações**: lista de valores de lance e tempo total. Ficam salvas no navegador.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Um operador que nunca usou o site conduz um item, do nome ao encerramento, em até 2 minutos com o tempo
  padrão e sem instruções.
- **SC-002**: Registrar ou desfazer um lance exige um único toque, e o novo valor aparece em até 0,2 segundo.
- **SC-003**: Em uma contagem de 10 minutos, o tempo mostrado difere do tempo real em no máximo 1 segundo.
- **SC-004**: Em 100% dos testes, nenhum lance é aceito depois do encerramento, e o lance atual é igual à soma dos lances
  não desfeitos.
- **SC-005**: Projetados em uma tela de 1280 × 720 ou maior, item, lance atual e tempo restante aparecem juntos, sem
  rolagem, com os 4 valores padrão.
- **SC-006**: 100% das configurações válidas continuam iguais depois de recarregar a página.
- **SC-007**: Em navegadores de computador, 100% das tentativas de recarregar ou fechar a página com lance registrado
  geram o pedido de confirmação.

## Assumptions

- O operador usa um computador com navegador atual. Em celulares e tablets o site abre e se adapta à tela, mas o pedido
  de confirmação do navegador pode não aparecer.
- Resetar leilão age no primeiro toque, sem pedir confirmação: a descrição não prevê uma, e o aviso da tela (FR-010)
  informa o que será apagado.
- O nome do item é opcional e pode ser editado a qualquer momento, inclusive durante a contagem e depois do encerramento.
- O botão mostra "Iniciar leilão" com a contagem parada no tempo total, inclusive depois de mudar o tempo, e "Continuar"
  com o leilão pausado.
- Na pausa, o rótulo do tempo é "Pausado", no lugar de "Pronto para começar", que o protótipo mostra também nesse caso.
- O tempo só é considerado alterado quando o novo total é válido e diferente do atual.
- Como no protótipo, o tempo muda de cor nos últimos 10 segundos.
- **Fora do escopo**: login, nome de participantes, registro de quem arrematou, lista ou histórico de itens, vários
  aparelhos e qualquer serviço externo.

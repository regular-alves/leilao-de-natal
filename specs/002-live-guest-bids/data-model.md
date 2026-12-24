# Data Model: Leilão de Natal v2

## Sala e pessoas

| Dado | Regra | Onde fica |
|------|-------|-----------|
| Código da sala | 4 caracteres de `ABCDEFGHJKMNPQRSTUVWXYZ23456789`; convertido para maiúsculas antes de validar | Endereço |
| Identificador do convidado | `guest-` e um UUID; é o `clientId` | `localStorage`, `leilao-v2:guest-id` |
| Nome do convidado | De 1 a 20 caracteres, sem espaços nas pontas; pode se repetir | `localStorage`, `leilao-v2:guest-name` |
| Identificador do anfitrião | `host-` e um UUID; um por aba | `sessionStorage`, `leilao-v2:host-id` |
| Aba em uso | Presente enquanto a página está aberta; uma cópia da aba a encontra e cria outro identificador | `sessionStorage`, `leilao-v2:host-open` |
| Ajustes | `{ bidValues, totalSeconds }`, com regras e padrões da 001 | `localStorage`, `leilao-v2:settings` |

Conteúdo salvo ausente ou inválido volta ao padrão. Sem acesso ao armazenamento, os dados valem até recarregar.

## HostAuction (memória do anfitrião)

| Campo | Tipo | Significado |
|-------|------|-------------|
| `settings` | `Settings` | Ajustes em uso |
| `itemName` | `string` | Nome do item |
| `bids` | `{ value, guestId, name, requestId }[]` | Lances aceitos, em ordem |
| `timer` | igual ao da v1 | `idle`, `running`, `paused` ou `ended` |
| `turn` | `number` | Muda quando um pedido em trânsito deixa de valer |
| `recentAccepted` | `string[]` | Os 10 últimos `requestId` aceitos |
| `now` | `number` | Horário da última ação |

Derivados: lance atual é a soma de `bids`; líder é o último de `bids`.

## Transições

Toda ação leva `now`. Antes de aplicá-la, `running` com `now >= endsAt` passa a `ended`.

| Ação | Efeito | Muda `turn` |
|------|--------|-------------|
| `start` | `idle` roda do total; `paused` roda do restante | Sim |
| `pause` | `running` passa a `paused`; também ao perder a conexão | Sim |
| `bid` | Se aceito: acrescenta o lance e roda do total | Sim |
| `undo` | Remove o último lance, sem mudar o tempo; indisponível sem lances ou em `ended` | Sim |
| `reset` | Limpa item e lances; `idle` no total; mantém ajustes e convidados | Sim |
| Encerramento | `ended` | Sim |
| `setTotal` | Como na 001: `idle` no novo total, exceto em `ended` | Sim |
| `rename` | Muda o item | Não |
| `addBidValue`, `removeBidValue` | Mudam só os ajustes | Não |

Uma ação sem efeito não muda `turn`. Se a remoção de um valor cruzar com um pedido, o valor já não está na lista e o pedido
é recusado.

### Aceitação de um lance

Todas as condições são necessárias:

1. A mensagem é válida, conforme [contracts/messages.md](./contracts/messages.md).
2. `timer` é `running` depois da conferência do tempo.
3. `turn` do pedido é igual ao atual.
4. `value` está em `settings.bidValues`.

## GuestView (memória do celular)

| Campo | Significado |
|-------|-------------|
| `room` | Último estado aceito, ou vazio |
| `deadline` | Término calculado no celular ao receber `running` |
| `connected` | Conexão própria com o Ably |
| `hostPresent` | Há anfitrião na presença |
| `pending` | `requestId`, `turn` e `session` do pedido sem resposta, e quando foi enviado |
| `notice` | Resultado do último pedido |

**Estado recebido**: é aceito se a `session` for nova ou se `version` for maior que a atual.

**Pedido pendente**, a cada estado aceito:

- `requestId` em `recentAccepted`: aceito;
- senão, `turn` maior que o do pedido ou `session` diferente: recusado;
- senão, continua pendente. Depois de 3 segundos, não confirmado.

**Toque em um botão**: se o `turn` ou a `session` que a tela mostrava já não forem os atuais, é recusado no celular, sem
enviar o pedido. Assim, o lance registrado é sempre o total mostrado no botão.

**Botões disponíveis** só com conexão, anfitrião presente, `running`, tempo local maior que zero e nenhum pedido pendente.

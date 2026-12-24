# Data Model: Leilão de Natal ao vivo

## Settings (salvo no navegador)

| Campo | Tipo | Regras |
|-------|------|--------|
| `bidValues` | `number[]` | Inteiros de 1 a 999.999.999, sem repetição, em ordem crescente, com pelo menos um item |
| `totalSeconds` | `number` | Inteiro de 1 a 5999 (00:01 a 99:59) |

**Padrão**: `{ bidValues: [5, 10, 20, 50], totalSeconds: 60 }`

Na entrada, minutos vão de 0 a 99 e segundos de 0 a 59.

## Auction (só em memória)

| Campo | Tipo | Significado |
|-------|------|-------------|
| `itemName` | `string` | Nome do item, vazio no início; sem validação |
| `bids` | `number[]` | Valores dos lances, do primeiro ao último |
| `timer` | `Timer` | Situação da contagem |

```ts
type Timer =
  | { status: "idle" }                         // parada no tempo total
  | { status: "running"; endsAt: number }      // horário de término, em ms
  | { status: "paused"; remainingMs: number }
  | { status: "ended" };
```

## AppState

`{ settings: Settings; auction: Auction; now: number }`, em que `now` é o horário da última ação.

A tela atual é estado do componente, pois não afeta as regras.

## Valores derivados

| Valor | Regra |
|-------|-------|
| Lance atual | Soma de `bids` |
| Restante | `idle`: total; `running`: `endsAt - now`, entre 0 e o total; `paused`: `remainingMs`; `ended`: 0 |
| Relógio MM:SS | Restante arredondado para cima em segundos; 00:00 só aparece no encerramento |
| Progresso | Restante dividido pelo total |
| Resultado | Em `ended`: "Arrematado!" se o lance atual for maior que zero; senão, "Encerrado sem lances" |

## Transições

Toda ação leva `now`. **Antes de aplicá-la**, se a situação for `running` e `now >= endsAt`, ela passa a `ended`.

| Ação | `idle` | `running` | `paused` | `ended` |
|------|--------|-----------|----------|---------|
| `tick` | — | atualiza `now` | — | — |
| `start` (Iniciar/Continuar) | `running`, total inteiro | — | `running`, de `remainingMs` | — |
| `pause` (botão ou abrir Configurações) | — | `paused` | — | — |
| `bid(value)` | soma; `running` com o total | soma; reinicia o total | soma; `running` com o total | recusado |
| `undo` | remove o último | remove o último | remove o último | recusado |
| `reset` | nome vazio, sem lances, `idle` | igual | igual | igual |
| `rename(name)` | muda o nome | muda o nome | muda o nome | muda o nome |
| `setTotal(seconds)`, novo valor | `idle` | `idle` | `idle` | continua `ended` |
| `addBidValue`, `removeBidValue` | só configurações | só configurações | só configurações | só configurações |

- `—` significa sem efeito.
- `undo` sem lances não tem efeito. Nunca muda `timer`.
- `setTotal` sempre salva o novo total válido e nunca muda `itemName` nem `bids`. Se o total for igual ao atual, não tem
  efeito.
- Em `ended`, o novo total passa a valer no `reset`.
- `bid` só recebe valores presentes nas configurações, pois vem dos botões.
- O reducer ignora entradas de configuração inválidas; a tela usa a mesma validação para escolher a mensagem.

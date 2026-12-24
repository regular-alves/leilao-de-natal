# Contrato: mensagens da sala

`<sala>` é o código em maiúsculas. O autor de uma mensagem é o `clientId` informado pelo Ably, nunca um campo do conteúdo.

## Canal `leilao:<sala>:estado`

- **Anfitrião**: publica e entra na presença com `{ "role": "host", "since": 1766599200000 }`, a hora do Ably
  (`client.time()`), em ms, em que assumiu a sala. Entre dois anfitriões presentes, o de `since` maior conduz
  (no empate, o de `clientId` maior); o outro sai.
- **Convidados**: recebem mensagens e presença; não publicam.

### `state`

```json
{
  "session": "6f1c…",
  "version": 12,
  "turn": 7,
  "itemName": "Cesta de Natal",
  "bid": 30,
  "leader": { "id": "guest-…", "name": "Ana" },
  "timer": { "status": "running", "remainingMs": 60000 },
  "totalSeconds": 60,
  "bidValues": [5, 10, 20, 50],
  "recentAccepted": ["b2d4…"]
}
```

- `session` muda quando o anfitrião recarrega; `version` cresce a cada publicação.
- `leader` é `null` sem lances. `remainingMs` é 0 em `ended` e o total em `idle`.
- É publicado a cada mudança, em resposta a `sync` e quando outro anfitrião entra ou sai da presença. A edição do nome do
  item e essas respostas são agrupadas em no máximo uma publicação a cada 300 ms; as demais mudanças saem na hora. Não há publicação periódica.

## Canal `leilao:<sala>:lances`

- **Convidados**: publicam e entram na presença com `{ "role": "guest" }`; não recebem mensagens.
- **Anfitrião**: recebe mensagens e presença.

### `bid`

```json
{ "requestId": "b2d4…", "turn": 6, "value": 10, "name": "Ana" }
```

| Campo | Regra |
|-------|-------|
| `requestId` | Texto de 1 a 64 caracteres, único por toque |
| `turn` | Inteiro maior ou igual a zero |
| `value` | Inteiro da lista atual |
| `name` | De 1 a 20 caracteres depois de tirar os espaços das pontas |

### `sync`

Conteúdo vazio. Enviado ao se conectar sem retomar a sessão anterior, ao voltar a se conectar depois de uma queda e
quando a página volta a ficar visível. Os dois últimos casos corrigem o prazo: um `state` entregue com atraso (sessão
retomada, página congelada com a tela bloqueada) traz um `remainingMs` que já passou. Os envios podem se repetir; o
anfitrião os agrupa.

## Regras gerais

- Conteúdo malformado é ignorado em qualquer direção, sem erro na tela.
- O convidado só aceita `state` de um `clientId` que comece com `host-`. Isso evita enganos, não fraudes
  ([limite conhecido](../research.md#9-limite-conhecido-de-segurança)).
- Um pedido feito sem conexão é descartado, não enfileirado.

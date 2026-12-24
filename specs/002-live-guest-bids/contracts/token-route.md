# Contrato: `GET /api/v2/ably-token`

Consulta: `clientId`, de 1 a 64 caracteres entre letras, algarismos, `-` e `_`. Isso exclui `*`.

| Situação | Resposta |
|----------|----------|
| Sucesso | 200, com o TokenRequest do Ably |
| `clientId` ausente ou inválido | 400, `{ "error": "Informe um clientId válido." }` |
| Sem `ABLY_API_KEY` ou com formato inválido | 500, `{ "error": "ABLY_API_KEY não está configurada corretamente no servidor." }` |

- O TokenRequest é criado com `clientId` e a permissão `{ "leilao:*": ["publish", "subscribe", "presence"] }`.
- Toda resposta leva `Cache-Control: no-store`.
- Nenhuma resposta ou registro contém a chave ou o segredo.
- A chave do Ably precisa ter essas três permissões, porque um token nunca pode mais do que a chave que o criou.

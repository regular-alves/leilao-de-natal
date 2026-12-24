# Contrato: configurações no navegador

**Chave** do `localStorage`: `leilao-de-natal:settings`

**Valor**: JSON com as regras de [Settings](../data-model.md#settings-salvo-no-navegador).

```json
{ "bidValues": [5, 10, 20, 50], "totalSeconds": 60 }
```

## Leitura

- Ocorre uma vez, ao abrir a página.
- Chave ausente, JSON ilegível, campo ausente ou qualquer regra violada: valem os padrões por inteiro, sem aproveitar
  parte do conteúdo.
- Erro de acesso ao `localStorage`: valem os padrões, sem interromper a página.

## Gravação

- Ocorre a cada mudança válida, com o objeto completo.
- Um erro ao gravar é ignorado: as configurações valem até a página ser recarregada.
- Nome do item, lances e tempo restante nunca são gravados.

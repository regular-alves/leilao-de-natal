# Contrato: interface da v2

Cores, fontes, festão, foco visível e movimento reduzido como na v1. Textos e regras não citados aqui seguem
`specs/001-live-auction/contracts/ui.md`.

## `/v2`

Título "Leilão de Natal", o texto "Os convidados dão lances pelo celular." e o botão "Criar leilão".

## `/v2/host/[sala]`

Para telas a partir de 1280 × 720, com item, lance, líder, tempo e dados da sala juntos, sem rolagem.

| Elemento | Texto |
|----------|-------|
| Sala | "Sala AB3K", o endereço completo e "12 convidados" ("1 convidado", "Nenhum convidado") |
| Rótulo do lance | "Lance atual", "Arrematado por Ana!" ou "Encerrado sem lances" |
| Líder, durante o leilão | "Ana está na frente" ou "Ainda sem lances" |
| Controles | Iniciar leilão, Pausar ou Continuar; Desfazer; Resetar leilão, com o aviso da v1; Configurações |
| Sem conexão | "Sem conexão. A contagem foi pausada." |
| Sala ocupada | "Esta sala já está sendo conduzida em outra aba ou aparelho." e o botão "Tentar de novo" |

Não há botões de lance nesta tela.

## `/v2/sala/[sala]`

Para telas a partir de 320 px de largura, com lance, tempo e botões visíveis sem rolagem em 375 × 667 e quatro valores.

| Situação | Texto |
|----------|-------|
| Entrada | Campo "Seu nome", limite de 20 caracteres, e botão "Entrar no leilão" |
| Nome vazio | "Informe seu nome para entrar." |
| Botões de lance | "+ R$ 10", com altura mínima de 64 px |
| Liderando | "Você está na frente!" |
| Lance enviado | "Enviando lance…" |
| Lance aceito | "Lance aceito!" |
| Lance recusado | "O leilão mudou antes do seu lance. Confira o valor e tente de novo." |
| Sem resposta | "Seu lance não foi confirmado. Confira o valor antes de tentar de novo." |
| Parado | "Aguarde o anfitrião iniciar." |
| Vitória | "Você arrematou!", além de "Arrematado por Ana!" |
| Sem conexão | "Reconectando…" |
| Anfitrião ausente | "Aguardando o anfitrião…" |

Avisos são anunciados a leitores de tela. O relógio não é anunciado a cada segundo.

## Erros

| Situação | Texto |
|----------|-------|
| Código de sala inválido | "Código de sala inválido." e um link para `/v2` |
| Falha ao obter permissão ou limite atingido | "Não foi possível conectar ao leilão. Avise o anfitrião." |

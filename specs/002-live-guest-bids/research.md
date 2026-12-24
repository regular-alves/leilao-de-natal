# Research: Leilão de Natal v2

Consulta em 2026-12-24. Um projeto descartável com o código atual, Next.js 16.5.3 e `ably` 2.30.0, sem `output: "export"`,
confirmou com uma chave falsa que:

- o build passa, `/` continua estática e as rotas novas são dinâmicas;
- a rota devolve um TokenRequest com `leilao:*` e `Cache-Control: no-store`; sem a chave, responde 500; com `*`, 400;
- nem o segredo nem o nome da variável aparecem nos arquivos do navegador, e a página da v1 não carrega o Ably.

Com a chave real, a conta do Ably recusou o pacote `ably` (erro 40168), e a v2 passou aos pacotes da [seção 2](#2-ably).
Com eles, um anfitrião e três convidados no navegador confirmaram entrega, presença, lances simultâneos e a volta de uma
queda curta de rede.

## 1. Quem decide o leilão

- **Decision**: a tela do anfitrião, em memória, como na v1.
- **Rationale**: não exige banco nem servidor com estado, e um só ponto de decisão ordena lances simultâneos.
- **Alternatives considered**: decidir no servidor exigiria guardar o estado em outro serviço. Deixar cada celular decidir
  faria as telas divergirem.

## 2. Ably

- **Decision**: `@ably/pubsub-device` 3.4, com `createClient`, no navegador, e `@ably/pubsub-server` 3.4, com
  `createHttpClient`, só na rota de token.
- **Rationale**: o Ably é escolha do dono. A SDK já cuida de reconexão, renovação de token e presença. O pacote traz
  ganchos de React, mas a interface própria é suficiente e mais fácil de testar. A conta é cobrada por usuários ativos no
  mês (MAU) e recusa o pacote `ably` com o [erro
  40168](https://ably.com/docs/platform/errors/codes/40168-sdk-version-not-mau-compatible.md); não há como voltar ao modelo
  antigo. Os dois pacotes são os oficiais ([ably-pubsub-js](https://github.com/ably/ably-pubsub-js)) e pedem Node 22 ou
  mais novo. O de servidor nunca vai para o navegador. Exceção à FR-003: o SDK continua gravando no `localStorage` a chave
  própria `ably-transport-preference`, que não é dado da v2 nem colide com a v1.
- **Fechamento da página**: o `closeOnUnload` do SDK, ligado por padrão, encerra a conexão no `pagehide` mesmo quando o
  navegador guarda a página para mostrar de novo, e nada a reabre. Por isso ele fica desligado, e a v2 fecha a conexão só
  quando a página não é guardada.
- **Alternatives considered**: JWT é hoje a [recomendação do Ably](https://ably.com/docs/auth/capabilities) para
  permissões; o dono pediu TokenRequest, que continua disponível.

## 3. Dois canais por sala

- **Decision**: `estado` e `lances` separados, com os modos de canal limitados ao que cada papel usa.
- **Rationale**: cada mensagem é [contada também por quem a recebe](https://ably.com/docs/platform/pricing/message-counting).
  Com 30 convidados, um lance custa cerca de 33 mensagens: 2 no pedido e 31 no estado. Em 500 lances, são perto de 17 mil,
  ou 0,3% dos [6 milhões mensais](https://ably.com/docs/platform/pricing/limits).
- **Consumo no plano gratuito**: o [plano](https://ably.com/docs/platform/pricing/free) permite, por mês, 500 usuários
  ativos, contados por `clientId`, e 6 milhões de mensagens, além de 500 conexões e 500 canais simultâneos. Acima disso a
  conta fica restrita, sem cobrança. Uma festa com 30 convidados usa 31 usuários ativos (6%), 31 conexões e 2 canais. Cada
  celular mantém o mesmo `clientId`; cada aba nova do anfitrião, ou janela anônima de teste, cria outro.
- **Alternatives considered**: um canal único entregaria cada pedido e cada entrada a todos os celulares.

## 4. Conflito entre lances

- **Decision**: cada pedido leva o turno visto pelo convidado; só vale se ainda for o atual.
- **Rationale**: ninguém paga mais do que viu na tela, e repetições são recusadas sem guardar um histórico de pedidos.
- **Alternatives considered**: comparar só o valor falha quando Desfazer devolve o lance ao mesmo número. Aceitar todos em
  sequência faria um toque em R$ 25 virar R$ 30.

## 5. Estado para quem entra

- **Decision**: o convidado pede com `sync`, e o anfitrião publica o estado completo.
- **Rationale**: funciona a qualquer momento e serve também para a volta de uma queda longa.
- **Alternatives considered**: [`rewind`](https://ably.com/docs/channels/options/rewind) alcança só 2 minutos sem
  persistência, e uma pausa pode durar mais.

## 6. Tempo nos celulares

- **Decision**: enviar o tempo restante; cada celular conta a partir do recebimento.
- **Rationale**: relógios de celulares podem estar errados. O atraso da rede fica dentro do limite de 1 segundo.
- **Alternatives considered**: o horário de término dependeria do relógio de cada aparelho. Publicar a cada segundo gastaria
  a cota sem necessidade.

## 7. Anfitrião ausente

- **Decision**: presença no canal `estado`, somada ao limite de 3 segundos sem resposta para cada pedido.
- **Rationale**: uma queda abrupta leva [ao menos 15 segundos](https://ably.com/docs/presence-occupancy/presence) para
  aparecer na presença; o limite de resposta cobre esse intervalo.
- **Alternatives considered**: um sinal periódico do anfitrião custaria mensagens o tempo todo.

## 8. Código da sala

- **Decision**: 4 caracteres de `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, gerados com `crypto.getRandomValues`; letras minúsculas
  no endereço são aceitas.
- **Rationale**: é curto para digitar no celular, sem I, L, O, 0 e 1, que se confundem. São mais de 900 mil combinações,
  suficientes para uma festa.
- **Alternatives considered**: um identificador longo é impraticável de digitar.

## 9. Limite conhecido de segurança

Todos os tokens têm a mesma permissão e quem pede escolhe o `clientId`, como o dono definiu. Um convidado mal-intencionado
poderia publicar no canal `estado` ou gastar a cota. O anfitrião valida tudo o que recebe, e as telas ignoram mensagens
malformadas, mas isso não impede uma falsificação deliberada. Para uso público, o servidor precisaria emitir permissões
diferentes por papel e provar quem é o anfitrião.

## 10. QR code da sala

- **Decision**: `qrcode.react` 4.2 (`QRCodeSVG`), só na tela do anfitrião.
- **Rationale**: pedido do dono em 2026-12-24. Gera SVG no navegador e não traz outras dependências.
- **Alternatives considered**: `qrcode` traz três dependências e recursos de linha de comando; `uqr` exige montar o
  componente; um serviço de imagens receberia o endereço da sala.

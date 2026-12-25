# Leilão de Natal

Site para conduzir um leilão ao vivo, projetando a tela para o público. A tela mostra o item, o lance atual e o tempo
restante. Há duas versões:

- **Um aparelho só** (endereço `/`): uma pessoa registra todos os lances.
- **Lances pelo celular** (endereço `/v2`): cada convidado dá os próprios lances. Precisa de internet e de uma chave do
  Ably.

## Como usar no evento, com um aparelho só

Prefira um computador. O site também abre em celulares e tablets, mas neles o pedido de confirmação antes de recarregar
ou fechar a página (veja **Atenção**, abaixo) pode não aparecer.

Antes de começar, abra **Configurações** para escolher os valores dos botões de lance e o tempo da contagem. O padrão é
R$ 5, 10, 20 e 50, com 1 minuto. Esses ajustes ficam salvos no navegador.

Para cada item:

1. Escreva o nome em **Item em leilão** (opcional).
2. Toque em **Iniciar leilão**. O primeiro lance também dá início à contagem.
3. Registre cada lance no botão do valor. O valor é somado e a contagem recomeça do tempo total.
4. Quando o tempo acabar, a tela mostra **Arrematado!** ou **Encerrado sem lances**. O site não registra quem arrematou:
   anote à parte.
5. Toque em **Resetar leilão** para o próximo item.

Durante o leilão:

- **Pausar** e **Continuar** param e retomam a contagem.
- **Desfazer** tira o último lance, sem mexer no tempo. Depois do encerramento não dá para desfazer.
- **Resetar leilão** apaga o item e o lance na hora, sem pedir confirmação.
- Abrir **Configurações** pausa a contagem. Mudar o tempo volta a contagem ao novo total, sem apagar os lances. Com o
  leilão encerrado, o novo tempo vale depois de resetar.

Atenção: o item, os lances e o tempo restante **não são salvos**. Recarregar ou fechar a página começa um leilão novo.
Com um lance registrado, o navegador pede confirmação antes de recarregar ou fechar.

Depois de aberta, a página `/` funciona sem internet. Abra-a antes do evento e não a recarregue sem conexão. A versão
com celulares não funciona sem internet.

## Como usar no evento, com lances pelo celular

Antes da festa, configure a [chave do Ably](#chave-do-ably) e teste com um celular.

1. No computador ligado à TV, abra `/v2` e toque em **Criar leilão**. A tela mostra o código da sala, o endereço, o QR
   code e o número de convidados.
2. Os convidados apontam a câmera para o QR code, ou digitam o endereço no navegador. Depois informam o nome e tocam em
   **Entrar no leilão**.
3. Escreva o nome do item e toque em **Iniciar leilão**. Os lances são dados nos celulares, e só depois de iniciar.
   Cada botão mostra o valor do lance, já somado: com o lance atual em R$ 10, aparecem R$ 15, R$ 20, R$ 30 e R$ 60.
4. No fim, a tela mostra quem arrematou. Anote, porque o site não guarda o histórico.
5. Toque em **Resetar leilão** para o próximo item. A sala e os convidados continuam.

**Pausar**, **Desfazer**, **Resetar leilão** e **Configurações** funcionam como na versão de um aparelho. A tela do
anfitrião não tem botões de lance. Os valores e o tempo de `/v2` são guardados à parte dos de `/`.

Conduza a sala em uma aba só. O item e os lances ficam apenas nessa aba: se ela for recarregada ou fechada, o leilão
começa de novo.

### Se a internet cair

- **No computador do anfitrião**: a contagem pausa e aparece "Sem conexão. A contagem foi pausada.". Quando a conexão
  voltar, toque em **Continuar**: a contagem não volta sozinha. Não recarregue a página.
- **Em um celular**: aparece "Reconectando…" e os lances ficam bloqueados. Depois desse aviso, nenhum lance é enviado.
  Um toque feito instantes antes dele ainda pode valer quando a conexão voltar: confira a situação na tela. Ao voltar, o
  celular mostra a situação atual.
- **Sem previsão de volta**: continue em `/`, registrando os lances à mão. Para isso, deixe `/` aberta em outra aba antes
  do evento. O lance atual não passa de uma versão para a outra: anote-o.

## Chave do Ably

Os celulares se comunicam pelo [Ably](https://ably.com). Só `/v2` usa a chave.

1. Crie uma conta gratuita no Ably e um app.
2. No app, em **API Keys**, use uma chave com as permissões publish, subscribe e presence.
3. Copie a chave inteira, no formato `appId.keyId:keySecret`.

No seu computador, faça uma cópia do arquivo `.env.example`, troque o final `.example` do nome por `.local` e coloque a
chave na linha `ABLY_API_KEY`. O git ignora essa cópia.

Na Vercel:

- Cadastre `ABLY_API_KEY` em **Settings → Environment Variables** do projeto.
- A Vercel separa as variáveis por ambiente: Production e Preview. Marque o ambiente que você vai usar.
- Faça um novo deploy depois de cadastrar a chave. Um deploy antigo não a recebe.
- Para os convidados, prefira o endereço de produção. Uma prévia pode pedir login da Vercel.

Nunca envie a chave ao git nem a mostre a outras pessoas.

### Plano gratuito do Ably

Por mês, ele permite 500 usuários ativos e 6 milhões de mensagens, além de 500 conexões e 500 canais ao mesmo tempo.
Acima disso, a conta fica restrita, sem cobrança. Uma festa com 30 convidados usa 31 usuários ativos e 31 conexões, e
fica longe dos limites. Cada aba nova do anfitrião, ou janela anônima de teste, conta como mais um usuário.

### Limite de segurança

A versão com celulares foi feita para uma festa entre pessoas conhecidas. Todos os aparelhos recebem a mesma permissão.
Um convidado mal-intencionado poderia falsificar mensagens da sala ou gastar a cota. As telas ignoram mensagens
malformadas, mas isso não impede uma falsificação de propósito. Não divulgue o endereço da sala em público.

## Como desenvolver

É preciso ter Node.js 24.15 ou mais novo.

```bash
npm ci
npm run dev     # http://localhost:3000
npm test
npm run lint
```

Os testes não usam a chave nem a rede.

As especificações estão em [`specs/001-live-auction/`](specs/001-live-auction/spec.md) e
[`specs/002-live-guest-bids/`](specs/002-live-guest-bids/spec.md), e a referência visual, em `docs/design/`.

## Como gerar o site

```bash
npm run build   # "/" aparece como estática (○)
npm start       # http://localhost:3000
```

O build precisa de internet para baixar as fontes. A hospedagem prevista é a Vercel, na raiz do domínio.

Para conferir o resultado no computador, use `npm start` depois do build.

Para testar com celulares na rede local, use `npm run build` e `npm start`, não `npm run dev`. Abra no computador o
endereço **Network** que o servidor mostra, e não `localhost`: assim o QR code leva ao lugar certo. No WSL, a rede local
pode não alcançar o servidor. Nesse caso, use a Vercel.

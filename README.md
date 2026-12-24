# Leilão de Natal

Site para uma pessoa conduzir um leilão ao vivo em um único aparelho, projetando a tela para o público. A tela mostra o
item, o lance atual e o tempo restante.

## Como usar no evento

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

Depois de aberta, a página funciona sem internet. Abra-a antes do evento e não a recarregue sem conexão.

## Como desenvolver

É preciso ter Node.js 24.15 ou mais novo.

```bash
npm ci
npm run dev     # http://localhost:3000
npm test
npm run lint
```

A especificação está em [`specs/001-live-auction/`](specs/001-live-auction/spec.md) e a referência visual, em
`docs/design/`.

## Como gerar o site

```bash
npm run build   # gera a pasta out/
```

O build precisa de internet para baixar as fontes. A pasta `out/` tem só arquivos estáticos e deve ser publicada na raiz
do domínio, sem variável de ambiente. A hospedagem prevista é a Vercel.

Para conferir o resultado no computador, sirva `out/` com um servidor de arquivos estáticos. Abrir o `index.html` direto
do disco não funciona.

# Quickstart: validar o Leilão de Natal

## Preparação

Node.js 24.15 ou mais novo. O build precisa de internet para baixar as fontes.

```bash
npm ci
npm run dev     # http://localhost:3000
```

## Verificações automáticas

```bash
npm test
npm run lint
npm run build                              # gera out/
BASE_PATH=/leilao-de-natal npm run build   # links e arquivos sob /leilao-de-natal
```

Resultado esperado: todos terminam sem erro.

## Cenários no navegador

Para encurtar a espera, use um tempo de 5 a 15 segundos. Textos exatos: [contracts/ui.md](./contracts/ui.md).

1. **Item completo (US1)**: abra a página e confira R$ 0, 01:00 e quatro botões. Escreva um item, inicie, pause e
   continue. Dê lances rodando e em pausa: cada um soma e recomeça do tempo total. Deixe acabar: "Arrematado!", com os
   lances indisponíveis. Repita sem lances: "Encerrado sem lances".
2. **Corrigir e resetar (US2)**: dê lances de R$ 10 e R$ 50 e desfaça ambos; o tempo não muda. Confira que Desfazer fica
   indisponível em R$ 0 e no encerramento. Resete e confira item vazio, R$ 0 e tempo total parado.
3. **Configurações (US3)**: com o leilão rodando, abra as configurações e volte: tudo em pausa. Adicione 15; tente 0, -1,
   1,5, vazio e 15 de novo. Remova até restar um valor. Mude o tempo e confira que o lance continua. Recarregue e confira
   os ajustes.
4. **Tempo após o encerramento (US3)**: em "Arrematado!", mude o tempo e volte: o encerramento continua. Resete: vale o
   novo tempo.
5. **Sair da página (US4)**: recarregue com lance, com "Arrematado!" e pela tela Configurações: há confirmação. Cancele e
   confira o leilão intacto. Sem lance ou após resetar: não há confirmação.

## Outras conferências

- **Projeção**: em 1280 × 720, item, lance e tempo aparecem sem rolagem. Confira também uma tela estreita, um nome longo e
  um lance de muitos dígitos.
- **Teclado**: percorra as duas telas com Tab, Enter e Espaço; o foco está sempre visível.
- **Movimento reduzido**: as luzes do festão param.
- **Sem internet**: usando o site gerado em `out/`, desligue a rede depois de abrir e conduza um leilão, passando pelas
  configurações.
- **Segundo plano**: inicie, mude de aba até o tempo acabar e volte: o leilão está encerrado.
- **Dados inválidos**: grave texto qualquer na [chave das configurações](./contracts/settings-storage.md) e recarregue:
  valem os padrões.

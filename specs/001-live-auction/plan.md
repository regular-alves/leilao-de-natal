# Implementation Plan: Leilão de Natal ao vivo

**Branch**: `001-live-auction` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-live-auction/spec.md`

## Summary

Uma única página estática em Next.js, com as telas Leilão e Configurações alternadas por estado, sem rotas. As regras de
lances, tempo e configurações ficam em módulos TypeScript puros; o React só envia ações com o horário atual e mostra o
resultado. A contagem guarda o horário de término e calcula o restante pelo relógio. Só as configurações vão para o
`localStorage`. As decisões e os motivos estão em [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript 6.0 em modo estrito; Node.js 24 (24.15 ou mais novo) para desenvolver e gerar o site

**Primary Dependencies**: Next.js 16.5, React 19.3 e React DOM. Nenhuma outra dependência em tempo de execução

**Storage**: `localStorage`, só para as configurações ([contrato](./contracts/settings-storage.md))

**Testing**: Vitest 5 com jsdom 31, Testing Library e user-event, com relógio simulado; QA no navegador com Playwright

**Target Platform**: navegadores de computador atuais; o site também se adapta a celulares e tablets. Hospedagem estática
no GitHub Pages

**Project Type**: aplicação web estática de uma página

**Performance Goals**: novo lance visível em até 0,2 s; tempo mostrado a no máximo 1 s do real

**Constraints**: sem servidor; funciona sem internet depois de aberta; funciona sob `basePath`; item, lance e tempo
visíveis juntos em 1280 × 720

**Scale/Scope**: um operador, um aparelho, duas telas e um leilão por vez

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Como o plano atende | Antes da pesquisa | Depois do design |
|-----------|---------------------|-------------------|------------------|
| I. Static and Single-Device | `output: "export"`, sem serviço externo; fontes incluídas no site durante o build | OK | OK |
| II. Test-First | Cada regra e comportamento de tela começa por um teste que falha; estilo e configuração vão para o QA | OK | OK |
| III. Trustworthy Bids and Timer | Regras em `src/auction/` e `src/settings/`, sem React nem DOM; horário de término comparado ao relógio; toda ação confere primeiro se o tempo acabou; aviso junto a Resetar | OK | OK |
| IV. Faithful and Accessible Interface | Cores, fontes, textos e festão do protótipo; foco visível, nomes acessíveis e movimento reduzido | OK | OK |
| V. Simplicity | Três dependências em execução, um reducer, sem biblioteca de estado, de estilo ou de rotas | OK | OK |
| Technical Constraints | `basePath` por variável de ambiente; nada é carregado sob demanda depois de abrir a página | OK | OK |

Nenhuma violação. Os controles indisponíveis usam a opacidade de 40% do protótipo; o critério de contraste das WCAG
exclui componentes inativos.

## Design

### Fluxo de estado

1. O componente captura `Date.now()` ao enviar cada ação. O reducer é puro e recebe esse horário em `now`.
2. Antes de aplicar qualquer ação, o reducer verifica se a contagem já venceu. Se venceu, o leilão passa a encerrado e a
   ação é avaliada nesse estado. Assim, um lance atrasado é recusado mesmo que a tela ainda não tenha se atualizado.
3. Com a contagem rodando, um `setInterval` de 100 ms envia `tick`, assim como a volta da aba ao primeiro plano. O
   intervalo só atualiza a tela; não conta o tempo.
4. As telas recebem dados derivados por funções puras: lance atual, restante, progresso, rótulos e controles disponíveis.

Estados, transições e validações: [data-model.md](./data-model.md). Textos e comportamento dos controles:
[contracts/ui.md](./contracts/ui.md).

### Pontos de atenção

- **Primeira exibição**: o HTML estático traz só o cabeçalho e o festão. O leilão aparece depois que o navegador assume a
  página e lê as configurações, sem mostrar antes os valores padrão.
- **Campos de tempo**: a mudança é aplicada quando o foco sai do par minutos/segundos ou com Enter. Trocar 01:00 por
  00:30 não passa por 00:00 nem reinicia a contagem a cada tecla.
- **Pedido de confirmação**: o ouvinte de `beforeunload` só existe enquanto o lance atual for maior que zero.
- **Tela pequena na vertical**: a referência tem 820 px de altura. Em 1280 × 720, o QA confere item, lance e tempo sem
  rolagem; os espaçamentos podem ser reduzidos por altura de tela.

## Project Structure

### Documentation (this feature)

```text
specs/001-live-auction/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── settings-storage.md
│   └── ui.md
├── checklists/
│   └── requirements.md
└── tasks.md             # criado por /speckit-tasks
```

### Source Code (repository root)

```text
package.json, package-lock.json
next.config.ts               # export estático e basePath
tsconfig.json                # modo estrito
eslint.config.mjs
vitest.config.mts
vitest.setup.ts
src/
├── app/
│   ├── layout.tsx           # idioma, título e fontes
│   ├── page.tsx
│   └── globals.css          # cores, foco e base
├── auction/                 # regras puras do leilão
│   ├── auction.ts           # estado, ações e reducer
│   ├── auction.test.ts
│   ├── view.ts              # lance atual, restante, progresso e rótulos
│   └── view.test.ts
├── settings/
│   ├── settings.ts          # padrões e validação (puro)
│   ├── settings.test.ts
│   ├── storage.ts           # leitura e gravação no localStorage
│   └── storage.test.ts
├── format/
│   ├── format.ts            # reais e MM:SS
│   └── format.test.ts
└── components/
    ├── AuctionApp.tsx       # reducer, relógio, gravação e beforeunload
    ├── AuctionApp.test.tsx
    ├── AuctionScreen.tsx
    ├── SettingsScreen.tsx
    ├── SettingsScreen.test.tsx
    ├── Garland.tsx          # festão do protótipo, decorativo
    └── *.module.css
```

**Structure Decision**: projeto único, com testes ao lado do código. `src/auction/`, `src/settings/settings.ts` e
`src/format/` não importam React nem usam o DOM.

## Complexity Tracking

Sem violações a justificar.

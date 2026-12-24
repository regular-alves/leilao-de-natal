# Research: Leilão de Natal ao vivo

As versões foram consultadas no registro do npm em 2026-12-24. Um projeto mínimo descartável, fora do repositório,
confirmou que o conjunto escolhido passa em testes, lint e build estático com `basePath`.

## 1. Versões das ferramentas

- **Decision**: Next.js 16.5.3, React 19.3.1, TypeScript 6.0.x, ESLint 9.39.x com `eslint-config-next` 16.5.3, Vitest
  5.1.2, jsdom 31.3.0 e Testing Library. Node.js 24.15 ou mais novo.
- **Rationale**: `eslint-config-next` 16.5.3 aceita TypeScript abaixo de 6.1, o que exclui o 7.1 atual. Os plugins
  `react`, `import` e `jsx-a11y` que ele usa declaram suporte só até o ESLint 9.
- **Alternatives considered**: ESLint 10 passou no projeto mínimo, mas com conflitos de dependência declarados. O ESLint 9
  já não recebe suporte; como só roda no desenvolvimento, isso não afeta o site. TypeScript 7 fica para quando a
  configuração do Next.js o aceitar.

## 2. Relógio da contagem

- **Decision**: guardar o horário de término (`endsAt`) com `Date.now()` e calcular `endsAt - now`.
- **Rationale**: a especificação exige que a contagem considere o tempo em que o aparelho ficou suspenso. O
  `performance.now()` para durante a suspensão em vários sistemas; o `Date.now()` não.
- **Alternatives considered**: `performance.now()` resiste a ajustes no relógio do sistema, mas falha na suspensão.
  Contar intervalos é proibido pela constituição. **Limite aceito**: mudar o relógio do computador durante a contagem
  altera o tempo restante.

## 3. Estado do leilão

- **Decision**: `useReducer` com um reducer puro; o horário vem na ação.
- **Rationale**: as regras ficam testáveis sem React e sem espera real, e cada ação confere o encerramento antes de agir.
- **Alternatives considered**: bibliotecas de estado não trazem ganho para um único componente. `Date.now()` dentro do
  reducer o tornaria impuro.

## 4. Lances

- **Decision**: guardar a lista de valores e calcular o lance atual pela soma.
- **Rationale**: Desfazer remove o último item da lista, mesmo que o valor já não esteja nas configurações, e a soma
  nunca diverge dos lances.
- **Alternatives considered**: guardar só o total não permite desfazer valores diferentes.

## 5. Telas

- **Decision**: uma página, com a tela atual em estado. Ao trocar de tela, o foco vai para o título dela.
- **Rationale**: o leilão não é salvo e precisa sobreviver à ida às configurações. Sem rotas, também não há arquivo a
  buscar quando a internet cai.
- **Alternatives considered**: a rota `/configuracoes` exigiria estado no layout e poderia buscar arquivos na navegação.

## 6. Leitura das configurações

- **Decision**: ler o `localStorage` só depois da hidratação, detectada com `useSyncExternalStore`, e montar o leilão com
  as configurações já lidas.
- **Rationale**: o HTML estático não conhece o navegador do operador. Assim não há divergência de hidratação nem troca
  visível dos valores padrão pelos salvos.
- **Alternatives considered**: ler em `useEffect` mostraria os padrões por um instante e contraria a regra de lint sobre
  mudar estado em efeitos.

## 7. Confirmação ao sair

- **Decision**: chamar `preventDefault()` no `beforeunload`, com o ouvinte ativo só quando há lance.
- **Rationale**: é a forma recomendada, e o texto é sempre o do navegador. O aviso exige que o usuário já tenha
  interagido com a página, o que registrar um lance garante.
- **Alternatives considered**: `returnValue` só é necessário em navegadores antigos. Em celulares, o evento não é
  confiável, como a especificação já registra.

## 8. Fontes e estilo

- **Decision**: Fraunces (com o eixo `opsz`) e Inter por `next/font/google`, subconjunto `latin`; CSS Modules e variáveis
  CSS com as cores do protótipo.
- **Rationale**: as fontes são baixadas no build e publicadas com o site, então o navegador do público não acessa o
  Google. O build precisa de internet.
- **Alternatives considered**: o `<link>` do protótipo criaria um serviço externo em execução. Tailwind seria uma
  ferramenta a mais para duas telas.

## 9. Hospedagem

- **Decision**: Vercel, na raiz do domínio, ainda com `output: "export"` e sem `basePath`. Decisão do dono em 2026-12-24,
  no lugar do GitHub Pages.
- **Rationale**: o leilão roda inteiro no navegador, então o site continua só com arquivos estáticos. Sem subcaminho, a
  configuração de `basePath` deixa de ter uso.
- **Alternatives considered**: usar recursos de servidor da Vercel contraria a constituição e não traria ganho para um
  único aparelho.

## 10. Entradas numéricas

- **Decision**: campos de texto com `inputMode="numeric"`, aceitando só algarismos. Cada valor de lance vai até
  R$ 999.999.999.
- **Rationale**: `type="number"` esconde o texto inválido, muda com a roda do mouse e aceita formas como `1e3`. O limite
  mantém a soma exata; acima da faixa de inteiros seguros do JavaScript, o lance mostrado poderia ficar errado.
- **Alternatives considered**: deixar sem limite permitiria somas incorretas. O dono aprovou o
  limite em 2026-12-24 (FR-013).

## Fora deste plano

A publicação não está na especificação. O plano deixa o build pronto para a Vercel; conectar o projeto e publicar cabe ao
dono.

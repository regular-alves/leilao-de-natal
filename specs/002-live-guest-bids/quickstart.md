# Quickstart: validar a v2

## Preparação

1. Crie um app no plano gratuito do Ably e uma chave com publish, subscribe e presence.
2. Copie a linha de `.env.example` para `.env.local` e coloque a chave real. Não a envie ao git.
3. Rode `npm ci` e `npm run dev`.

Para usar celulares na rede local, rode `npm run build` e `npm start`, e abra o endereço "Network" que o servidor mostra,
inclusive na tela do anfitrião, para que o endereço dos convidados saia certo. Não use `npm run dev` para isso: o Next 16
bloqueia a origem de rede, e a página não funciona no celular. No WSL, a rede local pode não alcançar o servidor; nesse
caso, use uma prévia da Vercel, com `ABLY_API_KEY` cadastrada nas variáveis de ambiente do projeto.

Uma prévia da Vercel pode pedir login, e os celulares parariam nessa tela: se a prévia pedir login, desligue a proteção em
**Settings → Deployment Protection** durante o teste. Ligue-a de novo depois.

## Verificações automáticas

```bash
npm test          # inclui os testes da v1, sem alteração
npm run lint
npm run build     # "/" aparece como estática (○)
```

Depois do build, procure em `.next/static` o segredo da chave, que é a parte após os dois-pontos: não pode haver resultado.
Não cole o segredo em registros nem em relatórios.

## Cenários

Use um computador e dois celulares, ou janelas anônimas separadas. Textos em [contracts/ui.md](./contracts/ui.md).

1. **Leilão completo (US1)**: crie a sala, entre com dois nomes, inicie e dispute até "Arrematado por…". Repita sem lances.
2. **Lances simultâneos (US1)**: toque nos dois celulares ao mesmo tempo, várias vezes. As três telas terminam iguais, e só
   um lance entra por vez.
3. **Entrada tardia (US1)**: entre com um terceiro convidado depois de 3 minutos em pausa. O estado aparece em até 3 s.
4. **Vários itens (US2)**: pause, continue, desfaça e resete, observando os celulares.
5. **Quedas (US3)**: ative o modo avião em um celular, espere aparecer "Reconectando…" e confira que os botões de lance
   ficam bloqueados. Volte: o celular mostra a situação atual. Um toque feito antes do aviso ainda pode valer, se o leilão
   não mudou (limite aceito em [plan.md](./plan.md)). Desligue a rede do anfitrião: a contagem pausa.
6. **Segundo anfitrião (US3)**: abra o endereço do anfitrião em outra aba. Ela avisa e não assume.
7. **QR code (US3)**: aponte a câmera de um celular para a TV, com o leilão parado e durante a disputa. A sala abre.
8. **Ajustes (US4)**: mude valores e tempo na v2 e confira que os da v1 não mudaram.
9. **Sem chave**: rode sem `ABLY_API_KEY`. A [rota de token](./contracts/token-route.md) e as telas mostram erros claros.

## v1

Repita os cenários de `specs/001-live-auction/quickstart.md`. Para a conferência sem internet, use `npm run build` e
`npm start` no lugar de `out/`.

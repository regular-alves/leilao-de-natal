# Contrato: interface

Aparência conforme `docs/design/Main.dc.html`. Este contrato registra textos e comportamentos, inclusive onde a
especificação diverge do protótipo.

## Comum

- Título da página e do cabeçalho: "Leilão de Natal". O festão é decorativo e oculto para leitores de tela.
- O botão do cabeçalho é "Configurações" na tela Leilão e "Voltar ao leilão" na tela Configurações.
- Ao trocar de tela, o foco vai para o título da tela aberta.
- Reais: `R$ ` e o inteiro em formato pt-BR, como `R$ 1.250`.

## Tela Leilão

| Elemento | Nome ou texto | Comportamento |
|----------|---------------|---------------|
| Campo de texto | "Item em leilão" | Exemplo: "Ex.: Cesta de Natal"; sempre editável |
| Rótulo do lance | "Lance atual", "Arrematado!" ou "Encerrado sem lances" | Mudança anunciada a leitores de tela |
| Lance atual | `R$ 30` | Mudança anunciada a leitores de tela; a fonte diminui em valores longos |
| Legenda | Nome do item ou "Informe o nome do item acima" | Nomes longos quebram linha |
| Botões de lance | `+ R$ 5` | No grupo "Aumentar o lance"; indisponíveis no encerramento |
| Rótulo do tempo | "Pronto para começar", "Tempo restante", "Pausado" ou "Leilão encerrado" | Conforme `idle`, `running`, `paused` e `ended` |
| Relógio | `01:00` | `role="timer"`; cor de alerta com 10 segundos ou menos |
| Barra de progresso | — | Decorativa; o relógio traz a mesma informação |
| Botão principal | "Iniciar leilão", "Pausar" ou "Continuar" | Conforme `idle`, `running` e `paused`; em `ended`, "Iniciar leilão" indisponível |
| Botão | "Desfazer" | Entre o principal e Resetar; indisponível sem lances ou no encerramento |
| Botão | "Resetar leilão" | Sempre disponível, sem confirmação |
| Aviso | "Apaga o item e o lance atual." | Visível abaixo de Resetar e associado a ele como descrição |

## Tela Configurações

| Elemento | Nome ou texto | Comportamento |
|----------|---------------|---------------|
| Valores | `R$ 5` com botão "Remover R$ 5" | Ao remover, o foco vai para o campo "Novo valor (R$)" |
| Aviso | "Mantenha pelo menos um valor." | Visível quando resta um valor, com o botão de remover indisponível |
| Campo | "Novo valor (R$)" | Enter equivale a "Adicionar valor"; é limpo ao adicionar |
| Botão | "Adicionar valor" | Valida e adiciona, ou mostra a mensagem |
| Texto do tempo | "Mudar o tempo reinicia a contagem." | Com o leilão encerrado: "O novo tempo vale depois de resetar o leilão." |
| Campos | "Minutos" e "Segundos" | Aplicados ao sair do par ou com Enter |

## Mensagens de erro

Aparecem junto ao campo, são anunciadas (`role="alert"`) e somem na próxima entrada válida. O espaço delas é reservado,
para os botões não mudarem de lugar durante um toque.

| Situação | Mensagem |
|----------|----------|
| Valor vazio, com sinal, fração, separador ou letra | "Digite um número inteiro, só com algarismos." |
| Valor zero | "O valor precisa ser maior que zero." |
| Valor acima do limite | "O valor máximo é R$ 999.999.999." |
| Valor repetido | "Esse valor já está na lista." |
| Tempo inválido | "Informe um tempo de 1 segundo a 99 minutos e 59 segundos." |

Um valor recusado continua no campo, para correção. Um tempo recusado volta ao último válido, junto com a mensagem. Se for o próprio acionamento de "Voltar ao leilão"
que faz o tempo ser recusado, a tela Configurações continua aberta, com a mensagem, e o acionamento seguinte sai.

## Sair da página

Com lance atual maior que zero, em qualquer tela, o `beforeunload` é cancelado e o navegador pede confirmação. Com lance
zero, a página não interfere.

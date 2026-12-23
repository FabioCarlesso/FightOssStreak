# Regras de negócio

O comportamento do app, regra por regra. O porquê de cada uma está na decisão citada, em
[`decisoes/`](decisoes/README.md). As regras puras (streak, SRS, desbloqueio, heatmap) vivem em
`shared/domain` e são **espelhadas** no backend, que é a fonte da verdade (D17) — não escreva a
segunda sem a primeira.

## Currículo e desbloqueio

- O currículo é **dado, não código** (D11): 46 nós em 9 módulos, em
  `backend/src/main/resources/curriculum/*.json`, ingeridos na subida. O conteúdo está em
  [`produto/curriculo.md`](produto/curriculo.md) e o formato do JSON em
  `backend/src/main/resources/curriculum/README.md`.
- Um nó desbloqueia quando seus pré-requisitos estão concluídos: **todos** (`ALL`, padrão) ou
  **qualquer um** (`ANY`), declarado por nó (D13).
- Onde há quiz, é ele que conclui o nó; nó sem quiz é concluído pelo registro de drill (D15).
- O quiz é corrigido no servidor, sai de um banco rotativo por nó (D44) e tem as alternativas
  embaralhadas ao servir (D16).

## Drill e revisão espaçada

- Registrar drill ("treinei isso hoje") reagenda o nó pelo SM-2 e alimenta o streak.
- O drill grava, no momento do registro, se o nó estava vencido (`was_due`) e para quando estava
  agendado (`due_on`) — é o que mede as revisões atendidas, porque isso não se reconstitui depois
  (D20).
- A home lista o que drillar hoje, do mais atrasado para o menos. Rebaixar essa agenda na home é
  reverter a D56c, não mexer em layout.
- **Sessão guiada de revisão** (`/revisar`, #47): o botão *Revisar agora*, no card da agenda,
  percorre os vencidos um nó por vez — conceito, vídeo canônico, clipes e registro de drill, com
  "N de M", pular e tela de fim. A fila é **capturada uma vez**, na abertura: o nó registrado deixa
  de estar vencido, e reler a agenda a cada passo faria o total encolher no meio da sessão.
  Reabrir a tela relê a agenda, e o que já foi registrado não volta. Pular não grava nada e não
  mexe no SRS. Não há rota nova no backend: são `GET /api/reviews/today`, `GET /api/nodes/{code}`
  e o mesmo `POST` de drill da tela do nó — por isso cada registro grava `was_due` como qualquer
  outro. Fica fora do modo demonstração, que não grava.
- **Continuar de onde parei** (#104): o card da agenda traz um atalho *Continuar: <nó>* para a
  tela do nó (`/no/<código>`), no web e no app. A regra é `nextNodeToResume`, em `shared/domain`, e
  **não é uma segunda fila**: com revisão vencida ele aponta para o **primeiro** da agenda, na
  ordem que o servidor já devolveu, sem reordenar. Só sem nada vencido ele olha a árvore
  (`GET /api/curriculum/tree`), na ordem do currículo: primeiro o nó **em andamento**
  (`IN_PROGRESS` — drillado, quiz ainda não passou, que é literalmente onde a pessoa parou), depois
  o primeiro **liberado** (`AVAILABLE`). Nunca `LOCKED` nem `COMPLETED`, e o pré-requisito é
  reconferido com `isUnlocked` contra os concluídos da própria árvore. Sem nenhum dos dois, a agenda
  diz *tudo em dia* e não mostra atalho; com a árvore ainda carregando ou fora do ar, fica o texto
  de antes. O atalho mora **dentro** do card da agenda, e não acima dele (D56c). Não há rota nova.
  No modo demonstração ele continua: a árvore devolve o status real, e o atalho só navega — quem
  decide se o nó grava é a tela do nó.

## Diário de treino (D56, D57, D58)

- O diário é a **entrada**, o currículo é a **saída**: `training_session` é a unidade do que
  aconteceu no tatame, e técnica vinculada **continua sendo um `drill_log`**, com `session_id`
  anulável. Por isso o `TrainingSessionService` **delega ao `DrillService.log`** — SM-2,
  `was_due`/`due_on`, progresso e a devolução de freeze saem de lá. Tabela paralela de "técnica
  treinada" daria ao SRS duas verdades sobre o mesmo fato.
- **Só `trained_on` é obrigatório.** Sessão incompleta é sessão válida e não há rascunho.
- Sessão `DESCANSO` **não recebe técnica**, e sessão com técnica não vira descanso.
- **Peso e sensação são dado referente à saúde**: guardados e mostrados, **nunca interpretados** —
  sem meta, sem faixa, sem alerta e sem correlação apresentada como causa (D57). Ver
  [`privacidade/dados-de-saude.md`](privacidade/dados-de-saude.md).
- Não há exclusão de sessão inteira — correção é por edição. **Corrigir a data leva junto o
  `drilled_on` das técnicas vinculadas**, sem reagendar o SRS.

## Próximo grau (D75)

- **Com ou sem kimono** é campo da sessão (`attire` = `GI` | `NOGI`), anulável: sessão antiga é "não
  informado". Só existe no tatame — `AULA`, `DRILL`, `ROLA`, `OUTRO` —, e `FISICO` ou `DESCANSO`
  com kimono é recusado com 400. Na tela, o formulário só mostra o campo para esses tipos, não manda
  o valor que ficou marcado ao trocar o tipo, e vem com o último kimono usado (guardado no
  navegador, `fos.ultimoKimono`). Não é conteúdo No-Gi: o currículo segue só Gi (D6).
- **A meta é da conta e vem de fora**: data do último grau (obrigatória, nunca futura), rótulos
  livres do grau atual e do próximo, e mínimos opcionais de aulas — total, com kimono, sem kimono.
  São os números que a academia de quem usa exige, digitados pela pessoa; o app não traz lista nem
  mínimo de academia nenhuma. Uma linha por conta: mudar de grau é gravar a data nova.
- **Conta só `AULA`**, de `last_graduation_on` em diante, **inclusive** o próprio dia. Aula sem
  marcação de kimono entra no total e em nenhuma das metades. A contagem é **derivada a cada
  leitura**, como o streak — nada grava número de aula. A regra pura é `countClassesSince`, em
  `shared/domain`, espelhada em `TrainingSessionRepository.countClassesSince` (D17).
- **O card da home** fica abaixo da agenda e do diário (D56c), só aparece com meta configurada,
  mostra feito, mínimo e quanto falta, e não premia: bater o mínimo não muda cor. A última linha
  lembra que mínimo de aulas não é graduação — quem decide é o professor.

## Requisitos de graduação (D78, D80)

- **A lista é da conta e vem de fora**: a pessoa cola o texto que a academia entregou, um requisito
  por linha. Linhas vazias e marcadores (`•`, `-`, `*`, `1.`, `2)`, `(3)`, `a)`) são limpos; número
  sem pontuação ("100kg") e decimal ("1.5") são texto. Tetos: 60 requisitos por grupo, 200
  caracteres por linha (recusada com o número da linha, e não cortada) e 8000 no texto colado.
  Colar em um grupo que existe **acrescenta** ao fim dele. O teto vale sob escritas simultâneas:
  toda escrita da checklist trava a linha da conta antes.
  Espaço é o do JS (NBSP incluso), e editar o texto normaliza do mesmo jeito que colar.
- **A lista se divide em grupos**, quase sempre um por grau: até 10 por conta, com nome obrigatório
  e sem repetir. Mover um requisito o põe no fim do outro grupo, com vínculos e autoavaliação. Um
  grupo só alimenta a home, escolhido pela pessoa; o primeiro nasce escolhido, e se ele é apagado o
  primeiro que sobra assume.
- **A autoavaliação é o que a pessoa diz que sabe**: *Nunca vi · Mais ou menos · Entendo · Aplico*,
  ou nada, em requisito com e sem nó. Não altera status, progresso, desbloqueio, SRS nem streak, e
  nada disso a altera. O filtro e as contagens por nível são de tela (`countByLevel`, em
  `shared/domain`), e "sem avaliação" é uma faixa própria, diferente de "Nunca vi".
- **A ligação com nós é confirmada pela pessoa**: a sugestão (`suggestTechniques`) pontua as
  palavras do requisito contra título, apelido e posição dos nós, vem desmarcada, e só vira vínculo
  na confirmação. O vínculo guarda o código do nó (D11).
- **Status derivado do progresso gravado**: com nós, concluído quando todos estão `COMPLETED`, em
  andamento quando algum está `IN_PROGRESS` ou `COMPLETED`, pendente nos outros casos. Sem nó, vale
  a marcação à mão, que não conta para requisito com nó — e por isso é **apagada** quando o
  requisito ganha nós: desligar os nós depois não o deixa concluído sozinho. Regra pura `requirementStatus` em
  `shared/domain`, espelhada em `GraduationRequirementService.statusOf` (D17).
- **Na home**: os nós ligados do grupo escolhido ganham a marca "próximo grau" na agenda, **sem reordenar** a fila. Sem
  revisão vencida, o *Continuar* procura primeiro um nó desse grupo em andamento, depois liberado,
  e só então a árvore inteira (`nextNodeToResume` com `preferred`).

## Streak e freeze

- O streak é **derivado a cada leitura** e conta **dia com registro**:
  `sessões (exceto DESCANSO) ∪ drills avulsos` (D58). Ancora em ontem: hoje ainda não acabou.
- **O mês perdoa até dois dias** sem quebrar a sequência (D55), configurável por
  `FOS_STREAK_FREEZES_PER_MONTH` (`0` desliga). A tabela `streak_freeze` é **livro-caixa, não
  cache**: guarda o saldo já gasto, e é isso que faz o teto ser "por mês" e não "por corrente".
- Quatro invariantes: **hoje nunca gasta freeze**; buraco só é cobrado quando a caminhada alcança
  outro dia de treino do outro lado dele; dia perdoado que ganha registro depois **devolve** o
  freeze; dia coberto mantém a corrente e **não conta** como dia de treino.
- `GET /api/streak` **escreve**, e GET que escreve tem corrida: quem grava é o
  `StreakFreezeWriter`, com transação própria (`REQUIRES_NEW`) e desfazimento explícito. Não volte a
  gravar isso com `save()`.
- Freeze manual e compra de freeze estão fora de escopo: não há economia de pontos no FOS.
- O **heatmap** da home lê o **mesmo** conjunto de dias, por dia, em `GET /api/streak/historico`;
  dia perdoado é marcado sem entrar na escala de intensidade (D59).
- **Marcos** (#101): 7, 30, 100 e 365 dias viram uma linha no cartão do streak, no web e no app, só
  no dia em que o treino de hoje completa o número — sem registro hoje, o streak ancora em ontem e o
  marco foi ontem. A regra é `streakMilestoneToday`, em `shared/domain`. Não há estado guardado nem
  "já visto": no dia seguinte a corrente vale outro número e a linha some. O marco informa, não
  premia — sem som, animação, pontos ou coleção de conquistas.
- **Imagem do marco** (#106): no dia do marco, a mesma linha traz um link discreto *Baixar imagem*,
  que gera no navegador um PNG quadrado com o streak atual, o marco e o nome do app — e nada mais:
  a composição (`web/src/components/imagemDoMarco.ts`) só recebe os dois números, então não tem
  como levar e-mail, nome ou id. É desenhada direto num canvas com a fonte do sistema e baixada por
  um `blob:` local — nenhuma requisição, nenhum terceiro (a cautela da D50) e nada que a CSP (D65)
  precise liberar. Só no dia do marco, e não todo dia: um botão permanente faria de cada dia da
  corrente um troféu a exibir, a gamificação que o `produto/mvp-web.md` declara como falha. Sem
  modal, sem compartilhamento direto em rede social. Fica só no web: no app, salvar imagem exige
  dependência nativa nova, e entra quando houver pedido.

## Aviso de responsabilidade

O aceite é **por conta**, com data e versão do texto, e fica **depois** do login. Mudança material
no texto sobe `fos.disclaimer-version` e reexibe o aceite. Textos e histórico de versões em
[`produto/disclaimer.md`](produto/disclaimer.md).

## Modo demonstração da árvore

Na árvore (`/arvore`), o botão **Demonstração**, no card *Progresso*, abre os 46 nós de todos os
módulos para inspeção ignorando os pré-requisitos — serve para revisar conceito, vídeo e redação das
perguntas sem passar no quiz de cada nó anterior. Com o modo ligado, uma faixa no topo diz isso em
todas as telas e oferece o desligar.

**A demonstração não grava**: em nó que estaria bloqueado o quiz aparece só para leitura e o
registro de drill fica fora — e a sessão guiada de revisão (`/revisar`) não abre —, então
progresso, streak e agenda de revisão ficam intactos, e os
contadores da árvore continuam mostrando o que está travado de verdade (D31). O estado vive na
sessão do navegador — sobrevive a um F5, não a uma aba nova.

Não confundir com a **conta de demonstração** (D39), que fica do outro lado do portão: aquela é um
link público que abre o app numa conta temporária e **grava de verdade**
([`autenticacao.md`](autenticacao.md#demonstração-pública)); esta é inspeção de quem já está logado,
e **não grava nada**.

## Métricas do MVP

`GET /api/metrics/mvp` e a tela `/progresso` medem os quatro critérios de sucesso sobre o uso real.
Metas, o que cada uma responde e como é medida em [`produto/mvp-web.md`](produto/mvp-web.md).

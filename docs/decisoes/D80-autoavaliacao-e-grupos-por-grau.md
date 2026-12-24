# D80 — O requisito ganha autoavaliação, separada do status derivado, e a checklist ganha grupos, com um só alimentando a home

## Justificativa

A D78 fez a checklist responder "o que a árvore diz que concluí". Com uma lista longa em uso real,
faltou a outra pergunta, "o que eu sei": quem conhece a técnica do tatame mas nunca a registrou no
app via "Pendente" sem ter como dizer o contrário (#223). O mesmo uso atingiu o critério de revisão
que a D78 deixou escrito, o de acompanhar mais de um grau ao mesmo tempo. Esta decisão a revisita
sem derrubá-la: a lista continua dado da conta, e o status continua derivado.

**(a) A autoavaliação é outra informação, e não outro status.** São quatro níveis (*Nunca vi · Mais
ou menos · Entendo · Aplico*), opcionais, em requisito com ou sem técnica. Sem avaliação é nulo, e
não "Nunca vi": não ter respondido não é ter respondido. Ela **não entra em cálculo nenhum** —
status, progresso, desbloqueio, SRS, streak e aulas não a leem, e há teste que compara as linhas
gravadas antes e depois. Dizer "Aplico" não conclui o requisito, porque aí a pessoa se promoveria
na árvore sem quiz nem drill, e a árvore deixaria de significar o que diz. O contrário também vale:
concluir na árvore não sobe o nível. As duas aparecem lado a lado, e discordarem é o que informa.

**(b) A marcação à mão da D78 fica.** Ela conclui o requisito sem técnica (tempo de faixa,
comportamento), que não tem de onde derivar status. Fundi-la com "Aplico" misturaria "cumpri" com
"sei fazer".

**(c) A checklist tem vários grupos por conta (`graduation_group`), cada um com nome.** Nome é
obrigatório no grupo novo e não repete na conta. Colar vai, por padrão, para um grupo novo:
misturar dois graus por engano custa mais a desfazer do que dar um nome. Colar em grupo que existe
continua acrescentando ao fim.

**(d) Um grupo só alimenta a home, escolhido pela pessoa.** A marca "próximo grau" da agenda, a
preferência do *Continuar* e o "x de y" do card saem dele. Somar todos marcaria quase toda a agenda,
e a marca não diria mais nada. Deduzir o grupo ("o primeiro incompleto") faria a home trocar de
assunto sozinha, e erraria justamente com quem já tem o grau e não registrou tudo no app. O primeiro
grupo nasce escolhido; se ele é apagado, o primeiro que sobra assume.

**(e) O teto de 60 requisitos passa a ser do grupo, com 10 grupos por conta.** Sessenta continua
sendo uma lista de grau e não um manual; o que não cabia era vários graus. Dez grupos cobrem duas
faixas com folga.

**(f) A migration leva a checklist atual para um grupo só, que alimenta a home.** Para quem não
criar outro grupo, a home não muda. Ela não tenta separar por grau a partir do texto: cada pessoa
escreveu do seu jeito, e adivinhar errado bagunçaria uma lista que funciona. A tabela
`graduation_checklist`, que só guardava o rótulo, deixa de existir.

O filtro por nível e as contagens são regra pura de tela (`countByLevel`, em `shared/domain`): são
soma do que a pessoa disse, sem nota nem porcentagem.

## Revisar quando

- Se a autoavaliação virar pedido de "marcar como concluído" ou de pular pré-requisito: isso é
  mudar o desbloqueio (D13, D15), e pede decisão própria.
- Se as revisões atendidas caírem abaixo dos 60% de `docs/produto/mvp-web.md` com a checklist em
  uso: avaliar a lista está tomando o lugar de treinar, e o filtro é a primeira coisa a rever.
- Se quase ninguém avaliar mais de um punhado de requisitos: quatro níveis são demais, e dois
  bastariam.
- Se a pessoa precisar de dois graus na home ao mesmo tempo: a escolha única deixa de servir, e a
  marca precisa dizer de qual grau é.

---

[Índice das decisões](../README.md)

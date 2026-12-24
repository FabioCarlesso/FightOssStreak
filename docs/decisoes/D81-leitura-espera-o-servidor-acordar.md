# D81 — A suspensão por inatividade fica ligada, e o app convive com ela: leitura espera, escrita nunca repete

## Justificativa

O backend e o Postgres rodam na Railway com a suspensão por inatividade (*Serverless*) ligada, e é
ela a causa da #224. Desligá-la eliminaria os dois sintomas, mas o dono do projeto a mantém para
economizar. Sobra fazer o app conviver com ela. O que foi medido em produção está em
[`operacao.md`](../operacao.md#suspensão-por-inatividade).

**(a) O pool valida toda conexão antes de entregá-la.** O Hikari já valida, menos a conexão usada há
menos de 500 ms, e era essa que chegava morta quando o banco parava no meio do uso. A imagem sobe
com `-Dcom.zaxxer.hikari.aliveBypassWindowMs=0`. Custa uma ida ao banco por transação, na rede
privada. `max-lifetime` e `keepalive-time` não foram tocados: a conexão não morre de velha.

**(b) Banco fora do ar é `503 banco_indisponivel`, e não 500.** A validação não alcança a consulta
que já estava em andamento quando o banco caiu. O código separa essa falha de um defeito nosso.
Continua 5xx, e continua contando no histórico e no alerta da D54. No filtro do token do app ela
também é 503, nunca 401, senão o aparelho descartaria um token bom.

**(c) O cliente repete leitura, e só leitura, por até 40 s.** Vale para `502`, que é o nginx sem
backend, e para `banco_indisponivel`. Uma repetição só não bastaria: o backend leva de 10 a 28 s
para subir. **Escrita nunca é repetida**, porque a conexão pode cair depois do *commit*, e repetir
registraria o treino duas vezes. O `GET /api/streak` também grava (D55), mas de forma idempotente.

## O que isto não resolve

- A primeira visita depois de um período ocioso continua esperando o backend subir. Ela vê a tela
  de carregamento, e não um erro.
- Escrita feita no instante em que o banco para ainda falha, e a pessoa precisa repeti-la.
- A sessão da web vive na memória do backend: quando ele dorme, a pessoa volta para o login. O app
  mobile não sofre isso, porque entra por token (D68).

## Revisar quando

- Se a espera da primeira visita ou o login repetido incomodarem: manter os serviços ligados
  resolve. Pela memória medida em dezembro de 2026, seriam cerca de US$ 1/mês pelo Postgres e de
  US$ 7 a 8/mês pelo backend.
- Se a suspensão for desligada: a repetição ainda serve ao deploy, mas 40 s passam a ser demais.

---

[Índice das decisões](../README.md)

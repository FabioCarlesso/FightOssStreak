# API

Mapa das rotas e das regras que valem para todas. O contrato completo (corpo de request e response)
é gerado do código: `backend/openapi.json`, e o Swagger UI em
<http://localhost:8080/swagger-ui.html> com o backend de pé. Os tipos do front saem desse spec
(`npm run gen:types`) — não se escrevem à mão.

Tudo vive sob `/api`, que é o único caminho que o nginx encaminha ao backend (D23/D24). Sem sessão,
qualquer rota fora da lista pública responde `401`.

**O app mobile usa as mesmas rotas, com `Authorization: Bearer <token>`** no lugar do cookie (D68).
Requisição com esse cabeçalho é decidida só pelo token: sem sessão, sem CSRF, e `401
token_invalido` se ele não valer — mesmo que venha um cookie de sessão junto. O token não alcança
as rotas de administração (`403`, mesmo para conta `ADMIN`). Por isso o `api-client` **não manda o token nas rotas de
entrar nem em `/api/app/versao`**: um token vencido ainda guardado no aparelho responderia `401` ali
e impediria o próprio login que o substitui.

## Rotas públicas

Não exigem sessão, porque servem justamente a quem ainda não tem uma.

| Rota | O que faz |
|---|---|
| `GET /api/auth/providers` | provedores de login habilitados neste ambiente |
| `POST /api/auth/cadastro` | cria a conta e manda o link de confirmação |
| `GET` / `POST /api/auth/verificar/{token}` | consulta o link de confirmação / confirma o e-mail (com a senha) e abre a sessão |
| `POST /api/auth/verificacao/reenviar` | manda outro link de confirmação |
| `POST /api/auth/login` | entra com e-mail e senha |
| `POST /api/auth/senha/esquecida` | manda o link de redefinição |
| `GET` / `POST /api/auth/senha/redefinir/{token}` | consulta o link de redefinição / troca a senha |
| `GET /api/oauth2/authorization/{provedor}` | inicia o login por provedor (Spring Security) |
| `GET /api/login/oauth2/code/{provedor}` | retorno do provedor (redirect URI) |
| `POST /api/demo/sessao` | abre uma demonstração (D39); `404` se não houver conta-modelo |
| `POST /api/telemetria/evento` | registra um acesso a uma rota do app (D50) |
| `GET /api/app/versao` | versão mínima do app mobile que a API atende |
| `POST /api/mobile/auth/senha` | app mobile: e-mail e senha → token (D68) |
| `POST /api/mobile/auth/google` | app mobile: ID token do Google → token; `404` sem client ID configurado |
| `POST /api/mobile/auth/apple` | app iOS: identity token da Apple e nonce → token; `404` sem a credencial da Apple |
| `POST /api/mobile/auth/sair` | revoga o token do `Authorization`; com token já vencido ou revogado responde `401`, que o `mobileLogout` do `api-client` trata como saída |

Cadastro, reenvio e recuperação respondem **igual** para e-mail que existe e que não existe. Fluxos
e regras em [`autenticacao.md`](autenticacao.md).

## Rotas da conta

| Rota | O que faz |
|---|---|
| `GET /api/me` | conta autenticada, com o estado do acesso e o `role` |
| `DELETE /api/me` | exclui a conta e todo o dado dela |
| `GET /api/disclaimer` · `POST /api/disclaimer/accept` | estado do aceite do aviso / registra o aceite com data e versão |
| `GET /api/curriculum/tree` | árvore completa com o bloqueio resolvido para a conta. Traz também o mapa de posições (`positions`), e cada nó traz `positionCodes` e `aliases` (D76). As posições vêm aqui, e não em rota própria, porque as telas que as usam precisam dos nós e do status junto |
| `GET /api/nodes/{code}` | detalhe do nó: conceito, vídeo, quiz e agenda de revisão |
| `POST /api/nodes/{code}/quiz` | submete o quiz e devolve nota e explicações |
| `POST /api/nodes/{code}/drill` | registra "treinei isso hoje" — alimenta streak e reagenda o SRS |
| `PUT /api/nodes/{code}/note` | grava a anotação fixada do nó; em branco limpa |
| `GET /api/reviews/today` | o que drillar hoje, do mais atrasado para o menos |
| `GET /api/streak` | streak atual, recorde, dias ativos e saldo de freeze do mês — e **grava** o freeze gasto (D55) |
| `GET /api/streak/historico` | dias com registro no período — insumo do heatmap (D59) |
| `GET` / `POST /api/sessoes` | linha do tempo do diário / registra um treino (só a data é obrigatória; `attire` = `GI`/`NOGI` só fora de `FISICO` e `DESCANSO`, senão 400) |
| `GET` / `PATCH /api/sessoes/{id}` | detalhe / edição da sessão; as técnicas vinculadas não são tocadas |
| `POST /api/sessoes/{id}/tecnicas` | vincula uma técnica — alimenta o SRS pelo caminho de sempre |
| `DELETE /api/sessoes/{id}/tecnicas/{code}` | desvincula a técnica; o drill permanece no histórico do nó |
| `GET /api/graduacao` | meta do próximo grau e aulas (`AULA`) registradas desde o último, com e sem kimono; sem meta, `goal` e `classes` vêm nulos (D75) |
| `PUT /api/graduacao` | grava a meta — só `lastGraduationOn` é obrigatório; data futura, mínimo fora de 0–2000 ou rótulo acima de 60 caracteres dão 400 |
| `DELETE /api/graduacao` | remove a meta (204, também sem meta); as sessões do diário não são tocadas |
| `GET /api/graduacao/requisitos` | checklist de graduação: `groups`, cada um com nome, `onHome`, `done`/`total` e requisitos (status derivado, `level` da autoavaliação e nós ligados); `label`, `done`, `total` e `nodeCodes` da raiz são só do grupo da home; sem checklist, `groups` vem vazio (D78, D80) |
| `POST /api/graduacao/requisitos/importar` | cola a lista (`text`): um requisito por linha, ao fim do grupo `groupId` ou, sem ele, de um grupo novo com o nome `label` (obrigatório e sem repetir); marcadores e linhas vazias são limpos; acima de 60 itens por grupo, 10 grupos, 200 caracteres por linha ou 8000 no texto dão 400 |
| `PATCH /api/graduacao/requisitos/{id}` | edição parcial: `text` (espaço normalizado como no colar), `manualDone` (só vale sem nó; ligar nós a apaga), `nodeCodes` (substitui os nós ligados; nó inexistente dá 400) e `groupId` (move para o fim de outro grupo) |
| `PUT` / `DELETE /api/graduacao/requisitos/{id}/nivel` | grava (`level`: `NUNCA_VI`, `MAIS_OU_MENOS`, `ENTENDO`, `APLICO`) / desfaz a autoavaliação; não altera status, progresso, agenda nem streak (D80) |
| `PATCH` / `DELETE /api/graduacao/requisitos/grupos/{id}` | renomeia (`label`) / apaga o grupo com os requisitos dele |
| `PUT /api/graduacao/requisitos/grupos/{id}/home` | escolhe o grupo que a home usa, no lugar do atual |
| `PUT /api/graduacao/requisitos/ordem` | reordena um grupo: `groupId` e `ids` com todos os requisitos dele, cada um uma vez, senão 400 |
| `DELETE /api/graduacao/requisitos/{id}` · `DELETE /api/graduacao/requisitos` | remove um requisito / a checklist inteira (204); nós e progresso não são tocados. Requisito ou grupo de outra conta responde 404, como o inexistente |
| `POST /api/feedback` | envia um feedback, opcionalmente amarrado a um nó |
| `GET /api/metrics/mvp` | os quatro critérios de sucesso do MVP, com valor e meta |

As regras por trás de streak, diário, próximo grau e SRS estão em [`regras-de-negocio.md`](regras-de-negocio.md).

## Administração

Todas sob `/api/admin/**` e portanto `403` para quem não administra.

| Rota | O que faz |
|---|---|
| `GET /api/admin/painel` | acessos, funil, origem e perfil de uso; `dias` é 7, 30 ou 90 (qualquer outro valor é `400`) |
| `GET /api/admin/saude` | requisições, erro e latência do próprio app; `horas` é 24, 72 ou 168. Não responde se o site ficou fora do ar — app parado não mede |
| `GET /api/admin/usuarios` | lista as contas, da mais nova para a mais antiga; filtros `status`, `role` e `verificado`, busca por trecho de e-mail ou rótulo, `page`/`size` com teto de 100 |
| `POST /api/admin/usuarios/{id}/role` | promove a `ADMIN` ou rebaixa a `USUARIO` |
| `POST /api/admin/usuarios/{id}/status` | bloqueia (`RECUSADO`) ou devolve o acesso (`APROVADO`), com motivo |
| `GET /api/admin/feedback` | fila de feedback |
| `POST /api/admin/feedback/{id}/status` | decide um feedback |

A conta de demonstração (D39) não aparece na lista e não aceita nenhuma dessas ações.

## Erros

- **`401`** sem sessão; **`403`** sem papel, ou `acesso_recusado` para conta bloqueada (o portão
  relê o estado a cada requisição); **`409`** ao bloquear ou rebaixar a si mesmo ou a última conta
  de administração.
- **Entrada inválida responde `4xx`, nunca `500`.** O `@ExceptionHandler(Exception.class)` do
  `ApiExceptionHandler` tem precedência sobre o resolvedor do Spring, e o desvio de 4xx no começo
  dele só reconhece quem implementa `ErrorResponse`. `TypeMismatchException` e
  `HttpMessageNotReadableException` não implementam, e por isso têm handler próprio — foi assim que
  `?dias=abc` e corpo malformado deixaram de responder 500. **Rota nova com parâmetro tipado ou com
  corpo exige conferir que entrada inválida responde 4xx.**
- **`500` carrega um identificador de correlação** — oito caracteres, no corpo e no log. A mensagem
  da exceção fica só no log: erro não previsto é justamente aquele cujo texto ninguém revisou.

- **`503 banco_indisponivel`** quando a conexão com o banco cai no meio da requisição (D81). O
  `api-client` repete a **leitura** que recebe esse código ou `502`, por até 40 s, e nunca a escrita.

## CORS

Em produção web e API são a mesma origem e a lista de CORS nunca é consultada. Atrás do proxy do
Vite ela é: **verbo novo em rota sob `/api` precisa entrar na lista de métodos do
`SecurityConfig`**, senão responde `403 Invalid CORS request` antes do `ApiExceptionHandler` — sem
corpo, e sem quebrar teste de MockMvc nem de jsdom. Foi o defeito do `PATCH` do diário; o
`CorsMetodosTest` agora confere a lista contra os verbos que os controladores declaram.

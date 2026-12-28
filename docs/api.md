# API

Todas as rotas ficam sob `/api`, na mesma origem do app. A tabela é conferida com o código por teste.

| Rota | Exige login | O que faz |
|---|---|---|
| `GET /health` | não | Responde `{ ok, version }` |
| `POST /auth/request-otp` | não | `{ email }`: envia o código. Resposta sempre igual |
| `POST /auth/verify-otp` | não | `{ email, code, installed? }`: devolve `{ token, user }`. Toda recusa é o mesmo 401 |
| `GET /auth/me` | sim | `{ email, name }` |
| `GET /auth/sessions` | sim | Aparelhos conectados, o atual primeiro |
| `POST /auth/sessions/logout-others` | sim | Encerra os outros aparelhos |
| `DELETE /auth/sessions/:id` | sim | Encerra um aparelho |
| `POST /auth/logout` | sim | Encerra este aparelho |
| `GET /auth/tokens` | sim | Tokens de acesso, sem o valor |
| `POST /auth/tokens` | sim | `{ name }`: devolve `{ token, tokens }`. O valor só aparece aqui |
| `DELETE /auth/tokens/:id` | sim | Revoga um token |
| `GET /aliases` | sim | `{ domain, aliases }`: o inventário, com a quantidade de mensagens e de não lidas de cada alias |
| `POST /aliases` | sim | `{ address, name, url?, description? }`: `address` é o que vem antes do `@`, e `url`, o site do serviço. 409 se já existe, mesmo desativado. Leva para o inventário o que já chegou para ele |
| `PUT /aliases/:address` | sim | `{ name?, url?, description?, active? }`: o endereço não muda |
| `DELETE /aliases/:address` | sim | Exclui o alias e todas as mensagens dele. O que chegar depois vai para os não cadastrados |
| `GET /messages` | sim | `?address&cursor&box`: `{ messages, next, total }`, da mais nova para a mais antiga, 50 por vez. Sem `address`, de todos os aliases. `box=unregistered`: fora do inventário, com `expiresAt` |
| `GET /messages/:box/:address/:id` | sim | `{ message, body }`. `box` é `registered` ou `unregistered`. O HTML vem como chegou: quem exibe sanitiza |
| `POST /messages/:box/:address/:id/read` | sim | Marca como lida |
| `DELETE /messages/:box/:address/:id` | sim | Exclui a mensagem e o original |
| `GET /unregistered` | sim | `?cursor`: `{ groups, next, total }`, mensagens fora do inventário por endereço. `total` conta mensagens |
| `GET /unread` | sim | `{ registered, unregistered }`: mensagens não lidas, para o menu |

Erro: status HTTP e `{ message }`. Toda resposta leva `X-App-Version` e `Cache-Control: no-store`.

# Null Box

Caixa de e-mail fantasma, para usar em cadastro de contas de serviços online e evitar proliferação de spam

## Onde está cada coisa

| Assunto | Arquivo |
|---|---|
| Conceito: problema, telas, dados e o que fica fora | [docs/conceito.md](docs/conceito.md) |
| Rotas da API | [docs/api.md](docs/api.md) |
| Publicação | [docs/deploy.md](docs/deploy.md) |

## Comandos

- `npm install`, `npm run seed` e `npm run dev`: app em http://localhost:5254, usuário `dev@null-box.local`, código de acesso no terminal.
- `npm run receive -- --exemplos`: cadastros e mensagens fictícios. `npm run receive -- arquivo.eml loja [--dias 3]`: simula uma chegada.
- `npm test`, `npm run typecheck`, `npm run build`.

## Regras

- `apps/{api,web}/src/platform/` não conhece o negócio. O código do projeto fica fora dela e se liga em `apps/api/src/router.ts` e `apps/web/src/main.tsx`.
- Dados só com escrita condicional: `platform/lib/storage.ts` não oferece gravação direta.
- O que abre por cima da tela usa `useBackClose`, para o botão voltar fechar primeiro.
- Nome e versão em `app.config.json`; paleta em `apps/web/src/platform/theme.css`.
- Repositório público: domínio, e-mails, IDs e nomes de recursos da conta só em `infra/samconfig.toml`, ignorado pelo Git. Em exemplos e testes, `nb.exemplo.com`.
- Só recebe: o app nunca envia, responde nem encaminha mensagens. O único e-mail que sai é o do código de acesso.
- O alias de uma mensagem vem do envelope da entrega, nunca do cabeçalho `To`.
- Mensagem recebida é conteúdo hostil: HTML sanitizado e isolado do app, imagens externas bloqueadas por padrão.
- Remetente, assunto, endereço e conteúdo de mensagens não vão para o log.
- Mensagem de alias cadastrado só é excluída por pedido da pessoa. A dos não cadastrados vence em 7 dias.
- Nada foi publicado ainda.

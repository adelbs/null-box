# Publicação

Nada foi publicado ainda. O endereço será https://app.exemplo.com. O domínio e os nomes estão em `infra/samconfig.toml`.

## Primeira vez

Os passos 1 a 4 usam a conta de administrador (`AWS_PROFILE`), que tem acesso amplo.

1. `npm run deploy:base`: bucket de dados e bucket de pacotes (stack `nb-base`).
2. `npm run deploy:secret`: chave que assina as sessões, no SSM. Não sobrescreve uma existente.
3. Criar o usuário IAM `nb-deploy` com a política `infra/iam-deploy-policy.json` e configurar o perfil `nb-deploy` no computador.
4. `npm run user:add -- email@dominio "Nome"`. O e-mail precisa estar verificado no SES, que está em sandbox. O remetente `exemplo.com` já está verificado.
5. `npm run deploy`.

## Atualizações

- `npm run deploy` publica API e site; `deploy:infra` e `deploy:web`, só uma parte. Para rodar só as travas: `npm run deploy -- --conferir`.
- O comando exige a `main` sem alterações pendentes, roda testes e tipos, mostra as mudanças na AWS e pede confirmação. No fim, cria a tag `vX.Y.Z` com as release notes do pacote.
- A tag fica só no computador até ser enviada com `git push origin vX.Y.Z`.

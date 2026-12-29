# Publicação

O app fica em https://nb.exemplo.com, e os e-mails chegam em `qualquer-coisa@nb.exemplo.com`. O domínio e os nomes da conta estão em `infra/samconfig.toml`, ignorado pelo Git; comece copiando `infra/samconfig.example.toml`.

O app usa um **subdomínio só dele**: todo e-mail desse nome vai para a AWS. O domínio principal continua recebendo onde já recebe.

## Primeira vez

Precisa do AWS CLI, do SAM CLI e do domínio em uma zona do Route 53, na região `us-east-1`. Tudo aqui usa a conta de administrador (`AWS_PROFILE`), que tem acesso amplo, inclusive a primeira publicação.

1. `npm run deploy:base`: bucket de dados, bucket de pacotes e o teto de permissões `nb-boundary` (stack `nb-base`). Repetir quando `infra/base.yaml` mudar.
2. `npm run deploy:secret`: chave que assina as sessões, no SSM. Não sobrescreve uma existente.
3. `DATA_BUCKET=<DataBucketName> npm run user:add -- voce@exemplo.com "Nome"`, com o bucket de dados que está em `infra/samconfig.toml`. É o e-mail que recebe o código de acesso: use um **de fora** deste app, ou você pode ficar sem entrar. Com o SES em sandbox, ele e o domínio do remetente precisam estar verificados no SES.
4. `AWS_PROFILE=<administrador> npm run deploy`, com `ReceiveEmail=nao`. Entrar no app e conferir.
5. Criar o usuário IAM `nb-deploy` com as três políticas de `infra/iam-deploy-policy*.json` e configurar o perfil `nb-deploy` no computador. Daqui em diante, `npm run deploy` usa esse perfil. Trocar nos arquivos:
   - `CONTA`, `ZONA` e `DOMINIO`: a conta, a zona do Route 53 e o endereço do app;
   - `ID_OAC` e `ID_HEADERS`: os ids do `AppOriginAccessControl` e da `SecurityHeadersPolicy` criados no stack `nb-app`.
6. Ligar o recebimento, como abaixo.

O `nb-deploy` só altera o que é deste app: recursos com o prefixo `nb-`, API e certificado com a etiqueta `project`, DNS do endereço do app e as próprias políticas do CloudFront. As regras de recebimento do SES são a exceção, porque a AWS não aceita essa restrição. Recriar a API ou as políticas do CloudFront volta a exigir o administrador.

## Ligar o recebimento

1. Verificar no SES o domínio que vai receber. Se só o domínio principal estiver verificado e a mensagem de teste não chegar, verificar também o subdomínio.
2. Ver se já há um conjunto de regras ativo. A conta só pode ter **um por região**: ativar outro desliga o recebimento de quem usa o atual.

   ```bash
   aws ses describe-active-receipt-rule-set --region us-east-1 --query Metadata.Name
   ```

   Se houver, usar o nome dele. Se não houver, criar e ativar um:

   ```bash
   aws ses create-receipt-rule-set --region us-east-1 --rule-set-name principal
   ```

   ```bash
   aws ses set-active-receipt-rule-set --region us-east-1 --rule-set-name principal
   ```

3. Em `infra/samconfig.toml`, pôr o nome em `ReceiptRuleSetName` e mudar `ReceiveEmail` para `sim`.
4. `npm run deploy:infra`. Cria a regra `nb-inbound` nesse conjunto e depois o registro MX.
5. Confirmar a inscrição que a AWS envia para o `AlertEmail`.
6. De outro e-mail, enviar para um alias cadastrado, um não cadastrado e um desativado.

## Avisos e problemas

- **`nb-inbound-volume`:** mais de 500 e-mails em uma hora. Para interromper, voltar `ReceiveEmail` para `nao` e rodar `npm run deploy:infra`. O MX sai do ar, e quem enviar recebe erro.
- **`nb-inbound-failures`:** o app tentou três vezes e não guardou um e-mail. O evento fica 14 dias na fila `nb-inbound-failures`, e o original, 30 dias em `inbound/`. Ver a causa no log `/aws/lambda/nb-inbound`, corrigir e reenviar o evento: o corpo da mensagem da fila é a entrada da função.

  ```bash
  aws lambda invoke --region us-east-1 --function-name nb-inbound --cli-binary-format raw-in-base64-out --payload file://evento.json /dev/null
  ```

  Reenviar mais de uma vez não duplica mensagens. Depois, apagar o evento da fila.

## Quanto tempo os dados ficam

| O quê | Prazo |
|---|---|
| Mensagens de aliases cadastrados | Até serem excluídas no app |
| Versões antigas e mensagens excluídas | 180 dias, só pela AWS |
| Mensagens de endereços não cadastrados | 7 dias no app; os arquivos saem do S3 cerca de dois dias depois |
| Logs, sem dados das mensagens | 30 dias |

## Permissão nova para as funções

O que as funções podem fazer na AWS tem um teto, `nb-boundary`, em `infra/base.yaml`. Permissão que está no `infra/template.yaml` e não no teto é negada, sem erro na publicação. Ao usar um serviço novo da AWS:

1. incluir a permissão em `infra/base.yaml` e rodar `npm run deploy:base`, como administrador;
2. incluir no `infra/template.yaml` e publicar com `npm run deploy`.

## Atualizações

- `npm run deploy` publica API e site; `deploy:infra` e `deploy:web`, só uma parte. Para rodar só as travas: `npm run deploy -- --conferir`.
- O comando exige a `main` sem alterações pendentes, roda testes e tipos, mostra as mudanças na AWS e pede confirmação. No fim, cria a tag `vX.Y.Z` com as notas da versão.
- A tag fica só no computador até ser enviada com `git push origin vX.Y.Z`.

---
status: aprovado
---

# Conceito

## Problema e pessoas

Cadastro em serviço online pede um e-mail, e o endereço pessoal acaba recebendo spam. O Null Box recebe esses e-mails em um domínio próprio e mostra as mensagens no app, sem nunca encaminhar para a caixa pessoal.

Uso individual: uma instalação, uma pessoa. Hoje isso é resolvido à mão, lendo pela linha de comando os arquivos que o SES grava no S3.

## Primeira versão

- Receber qualquer endereço do domínio (coringa), sem configurar cada um na AWS.
- Inventário de aliases: qual endereço é usado em qual serviço.
- Mensagens organizadas por alias cadastrado.
- Ler a mensagem, com imagens externas bloqueadas por padrão.
- Mensagens de aliases cadastrados guardadas por tempo indeterminado; exclusão manual.
- Mensagens para endereços não cadastrados ficam 7 dias em uma área separada e depois são excluídas. Cadastrar o alias nesse prazo leva as mensagens dele para o inventário.
- A lista se atualiza sozinha com o app aberto.
- Abrir uma mensagem marca como lida. O menu mostra quantas não foram lidas.

## Fora da primeira versão

- Responder ou enviar e-mail.
- Encaminhar para a caixa pessoal.
- Baixar anexos.
- Expurgo programado das mensagens de aliases cadastrados.
- Várias pessoas na mesma instalação.
- Aviso no celular quando chega mensagem.

## Telas

1. **Entrada** (inicial): mensagens de todos os aliases, da mais nova para a mais antiga.
2. **Aliases:** o inventário, com nome, endereço, situação, quantidade de mensagens e de não lidas. Cadastrar, com sugestão de endereço a partir do nome, editar, copiar, desativar, reativar e excluir.
3. **Alias:** dados do cadastro e as mensagens dele.
4. **Mensagem:** leitura e exclusão. Anexos aparecem só pelo nome.
5. **Não cadastrados:** mensagens para endereços fora do inventário, com a data em que serão excluídas e um botão para cadastrar o alias.
6. **Ajustes:** sessões, PIN, tema e versão.

Caminho principal: inventar um alias no cadastro de um serviço, abrir o app, ver a mensagem em Não cadastrados, copiar o código ou abrir o link e cadastrar o alias.

## Dados

- **Aliases:** nome (só descritivo), endereço, URL do serviço, descrição, situação e data de criação. Maiúsculas e minúsculas não fazem diferença no endereço.
- **Mensagens:** arquivo original e um resumo para as listas. São dados pessoais e podem conter códigos de acesso, então não vão para o log.
- **Alias desativado:** as mensagens novas são descartadas na chegada, e as antigas ficam.
- **Alias excluído:** as mensagens dele são excluídas junto, e as que chegarem depois vão para os não cadastrados.
- **Exclusão:** a mensagem some do app na hora. A cópia de segurança (versões antigas do bucket) é apagada em até 180 dias.
- Só o dono altera. O S3 basta: uma pessoa e pouco volume.

## Stack e módulos

- **Perfil:** app instalável no celular (PWA), com login por código enviado ao e-mail pessoal e PIN no aparelho.
- **Stack:** TypeScript, React, Vite e Tailwind no app; uma Lambda em Node.js na API; dados em JSON no S3; infraestrutura em AWS SAM.
- **Recebimento:** o Amazon SES grava o original no S3 e aciona a Lambda, que identifica o alias e organiza.
- **Endereço:** um subdomínio próprio serve ao app e aos e-mails (`alias@nb.exemplo.com`), sem interferir no e-mail do domínio principal. O nome é curto e neutro, para não revelar em um cadastro que é uma caixa descartável.
- **Segurança da leitura:** o HTML da mensagem é sanitizado e exibido isolado do app, com imagens externas bloqueadas por padrão.
- **Módulos opcionais:** nenhum.
- **Custo:** só o uso dos serviços da AWS, estimado em centavos por mês no uso pessoal.

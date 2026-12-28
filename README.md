# Null Box

Uma caixa de e-mail só para cadastros. Você usa um endereço diferente em cada serviço (`loja@nb.exemplo.com`, `curso@nb.exemplo.com`) sem precisar criá-lo antes, e lê tudo em um app próprio, no celular ou no computador. O seu e-mail de verdade fica fora dos cadastros.

<p>
  <img src="docs/imagens/entrada.jpg" alt="Entrada com três mensagens, cada uma com o serviço a que o endereço pertence" width="640">
  <img src="docs/imagens/mensagem.jpg" alt="Mensagem aberta no celular, com imagens externas bloqueadas" width="205">
</p>

- **Um endereço por serviço.** O inventário diz onde cada um foi usado. Se começar a chegar spam, dá para saber por onde o endereço vazou, e desativar só ele.
- **Nada se perde por esquecimento.** Mensagem para um endereço que não está no inventário fica 7 dias em uma área separada. Ao cadastrar o endereço, as mensagens vão junto.
- **Leitura protegida.** Imagens externas bloqueadas, sem scripts, e os links aparecem com o destino real.
- **Suas mensagens ficam com você**, na sua conta da AWS, até você excluir.

## O que ele não faz

- Não envia, não responde e não encaminha.
- Não avisa quando chega mensagem e não baixa anexos: só mostra que existem.
- É para uma pessoa. Não há caixas separadas por usuário.

**Não use para contas importantes**, como banco, governo ou o e-mail de recuperação de outras contas. Se o domínio vencer ou a sua conta da AWS for encerrada, você perde o acesso ao que chega nele.

## Testar no computador

Precisa do Node 22.18 ou mais novo. Não precisa de conta na AWS.

```bash
git clone https://github.com/adelbs/null-box.git && cd null-box
```

```bash
npm install && npm run seed
```

```bash
npm run dev
```

Abra http://localhost:5254 e entre com `dev@null-box.local`. O código de acesso aparece no terminal. Para ter o que ver, crie cadastros e mensagens fictícias, em outro terminal:

```bash
npm run receive -- --exemplos
```

## Instalar na sua conta

Você precisa de:

- uma conta da AWS, com o AWS CLI e o SAM CLI instalados;
- um domínio com a zona no Route 53. O app usa só um subdomínio, e o e-mail do domínio principal não muda.

O passo a passo está em [docs/deploy.md](docs/deploy.md).

**Custo:** paga-se pelo uso. Com o volume de uma pessoa, a estimativa é de centavos de dólar por mês, além do domínio e da zona do Route 53 (US$ 0,50 por mês). O app avisa por e-mail se chegarem mais de 500 mensagens em uma hora.

## Como funciona

O Amazon SES recebe tudo o que chega ao subdomínio e grava no S3. Uma função Lambda separa cada mensagem pelo inventário: cadastrada, não cadastrada ou descartada, se o endereço estiver desativado. O app é um site no CloudFront com uma API em Lambda. Não há banco de dados.

- [Conceito](docs/conceito.md): o problema, as telas e o que ficou de fora
- [Rotas da API](docs/api.md)
- [Decisões](docs/adr)

## Licença

[MIT](LICENSE)

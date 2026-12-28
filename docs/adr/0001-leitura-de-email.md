# ADR-0001: postal-mime para ler e-mails

**Situação:** aceito · **Data:** 2026-12-28

## Contexto

O original gravado pelo SES precisa virar remetente, assunto, texto, HTML e lista de anexos. O conteúdo vem de qualquer pessoa: pode estar quebrado, usar codificações antigas ou tentar esgotar a memória.

## Decisão

Usar o `postal-mime`. Não tem dependências, usa o `TextDecoder` do Node para as codificações e tem limites para partes aninhadas, quantidade de partes e tamanho dos cabeçalhos.

A alternativa era o `mailparser`, mais antigo, que traz sete dependências diretas.

## Consequências

- O app lê só os primeiros 10 MB do original. O que passa disso é anexo, que a primeira versão não abre.
- Se a leitura falhar, a mensagem aparece como ilegível, com o começo do original em texto. O original fica guardado inteiro.
- O HTML sai como veio. Quem exibe é responsável por sanitizar.

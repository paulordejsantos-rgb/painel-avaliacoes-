---
description: Guia passo a passo para vincular um novo restaurante-cliente ao Painel de Avaliações
---

Você vai guiar o usuário, passo a passo, na vinculação de um novo restaurante-cliente ao Painel de Avaliações. Siga as etapas abaixo **em ordem**, uma de cada vez — não pule etapas nem avance sem a informação necessária do usuário.

## Passo 1 — Nome de exibição do restaurante

Pergunte ao usuário qual é o **nome de exibição exato** do restaurante. Deixe claro que esse nome precisa bater **caractere por caractere** (incluindo acentos, maiúsculas/minúsculas e espaços) com o nome usado na coluna `restaurante` da tabela `avaliacoes`, pois é essa string que liga o restaurante às avaliações existentes.

Se possível, sugira consultar a tabela `avaliacoes` (via Supabase) para confirmar o nome exato antes de prosseguir, em vez de confiar de memória.

## Passo 2 — E-mail do dono (login)

Pergunte qual e-mail será usado como **login do dono** do restaurante no painel.

## Passo 3 — Criar o usuário no Supabase

Instrua o usuário a criar o usuário manualmente no painel do Supabase:

1. Acessar **Authentication → Users**
2. Clicar em **Add user** (ou **Invite user**, conforme preferir)
3. Usar o e-mail informado no Passo 2
4. Definir uma **senha temporária** (explique que ela deverá ser trocada/testada antes de ser repassada ao cliente)

Não crie o usuário por você mesmo via SQL ou API — essa etapa deve ser feita manualmente pelo usuário no painel do Supabase, pois envolve autenticação.

## Passo 4 — Obter o user_id

Peça ao usuário o **user_id (UUID)** gerado para o novo usuário, visível na tela de detalhes do usuário em Authentication → Users.

## Passo 5 — Atualizar a constraint CHECK do nome do restaurante

As colunas `restaurante` em `avaliacoes`, `perfis_restaurante`, `sugestao_dia`, `documentos`, `instalacao_cliente` e `leads` têm uma constraint `CHECK` que só permite uma lista fixa de nomes de restaurante. Antes de inserir o vínculo, confirme o texto atual da constraint em cada uma dessas 3 tabelas (via `list_tables` ou consulta ao schema) e, se o nome do Passo 1 ainda não estiver na lista, monte o SQL para adicioná-lo, por exemplo:

```sql
alter table avaliacoes drop constraint avaliacoes_restaurante_check;
alter table avaliacoes add constraint avaliacoes_restaurante_check
  check (restaurante = any (array['Pizzaria Premium', 'The Burger Foundry', 'Bistrô Elegante', 'Peso & Sabor', '<nome_exibicao_exato>']));

alter table perfis_restaurante drop constraint perfis_restaurante_restaurante_check;
alter table perfis_restaurante add constraint perfis_restaurante_restaurante_check
  check (restaurante = any (array['Pizzaria Premium', 'The Burger Foundry', 'Bistrô Elegante', 'Peso & Sabor', '<nome_exibicao_exato>']));

alter table sugestao_dia drop constraint sugestao_dia_restaurante_check;
alter table sugestao_dia add constraint sugestao_dia_restaurante_check
  check (restaurante = any (array['Pizzaria Premium', 'The Burger Foundry', 'Bistrô Elegante', 'Peso & Sabor', '<nome_exibicao_exato>']));
```

Faça o mesmo em `documentos`, `instalacao_cliente` e `leads` (em `documentos` e `leads` a coluna aceita vazio: mantenha o `restaurante is null or` da regra atual). Use os nomes de constraint reais (podem variar) e a lista de valores já existente — não invente valores, confirme o estado atual antes de gerar o SQL final. **Essa é uma alteração de schema: apresente o SQL e só execute com confirmação explícita do usuário.**

## Passo 6 — Inserir o vínculo em `perfis_restaurante`

Com o `user_id` (Passo 4) e o nome de exibição exato (Passo 1) em mãos, e a constraint já atualizada (Passo 5), monte e apresente o SQL de inserção, por exemplo:

```sql
insert into perfis_restaurante (user_id, restaurante)
values ('<user_id>', '<nome_exibicao_exato>');
```

Confira os nomes de coluna reais da tabela `perfis_restaurante` (via `list_tables` ou consulta ao schema) antes de gerar o SQL final. Execute o SQL apenas com confirmação do usuário.

## Passo 7 — Confirmar o vínculo

Após a inserção, rode um `SELECT` para confirmar que o vínculo foi criado corretamente, por exemplo:

```sql
select * from perfis_restaurante where user_id = '<user_id>';
```

Mostre o resultado ao usuário e confirme que a coluna `restaurante` bate exatamente com o nome usado em `avaliacoes`.

## Passo 8 — Portal e instalação

1. Crie a pasta do portal copiando `pizzaria-premium/index.html` para `/<slug>/index.html` (o arquivo é igual para todos; ele lê o restaurante do login).
2. Acrescente o nome e o slug em `SLUG_POR_RESTAURANTE` de `assets/js/instalacao-cliente.js` e de `index.html`/`instalacao.html`.
3. Lembre o usuário: em **Instalação**, no lead do cliente, clicar em **Enviar manual**. O painel pede o restaurante e o e-mail do dono, libera a instalação e prepara o e-mail.

## Passo 9 — Testar antes de repassar a senha

Finalize lembrando o usuário de **testar o login** (e-mail + senha temporária) no painel antes de repassar as credenciais ao cliente, garantindo que o acesso funciona e que o restaurante correto aparece vinculado.

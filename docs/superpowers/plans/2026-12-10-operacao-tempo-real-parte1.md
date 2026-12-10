# Operação em tempo real — Parte 1 (banco, Caixa, Cozinha, Pizzaria) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na Pizzaria Premium, o garçom/caixa abre a mesa e recebe um código de 4 números; o cliente, com o código, faz pedido e chama garçom/conta pelo cardápio; o pedido aparece na hora no Caixa e na Cozinha; a Cozinha marca preparando/pronto e o cliente vê o estado no celular.

**Architecture:** Tabelas novas no Supabase com RLS; toda escrita passa por funções `security definer` (as do cliente, sem login, recebem o código da mesa; as da equipe checam `pode_operar`). Caixa e Cozinha são páginas HTML finas em `pizzaria-premium/` que carregam um script compartilhado e assinam Supabase Realtime. O cardápio (repo Next.js separado) chama as funções via REST `rpc/`.

**Tech Stack:** HTML + JS puro + supabase-js v2 (CDN) no painel; `node --test` para regras puras; Postgres/Supabase (RLS, Realtime); Next.js 16 / React 19 no cardápio.

**Spec:** `docs/superpowers/specs/2026-12-10-operacao-tempo-real-design.md`

**Escopo desta parte:** peças 1, 2 e 3 do spec (banco + regras; Pizzaria + Caixa; Cozinha + estado no celular). Ficam para a Parte 2: tela do Garçom, aba Movimento do dono, página Operação do Paulo e "Limpar demonstração", Burger Foundry e Bistrô Elegante, redirecionar login de equipe no portal, manuais e site.

## Global Constraints

- Painel: repo `C:\MEUS PROJETOS\01-Projetos-Producao\Painel-Avaliacoes`. Trabalhar no ramo novo `operacao-tempo-real` criado a partir de `main` (não de `autoinstalacao`, que o Paulo ainda não quer publicar). Push em `main` publica — **merge/push só com OK do Paulo**.
- Cardápio: repo `C:\MEUS PROJETOS\01-Projetos-Producao\cardapios\acd-pizzaria-premium`, ramo `operacao-tempo-real`. Push só com OK do Paulo. Ler `node_modules/next/dist/docs/` antes de usar API do Next (AGENTS.md do repo).
- Migração em produção (`chwxepwdsyspcdkalaic`) **só com "pode aplicar" explícito do Paulo**, sempre com `_ROLLBACK.sql`.
- Restaurantes permitidos (CHECK): `'Pizzaria Premium','The Burger Foundry','Bistrô Elegante','Peso & Sabor'`. Slug da Pizzaria: `pizzaria-premium`.
- Funções: `security definer`, `set search_path = ''`, nomes de tabela qualificados com `public.`; `revoke ... from public` e `grant` explícito.
- Visual: `assets/css/marca.css` (marinho `--bg #0c1a2e`, dourado `--gold #C9A84C`); todo texto vindo do banco passa por `esc()` antes de ir para `innerHTML`.
- Código da mesa: 4 dígitos `0000`–`9999`, novo a cada abertura. 5 erros seguidos bloqueiam a mesa por 10 minutos.
- Estados do pedido: `recebido` → `preparando` → `pronto` → `entregue` (só para a frente, um passo por vez).
- Mesas da Pizzaria (demonstração): 12. Pizzaria marcada como demonstração.
- Textos de tela em português do Brasil; nada de dados inventados apresentados como reais.

## Review Focus

1. **Tentativa errada que não fica gravada** — se a função do cliente fizer `raise` no código errado, a transação desfaz o contador e o bloqueio nunca acontece. Esperado: erros do cliente voltam como `{ok:false, erro:...}` (sem `raise`) e o contador persiste. Teste no Task 2.
2. **Código de uma abertura anterior guardado no celular** — o cliente volta outro dia com o código velho no `localStorage`. Esperado: `codigo_errado`, o cardápio apaga o código guardado e pede de novo. Testes no Task 2 e Task 5.
3. **Abrir a mesma mesa duas vezes** (caixa e garçom ao mesmo tempo). Esperado: a segunda abertura devolve a comanda já aberta, com o mesmo código; nunca duas comandas abertas. Teste no Task 2.
4. **Itens adulterados** (preço negativo, quantidade 0 ou 999, nome de 5 mil caracteres, lista vazia, 200 itens). Esperado: recusado pela função com `itens_invalidos`; total sempre recalculado no banco. Testes nos Tasks 1 e 2.
5. **Conexão em tempo real caindo** (Wi-Fi do restaurante oscila). Esperado: faixa "Sem conexão — reconectando", e ao voltar a tela recarrega tudo do banco, sem perder pedido. Verificação no Task 3.

---

### Task 1: Ramo e regras puras da operação

**Files:**
- Create: `assets/js/operacao.js` (UMD: `window.Operacao` / `module.exports`, mesmo formato de `assets/js/instalacao-cliente.js`)
- Test: `tests/operacao.test.js`

**Interfaces:**
- Produces (usado pelos Tasks 3, 4 e, copiado em TS, 5):
  - `ESTADOS_PEDIDO: ['recebido','preparando','pronto','entregue']`
  - `proximoEstado(estado: string) -> string|null` (`'entregue'` e desconhecido → `null`)
  - `ROTULO_ESTADO: {recebido:'Recebido', preparando:'Preparando', pronto:'Pronto', entregue:'Entregue'}`
  - `validarItens(itens: Array<{nome,qtd,preco,obs?}>) -> string|null` — mesmos limites da função SQL: 1–50 itens; `nome` texto 1–80; `qtd` inteiro 1–50; `preco` número 0–1000; `obs` até 200. Devolve `'itens_invalidos'` ou `null`.
  - `totalItens(itens) -> number` (soma `qtd*preco`, arredondado a 2 casas)
  - `formatarBRL(v: number) -> string` (`'R$ 1.234,50'`)
  - `mesaDaUrl(search: string) -> number|null` (`'?mesa=3'` → 3; ausente, `0`, `-1`, `abc`, `3.5` → `null`)
  - `codigoValido(c: string) -> boolean` (exatamente 4 dígitos)
  - `minutosDesde(iso: string, agora: Date) -> number` (inteiro, arredondado para baixo, nunca negativo)
  - `gradeMesas(numMesas: number, comandas: Array<{mesa,fechada_em}>, avisos: Array<{mesa,atendido_em}>) -> Array<{mesa, aberta:boolean, avisos:number}>` (só comandas sem `fechada_em` e avisos sem `atendido_em` contam)
  - `MENSAGEM_ERRO: {mesa_fechada:'Peça ao garçom para abrir a sua mesa.', codigo_errado:'Código incorreto — confira com o garçom.', bloqueada:'Muitas tentativas. Chame o garçom.', itens_invalidos:'Não foi possível enviar este pedido.', limite:'Muitos pedidos seguidos. Aguarde um pouco.', mesa_inexistente:'Mesa não encontrada.'}`

- [ ] **Step 1: Criar o ramo**

Run: `git checkout -b operacao-tempo-real main` (os arquivos ainda não versionados — spec, este plano, `.gitignore`, `Checklist_Painel_Avaliacoes.docx` — continuam na pasta ao trocar de ramo).
Expected: `git status -sb` mostra `## operacao-tempo-real`; spec e plano presentes como não versionados. Não commitar o `.docx` nem o `.gitignore` solto.

- [ ] **Step 2: Escrever os testes que falham** em `tests/operacao.test.js`, incluindo pelo menos:

```js
test('proximoEstado anda um passo e para em entregue', () => {
  assert.equal(OP.proximoEstado('recebido'), 'preparando');
  assert.equal(OP.proximoEstado('pronto'), 'entregue');
  assert.equal(OP.proximoEstado('entregue'), null);
  assert.equal(OP.proximoEstado('xyz'), null);
});
test('validarItens recusa adulteração', () => {
  const ok = { nome: 'Margherita', qtd: 2, preco: 59.9 };
  assert.equal(OP.validarItens([ok]), null);
  for (const ruim of [[], [{ ...ok, preco: -1 }], [{ ...ok, qtd: 0 }], [{ ...ok, qtd: 51 }],
                      [{ ...ok, qtd: 1.5 }], [{ ...ok, nome: '' }], [{ ...ok, nome: 'x'.repeat(81) }],
                      [{ ...ok, obs: 'x'.repeat(201) }], [{ ...ok, preco: 1000.01 }], Array(51).fill(ok), null])
    assert.equal(OP.validarItens(ruim), 'itens_invalidos');
});
test('totalItens soma qtd*preco em centavos', () => {
  assert.equal(OP.totalItens([{ nome: 'a', qtd: 3, preco: 0.1 }, { nome: 'b', qtd: 1, preco: 59.9 }]), 60.2);
});
test('mesaDaUrl só aceita inteiro positivo', () => {
  assert.equal(OP.mesaDaUrl('?mesa=3'), 3);
  for (const s of ['', '?mesa=', '?mesa=0', '?mesa=-1', '?mesa=abc', '?mesa=3.5', '?x=1']) assert.equal(OP.mesaDaUrl(s), null);
});
test('codigoValido exige 4 dígitos', () => {
  assert.ok(OP.codigoValido('0482'));
  for (const c of ['482', '48210', 'abcd', ' 4821', '', null]) assert.equal(OP.codigoValido(c), false);
});
test('gradeMesas marca abertas e conta avisos pendentes', () => {
  const g = OP.gradeMesas(3, [{ mesa: 2, fechada_em: null }, { mesa: 3, fechada_em: '2026-12-10T10:00:00Z' }],
                            [{ mesa: 2, atendido_em: null }, { mesa: 2, atendido_em: '2026-12-10T10:00:00Z' }]);
  assert.deepEqual(g, [{ mesa: 1, aberta: false, avisos: 0 }, { mesa: 2, aberta: true, avisos: 1 }, { mesa: 3, aberta: false, avisos: 0 }]);
});
test('formatarBRL usa vírgula e ponto de milhar', () => { assert.equal(OP.formatarBRL(1234.5), 'R$ 1.234,50'); });
test('minutosDesde nunca negativo', () => {
  const agora = new Date('2026-12-10T12:10:30Z');
  assert.equal(OP.minutosDesde('2026-12-10T12:00:00Z', agora), 10);
  assert.equal(OP.minutosDesde('2026-12-10T12:20:00Z', agora), 0);
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL em `tests/operacao.test.js` (`Cannot find module '../assets/js/operacao.js'`); `tests/instalacao-cliente.test.js` não existe neste ramo (é de `autoinstalacao`), então só os novos rodam.

Nota: em `main` não existe `package.json`. Criar `package.json` com `{"private":true,"scripts":{"test":"node --test tests/*.test.js"}}` (o mesmo de `autoinstalacao`; o merge futuro dá conflito trivial idêntico).

- [ ] **Step 4: Implementar `assets/js/operacao.js`** com as assinaturas acima. `totalItens` calcula em centavos inteiros (`Math.round(preco*100)*qtd`) para não errar 0,1+0,2. `formatarBRL` sem `Intl` dependente de ambiente: monte a string à mão. Comentário no topo apontando para o spec e dizendo que os limites de `validarItens` são os mesmos da função SQL `fazer_pedido` ("mudou aqui, mude lá").

- [ ] **Step 5: Rodar e ver passar**

Run: `npm test`
Expected: PASS, todos os testes de `tests/operacao.test.js`.

- [ ] **Step 6: Commit**

```bash
git add package.json assets/js/operacao.js tests/operacao.test.js docs/superpowers/specs/2026-12-10-operacao-tempo-real-design.md docs/superpowers/plans/2026-12-10-operacao-tempo-real-parte1.md
git commit -m "Operação: regras puras de pedidos e mesas, com testes"
```

---

### Task 2: Banco — tabelas, permissões e funções

**Files:**
- Create: `migracoes/2026-12-10_operacao_tempo_real.sql`
- Create: `migracoes/2026-12-10_operacao_tempo_real_ROLLBACK.sql`
- Create: `migracoes/testes/2026-12-10_operacao_tempo_real_teste.sql`

**Interfaces:**
- Consumes: limites de `validarItens` (Task 1).
- Produces (Tasks 3–5 chamam exatamente estes nomes):
  - Tabelas `public.operacao_restaurantes(restaurante pk, num_mesas int, demonstracao bool)`, `public.equipe_restaurante(user_id pk → auth.users, restaurante)`, `public.comandas(id uuid pk, restaurante, mesa int, codigo text, aberta_em, aberta_por uuid, fechada_em, valor_pago numeric(10,2), tentativas_erradas int, bloqueada_ate timestamptz)`, `public.pedidos(id uuid pk, token uuid unique, comanda_id, restaurante, mesa, itens jsonb, total numeric(10,2), estado text, criado_em, preparando_em, pronto_em, entregue_em)`, `public.avisos(id uuid pk, comanda_id, restaurante, mesa, tipo text check in ('garcom','conta'), criado_em, atendido_em, atendido_por uuid)`.
  - `public.pode_operar(p_restaurante text) -> boolean` — admin, ou `equipe_restaurante`, ou `perfis_restaurante` daquele restaurante.
  - Cliente (grant `anon, authenticated`), todas devolvem `jsonb` `{ok:true,...}` ou `{ok:false, erro:<chave de MENSAGEM_ERRO>}` **sem raise**:
    - `conferir_codigo(p_restaurante text, p_mesa int, p_codigo text)` → `{ok:true}`
    - `fazer_pedido(p_restaurante text, p_mesa int, p_codigo text, p_itens jsonb)` → `{ok:true, token}`
    - `chamar(p_restaurante text, p_mesa int, p_codigo text, p_tipo text)` → `{ok:true}`
    - `ver_meus_pedidos(p_tokens uuid[])` → `{ok:true, pedidos:[{token, estado, criado_em, total}]}` (máx. 20 tokens; devolve só pedidos de comandas ainda abertas ou fechadas há menos de 2 h)
  - Equipe (grant `authenticated`, checam `pode_operar`, `raise` permitido aqui):
    - `abrir_mesa(p_restaurante text, p_mesa int)` → `jsonb {comanda_id, codigo}` (se já aberta, devolve a existente)
    - `fechar_mesa(p_comanda uuid, p_valor_pago numeric)` → `jsonb {ok:true}`
    - `avancar_pedido(p_pedido uuid)` → `jsonb {estado}` (usa a mesma ordem de `ESTADOS_PEDIDO`)
    - `atender_aviso(p_aviso uuid)` → `jsonb {ok:true}`

- [ ] **Step 1: Escrever o teste do banco** `migracoes/testes/2026-12-10_operacao_tempo_real_teste.sql`: um único `do $$ ... $$` que monta cenário, faz `assert`s e termina com `raise exception 'TESTE_OK'` (desfaz tudo). Simular usuários com `perform set_config('request.jwt.claims', json_build_object('sub', <uuid>, 'role','authenticated')::text, true)` e `set_config('role', ...)` conforme o teste da autoinstalação. Cobrir:
  - `fazer_pedido` com mesa fechada → `erro = 'mesa_fechada'`; mesa 99 → `'mesa_inexistente'`.
  - `abrir_mesa` por usuário sem vínculo → exceção; por admin → `codigo` de 4 dígitos; segunda chamada → mesma `comanda_id` e mesmo `codigo`.
  - `fazer_pedido` com código certo → `ok`, `token` não nulo, `total` recalculado (itens `[{nome:'a',qtd:3,preco:0.1}]` → `0.30`) mesmo se o JSON trouxer `total: 0.01`.
  - Itens adulterados (preço `-1`, `qtd 0`, lista vazia, 51 itens) → `'itens_invalidos'`.
  - **5 códigos errados → 5ª resposta `'bloqueada'` e o `tentativas_erradas` gravado = 5** (prova que não houve rollback); código certo durante o bloqueio → `'bloqueada'`.
  - Fechar e reabrir a mesa → código antigo dá `'codigo_errado'`.
  - `chamar('garcom')` duas vezes sem atender → um só aviso pendente.
  - 11º pedido na mesma comanda em 10 minutos → `'limite'`.
  - `avancar_pedido` anda recebido→preparando→pronto→entregue e grava cada horário; depois de entregue → exceção.
  - Usuário de equipe do restaurante A não lê comandas do B (`select count(*)` sob RLS = 0) e `abrir_mesa` no B → exceção.
  - `ver_meus_pedidos` com token inventado → lista vazia.

- [ ] **Step 2: Rodar e ver falhar (antes de existir a migração)**

Run (Supabase `execute_sql`): conteúdo do arquivo de teste.
Expected: erro `function public.abrir_mesa(...) does not exist` (ou `relation ... does not exist`), não `TESTE_OK`.

- [ ] **Step 3: Escrever a migração** `migracoes/2026-12-10_operacao_tempo_real.sql`, no estilo de `2026-12-10_instalacao_cliente.sql` (cabeçalho com spec e rollback). Pontos fixados:
  - CHECK de restaurante nas 5 tabelas com a lista dos 4 nomes. `operacao_restaurantes` semeada com `('Pizzaria Premium', 12, true)` (`on conflict do nothing`).
  - `create unique index comandas_uma_aberta on public.comandas(restaurante, mesa) where fechada_em is null;`
  - `pedidos.estado` com CHECK dos 4 estados e default `'recebido'`; `token` default `gen_random_uuid()`.
  - RLS ligada nas 5 tabelas. Políticas: admin `for all`; colaborador `for select`; `for select using (public.pode_operar(restaurante))` em `comandas`, `pedidos`, `avisos`, `operacao_restaurantes`; `equipe_restaurante` legível pelo próprio `user_id`. **Nenhuma** política de insert/update para não-admin — toda escrita é por função.
  - Ordem de checagem nas funções do cliente: restaurante/mesa existe (`mesa between 1 and num_mesas`) → comanda aberta → bloqueio vigente (`bloqueada_ate > now()` → `'bloqueada'`) → código (errado: `tentativas_erradas + 1`; ao chegar a 5, `bloqueada_ate = now() + interval '10 minutes'` e zera o contador; responde `'bloqueada'` na 5ª, `'codigo_errado'` nas anteriores; certo: zera o contador) → validação/limite → grava. `select ... for update` na comanda para não perder contagens concorrentes.
  - Código gerado: `lpad((floor(random()*10000))::int::text, 4, '0')`.
  - Limite: mais de 10 pedidos da mesma comanda nos últimos 10 minutos → `'limite'`.
  - `chamar`: se já existe aviso do mesmo tipo pendente na comanda, não cria outro e devolve `ok`.
  - `fechar_mesa`: grava `fechada_em = now()`, `valor_pago` (≥ 0, obrigatório); não mexe nos pedidos.
  - Realtime: `alter publication supabase_realtime add table public.comandas, public.pedidos, public.avisos;` (dentro de bloco que ignora "already member").
  - `revoke execute ... from public;` em todas; grants conforme Interfaces.
  - ROLLBACK: remove da publicação, `drop function` de cada uma (com assinatura), `drop table` na ordem avisos → pedidos → comandas → equipe_restaurante → operacao_restaurantes.

- [ ] **Step 4: PARAR e pedir ao Paulo "pode aplicar"** mostrando em 3 linhas o que a migração cria. Sem o OK, não aplicar.

- [ ] **Step 5: Aplicar e rodar o teste**

Run: `apply_migration` com o arquivo; depois `execute_sql` com o teste.
Expected: o teste termina com `TESTE_OK` (exceção proposital) e `select count(*) from public.comandas` = 0 depois. `get_advisors` (security) sem alerta novo além do já aceito para funções `security definer`.

- [ ] **Step 6: Commit**

```bash
git add migracoes/2026-12-10_operacao_tempo_real.sql migracoes/2026-12-10_operacao_tempo_real_ROLLBACK.sql migracoes/testes/2026-12-10_operacao_tempo_real_teste.sql
git commit -m "Operação: tabelas, permissões e funções de mesa, pedido e aviso"
```

---

### Task 3: Tela do Caixa

**Files:**
- Create: `assets/js/operacao-telas.js` (comum a Caixa e Cozinha)
- Create: `assets/css/operacao.css`
- Create: `pizzaria-premium/caixa.html`
- Modify: `CLAUDE.md` (seção "Operação em tempo real": páginas, tabelas, funções, como criar login de equipe)

**Interfaces:**
- Consumes: `window.Operacao` (Task 1); funções e tabelas do Task 2.
- Produces (Task 4 usa): `window.iniciarTelaOperacao({ restaurante: string, tela: 'caixa'|'cozinha', render: (estado) => void })`, onde `estado = { restaurante, numMesas, comandas, pedidos, avisos, conectado: boolean }` com só os registros de hoje e comandas abertas; e `window.OperacaoTela = { sb, esc, rpc(nome, args) -> Promise<jsonb>, tocarAlerta() }`. `rpc` mostra `alert` com a mensagem do erro e devolve `null` em falha.

- [ ] **Step 1: `assets/js/operacao-telas.js`.** Responsável por: login (mesma caixa de login do portal: e-mail e senha, `signInWithPassword`); depois do login, `rpc('pode_operar', {p_restaurante})` — se `false`, mostra "Este login não tem acesso a este restaurante" e botão Sair; carga inicial (comandas abertas + pedidos e avisos de comandas abertas, mais pedidos de hoje); `sb.channel('op-'+slug)` com `postgres_changes` em `comandas`, `pedidos`, `avisos` filtrado por `restaurante=eq.<nome>`; a cada evento, recarrega do banco (simples e à prova de evento perdido) e chama `render`; ao `CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED`, mostra faixa "Sem conexão — reconectando" e tenta de novo a cada 5 s; ao `SUBSCRIBED` de novo, recarrega tudo; botão "Ativar som" (toca um bipe com WebAudio e guarda que foi ativado), `navigator.vibrate(200)` quando chega pedido ou aviso novo; Wake Lock (`navigator.wakeLock.request('screen')`, repetir em `visibilitychange`). `esc()` igual ao do painel.

- [ ] **Step 2: `assets/css/operacao.css`** sobre `marca.css`: botões grandes (mín. 48 px de altura), grade de mesas em cartões, cores por estado, faixa de conexão, classe de alto contraste (`body.hc`) com botão para ligar.

- [ ] **Step 3: `pizzaria-premium/caixa.html`** fina: `marca.css`, `operacao.css`, supabase-js, `operacao.js`, `operacao-telas.js`, e `iniciarTelaOperacao({restaurante:'Pizzaria Premium', tela:'caixa', render})`. O `render` mostra:
  - Grade das 12 mesas (`gradeMesas`): fechada → botão "Abrir mesa" (`abrir_mesa`) ; aberta → número grande, **código em destaque**, minutos desde a abertura, contador de avisos.
  - Ao tocar uma mesa aberta: pedidos dela (itens, total informado, estado), botão "Marcar entregue" nos prontos (`avancar_pedido`), e "Fechar mesa": pede o valor pago (sugere a soma dos pedidos como valor inicial, editável); se houver pedido não entregue, confirma "N pedidos ainda não entregues — fechar mesmo assim?"; chama `fechar_mesa`.
  - Lista de avisos pendentes no topo ("Mesa 4 chama o garçom", "Mesa 3 pediu a conta", "Pedido da mesa 2 está pronto" para pedidos `pronto`), cada um com "Atendido" (`atender_aviso`; para pedido pronto, o botão é "Entregue").
  - Não usa `sw.js` (página em tempo real não deve vir do cache) — não adicionar a `PRECACHE_URLS`/`ADMIN_PATHS`.

- [ ] **Step 4: Verificar no navegador**

Run: servidor local (`python -m http.server 8090 --bind 127.0.0.1` na raiz do painel), abrir `http://localhost:8090/pizzaria-premium/caixa.html`, entrar com o login de admin do Paulo **digitado pelo próprio Paulo** (não pedir a senha).
Expected: grade com 12 mesas; "Abrir mesa 3" mostra um código de 4 dígitos; em outra aba, `fetch` para `rpc/fazer_pedido` com esse código faz o pedido aparecer no Caixa em até 3 s sem recarregar; desligar a rede (DevTools offline) mostra a faixa e, religando, a tela se atualiza. Fechar a mesa 3 com valor. Ao final, apagar as comandas de teste com `delete from public.comandas where restaurante='Pizzaria Premium'` (é demonstração) e anotar no ledger.

- [ ] **Step 5: Commit**

```bash
git add assets/js/operacao-telas.js assets/css/operacao.css pizzaria-premium/caixa.html CLAUDE.md
git commit -m "Operação: tela do Caixa em tempo real"
```

---

### Task 4: Tela da Cozinha

**Files:**
- Create: `pizzaria-premium/cozinha.html`

**Interfaces:**
- Consumes: `iniciarTelaOperacao`, `OperacaoTela.rpc` (Task 3); `proximoEstado`, `ROTULO_ESTADO`, `minutosDesde` (Task 1).

- [ ] **Step 1: `pizzaria-premium/cozinha.html`**, mesmo esqueleto do Caixa, `tela:'cozinha'`. Mostra só pedidos `recebido` e `preparando`, mais antigos primeiro, em cartões grandes: mesa, itens com quantidade e observação (observação em destaque), minutos de espera (cartão fica âmbar a partir de 15 min e vermelho a partir de 25). Um botão por cartão: "Começar" (recebido→preparando) e "Pronto" (preparando→pronto), via `avancar_pedido`. Pedido novo toca o alerta. Sem valores em dinheiro na cozinha.

- [ ] **Step 2: Verificar no navegador**

Expected: com Caixa e Cozinha abertos em duas abas, um pedido feito por `rpc/fazer_pedido` aparece nas duas; "Começar" e "Pronto" na Cozinha mudam o estado no Caixa em até 3 s; o pronto aparece como aviso no Caixa. Limpar as comandas de teste ao final.

- [ ] **Step 3: Commit**

```bash
git add pizzaria-premium/cozinha.html
git commit -m "Operação: tela da Cozinha"
```

---

### Task 5: Cardápio da Pizzaria envia pedido e chamados

**Files (repo `acd-pizzaria-premium`, ramo `operacao-tempo-real` a partir de `main`):**
- Create: `app/operacao.ts`
- Modify: `app/page.tsx` (`enviarPedido` ~l.347, `confirmarGarcom` ~l.450, `fecharConta` ~l.435, modal do garçom, rastreio `trackingStatus`)

**Interfaces:**
- Consumes: funções do cliente do Task 2 via `POST ${SUPABASE_URL}/rest/v1/rpc/<nome>` com os cabeçalhos já usados em `enviarAvaliacaoSupabase`; mensagens de `MENSAGEM_ERRO` (Task 1, copiadas — ver ruling abaixo).
- Produces (em `app/operacao.ts`): `RESTAURANTE = 'Pizzaria Premium'`; `mesaDaUrl(): number|null`; `codigoGuardado(mesa): string|null`, `guardarCodigo(mesa, c)`, `esquecerCodigo(mesa)` (chave `localStorage` `acd_codigo_mesa_<mesa>`); `fazerPedido(mesa, codigo, itens) -> Promise<{ok, erro?, token?}>`; `chamar(mesa, codigo, tipo)`; `conferirCodigo(mesa, codigo)`; `verMeusPedidos(tokens)`; `guardarToken(t)`/`tokensGuardados()` (chave `acd_pedidos_tokens`, no máx. 20); `MENSAGEM_ERRO`. Erro de rede → `{ok:false, erro:'rede'}` com mensagem "Sem conexão. Tente de novo."

Ruling registrado: as regras e mensagens ficam copiadas em TS (o cardápio é outro repo e outro deploy; não dá para importar `operacao.js` do painel). Custo se errado: mensagens divergirem — mitigado por comentário nos dois arquivos apontando um para o outro.

- [ ] **Step 1: Ler a documentação do Next instalado** sobre componentes cliente (`node_modules/next/dist/docs/`) só no que tocar; o arquivo já é `'use client'`.

- [ ] **Step 2: `app/operacao.ts`** com as funções acima.

- [ ] **Step 3: Modal do código da mesa** em `page.tsx`: campo numérico grande (`inputMode="numeric"`, `maxLength=4`, `aria-label="Código da mesa, 4 números, informado pelo garçom"`), botão Confirmar, narração "Digite o código de 4 números que o garçom informou" quando a narração estiver ligada. Confirmar chama `conferirCodigo`; ok → guarda e continua a ação pendente (pedido ou chamado); erro → mostra `MENSAGEM_ERRO[erro]`.

- [ ] **Step 4: `enviarPedido`**: sem `mesaDaUrl()` → notificação "Para pedir, escaneie o QR Code da sua mesa." e não envia; sem código → abre o modal e guarda a ação pendente; com código → `fazerPedido` com `itens = Object.values(carrinho).map(i => ({ nome: i.nome + (tamanho se pizza), qtd: i.qty, preco: i.precoFinal, obs: i.obs || undefined }))`. Ok → guarda token, limpa carrinho e segue o fluxo atual de avaliação; `codigo_errado` → `esquecerCodigo` e reabre o modal; outros erros → notificação com a mensagem. Remover o `setTimeout` que finge "pronto" em 12 s.

- [ ] **Step 5: Rastreio real**: enquanto houver tokens guardados com pedido não `entregue`, `verMeusPedidos` a cada 5 s; `trackingStatus` passa a refletir o pedido mais recente (`recebido`/`preparando` → "Preparando"; `pronto` → "Pronto"; `entregue` → some). A narração existente continua disparando na mudança.

- [ ] **Step 6: Chamados**: "Chamar Garçom" não pede mais o número da mesa (remover o campo `garcomMesa` do modal); confirma e chama `chamar(mesa, codigo, 'garcom')` com o mesmo tratamento de mesa ausente/código. "Fechar Conta" chama `chamar(..., 'conta')` antes do agradecimento existente; se falhar, mostra a mensagem e não mostra o agradecimento.

- [ ] **Step 7: Verificar**

Run: `npm run lint` e `npm run build` no repo do cardápio; depois `npm run dev` e, com o Caixa e a Cozinha do Task 3/4 abertos, abrir `http://localhost:3000/?mesa=3`.
Expected: lint e build sem erro. Com a mesa 3 fechada: "Peça ao garçom para abrir a sua mesa." Abrir a mesa 3 no Caixa; no cardápio, adicionar 2 itens e Enviar Pedido → pede o código; código errado → "Código incorreto"; certo → pedido aparece na Cozinha e no Caixa; "Começar"/"Pronto" na Cozinha mudam o rastreio no cardápio em até ~5 s; Chamar Garçom e Fechar Conta viram avisos no Caixa; sem `?mesa=` o pedido é recusado com a mensagem. Fechar e reabrir a mesa 3 → o cardápio com o código velho recebe "Código incorreto" e pede o novo. Limpar comandas de teste.

- [ ] **Step 8: Commit (no repo do cardápio)**

```bash
git add app/operacao.ts app/page.tsx
git commit -m "Cardápio envia pedido e chamados ao caixa e à cozinha, com código da mesa"
```

---

## Depois do último task

Revisão final do ramo (painel e cardápio) e relatório ao Paulo. Publicar = merge em `main` + push nos dois repos, **só com o OK dele**. Para a demonstração com login de equipe, criar o usuário de equipe da Pizzaria com o Paulo (ele define a senha) e inserir em `equipe_restaurante`.

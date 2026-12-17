# Suporte por chamados — plano de montagem

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dono abre chamado com número SUP-000001 no portal; Paulo responde e muda a situação em `suporte.html`.
**Architecture:** duas tabelas novas escritas só por funções `security definer`; lógica pura em `assets/js/suporte.js` (testada no Node); uma só tela `assets/js/portal-suporte.js` com modo `cliente` (aba no portal) e modo `admin` (página nova).
**Tech Stack:** HTML estático + supabase-js 2, `node --test`, Postgres (Supabase `chwxepwdsyspcdkalaic`).
**Spec:** `docs/superpowers/specs/2026-12-17-suporte-chamados-design.md`

## Global Constraints
- Assuntos: `cardapio` Cardápio · `pedidos` Pedidos e mesas · `avaliacoes` Avaliações · `cobranca` Cobrança e plano · `outro` Outro.
- Situações: `aberto` Aberto · `andamento` Em andamento · `resolvido` Resolvido. Só admin muda. Resposta do cliente em `resolvido` → `aberto`.
- Título 3–80 letras (após `trim`), mensagem 1–2000. Número `SUP-` + 6 dígitos.
- Dono só vê a própria casa (`eh_dono`); admin vê tudo; equipe e colaboradores nada.
- Texto na tela do cliente: "Respondemos em dias úteis, das 10h às 18h." e o WhatsApp (21) 99098-0965.
- Banco: só acrescenta; arquivo `_ROLLBACK`; aplicar e testar no banco só com OK do Paulo.
- Avisos do sino sem o texto do cliente (colaboradores leem `notificacoes`).

## Review Focus
- Dono de uma casa abrindo/lendo chamado de outra → recusado (teste SQL).
- Caixa/cozinha (`equipe_restaurante`) lendo chamados → 0 linhas (teste SQL).
- Texto com `<script>` no título/mensagem → aparece como texto (teste JS de `esc`/render).
- Duplo clique em "Enviar" → um chamado só (botão desabilitado até a resposta).
- Busca "12", "sup-000012" e título sem acento acham o chamado (teste JS).

### Task 1: Banco
**Files:** Create `migracoes/2026-12-17_suporte_chamados.sql`, `..._ROLLBACK.sql`, `migracoes/testes/2026-12-17_suporte_chamados_teste.sql`.
**Produces:** tabelas `chamados(id uuid, numero bigint, restaurante, assunto, titulo, situacao, aberto_por, criado_em, atualizado_em, ultima_de text 'cliente'|'suporte')`, `chamado_mensagens(id, chamado_id, autor 'cliente'|'suporte', texto, autor_id, criado_em)`; funções `abrir_chamado(p_restaurante, p_assunto, p_titulo, p_mensagem) → {ok,id,numero}|{ok:false,erro}`, `responder_chamado(p_id uuid, p_texto) → {ok,situacao}`, `mudar_situacao_chamado(p_id uuid, p_situacao) → {ok}`; erros `dados_invalidos`, `sem_acesso`, `nao_encontrado`. Autor = `suporte` se `admins`, senão `cliente`. Abrir e resposta do cliente gravam em `notificacoes` (`suporte_chamado`, `suporte_resposta`).
- [ ] Escrever o teste SQL no padrão de `2026-12-13_comemoracoes_teste.sql` (termina em `TESTE_OK`): dono abre e lê; outro dono não lê nem responde; equipe não lê; inválidos recusados; dono não muda situação; resposta em resolvido reabre; aviso no sino sem o texto.
- [ ] Escrever migração e rollback. Commit. (Rodar no banco: só depois do OK.)

### Task 2: Lógica `assets/js/suporte.js` (`window.Suporte`, `module.exports`)
**Produces:** `ASSUNTOS`, `SITUACOES`, `numero(n) → 'SUP-000012'`, `validar({assunto,titulo,mensagem}) → {ok:true}|{ok:false,erro:texto pt-BR}`, `filtrar(lista,{busca,casa,situacao})`, `ordenar(lista)` (atualizado_em desc), `esc(t)`, `quando(iso) → 'dd/mm/aaaa hh:mm'`.
- [ ] `tests/suporte.test.js` falhando → implementar → passar → commit.

### Task 3: Tela `assets/js/portal-suporte.js` + `assets/css/suporte.css`
**Produces:** `window.SuportePainel = { abrir(sb, {modo, restaurante}), fechar(), mostrarParaTeste(chamados, mensagens, modo), chamadas }`; desenha em `#suporte-container`. Lista → detalhe (conversa, responder; admin: situação) → formulário (cliente). Simulação não toca o banco (guarda em `chamadas`).
- [ ] Teste de que o portal e `suporte.html` carregam o script; testar desenho no navegador (Task 6).

### Task 4: Portal (4 casas iguais)
- [ ] Link `#suporte` depois de `#instalacao`, `#secao-suporte`, `mostrarSecao('suporte')` abre `SuportePainel` (admin vendo a casa: aviso apontando para `/suporte.html`), sair fecha. Ícone `#suporte` em `menu-lateral.js`. Atualizar `tests/menu-lateral.test.js`.

### Task 5: Página `suporte.html` do Paulo
- [ ] Copiar a base de `notificacoes.html`; link "Suporte" em todas as abas (ABAS do teste), ícone `suporte.html`, colaborador sem o link. `notificacoes.html`: ícones e link "Ver em Suporte ↗". `sw.js` v23 + caminhos. `manual.html`, `CLAUDE.md`.

### Task 6: Verificação
- [ ] `npm test`; navegador local 1366/768/375, zoom 1.25, contraste, com `mostrarParaTeste`. Foto para o Paulo.

# Autoinstalação pelo cliente — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O dono do restaurante instala o cardápio sozinho pela aba "Instalação" do seu portal, e o Paulo acompanha passo a passo, em %, pela aba Instalação do painel.

**Architecture:** Regras puras (passos, %, datas dos 30 dias, alertas, texto do e-mail) num módulo JS sem dependências, testado com `node --test`. Dados numa tabela nova `instalacao_cliente`; o dono só lê a própria linha e grava passos por uma função `security definer` que valida o passo. Portal (4 pastas) e `instalacao.html` usam o mesmo módulo.

**Tech Stack:** HTML + JS puro, Supabase (Postgres, RLS, supabase-js v2 via CDN), Vercel (push em `main` publica), Node 22 (`node:test`) só para testes.

**Spec:** `docs/superpowers/specs/2026-12-10-autoinstalacao-cliente-design.md`

## Global Constraints

- Repositório: `C:\MEUS PROJETOS\01-Projetos-Producao\Painel-Avaliacoes` (GitHub `paulordejsantos-rgb/painel-avaliacoes-`, branch `main`). Push publica em produção na hora.
- Supabase projeto `chwxepwdsyspcdkalaic`. **Aplicar migração só com "pode" explícito do Paulo** (produção). Migração em `migracoes/` + `_ROLLBACK.sql`.
- Nomes de restaurante permitidos (CHECK igual às outras tabelas): `'Pizzaria Premium', 'The Burger Foundry', 'Bistrô Elegante', 'Peso & Sabor'`.
- Slugs do portal: Pizzaria Premium→`pizzaria-premium`, The Burger Foundry→`burger-foundry`, Bistrô Elegante→`bistro-elegante`, Peso & Sabor→`peso-e-sabor`. URL do portal: `https://painel.acasaedesigner.com/<slug>/`.
- Remetente: `contato@acasaedesigner.com`. Suporte: WhatsApp `+55 (21) 99098-0965`, dias úteis 10h–18h.
- Prazos: instalação até **15 dias** após `liberado_em`; carência **30 dias** a partir de `min(passo cardapio_funcionando, liberado_em + 15 dias)`; alerta "parado" após **7 dias** sem atividade; alerta "fim da carência" quando faltam **≤ 5 dias**.
- Visual: só variáveis de `assets/css/marca.css` (sem cor fixa); todo texto vindo do banco passa por `esc()`; nada de `::before` em `<tr>`.
- Texto para o dono sem jargão técnico (nada de Supabase, RLS, "link no ar").
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Dono tenta marcar passo de outro restaurante ou um id de passo inventado → a função recusa; nada muda. (teste SQL na Task 2)
2. Cliente sem `liberado_em` (manual ainda não enviado) → sem datas de carência e sem alertas, aparece "Manual não enviado". (teste na Task 1)
3. Dono desmarca "Cardápio funcionando" depois de marcar → início da carência volta a `liberado_em + 15 dias`. (teste na Task 1)
4. Nome/restaurante com acento ou `&` (ex.: "Peso & Sabor", "Bistrô") → e-mail e mailto corretamente codificados. (teste na Task 1)
5. Lead fechado sem `restaurante` ou sem `email_dono` → botão "Enviar manual" pede os dados em vez de gerar e-mail vazio. (verificação manual na Task 4)

---

### Task 1: Módulo de regras da instalação do cliente

**Files:**
- Create: `assets/js/instalacao-cliente.js`
- Create: `tests/instalacao-cliente.test.js`
- Create: `package.json` (só `{"private":true,"scripts":{"test":"node --test tests/"}}`; sem dependências)

**Interfaces:**
- Produces (em `window.InstalacaoCliente` no navegador e `module.exports` no Node):
  - `PASSOS_CLIENTE: Array<{id: string, titulo: string, comoFazer: string}>` — 8 itens, nesta ordem de ids: `conferir_cardapio`, `imprimir_qrcodes`, `qrcode_mesas`, `testar_mesa`, `mostrar_equipe`, `treinar_acessibilidade`, `salvar_whatsapp`, `cardapio_funcionando`. Títulos = os 8 passos da spec.
  - `SLUG_POR_RESTAURANTE: Record<string,string>` e `urlPortal(restaurante: string): string`
  - `progressoCliente(passos: Record<string,string>|null): {feitos: number, total: 8, pct: number}` (pct inteiro arredondado; ids desconhecidos ignorados)
  - `inicioCarencia(liberadoEm: string|null, passos): Date|null`
  - `fimCarencia(inicio: Date): Date` (+30 dias)
  - `alertasCliente(reg: {liberado_em, passos}, hoje: Date): Array<'parado_7_dias'|'fim_carencia_5_dias'>`
  - `emailManual({restaurante, nomeContato, emailDono}): {assunto: string, corpo: string, mailto: string}`

- [ ] **Step 1: Escrever os testes que falham** (`tests/instalacao-cliente.test.js`, `node:test` + `assert/strict`):
  - `PASSOS_CLIENTE` tem 8 itens e o último id é `cardapio_funcionando`.
  - `progressoCliente({conferir_cardapio:'2026-12-01T10:00:00Z', imprimir_qrcodes:'2026-12-02T10:00:00Z', inventado:'x'})` → `{feitos:2,total:8,pct:25}`; `progressoCliente(null)` → `{feitos:0,total:8,pct:0}`.
  - `inicioCarencia(null, {})` → `null`.
  - `inicioCarencia('2026-12-01T12:00:00Z', {})` → `2026-12-16T12:00:00Z`.
  - `inicioCarencia('2026-12-01T12:00:00Z', {cardapio_funcionando:'2026-12-05T09:00:00Z'})` → `2026-12-05T09:00:00Z`.
  - Marcação depois do limite: `inicioCarencia('2026-12-01T12:00:00Z', {cardapio_funcionando:'2026-12-20T09:00:00Z'})` → `2026-12-16T12:00:00Z`.
  - `fimCarencia(new Date('2026-12-05T09:00:00Z'))` → `2027-01-04T09:00:00Z`.
  - `alertasCliente({liberado_em:null,passos:{}}, hoje)` → `[]`.
  - Parado: `liberado_em:'2026-12-01T12:00:00Z'`, `passos:{conferir_cardapio:'2026-12-02T12:00:00Z'}`, hoje `2026-12-09T13:00:00Z` → contém `'parado_7_dias'`; com hoje `2026-12-08T11:00:00Z` → não contém.
  - Concluído (8 passos marcados) nunca tem `'parado_7_dias'`.
  - Fim da carência: `liberado_em:'2026-12-01T12:00:00Z'`, `passos:{}` (início 16/12, fim 15/01/2027); hoje `2027-01-10T12:00:00Z` → contém `'fim_carencia_5_dias'`; hoje `2027-01-09T11:00:00Z` → não; hoje `2027-01-16T00:00:00Z` → não.
  - `emailManual({restaurante:'Peso & Sabor', nomeContato:'Ana', emailDono:'ana@x.com'})`: `assunto === 'Seu cardápio digital está liberado — Peso & Sabor'`; `corpo` contém `https://painel.acasaedesigner.com/peso-e-sabor/`, `ana@x.com`, `15 dias`, `30 dias`, `(21) 99098-0965`; `mailto` começa com `mailto:ana@x.com?subject=` e contém `Peso%20%26%20Sabor`.

- [ ] **Step 2: Rodar e ver falhar** — `npm test` → FAIL (módulo não existe).

- [ ] **Step 3: Implementar `assets/js/instalacao-cliente.js`** (IIFE que define `window.InstalacaoCliente` e, se `module` existir, `module.exports`). Datas em ms UTC (`Date.parse`), dia = 86 400 000 ms. "Última atividade" para o alerta parado = maior data entre `liberado_em` e os valores de `passos`. Corpo do e-mail em português simples: saudação com `nomeContato`, link do portal, login = `emailDono` e a frase "a senha eu envio separadamente pelo WhatsApp" (senha nunca vai no e-mail), resumo dos 8 títulos numerados, prazos 15 + 30 dias, suporte WhatsApp e horário, assinatura "Paulo — A Casa & Designer · contato@acasaedesigner.com". `mailto` com `encodeURIComponent` em assunto e corpo.

- [ ] **Step 4: Rodar e ver passar** — `npm test` → todos PASS.

- [ ] **Step 5: Commit** — `git add package.json assets/js/instalacao-cliente.js tests/` · `git commit -m "Adiciona regras da autoinstalação do cliente (passos, carência, alertas, e-mail)"`

---

### Task 2: Banco — tabela, permissões e função de marcar passo

**Files:**
- Create: `migracoes/2026-12-10_instalacao_cliente.sql`
- Create: `migracoes/2026-12-10_instalacao_cliente_ROLLBACK.sql`

**Interfaces:**
- Produces:
  - Tabela `public.instalacao_cliente(restaurante text primary key check (<lista>), passos jsonb not null default '{}', liberado_em timestamptz, atualizado_em timestamptz not null default now())`.
  - Colunas novas em `public.leads`: `restaurante text null check (restaurante is null or restaurante = any(<lista>))`, `email_dono text null`.
  - RLS em `instalacao_cliente`: admin `ALL` (padrão `exists (select 1 from public.admins a where a.user_id = (select auth.uid()))`); colaborador `SELECT`; dono `SELECT` onde `restaurante = (select p.restaurante from public.perfis_restaurante p where p.user_id = auth.uid())`. Dono **não** tem UPDATE direto.
  - Função `public.marcar_passo_instalacao(p_passo text, p_feito boolean) returns jsonb`, `security definer`, `set search_path = ''`: acha o restaurante do chamador em `perfis_restaurante` (erro se nenhum), recusa `p_passo` fora dos 8 ids, recusa se a linha não existe (manual não liberado), grava `passos = passos || {p_passo: now()}` ou remove a chave, `atualizado_em = now()`, devolve `passos`. `grant execute` só para `authenticated`.

- [ ] **Step 1: Escrever a migração e o rollback** (rollback: `drop function`, `drop table`, `alter table leads drop column restaurante, drop column email_dono`).

- [ ] **Step 2: Mostrar o SQL ao Paulo e pedir "pode aplicar"**. Sem o "pode", parar aqui.

- [ ] **Step 3: Aplicar** com a ferramenta de migração do Supabase.

- [ ] **Step 4: Verificar** com SQL (numa transação com `rollback` no fim, usando `set local role authenticated` e `set local request.jwt.claims` de um `user_id` de `perfis_restaurante` da Pizzaria Premium, depois de `insert` de teste em `instalacao_cliente` para Pizzaria Premium e Peso & Sabor):
  - `select public.marcar_passo_instalacao('conferir_cardapio', true)` → jsonb com a chave.
  - `select public.marcar_passo_instalacao('inventado', true)` → erro.
  - `update public.instalacao_cliente set passos='{}' where restaurante='Peso & Sabor'` → 0 linhas.
  - `select count(*) from public.instalacao_cliente` → `1` (só a própria).
  - E o advisor de segurança do Supabase sem aviso novo (fora o falso positivo `auth_leaked_password_protection`).

- [ ] **Step 5: Commit** — `git add migracoes/2026-12-10_instalacao_cliente*.sql` · `git commit -m "Adiciona tabela instalacao_cliente, RLS e função marcar_passo_instalacao"`

---

### Task 3: Aba "Instalação" no Portal do restaurante

**Files:**
- Create: `assets/js/portal-instalacao.js` (renderiza a aba; usa `window.InstalacaoCliente` e o client `sb` da página)
- Modify: `pizzaria-premium/index.html`, `burger-foundry/index.html`, `bistro-elegante/index.html`, `peso-e-sabor/index.html` — link `Instalação` em `.nav-links`, `<div id="secao-instalacao">`, `mostrarSecao('instalacao')`, `<script src="/assets/js/instalacao-cliente.js">` e `<script src="/assets/js/portal-instalacao.js">`, e `marca.css` + fontes (como nas abas do painel).

**Interfaces:**
- Consumes: Task 1 (`PASSOS_CLIENTE`, `progressoCliente`, `inicioCarencia`, `fimCarencia`); Task 2 (`instalacao_cliente`, `rpc('marcar_passo_instalacao', {p_passo, p_feito})`).
- Produces: `window.carregarInstalacaoPortal(sb, restaurante: string): Promise<void>` chamada por `mostrarSecao('instalacao')`.

- [ ] **Step 1: Implementar** a aba: barra de % ("X de 8 passos"), os 8 passos com título, "como fazer" e caixinha; ao marcar chama a função e redesenha; quando há linha, mostra "Prazo para instalar: até DD/MM" (`liberado_em + 15`) e "Seus 30 dias sem mensalidade: DD/MM a DD/MM"; sem linha: "Seu acesso à instalação ainda não foi liberado. Fale com a gente pelo WhatsApp." Erro de gravação desfaz a caixinha e mostra aviso.

- [ ] **Step 2: Verificar no navegador** (servidor local `python -m http.server 8090`, seguindo "Como testar sem senha" do `CLAUDE.md`, com `instalacao_cliente` simulada): 8 passos visíveis, % muda ao marcar, datas certas para `liberado_em = 2026-12-01`, estado "não liberado", e visual da marca em 375 px e 1440 px.

- [ ] **Step 3: Commit** — `git commit -m "Adiciona aba Instalação ao portal do restaurante"`

---

### Task 4: Aba Instalação do painel — progresso do cliente e "Enviar manual"

**Files:**
- Modify: `instalacao.html`
- Modify: `sw.js` (`CACHE_NAME` → `painel-ad-v17`; incluir `instalacao.html`, `assets/js/instalacao-cliente.js` em `PRECACHE_URLS`/`ADMIN_PATHS`, `assets/css/marca.css`)

**Interfaces:**
- Consumes: Task 1 (todas as funções), Task 2 (`instalacao_cliente`, `leads.restaurante`, `leads.email_dono`).

- [ ] **Step 1: Reorganizar `CHECKLIST_SECOES`** em "Antes de liberar" (`cardapio_publicado`, `qrcodes_gerados` = "QR Codes gerados (PDF no Documentos do cliente)", `contrato_assinado`, `login_dono_criado`, `manual_enviado` = "Manual enviado por e-mail") e "Acompanhamento" (`followup_agendado`, `cobranca_recorrente` = "Cobrança configurada para o fim dos 30 dias"). Ids antigos de "No local" deixam de aparecer (dados antigos ficam no banco, ignorados).

- [ ] **Step 2: Carregar `instalacao_cliente`** junto com os leads e, por lead com `restaurante`, mostrar coluna **"Cliente"**: "X/8 (NN%)" ou "Manual não enviado"; ao abrir a linha, os passos do dono com data; datas "Instalar até" e "Carência: DD/MM–DD/MM"; selo para cada alerta de `alertasCliente` ("Parado há 7+ dias — ligar", "Carência acaba em até 5 dias"). Cartões do topo e filtro passam a contar pela instalação do cliente (não liberada/não iniciada, em andamento, concluída = passo `cardapio_funcionando`).

- [ ] **Step 3: Botão "Enviar manual"** na linha do lead: se faltar `restaurante` ou `email_dono`, abre um formulário pequeno (select com os 4 restaurantes + e-mail) e salva no lead; depois `upsert` em `instalacao_cliente` com `liberado_em = now()` só se ainda não houver (reenviar não muda a data), marca `checklist_instalacao.manual_enviado = true`, e abre uma janela com assunto e corpo de `emailManual`, botão "Abrir no e-mail" (`location.href = mailto`) e "Copiar texto" (`navigator.clipboard.writeText(assunto + '\n\n' + corpo)`), com lembrete "Envie de contato@acasaedesigner.com".

- [ ] **Step 4: Verificar no navegador** com dados simulados: lead sem restaurante pede os dados; lead liberado mostra % e datas; alerta aparece com `hoje` simulado; "Copiar texto" copia; colunas alinhadas; colaborador também vê a aba. Rodar `npm test` → PASS.

- [ ] **Step 5: Commit e push** — `git commit -m "Aba Instalação: progresso do cliente, carência e botão Enviar manual"` · `git push` · conferir deploy READY na Vercel e abrir `https://painel.acasaedesigner.com/instalacao.html` (Ctrl+F5).

---

### Task 5: Documentação do sistema

**Files:**
- Modify: `CLAUDE.md` (seção nova "Autoinstalação do cliente": tabela, função, regras de prazo, onde mexer; lista de restaurantes agora também em `instalacao_cliente` e `leads.restaurante`)
- Modify: `.claude/commands/novo-cliente.md` (atualizar CHECK também em `instalacao_cliente` e `leads`; criar pasta do portal a partir do modelo com a aba Instalação; preencher `restaurante`/`email_dono` no lead)
- Modify: `manual.html` (seções Instalação e Portal do restaurante explicando o fluxo)

- [ ] **Step 1: Escrever** as três atualizações.
- [ ] **Step 2: Conferir** que `manual.html` abre com o visual da marca e âncoras funcionando.
- [ ] **Step 3: Commit e push** — `git commit -m "Documenta a autoinstalação do cliente"`

---

### Task 6: Frente 2 — site acasaedesigner.com

**Files (repo `C:\Users\Usuário\Downloads\CRIAÇÃO DE SITES\site-acasaedesigner`, push em `main`, Paulo clica Publicar no Lovable):**
- Modify: `src/components/HomeSections.tsx` (passos do `HomeTrial`, FAQ, chamada final) e testes que citam esses textos.

- [ ] **Step 1: Atualizar os testes** com os textos novos (passos): 1 "Assinou, está liberado." — sem visita e sem custo para começar; o acesso ao guia chega por e-mail. 2 "Você instala em até 15 dias." — guia passo a passo no seu portal, com suporte pelo WhatsApp em dias úteis, 10h–18h. 3 "30 dias sem mensalidade." — não gostou, cancela e não paga nada. 4 "Gostou? Seguimos juntos." — implantação à vista ou em até 3 vezes; a mensalidade começa ao fim dos 30 dias; contrato de 6 meses que se renova sozinho. Remover "Eu visito a sua casa" e "30%".
- [ ] **Step 2: `npm test` → FAIL; atualizar os componentes; `npm test` e `npm run build` → PASS.**
- [ ] **Step 3: Conferir no navegador** (`/#teste-gratis` e FAQ), commit, push, pedir ao Paulo para clicar Publicar.

---

### Task 7: Frente 2 — documentos comerciais

**Files (em `C:\MEUS PROJETOS\04-Documentos-Comerciais`, backup antes em `versao-anterior-2026-12-10`):**
- Modify: `CONTRATO_DE_PRESTACAO_DE_SERVICO_A_CASA_E_DESIGNER.docx`, `TABELA_DE_PRECOS_E_PACOTES.docx`, `APRESENTACAO_ABRASEL_LESTE_FLUMINENSE.docx`
- Rewrite: `MANUAL_DE_ENTREGA_E_INSTALACAO.docx` → manual de autoinstalação para o dono, com os mesmos 8 passos e textos "como fazer" de `PASSOS_CLIENTE`.

- [ ] **Step 1: Backup** dos 4 arquivos.
- [ ] **Step 2: Editar** com o fluxo `docedit.py` já usado: liberação na assinatura; sem entrada de 30%/deslocamento; até 15 dias para instalar; 30 dias de carência; implantação à vista ou 3x; mensalidade ao fim da carência; 6 meses com renovação automática; suporte no mesmo dia útil.
- [ ] **Step 3: Validar** (`validate.py`) e renderizar em PDF pelo Word para conferir cada página.
- [ ] **Step 4: Mostrar ao Paulo** a lista do que mudou em cada documento.

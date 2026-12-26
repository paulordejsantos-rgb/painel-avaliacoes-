# Painel de Avaliações — A Casa & Designer

Painel administrativo estático (HTML + Supabase, hospedado na Vercel). Cada aba é um `.html`: `index.html` (Avaliações), `crm`, `financeiro`, `leads`, `instalacao`, `central`. Páginas públicas: `avaliar.html`, `proposta.html`, demos dos restaurantes (`pizzaria-premium/`, `burger-foundry/`, `bistro-elegante/`, `peso-e-sabor/`).

## Padrão visual (referência: `central.html` + `assets/css/marca.css`)
- Tema da marca (mesmas cores e fontes do acasaedesigner.com, versão escura): `assets/css/marca.css`, carregado DEPOIS do `<style>` da página e de `vivo.css`. Ele redefine as variáveis: `--bg:#0c1a2e` (marinho), `--card:#13243d`, `--card-2`, `--field:#0a1626` (campos/trilhas), `--border:#233a5a`, `--gold:#C9A84C`, `--gold-light`, `--gold-grad`, `--on-gold:#0f1e33` (texto sobre dourado), `--txt:#F6F2E9`, `--muted:#9FB0C6`. Fontes: Work Sans (texto) e Instrument Serif itálico (monograma/login).
- Abas do administrador (index, crm, financeiro, leads, instalacao, documentos, central, notificacoes, whatsapp, manual, dashboard) carregam também `assets/css/tema-claro.css` DEPOIS de `marca.css`: tema claro marfim/marinho/dourado igual ao site (pedido do Paulo, 12/12/2026). Caixa e cozinha dos restaurantes seguem escuros. Cores de situação usam variáveis com fallback escuro: `var(--ok,#5ac878)`, `--aviso`, `--info`, `--roxo`, `--erro`, `--laranja`; nunca escreva essas cores fixas. Alto contraste fica fora do tema claro.
- Nas páginas, não usar cor fixa (`#000`, cinzas): usar as variáveis acima (`var(--field)`, `var(--on-gold)` etc.). O `:root` antigo de cada página fica só como reserva.
- Menu lateral das abas do administrador (logo + botões à esquerda, pedido do Paulo, 14/12/2026): `assets/js/menu-lateral.js` leva os links do `.nav-links` do cabeçalho para a lateral e `assets/css/menu-lateral.css` dá o visual (depois de `tema-claro.css`). Aba nova = link no cabeçalho das 11 páginas + ícone em `ICONES`; teste em `tests/menu-lateral.test.js`. ☰ recolhe no computador (guardado em `localStorage.menu_recolhido`) e abre por cima até 1100 px.
- Portal do cliente (`<casa>/index.html`, os 4 idênticos) usa o mesmo menu lateral e `tema-claro.css` (pedido do Paulo, 14/12/2026); os links são `#hoje`, `#avaliacoes`... e trocam a seção na página. Caixa e cozinha seguem escuros e sem menu. O portal também carrega `vivo.css` (antes de `marca.css`), `voz.js` e `vivo.js`: A−/A+, contraste, voz, ↑↓ e VLibras. A voz lê só o que está à vista e relê ao trocar de seção (`lerDeNovoSeLigada`).
- Barra de acessibilidade (24/12/2026): seis botões montados por `vivo.js`, visual em `vivo.css`, igual à do site (redondos, borda dourada). Até 1100 px vira barra no rodapé com o botão de Libras dentro, e `body.com-barra` reserva os 60 px; no computador fica no cabeçalho. Caixa e cozinha também têm a barra, sempre no rodapé (`operacao.css`), com o contraste próprio delas (`OperacaoTela.contraste`). Teste: `tests/barra-acessibilidade.test.js`.
- Header sticky com monograma `<span class="marca-ad">A&amp;D</span>` + nome da aba; `.nav-links` com a aba atual em `class="active"` (pílula dourada). Cards com raio 18px e sombra suave.
- Não pôr `::before`/`::after` em `<tr>`: o Chrome cria uma coluna extra e desalinha a tabela (o realce de linha fica na 1ª `td`, em `vivo.css`).
- Novas telas devem copiar esse padrão e importar `vivo.css` + `marca.css`; não reintroduzir estilos inline no menu.

**Página inicial (26/12/2026):** `/` leva ao Dashboard (desvio no topo de `index.html`); Avaliações é `/index.html`. Quem não é admin volta do Dashboard para `/index.html`, por isso o desvio só vale para `/`.

## Aba Avaliações (`index.html`)
- Lista de restaurantes: constante `RESTAURANTES` (única fonte) — sempre em ordem alfabética pt-BR. Alimenta o filtro, o painel de desempenho e a "Sugestão do Dia".
- Tabela agrupada por restaurante (A→Z) e, dentro de cada grupo, avaliação mais recente primeiro.
- Todo texto vindo do banco passa por `esc()` (evita HTML injetado em sugestões).
- Ao adicionar um restaurante novo: incluir em `RESTAURANTES` e em `SLUG_POR_RESTAURANTE` (ver skill `novo-cliente`).

## Aba Documentos (`documentos.html`)
- Reúne contratos/propostas, manuais, materiais comerciais e instaladores num só lugar, com upload/download reais de arquivo (não só links).
- Tabela `public.documentos` (Supabase): `restaurante` (nome exato de `RESTAURANTES`, ou `NULL` para documento "Geral" da empresa — instaladores e comercial normalmente são Geral), `categoria` (`contrato` | `manual` | `comercial` | `instalador`), `nome_arquivo`, `storage_path`, `tamanho_bytes`.
- Arquivos ficam no bucket privado `documentos` do Supabase Storage, em pastas por slug (`SLUG_POR_RESTAURANTE`) + categoria, ex.: `pizzaria-premium/contrato/172xxxx_arquivo.pdf`; documentos Gerais ficam em `geral/<categoria>/...`.
- RLS (tabela e storage): admin (`public.admins`) tem acesso total; cada restaurante só lê (não escreve) os próprios documentos — filtragem via `perfis_restaurante` e, no Storage, via a função `public.restaurante_do_slug(slug)` que traduz a pasta para o nome do restaurante.
- Portal de cada restaurante (`pizzaria-premium/index.html` etc., os 4 são idênticos) ganhou uma segunda aba interna "Documentos" (troca de seção via JS, sem sair da página) só de leitura/download — upload e exclusão só existem em `documentos.html` (admin).
- Download usa `createSignedUrl` (link temporário de 60s) — nunca URL pública direta.

## Aba Manual (`manual.html`)
- Página de referência (só leitura, sem banco) explicando o funcionamento de cada tela/link do sistema, para futuros colaboradores. Índice com âncoras + uma seção por página (Avaliações, CRM, Financeiro, Leads, Instalação, Documentos, Central, Portal do restaurante, Avaliar, Proposta, Cardápios digitais).
- Ao adicionar uma tela nova ao painel, adicionar também uma seção aqui e no índice (`.toc`).

## Vitrine pública de avaliações (`avaliacoes-publicas.html`)
- Página pública (sem login), pensada para linkar a partir do site institucional/página de planos, como prova social para leads.
- Mostra nota média (cardápio digital + ambiente/atendimento) e total de avaliações por restaurante, e uma seção de depoimentos com os comentários marcados como destaque.
- Não expõe comentários por padrão — só os que o admin/colaborador marcam com o botão "☆ Destacar" na tabela da aba Avaliações (`index.html`), coluna "Destaque". Campo `avaliacoes.destaque` (boolean).
- Lê os dados por duas funções SQL `security definer` (`public.avaliacoes_resumo_publico()` e `public.avaliacoes_destaques_publico()`), liberadas para `anon` — assim a página não precisa de login e, ao mesmo tempo, nunca expõe comentários não destacados nem dados fora do agregado. O advisor de segurança do Supabase acusa isso como aviso (`anon_security_definer_function_executable`) — é esperado e intencional, não corrigir.
- Fora do cache do PWA (`sw.js`) — é pública, igual `avaliar.html`/`proposta.html`/portais dos restaurantes.

## Login unificado
- Todas as abas do painel usam só o login Supabase (e-mail + senha); a sessão é compartilhada entre as páginas. A antiga tela "Acesso restrito" (senha por hash no navegador) da aba Leads foi removida — não recriar: era só uma trava de tela, não protegia os dados. A proteção real dos dados é o RLS (seção abaixo).
- O gate de `proposta.html` (confirmar telefone do cliente) é outra coisa e permanece.

## Banco (Supabase, projeto `chwxepwdsyspcdkalaic`) e permissões
- Quem é admin: linhas da tabela `public.admins` (`user_id`). Restaurantes ficam em `perfis_restaurante` e só veem as próprias avaliações. Conta nova sem linha em nenhuma dessas tabelas (nem em `colaboradores`) não acessa nada.
- Colaboradores (equipe interna, acesso operacional restrito): linhas da tabela `public.colaboradores` (`user_id`). Colaborador acessa Avaliações (leitura total + sugestão do dia), Leads (ler/criar/atualizar, sem excluir), Instalação e Documentos (upload/download/exclusão, igual admin) — mas NÃO acessa CRM nem Financeiro (dados de valores/negociação). `crm.html` e `financeiro.html` bloqueiam e redirecionam para `index.html` quem não é admin; as demais páginas do painel só escondem os links de CRM/Financeiro do menu para colaboradores. Adicionar colaborador: `insert into public.colaboradores (user_id, nome) values ('<uuid>', 'Nome');` (a API não escreve nessa tabela — pedir para o Claude cadastrar quando precisar de um novo).
- Antes (até 19/09/2026) valia "quem não é restaurante é admin", que liberaria qualquer conta nova. Não voltar a esse padrão em tabelas novas.
- Adicionar admin: `insert into public.admins (user_id) values ('<uuid>');` (a API não escreve nessa tabela).
- Tabela nova em `public`: o gatilho `ensure_rls` liga o RLS sozinho, mas é preciso criar as políticas (sem política, ninguém acessa).
- Migrações versionadas em `migracoes/` (aplicada: `2026-09-19_admins_explicitos_rls.sql`; desfazer com o `_ROLLBACK.sql`). Aplicar migração exige confirmação explícita: é produção.
- Authentication (feito manualmente pelo Paulo em 19/09/2026): cadastro público desligado; proteção contra senhas vazadas ligada e salva no painel. O advisor de segurança do Supabase continua listando `auth_leaked_password_protection` ("Disabled") — é o único aviso restante e é FALSO POSITIVO: em 19/09/2026 o Paulo testou criar um usuário com senha vazada e o Supabase recusou, confirmando que a proteção está ativa (o advisor foi reverificado 5 vezes e não atualizou). Não investigar de novo, a menos que esse teste passe a aceitar senha vazada. O cadastro público desligado não é visível pelas ferramentas de verificação — só no painel.

## Operação em tempo real (desde 10/12/2026 — Pizzaria Premium, The Burger Foundry e Bistrô Elegante)
- Restaurantes na operação: Pizzaria Premium (`pizzaria-premium/`, cardápio `acd-pizzaria-premium`, lógica em `app/operacao.ts`), The Burger Foundry (`burger-foundry/`, cardápio `projeto-hamburgueria`, lógica em `src/lib/operacao.ts`, que também tem o carrinho) e Bistrô Elegante (`bistro-elegante/`, cardápio `projeto-severize`, lógica em `operacao.js`, carregado como `operacao.js?v=N` — suba o N a cada mudança, porque o .js fica 1 dia em cache). As páginas `caixa.html`/`cozinha.html` de cada um são cópias da Pizzaria com o nome trocado. Peso & Sabor fica fora (sistema a quilo).
- Spec: `docs/superpowers/specs/2026-12-10-operacao-tempo-real-design.md`; plano: `docs/superpowers/plans/2026-12-10-operacao-tempo-real-parte1.md`.
- Telas: `pizzaria-premium/caixa.html` e `pizzaria-premium/cozinha.html` (finas; a lógica comum está em `assets/js/operacao-telas.js`, regras puras em `assets/js/operacao.js` com testes em `tests/operacao.test.js`, visual em `assets/css/operacao.css`). Não entram no `sw.js` (tempo real não pode vir do cache).
- Banco (migração `migracoes/2026-12-10_operacao_tempo_real.sql`, teste em `migracoes/testes/`): `operacao_restaurantes` (mesas, demonstração), `equipe_restaurante`, `comandas` (mesa aberta + código de 4 números), `pedidos`, `avisos`. Ninguém além do admin escreve direto nas tabelas: o cardápio usa `conferir_codigo`/`fazer_pedido`/`chamar`/`ver_meus_pedidos` (devolvem `{ok,erro}` sem `raise`, para gravar tentativas erradas; 5 erros bloqueiam a mesa por 10 min); a equipe usa `abrir_mesa`/`fechar_mesa`/`avancar_pedido(pedido, etapa_vista)`/`atender_aviso`/`novo_codigo` (destrava mesa bloqueada; migração `migracoes/2026-12-10_operacao_correcoes.sql`), que checam `pode_operar(restaurante)` (admin, equipe do restaurante ou dono em `perfis_restaurante`).
- Os limites de itens (1–50 itens, nome até 80, qtd 1–50, preço 0–1000, obs até 200) estão em 3 lugares: `fazer_pedido` (SQL), `validarItens` (`operacao.js`) e `app/operacao.ts` do cardápio. Mudou um, mude os outros.
- Login de equipe (caixa/cozinha) de um restaurante: o Paulo cria o usuário no Supabase Auth (ele define a senha) e o Claude faz `insert into public.equipe_restaurante (user_id, restaurante) values ('<uuid>', 'Pizzaria Premium');`. A equipe entra direto em `/<slug>/caixa.html`.
- Restaurante novo na operação: `insert into public.operacao_restaurantes (restaurante, num_mesas, demonstracao) values (...)` (com OK do Paulo) + páginas `/<slug>/caixa.html` e `cozinha.html` copiadas trocando o nome.
- Testar sem senha: abrir a tela local e chamar `OperacaoTela.mostrarParaTeste({ numMesas: 12, comandas: [...], pedidos: [...], avisos: [...] })`.

## Tela Hoje e comemorações (Pizzaria Premium, The Burger Foundry e Bistrô Elegante)
- Spec: `docs/superpowers/specs/2026-12-13-tela-hoje-comemoracoes-design.md`. Regras puras em `assets/js/hoje.js` (teste `tests/hoje.test.js`), tela em `assets/js/portal-hoje.js` + `assets/css/hoje.css`. Casas ligadas: lista `CASAS` em `portal-hoje.js`.
- Migração `migracoes/2026-12-13_comemoracoes.sql` (aplicada em 13/12/2026; tem `_ROLLBACK.sql` e teste). Ordem para publicar: banco, depois painel, depois cardápio.
- `comemoracoes` guarda WhatsApp: só dono e admin leem (`eh_dono`); caixa, cozinha e colaborador não. O cliente entra por `avisar_festa` e `guardar_comemoracao`, com código da mesa e aceite.
- Os ids de presentes e festas se repetem em `hoje.js`, na migração e em `app/Comemorar.tsx` do cardápio. As regras do cadastro se repetem em `app/operacao.ts` do cardápio. Mudou um, mude os outros.
- Administrador no portal (14/12/2026): sem perfil de dono, a casa vem da pasta (`casaDaPagina` em `hoje.js`) e o título mostra "· administrador". Avaliações e Documentos são filtrados por essa casa. O que ele muda na aba Hoje vale de verdade. Teste: `tests/portal-admin.test.js`; os 4 `index.html` dos portais são iguais.
- Abas Avaliações e CRM do portal (14/12/2026): estilo em `assets/css/portal.css`, cópia do estilo da aba Avaliações do administrador (mudou um, mude o outro). O CRM usa os contatos de `comemoracoes` já carregados pela tela Hoje (`clientes` e `filtrarClientes` em `hoje.js`, `desenharCrm` em `portal-hoje.js`), só aparece nas casas com a aba Hoje e não mexe no banco. A pessoa só aceitou mensagem na data: não criar envio fora dela sem um aceite novo. O administrador tem a mesma lista, de todas as casas, em `crm.html`, aba Clientes das casas (`HojePortal.abrirGeral`): o que entrar no CRM do cliente deve entrar lá também (pedido do Paulo). O CRM sai em todos os planos. Teste: `tests/portal-crm.test.js`.
- Ver sem senha: no portal, mostre `#app`, `mostrarSecao('hoje')` e chame `HojePortal.mostrarParaTeste(casa, dados, quando)`; nada vai ao banco.

## Cortesia da casa (Pizzaria Premium, The Burger Foundry e Bistrô Elegante)
- Spec: `docs/superpowers/specs/2026-12-13-cortesia-da-casa-design.md`. Migração `migracoes/2026-12-13_cortesia_da_casa.sql` (aplicada em 13/12/2026; tem `_ROLLBACK.sql` e teste).
- Liga por casa em `operacao_restaurantes.cortesia`. Limites em `presentes_casa`, mudados só por `configurar_cortesia` (dono e admin). `fechar_mesa` de 6 parâmetros confere tudo no banco; a de 2 continua para as casas sem cortesia.
- As regras se repetem em `conferirFechamento` (`assets/js/operacao.js`) e os motivos em `MOTIVOS_DIFERENCA` (`assets/js/hoje.js`). Teste: `tests/cortesia.test.js`.
- Os três `caixa.html` são iguais, só muda o nome da casa (`tests/casas-ligadas.test.js` confere). Mudou um, copie para os outros. Burger e Bistrô ligam com `migracoes/2026-12-14_cortesia_burger_bistro.sql` (tem `_ROLLBACK.sql` e teste). "Comemorar" fica em `src/components/Comemorar.tsx` no cardápio do Burger e em `comemorar.js` no do Bistrô.

## Autoinstalação do cliente (desde 10/12/2026)
Spec: `docs/superpowers/specs/2026-12-10-autoinstalacao-cliente-design.md`. O dono instala sozinho; o Paulo acompanha.
- Fluxo: contrato assinado → login do dono (`/novo-cliente`) → em `instalacao.html`, botão **Enviar manual** (só admin) liga o lead ao restaurante (`leads.restaurante`, `leads.email_dono`), cria a linha em `instalacao_cliente` com `liberado_em` e mostra o e-mail pronto (abrir no e-mail ou copiar; enviar de contato@acasaedesigner.com; senha vai separada pelo WhatsApp).
- O dono marca os 8 passos na aba **Instalação** do portal (`assets/js/portal-instalacao.js`). Ele só LÊ a própria linha; grava pela função `marcar_passo_instalacao(p_passo, p_feito)` (security definer, valida restaurante e passo). O aviso do advisor "authenticated pode executar security definer" para essa função é intencional.
- Regras (passos, %, prazos, avisos, texto do e-mail) ficam todas em `assets/js/instalacao-cliente.js`, testadas com `npm test`. Os 8 ids dos passos também estão na função SQL: mudou num lugar, mude no outro.
- Prazos: instalar até 15 dias após `liberado_em`; carência de 30 dias a partir do passo "Cardápio funcionando" (ou do fim dos 15 dias, o que vier antes); aviso de parado após 7 dias sem atividade; aviso quando faltam 5 dias para o fim da carência.
- Migração: `migracoes/2026-12-10_instalacao_cliente.sql` (aplicada em 10/12/2026; desfazer com `_ROLLBACK.sql`).
- Reforço (`migracoes/2026-12-10_instalacao_cliente_reforco.sql`, aplicado em 10/12/2026, teste em `migracoes/testes/`): índice único `leads_restaurante_unico` (um lead por restaurante) e `marcar_passo_instalacao` só grava com `liberado_em` preenchido.
- Restaurante novo: a lista de nomes do CHECK também está em `instalacao_cliente.restaurante` e `leads.restaurante`, e o slug do portal em `SLUG_POR_RESTAURANTE` de `instalacao-cliente.js` (além de `index.html` e `instalacao.html`).

## Como testar sem senha
O login usa Supabase Auth. Para ver a tela localmente: `python -m http.server`, abrir a página, esconder `#login-wrap`, mostrar `#app`, chamar `montarFiltroRestaurantes()` e preencher `todasAvaliacoes` com dados de exemplo + `aplicarFiltros()`.

## Armadilha: service worker
`sw.js` usa cache "stale-while-revalidate" nas páginas admin. Após editar uma página, o navegador pode mostrar a versão antiga uma vez. Em testes, desregistre o SW e limpe o cache. Ao mudar muito, suba `CACHE_NAME` (hoje `painel-ad-v22`); o pré-cache já usa `cache:'reload'` para não pegar cópia velha do cache HTTP. Observação: `central.html` não está em `PRECACHE_URLS`/`ADMIN_PATHS`. O SW só serve páginas admin e `/assets/images/`; scripts e CSS vêm sempre da rede.

## Suporte por chamados (17/12/2026)
- Portal: aba `#suporte`; Paulo: `suporte.html`. Mesma tela em `assets/js/portal-suporte.js` (modo `cliente` ou `admin`), regras em `assets/js/suporte.js`, visual em `assets/css/suporte.css`.
- Banco: `migracoes/2026-12-17_suporte_chamados.sql` (tabelas `chamados`, `chamado_mensagens`; funções `abrir_chamado`, `responder_chamado`, `mudar_situacao_chamado`). Só dono da casa e admin leem; grava só pelas funções.
- Teste sem banco: `SuportePainel.mostrarParaTeste({ chamados, mensagens }, { modo, restaurante })`.

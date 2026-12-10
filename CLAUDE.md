# Painel de Avaliações — A Casa & Designer

Painel administrativo estático (HTML + Supabase, hospedado na Vercel). Cada aba é um `.html`: `index.html` (Avaliações), `crm`, `financeiro`, `leads`, `instalacao`, `central`. Páginas públicas: `avaliar.html`, `proposta.html`, demos dos restaurantes (`pizzaria-premium/`, `burger-foundry/`, `bistro-elegante/`, `peso-e-sabor/`).

## Padrão visual (referência: `central.html` + `assets/css/marca.css`)
- Tema da marca (mesmas cores e fontes do acasaedesigner.com, versão escura): `assets/css/marca.css`, carregado DEPOIS do `<style>` da página e de `vivo.css`. Ele redefine as variáveis: `--bg:#0c1a2e` (marinho), `--card:#13243d`, `--card-2`, `--field:#0a1626` (campos/trilhas), `--border:#233a5a`, `--gold:#C9A84C`, `--gold-light`, `--gold-grad`, `--on-gold:#0f1e33` (texto sobre dourado), `--txt:#F6F2E9`, `--muted:#9FB0C6`. Fontes: Work Sans (texto) e Instrument Serif itálico (monograma/login).
- Nas páginas, não usar cor fixa (`#000`, cinzas): usar as variáveis acima (`var(--field)`, `var(--on-gold)` etc.). O `:root` antigo de cada página fica só como reserva.
- Header sticky com monograma `<span class="marca-ad">A&amp;D</span>` + nome da aba; `.nav-links` com a aba atual em `class="active"` (pílula dourada). Cards com raio 18px e sombra suave.
- Não pôr `::before`/`::after` em `<tr>`: o Chrome cria uma coluna extra e desalinha a tabela (o realce de linha fica na 1ª `td`, em `vivo.css`).
- Novas telas devem copiar esse padrão e importar `vivo.css` + `marca.css`; não reintroduzir estilos inline no menu.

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

## Autoinstalação do cliente (desde 10/12/2026)
Spec: `docs/superpowers/specs/2026-12-10-autoinstalacao-cliente-design.md`. O dono instala sozinho; o Paulo acompanha.
- Fluxo: contrato assinado → login do dono (`/novo-cliente`) → em `instalacao.html`, botão **Enviar manual** (só admin) liga o lead ao restaurante (`leads.restaurante`, `leads.email_dono`), cria a linha em `instalacao_cliente` com `liberado_em` e mostra o e-mail pronto (abrir no e-mail ou copiar; enviar de contato@acasaedesigner.com; senha vai separada pelo WhatsApp).
- O dono marca os 8 passos na aba **Instalação** do portal (`assets/js/portal-instalacao.js`). Ele só LÊ a própria linha; grava pela função `marcar_passo_instalacao(p_passo, p_feito)` (security definer, valida restaurante e passo). O aviso do advisor "authenticated pode executar security definer" para essa função é intencional.
- Regras (passos, %, prazos, avisos, texto do e-mail) ficam todas em `assets/js/instalacao-cliente.js`, testadas com `npm test`. Os 8 ids dos passos também estão na função SQL: mudou num lugar, mude no outro.
- Prazos: instalar até 15 dias após `liberado_em`; carência de 30 dias a partir do passo "Cardápio funcionando" (ou do fim dos 15 dias, o que vier antes); aviso de parado após 7 dias sem atividade; aviso quando faltam 5 dias para o fim da carência.
- Migração: `migracoes/2026-12-10_instalacao_cliente.sql` (aplicada em 10/12/2026; desfazer com `_ROLLBACK.sql`).
- Restaurante novo: a lista de nomes do CHECK também está em `instalacao_cliente.restaurante` e `leads.restaurante`, e o slug do portal em `SLUG_POR_RESTAURANTE` de `instalacao-cliente.js` (além de `index.html` e `instalacao.html`).

## Como testar sem senha
O login usa Supabase Auth. Para ver a tela localmente: `python -m http.server`, abrir a página, esconder `#login-wrap`, mostrar `#app`, chamar `montarFiltroRestaurantes()` e preencher `todasAvaliacoes` com dados de exemplo + `aplicarFiltros()`.

## Armadilha: service worker
`sw.js` usa cache "stale-while-revalidate" nas páginas admin. Após editar uma página, o navegador pode mostrar a versão antiga uma vez. Em testes, desregistre o SW e limpe o cache. Ao mudar muito, suba `CACHE_NAME` (hoje `painel-ad-v17`); o pré-cache já usa `cache:'reload'` para não pegar cópia velha do cache HTTP. Observação: `central.html` não está em `PRECACHE_URLS`/`ADMIN_PATHS`. O SW só serve páginas admin e `/assets/images/`; scripts e CSS vêm sempre da rede.

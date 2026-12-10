# Operação em tempo real do restaurante — desenho

Data: 10/12/2026 · Autor: Claude, com o Paulo (A Casa & Designer) · Status: aguardando aprovação do Paulo

## Intenção e o porquê

O Paulo quer **vender melhor** o cardápio digital (ACD). Hoje o cardápio de demonstração tem os botões "Chamar Garçom", "Enviar Pedido", "Fechar Conta", "Dividir Conta" e "Pagar Conta", mas **nenhum deles envia nada a ninguém**: funcionam só na tela do cliente. Só a avaliação sai do cardápio (WhatsApp + painel).

O que vende é o dono de restaurante ver, na demonstração, **o pedido sair da mesa e chegar na hora ao caixa e à cozinha**, e poder acompanhar o movimento do escritório ou do celular. Vendido, isso precisa funcionar de verdade num restaurante real.

Há também um ponto de honestidade: o manual de instalação entregue ao cliente já promete "acompanhamento do pedido em tempo real" e "chamada de garçom". Este projeto faz o sistema entregar o que o manual promete.

## O que o Paulo decidiu

- **Tamanho A — pedidos e chamados em tempo real.** Sem pagamento online, sem nota fiscal, sem estoque. O restaurante continua cobrando na maquininha dele; o caixa só marca "pago".
- **Sem aparelho próprio.** As telas abrem no navegador de qualquer tablet, computador ou celular que o restaurante já tem.
- **Regra de segurança: abrir a mesa.** Quando o cliente senta, o garçom ou o caixa "abre" a mesa com um toque. Com a mesa aberta, o pedido feito pelo QR Code vai **direto para a cozinha**. Com a mesa fechada, o cardápio deixa navegar mas não aceita pedido. Isso impede pedidos fora de hora.
- **Código da mesa.** Ao abrir a mesa, o sistema gera um código de 4 números (ex.: 4821), mostrado no caixa e no garçom. O garçom fala o código ao cliente, que digita uma vez no primeiro pedido ou chamado; o celular guarda o código enquanto a mesa estiver aberta. Cada abertura gera um código novo. Sem o código certo, nada chega à cozinha nem vira aviso. Isso impede pedidos de quem fotografou o QR Code ou trocou o número no endereço.
- **Quatro telas** por restaurante:
  - **Caixa** — abre e fecha mesas, vê avisos (garçom, conta, pedido pronto), marca pago e fecha a mesa.
  - **Cozinha** — recebe pedidos, marca "preparando" e "pronto". O "pronto" avisa caixa e garçom; o cliente vê o andamento no celular dele.
  - **Garçom** — no celular do garçom: avisos ("Mesa 4 chama", "Mesa 3 pediu a conta", "Pedido da mesa 2 pronto"), abrir e fechar mesas. Toca e vibra quando chega aviso **enquanto a tela estiver aberta** (limite dos navegadores; dito com clareza na venda).
  - **Dono** — só acompanha, do celular ou do escritório: vendas do dia, mesas abertas, pedidos, tempo médio de cozinha.
- **O Paulo opera tudo pelo celular dele**: no painel (painel.acasaedesigner.com) escolhe um restaurante e abre qualquer das quatro telas, podendo operar. Usos: demonstração (cardápio num celular, caixa/cozinha no dele) e suporte (ver o que o cliente vê).
- **Acessos**: admin (Paulo) vê todos os restaurantes; a equipe de cada restaurante só o próprio.
- **Abordagem 1 — dentro do painel atual**, com o mesmo Supabase.

## Objetivos

1. Pedido feito pelo QR Code da mesa aparece na cozinha e no caixa em até ~3 segundos.
2. Chamado de garçom e pedido de conta aparecem no caixa e no celular do garçom em até ~3 segundos.
3. O cliente vê o estado do pedido dele (recebido → preparando → pronto) no próprio celular.
4. O dono vê o movimento do dia sem operar nada.
5. O Paulo faz uma demonstração completa só com dois celulares.
6. Tudo funciona nos restaurantes de demonstração e num cliente real. Cliente novo segue o roteiro `/novo-cliente` de hoje (inclui atualizar a lista de restaurantes no banco, com OK do Paulo) mais a configuração do cardápio dele; nenhuma tela é reescrita por cliente. *(chamada do Claude: mantém o padrão atual da lista CHECK)*

## Fora do escopo (não-objetivos)

- Pagamento pelo celular (Pix/cartão), nota fiscal (NFC-e), estoque, cadastro de pratos pelo painel.
- Aparelho próprio, impressora de cozinha, aplicativo de loja (Play Store/App Store).
- Notificação com a tela do garçom fechada ou o celular bloqueado (push). Fica para depois, se vender.
- **Peso & Sabor** nesta primeira versão: é "sistema a quilo", com balança e comanda operadas pela equipe dentro do próprio cardápio — outro fluxo. *(chamada do Claude; o Paulo pode mudar)*

## Antiobjetivos (o que faria isto fracassar mesmo funcionando)

- Pedido falso chegando à cozinha de um cliente real.
- Uma tela que precisa do Paulo para funcionar no dia a dia do restaurante, ou que ele não consiga manter sozinho.
- Prometer na venda algo que o sistema não faz (ex.: aviso com celular bloqueado).
- Custo mensal novo para o Paulo antes de ter clientes pagando.

## Restrições

- Painel: HTML + JS puro, Supabase (`chwxepwdsyspcdkalaic`), Vercel (push em `main` publica). Padrão visual de `assets/css/marca.css`; todo texto vindo do banco passa por `esc()`.
- Cardápios de demonstração (repos no GitHub do Paulo, clonados em `C:\MEUS PROJETOS\01-Projetos-Producao\cardapios`):
  - `acd-pizzaria-premium` — Next.js 16, quase tudo em `app/page.tsx`; lê `?mesa=` da URL.
  - `projeto-hamburgueria` (The Burger Foundry) — Next.js 16, botões em `src/components/BottomBar.tsx`; lê `?mesa=`.
  - `projeto-severize` (Bistrô Elegante) — HTML estático com `config-cardapio.js`; já tem "Chamar Garçom", "Enviar Pedido" e "Fechar Conta".
  - `peso-e-sabor` — fora desta versão.
- Os pratos e preços vivem no código de cada cardápio, não no banco.
- Supabase gratuito: ~200 conexões em tempo real simultâneas, 500 MB. Suficiente para demonstrações e primeiros clientes.
- Migração em produção só com "pode" explícito do Paulo; com `_ROLLBACK.sql`.
- O cliente do restaurante não faz login. A mesa vem **só** do `?mesa=` do QR Code; o cardápio deixa de pedir que o cliente digite o número da mesa (hoje o "Chamar Garçom" pede isso nos três cardápios). Sem `?mesa=`, não há pedido nem chamado. *(chamada do Claude)*
- Tudo o que o cardápio grava passa por funções `security definer` que validam a mesa e o restaurante (mesmo padrão de `marcar_passo_instalacao`).
- Restaurantes permitidos e slugs: os mesmos 4 de hoje (CHECK em todas as tabelas novas).

## Abordagens consideradas

1. **Telas novas dentro do painel, com o mesmo Supabase (Realtime)** — *escolhida pelo Paulo*. Aproveita login, permissões, visual e endereço; sem custo novo; o painel do Paulo já enxerga tudo. Contra: o painel cresce, e continua HTML simples.
2. **Aplicativo separado só para a operação** — mais organizado se virar produto grande; dois logins, dois deploys, mais manutenção para uma pessoa só. Descartada por ora.
3. **Pedidos pelo WhatsApp** — simples, mas sem telas, sem "preparando/pronto", sem painel do dono. Não entrega o pedido.

## O desenho

### Dados (tabelas novas no Supabase)

- **Mesa aberta = "comanda".** Abrir a mesa cria uma comanda (restaurante, número da mesa, código de 4 números, aberta_em, aberta_por). Fechar grava fechada_em e o valor pago informado pelo caixa. No máximo uma comanda aberta por mesa.
- **Pedido** — pertence a uma comanda: itens (nome, quantidade, preço unitário e observação, como o cardápio mandou), total calculado, estado (`recebido` → `preparando` → `pronto` → `entregue`), horários de cada mudança. A cozinha marca preparando e pronto; o **garçom ou o caixa marca entregue**. O tempo de cozinha do painel do dono vai de recebido a pronto. Fechar a mesa com pedido não entregue é permitido, com aviso na tela ("2 pedidos ainda não entregues — fechar mesmo assim?"). *(chamadas do Claude)*
- **Aviso** — pertence a uma comanda: tipo (`garcom`, `conta`), criado_em, atendido_em/atendido_por.
- **Mesas do restaurante** — quantas mesas cada restaurante tem (para a grade do caixa/garçom e para recusar `?mesa=` inexistente).
- **Equipe do restaurante** — tabela nova (user_id, restaurante). Um login de equipe por restaurante basta na v1; criado pelo Paulo com o Claude, como os colaboradores. Ao entrar, a equipe cai na tela do **Caixa** e só vê as telas de operação (não vê avaliações, documentos nem instalação do portal). O dono (`perfis_restaurante`) também pode abrir as telas de operação do próprio restaurante. *(chamadas do Claude)*
- **Restaurante de demonstração** — marca guardada no banco dizendo quais restaurantes são demonstração. *(chamada do Claude)*

### Quem pode o quê

- **Cardápio (sem login)**: só por funções — `fazer_pedido(restaurante, mesa, itens)`, `chamar(restaurante, mesa, tipo)`, `ver_meus_pedidos(token)`. Recebem também o código da mesa. Recusam se a mesa não estiver aberta, se o código estiver errado (com limite de tentativas erradas por mesa, para ninguém adivinhar os 4 números), se a mesa não existir, ou acima de um limite de envios por minuto por mesa. `fazer_pedido` devolve um código do pedido que só aquele celular conhece, para ele acompanhar o estado.
- **Equipe e dono do restaurante**: leem e atualizam só o próprio restaurante (RLS). A cozinha muda o estado do pedido; caixa/garçom abrem/fecham comanda e atendem avisos. O dono só lê (a tela dele não tem botões de operação), mas o banco não o impede de operar.
- **Admin (Paulo)**: tudo, de todos.
- **Colaborador** do painel: lê tudo (como hoje em Instalação).

### Preço e vendas do dia

Os preços vêm do cardápio no celular do cliente, então podem ser falsificados. Por isso:
- O total do pedido é mostrado à cozinha/caixa como informado, mas **as vendas do dia no painel do dono somam o valor pago que o caixa registra ao fechar a mesa**, não o total dos pedidos.
- A tela do dono mostra separadamente "pedidos do dia (valor informado)" e "recebido (fechado no caixa)".

### Telas

| Tela | Endereço (proposta) | Quem usa |
|---|---|---|
| Caixa | `painel.acasaedesigner.com/<slug>/caixa.html` | equipe, dono, admin |
| Cozinha | `/<slug>/cozinha.html` | equipe, dono, admin |
| Garçom | `/<slug>/garcom.html` | equipe, dono, admin |
| Dono | nova aba **Movimento** no portal `/<slug>/` | dono, admin |
| Paulo | nova página **Operação** no painel: escolhe restaurante e abre qualquer tela | admin |

- Atualização em tempo real pelo Supabase Realtime; se a conexão cair, a tela avisa ("Sem conexão — reconectando") e recarrega os dados ao voltar.
- Caixa e cozinha pedem para manter a tela acesa (Wake Lock) enquanto abertas.
- Som + vibração ao chegar pedido/aviso, com botão para ligar o som (navegadores exigem um toque antes de tocar som).
- Mesma marca do painel (marinho e dourado), letras grandes, botões grandes (uso com pressa e mãos ocupadas), alto contraste disponível.

### Cardápios

- No primeiro pedido ou chamado, o cardápio pede o código da mesa (campo grande, numérico, com leitura pela narração por voz) e guarda no celular. Código errado: "Código incorreto — confira com o garçom".
- "Enviar Pedido" grava o pedido pela função. Se a mesa estiver fechada: "Peça ao garçom para abrir a sua mesa". Depois de enviar, o cliente vê o estado do pedido.
- "Chamar Garçom" vira aviso `garcom`. "Fechar Conta" vira aviso `conta` (a mensagem de agradecimento e a avaliação continuam).
- "Dividir Conta" e "Pagar Conta" continuam como hoje (cálculo na tela do cliente; o pagamento é na maquininha).
- Sem `?mesa=` na URL (cardápio aberto fora da mesa): navegar sim, pedir não.
- Cada cardápio guarda o nome do restaurante numa configuração (como o `config-cardapio.js` do Bistrô); o código que envia pedido e chamado é um trecho igual nos três, copiado em cada repositório. Cardápio de cliente real nasce como cópia de um de demonstração. *(chamada do Claude)*
- Ordem: Pizzaria Premium primeiro (é a demonstração principal), depois Burger Foundry e Bistrô Elegante.

### Demonstração

Os restaurantes de demonstração são fictícios. Os dados de demonstração (comandas, pedidos) podem ser apagados por um botão "Limpar demonstração" na página Operação do Paulo. A função do banco só apaga restaurantes marcados como demonstração e recusa os demais. Nada de números inventados apresentados como resultado real.

### Entrega, uma peça por vez

1. Banco (tabelas, permissões, funções) + regras puras testadas.
2. Cardápio da Pizzaria envia pedido/chamado + tela do **Caixa** (abrir/fechar mesa, avisos).
3. Tela da **Cozinha** e estado do pedido no celular do cliente.
4. Tela do **Garçom**.
5. Aba **Movimento** do dono.
6. Página **Operação** do Paulo (+ limpar demonstração).
7. Burger Foundry e Bistrô Elegante.
8. Manual do cliente, manual do painel, site (só depois de funcionar de verdade).

Cada peça é publicada só com o OK do Paulo.

### Como testar

- Regras puras (estados do pedido, totais, tempo médio, limite de envios) com `npm test`.
- Funções e permissões no banco testadas numa transação desfeita no fim (como na autoinstalação): mesa fechada recusa, código errado recusa, código da abertura anterior recusa, excesso de tentativas erradas bloqueia, mesa inexistente recusa, equipe de um restaurante não vê outro, limite por minuto.
- No navegador, duas abas: cardápio com `?mesa=3` e caixa/cozinha — o pedido aparece na outra aba sem recarregar.

## Deixado para quem constrói

- Nomes de tabelas, colunas e funções; formato exato do código do pedido.
- Valor do limite de envios por minuto.
- Como mostrar o tempo de cozinha e os gráficos do dono.
- Layout de cada tela, dentro do padrão visual.
- Como o cardápio acompanha o estado (consulta a cada poucos segundos ou tempo real).
- Quantas mesas cada restaurante de demonstração tem (sugestão: 12).

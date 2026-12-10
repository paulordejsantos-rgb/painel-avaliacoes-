# Autoinstalação pelo cliente, ligada à aba Instalação — desenho

Data: 10/12/2026 · Status: aguardando aprovação do Paulo

## Intenção (o porquê)

O Paulo trabalha sozinho e não consegue ir a todo restaurante que comprar o cardápio digital, nem precisa. A instalação passa a ser feita pelo próprio dono, guiada por um manual, durante os 30 dias sem mensalidade. O Paulo acompanha à distância, pela aba **Instalação** do painel, quanto cada cliente já avançou — sem ligar para perguntar.

Sucesso = um restaurante assina o contrato, recebe um e-mail, instala sozinho, e o Paulo vê o progresso dele (passo a passo e em %) no painel.

## Objetivos

1. Ao assinar o contrato, o cliente recebe por e-mail o acesso ao guia de instalação.
2. O guia fica no **Portal do restaurante** (o login que o dono já ganha para ver as próprias avaliações), numa aba nova **"Instalação"**, com os passos e uma caixinha "feito" em cada um.
3. Cada passo marcado pelo dono aparece na aba **Instalação** do painel do Paulo, com a % de progresso.
4. O manual de entrega é refeito para o dono executar (hoje é escrito para quem instala).
5. Site, contrato e documentos comerciais deixam de prometer visita e deixam de cobrar a entrada de 30% de deslocamento.

## Não-objetivos

- Envio de e-mail 100% automático (fica para depois; ver "Envio do e-mail").
- Mudar cobrança/pagamento no sistema (Mercado Pago etc.).
- Produzir vídeos de instalação (o guia pode linkar vídeos depois; começa em texto + imagens).
- Instalação por parceiros/terceiros na cidade do cliente.

## Anti-objetivos (falharia mesmo "funcionando")

- Qualquer pessoa conseguir marcar passos de outro restaurante, ou ver dados de outro restaurante.
- O site/contrato continuar prometendo visita ou cobrando deslocamento depois que a instalação virar autoatendimento.
- O dono não conseguir instalar sozinho porque o guia usa termos técnicos (Supabase, RLS, "link no ar" etc.).

## Abordagens consideradas

1. **Guia dentro do Portal do restaurante — ESCOLHIDA pelo Paulo.** Usa o login que o dono já recebe; só ele marca os próprios passos (segurança pelo banco); o progresso aparece ao vivo no painel. Custo: o dono precisa entrar com e-mail e senha.
2. Link pessoal sem senha no e-mail. Mais fácil para o cliente, mas quem receber o e-mail encaminhado também marca passos, e exige abrir uma escrita pública no banco. Descartada.
3. Manual em PDF por e-mail e o Paulo marca pelo WhatsApp. Zero código, mas não liga nada ao painel — contraria o objetivo. Descartada.

## Fluxo

1. Lead vira **Fechado** e o contrato é assinado.
2. Paulo cria o login do dono (procedimento atual `/novo-cliente`: usuário no Supabase + `perfis_restaurante`) e o portal do restaurante.
3. Na aba **Instalação**, na linha do cliente, Paulo clica **"Enviar manual"**: abre um e-mail já escrito no Gmail do Paulo (destinatário, assunto e texto com o link do portal, o e-mail de login e o resumo dos passos). Paulo confere e envia. O sistema marca o item interno "Manual enviado" com a data.
4. O dono entra no portal → aba **Instalação** → segue os passos, marcando cada um.
5. Na aba **Instalação** do painel, a linha do cliente mostra "Cliente: X de 8 passos (NN%)" e, ao abrir, quais passos o dono marcou e quando.

## Passos do cliente (proposta do Claude — Paulo revisa o texto)

Derivados das seções "No local" e "Depois da instalação" do checklist atual, reescritos para o dono:

1. Abrir o seu cardápio no celular e conferir pratos, preços e fotos.
2. Baixar e imprimir os QR Codes (arquivo na aba Documentos do portal).
3. Colocar um QR Code em cada mesa.
4. Testar numa mesa com o seu celular: abrir pelo QR, ligar Libras e a narração por voz.
5. Mostrar o cardápio para a equipe.
6. Ensinar a equipe a apresentar os recursos de acessibilidade ao cliente (seção do manual).
7. Salvar o WhatsApp de suporte da A Casa & Designer (dias úteis, 10h–18h).
8. Cardápio funcionando no salão. ← marca o fim da instalação.

Cada passo tem um texto curto de "como fazer". O texto vira também o novo manual (docx) — uma fonte só.

## Aba Instalação do painel (o que muda)

- Checklist interno do Paulo continua, reorganizado:
  - "Antes de liberar": cardápio publicado e testado; QR Codes gerados (PDF no Documentos do cliente); contrato assinado; login do dono criado; **manual enviado** (substitui "manual impresso"; marcado pelo botão).
  - Sai a seção "No local — instalação" (vira os passos do cliente).
  - "Acompanhamento": follow-up agendado; cobrança configurada ao fim dos 30 dias.
- Nova coluna/indicador **"Cliente"** com a % dos 8 passos e destaque quando o dono não marca nada há 7 dias (lembrete para o Paulo ligar).
- Cartões do topo passam a contar pela instalação do cliente (não iniciada / em andamento / concluída).

## Dados (Supabase, projeto `chwxepwdsyspcdkalaic`)

- Tabela nova `instalacao_cliente`: `restaurante` (PK, mesmo CHECK de nomes das outras tabelas), `passos` jsonb (`{id: data_iso}`), `liberado_em`, `concluido_em`, `atualizado_em`.
- RLS: dono lê e atualiza só a linha do próprio restaurante (via `perfis_restaurante`); admins e colaboradores leem todas; só admin cria a linha (no "Enviar manual").
- `leads` ganha `restaurante` (texto, opcional, mesma lista) para ligar o lead ao portal, e `email_dono` (texto, opcional) para o botão de e-mail.
- Migração versionada em `migracoes/` com `_ROLLBACK.sql`. **Aplicar exige confirmação explícita do Paulo (produção).**

## Portal do restaurante

- Hoje cada restaurante tem uma pasta própria (`pizzaria-premium/`, etc.), cópia de um mesmo modelo, com abas Avaliações e Documentos. Ganha a aba **Instalação** (mesmo visual da marca).
- Mudança vai no modelo e nas 4 pastas existentes (são demos; mostram a aba normalmente).
- Atualizar `/novo-cliente` e o `CLAUDE.md` com o passo da instalação.

## Envio do e-mail

Remetente oficial: **contato@acasaedesigner.com** (caixa de e-mail da Hostinger, decidido pelo Paulo em 10/12/2026) — é o e-mail comercial e de contato.

O botão "Enviar manual" abre um e-mail já preenchido (destinatário, assunto, texto) pelo link padrão de e-mail (`mailto:`) e oferece também "Copiar texto", para colar no webmail da Hostinger (mail.hostinger.com) caso o computador abra outro programa. O Paulo envia da caixa contato@. Grátis, sem configurar servidor. Automatizar o envio (função no Supabase usando o SMTP da Hostinger) é outra tarefa. *(Escolha do Claude: mailto + copiar, porque o webmail da Hostinger não aceita e-mail pré-preenchido por link.)*

## Frente 2 — textos (depois da Frente 1)

- Site (`HomeTrial`, FAQ, chamada final): passo 1 deixa de dizer "Eu visito a sua casa"; passo 2 deixa de cobrar 30% de deslocamento; liberação pela assinatura do contrato.
- Contrato, Tabela de preços, Apresentação ABRASEL: mesma mudança.
- `MANUAL_DE_ENTREGA_E_INSTALACAO.docx` reescrito como manual de autoinstalação do cliente, com os 8 passos.
- Backup dos documentos antes de editar, como da outra vez.

## Início dos 30 dias (decidido pelo Paulo em 10/12/2026)

Os 30 dias sem mensalidade começam quando o dono marca o passo 8 "Cardápio funcionando", **com limite**: no máximo 15 dias depois da liberação (assinatura). Se o dono não marcar até lá, a contagem começa sozinha no 15º dia. O painel mostra, por cliente, a data de início e a data de fim dos 30 dias (`inicio_30dias` = menor entre a marcação do passo 8 e `liberado_em` + 15 dias), e avisa o Paulo quando faltarem 5 dias para acabar.

## Valores e QR Codes (decididos pelo Paulo em 10/12/2026)

- Sem entrada: o cliente não paga nada durante os 30 dias. Se desistir dentro deles, não paga nada.
- Se continuar: paga a implantação (Profissional R$ 2.000 / Premium R$ 3.000) **à vista ou em até 3 vezes**, à escolha do cliente.
- Mensalidade (R$ 300 / R$ 450): começa ao fim dos 30 dias de carência, **independente** de a implantação ter sido parcelada. Linha do tempo máxima: assinatura → até 15 dias para instalar → 30 dias de carência → 1ª mensalidade (no máximo 45 dias após a assinatura). Contrato de 6 meses, renovação automática (mantido).
- QR Codes: o dono baixa o PDF na aba Documentos do portal e imprime ele mesmo. O Paulo gera o PDF antes de liberar (item interno "QR Codes gerados").

## Deixado para quem constrói

Visual exato da aba do portal e do indicador (seguir `marca.css`), nomes finais de colunas, texto do e-mail (curto, sem jargão), como mostrar o lembrete de 7 dias.

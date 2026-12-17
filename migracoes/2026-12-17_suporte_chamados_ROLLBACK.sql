-- Desfaz 2026-12-17_suporte_chamados.sql. APAGA todos os chamados e as conversas.
drop function if exists public.mudar_situacao_chamado(uuid, text);
drop function if exists public.responder_chamado(uuid, text);
drop function if exists public.abrir_chamado(text, text, text, text);
drop function if exists public._nome_assunto(text);
drop function if exists public._autor_suporte();
drop table if exists public.chamado_mensagens;
drop table if exists public.chamados;   -- leva junto a sequência do número
delete from public.notificacoes where tipo in ('suporte_chamado', 'suporte_resposta');

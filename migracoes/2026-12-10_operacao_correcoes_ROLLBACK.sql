-- Desfaz 2026-12-10_operacao_correcoes.sql: volta avancar_pedido(uuid) da migração original.
drop function if exists public.novo_codigo(uuid);
drop function if exists public.avancar_pedido(uuid, text);
-- Depois, rode de novo o bloco "create or replace function public.avancar_pedido(p_pedido uuid)"
-- e os revoke/grant dele, de migracoes/2026-12-10_operacao_tempo_real.sql.

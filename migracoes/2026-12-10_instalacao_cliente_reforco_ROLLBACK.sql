-- Desfaz 2026-12-10_instalacao_cliente_reforco.sql.
drop index if exists public.leads_restaurante_unico;
-- E rode de novo marcar_passo_instalacao de migracoes/2026-12-10_instalacao_cliente.sql (sem "and liberado_em is not null").

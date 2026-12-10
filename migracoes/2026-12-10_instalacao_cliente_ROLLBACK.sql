-- Desfaz 2026-12-10_instalacao_cliente.sql (apaga o progresso de instalação gravado).
drop function if exists public.marcar_passo_instalacao(text, boolean);
drop table if exists public.instalacao_cliente;
alter table public.leads
  drop column if exists restaurante,
  drop column if exists email_dono;

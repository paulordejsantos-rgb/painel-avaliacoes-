-- ============================================================
-- Autoinstalação do cliente (10/12/2026)
-- Spec: docs/superpowers/specs/2026-12-10-autoinstalacao-cliente-design.md
-- Desfazer: 2026-12-10_instalacao_cliente_ROLLBACK.sql
--
-- 1. Tabela instalacao_cliente: uma linha por restaurante liberado.
--    O dono só LÊ a própria linha; grava passos apenas pela função
--    marcar_passo_instalacao (que valida o passo e o restaurante).
-- 2. leads ganha restaurante (liga o lead ao portal) e email_dono.
-- ============================================================

create table if not exists public.instalacao_cliente (
  restaurante   text primary key
                check (restaurante = any (array['Pizzaria Premium','The Burger Foundry','Bistrô Elegante','Peso & Sabor'])),
  passos        jsonb not null default '{}'::jsonb,
  liberado_em   timestamptz,
  atualizado_em timestamptz not null default now()
);

alter table public.instalacao_cliente enable row level security;

drop policy if exists "Instalacao cliente admin total" on public.instalacao_cliente;
create policy "Instalacao cliente admin total" on public.instalacao_cliente
  for all
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

drop policy if exists "Instalacao cliente colaborador le" on public.instalacao_cliente;
create policy "Instalacao cliente colaborador le" on public.instalacao_cliente
  for select
  using (exists (select 1 from public.colaboradores c where c.user_id = (select auth.uid())));

drop policy if exists "Instalacao cliente dono le a propria" on public.instalacao_cliente;
create policy "Instalacao cliente dono le a propria" on public.instalacao_cliente
  for select
  using (restaurante = (select p.restaurante from public.perfis_restaurante p where p.user_id = (select auth.uid())));

-- Os 8 ids abaixo são os mesmos de PASSOS_CLIENTE em assets/js/instalacao-cliente.js.
create or replace function public.marcar_passo_instalacao(p_passo text, p_feito boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_restaurante text;
  v_passos jsonb;
begin
  select p.restaurante into v_restaurante
    from public.perfis_restaurante p where p.user_id = auth.uid();
  if v_restaurante is null then
    raise exception 'Usuário sem restaurante vinculado';
  end if;

  if p_passo is null or p_passo <> all (array['conferir_cardapio','imprimir_qrcodes','qrcode_mesas','testar_mesa',
                                           'mostrar_equipe','treinar_acessibilidade','salvar_whatsapp','cardapio_funcionando']) then
    raise exception 'Passo inválido: %', p_passo;
  end if;

  update public.instalacao_cliente
     set passos = case when p_feito
                       then passos || jsonb_build_object(p_passo, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
                       else passos - p_passo end,
         atualizado_em = now()
   where restaurante = v_restaurante
   returning passos into v_passos;

  if v_passos is null then
    raise exception 'Instalação ainda não liberada para este restaurante';
  end if;
  return v_passos;
end;
$$;

revoke execute on function public.marcar_passo_instalacao(text, boolean) from public, anon;
grant execute on function public.marcar_passo_instalacao(text, boolean) to authenticated;

alter table public.leads
  add column if not exists restaurante text
    check (restaurante is null or restaurante = any (array['Pizzaria Premium','The Burger Foundry','Bistrô Elegante','Peso & Sabor'])),
  add column if not exists email_dono text;

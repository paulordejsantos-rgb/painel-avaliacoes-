-- Cortesia da casa. Aplicada em produção em 13/12/2026, com o OK do Paulo.
-- Spec: docs/superpowers/specs/2026-12-13-cortesia-da-casa-design.md
-- Desfazer: 2026-12-13_cortesia_da_casa_ROLLBACK.sql. Teste: testes/2026-12-13_cortesia_da_casa_teste.sql
-- Depende de 2026-12-13_comemoracoes.sql. Motivos: os mesmos de MOTIVOS_DIFERENCA em assets/js/hoje.js.

alter table public.operacao_restaurantes add column if not exists cortesia boolean not null default false;
update public.operacao_restaurantes set cortesia = true where restaurante = 'Pizzaria Premium';

-- O que o dono permite dar, por mesa.
alter table public.presentes_casa
  add column if not exists limite_presente numeric(8,2) not null default 50 check (limite_presente between 0 and 5000),
  add column if not exists consumo_ligado boolean not null default false,
  add column if not exists limite_consumo numeric(8,2) not null default 100 check (limite_consumo between 0 and 5000);

-- O que foi dado em cada mesa.
alter table public.comandas
  add column if not exists cortesia numeric(10,2) not null default 0 check (cortesia >= 0),
  add column if not exists cortesia_tipo text check (cortesia_tipo in ('presente','consumo')),
  add column if not exists cortesia_festa text check (cortesia_festa in ('aniversario','casamento','noivado')),
  add column if not exists motivo_diferenca text check (motivo_diferenca in ('item_devolvido','desconto_dono','saiu_sem_pagar','teste','outro'));

create or replace function public.fechar_mesa(
  p_comanda uuid, p_valor_pago numeric, p_cortesia numeric, p_cortesia_tipo text, p_cortesia_festa text, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.comandas%rowtype;
  v_regra public.presentes_casa%rowtype;
  v_ligada boolean;
  v_consumo numeric;
  v_pago numeric := round(p_valor_pago, 2);
  v_cortesia numeric := round(coalesce(p_cortesia, 0), 2);
  v_falta numeric;
begin
  select * into v_c from public.comandas where id = p_comanda for update;
  if not found or not public.pode_operar(v_c.restaurante) then
    raise exception 'Comanda não encontrada';
  end if;
  if v_c.fechada_em is not null then
    raise exception 'Esta mesa já foi fechada';
  end if;
  if v_pago is null or v_pago < 0 or v_pago = 'NaN'::numeric or v_cortesia < 0 or v_cortesia = 'NaN'::numeric then
    raise exception 'Informe o valor pago';
  end if;

  select cortesia into v_ligada from public.operacao_restaurantes where restaurante = v_c.restaurante;
  select coalesce(sum(total), 0) into v_consumo from public.pedidos where comanda_id = p_comanda;

  if v_cortesia > 0 then
    if not v_ligada then raise exception 'Cortesia da casa não está ligada neste restaurante'; end if;
    select * into v_regra from public.presentes_casa where restaurante = v_c.restaurante;
    if not found or p_cortesia_tipo is null or p_cortesia_tipo not in ('presente','consumo') then
      raise exception 'Escolha o que é a cortesia';
    end if;
    if p_cortesia_festa is null or p_cortesia_festa not in ('aniversario','casamento','noivado') then
      raise exception 'Escolha o que a mesa comemora';
    end if;
    if p_cortesia_tipo = 'consumo' and not v_regra.consumo_ligado then
      raise exception 'O dono não ligou o consumo por conta da casa';
    end if;
    if v_cortesia > (case when p_cortesia_tipo = 'consumo' then v_regra.limite_consumo else v_regra.limite_presente end) then
      raise exception 'A cortesia passa do limite definido pelo dono';
    end if;
    if v_cortesia > v_consumo then raise exception 'A cortesia é maior que o consumo da mesa'; end if;
  end if;

  v_falta := v_consumo - v_pago - v_cortesia;
  if v_ligada and v_falta > 0 and p_motivo is null then
    raise exception 'O valor está abaixo do consumo da mesa. Atualize a página e escolha o motivo.';
  end if;

  update public.comandas
     set fechada_em = now(), valor_pago = v_pago, cortesia = v_cortesia,
         cortesia_tipo = case when v_cortesia > 0 then p_cortesia_tipo end,
         cortesia_festa = case when v_cortesia > 0 then p_cortesia_festa end,
         motivo_diferenca = case when v_falta > 0 then p_motivo end
   where id = p_comanda;
  return jsonb_build_object('ok', true);
end;
$$;

-- A versão antiga continua para as outras casas e segue as mesmas regras.
create or replace function public.fechar_mesa(p_comanda uuid, p_valor_pago numeric)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.fechar_mesa(p_comanda, p_valor_pago, 0, null, null, null);
$$;

create or replace function public.configurar_cortesia(
  p_restaurante text, p_limite_presente numeric, p_consumo_ligado boolean, p_limite_consumo numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_dono(p_restaurante) then raise exception 'Sem acesso a este restaurante'; end if;
  insert into public.presentes_casa (restaurante) values (p_restaurante) on conflict do nothing;
  update public.presentes_casa
     set limite_presente = p_limite_presente, consumo_ligado = p_consumo_ligado, limite_consumo = p_limite_consumo
   where restaurante = p_restaurante;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function public.fechar_mesa(uuid, numeric, numeric, text, text, text) from public, anon;
revoke execute on function public.fechar_mesa(uuid, numeric) from public, anon;
revoke execute on function public.configurar_cortesia(text, numeric, boolean, numeric) from public, anon;
grant execute on function public.fechar_mesa(uuid, numeric, numeric, text, text, text) to authenticated;
grant execute on function public.fechar_mesa(uuid, numeric) to authenticated;
grant execute on function public.configurar_cortesia(text, numeric, boolean, numeric) to authenticated;

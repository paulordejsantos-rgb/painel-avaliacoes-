-- Desfaz 2026-12-13_cortesia_da_casa.sql. APAGA o registro das cortesias e dos motivos.
drop function if exists public.configurar_cortesia(text, numeric, boolean, numeric);
drop function if exists public.fechar_mesa(uuid, numeric);
drop function if exists public.fechar_mesa(uuid, numeric, numeric, text, text, text);
-- Volta a versão original de 2026-12-10_operacao_tempo_real.sql.
create or replace function public.fechar_mesa(p_comanda uuid, p_valor_pago numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_c public.comandas%rowtype;
begin
  select * into v_c from public.comandas where id = p_comanda for update;
  if not found or not public.pode_operar(v_c.restaurante) then
    raise exception 'Comanda não encontrada';
  end if;
  if v_c.fechada_em is not null then
    raise exception 'Esta mesa já foi fechada';
  end if;
  if p_valor_pago is null or p_valor_pago < 0 then
    raise exception 'Informe o valor pago';
  end if;
  update public.comandas set fechada_em = now(), valor_pago = round(p_valor_pago, 2) where id = p_comanda;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.fechar_mesa(uuid, numeric) from public, anon;
grant execute on function public.fechar_mesa(uuid, numeric) to authenticated;
alter table public.comandas drop column if exists cortesia, drop column if exists cortesia_tipo,
  drop column if exists cortesia_festa, drop column if exists motivo_diferenca;
alter table public.presentes_casa drop column if exists limite_presente, drop column if exists consumo_ligado,
  drop column if exists limite_consumo;
alter table public.operacao_restaurantes drop column if exists cortesia;

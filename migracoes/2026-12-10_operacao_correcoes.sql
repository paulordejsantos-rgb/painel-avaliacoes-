-- Correções da revisão final (Parte 1), aplicadas com OK do Paulo em 10/12/2026.
-- 1) novo_codigo: o caixa gera um código novo para uma mesa aberta e destrava o bloqueio
--    (antes, quem digitasse 5 códigos errados travava a mesa e ninguém destravava).
-- 2) avancar_pedido passa a receber a etapa que a pessoa viu (p_de). Se o pedido já mudou
--    (toque duplo, dois tablets), nada acontece e a tela só recarrega.

create or replace function public.novo_codigo(p_comanda uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.comandas%rowtype;
  v_cod text;
begin
  select * into v_c from public.comandas where id = p_comanda for update;
  if not found or not public.pode_operar(v_c.restaurante) then
    raise exception 'Mesa não encontrada';
  end if;
  if v_c.fechada_em is not null then
    raise exception 'Esta mesa já foi fechada';
  end if;
  -- 4 números a partir de um UUID aleatório (gerador seguro), diferente do código atual
  loop
    v_cod := lpad(((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 10000))::text, 4, '0');
    exit when v_cod <> v_c.codigo;
  end loop;
  update public.comandas
     set codigo = v_cod, tentativas_erradas = 0, bloqueada_ate = null
   where id = p_comanda;
  return jsonb_build_object('codigo', v_cod);
end;
$$;

drop function if exists public.avancar_pedido(uuid);

create or replace function public.avancar_pedido(p_pedido uuid, p_de text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.pedidos%rowtype;
  v_novo text;
begin
  select * into v_p from public.pedidos where id = p_pedido for update;
  if not found or not public.pode_operar(v_p.restaurante) then
    raise exception 'Pedido não encontrado';
  end if;
  if v_p.estado is distinct from p_de then
    return jsonb_build_object('estado', v_p.estado, 'mudou', true);
  end if;
  v_novo := case v_p.estado when 'recebido' then 'preparando'
                            when 'preparando' then 'pronto'
                            when 'pronto' then 'entregue' end;
  if v_novo is null then
    raise exception 'Este pedido já foi entregue';
  end if;
  update public.pedidos
     set estado = v_novo,
         preparando_em = case when v_novo = 'preparando' then now() else preparando_em end,
         pronto_em     = case when v_novo = 'pronto'     then now() else pronto_em end,
         entregue_em   = case when v_novo = 'entregue'   then now() else entregue_em end
   where id = p_pedido;
  return jsonb_build_object('estado', v_novo);
end;
$$;

revoke execute on function public.novo_codigo(uuid) from public, anon;
revoke execute on function public.avancar_pedido(uuid, text) from public, anon;
grant execute on function public.novo_codigo(uuid) to authenticated;
grant execute on function public.avancar_pedido(uuid, text) to authenticated;

-- Desfaz 2026-12-10_operacao_tempo_real.sql (apaga TODOS os dados de comandas, pedidos e avisos).
do $$
declare t text;
begin
  foreach t in array array['avisos','pedidos','comandas'] loop
    begin
      execute format('alter publication supabase_realtime drop table public.%I', t);
    exception when undefined_object or undefined_table then null;
    end;
  end loop;
end $$;

drop function if exists public.atender_aviso(uuid);
drop function if exists public.avancar_pedido(uuid);
drop function if exists public.fechar_mesa(uuid, numeric);
drop function if exists public.abrir_mesa(text, int);
drop function if exists public.ver_meus_pedidos(uuid[]);
drop function if exists public.chamar(text, int, text, text);
drop function if exists public.fazer_pedido(text, int, text, jsonb);
drop function if exists public.conferir_codigo(text, int, text);
drop function if exists public._comanda_do_cliente(text, int, text);

drop table if exists public.avisos;
drop table if exists public.pedidos;
drop table if exists public.comandas;
drop table if exists public.equipe_restaurante;
drop table if exists public.operacao_restaurantes;

drop function if exists public.pode_operar(text);

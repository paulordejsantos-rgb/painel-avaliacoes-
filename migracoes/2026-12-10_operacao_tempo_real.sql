-- ============================================================
-- Operação em tempo real do restaurante — Parte 1 (10/12/2026)
-- Spec: docs/superpowers/specs/2026-12-10-operacao-tempo-real-design.md
-- Plano: docs/superpowers/plans/2026-12-10-operacao-tempo-real-parte1.md
-- Teste: migracoes/testes/2026-12-10_operacao_tempo_real_teste.sql
-- Desfazer: 2026-12-10_operacao_tempo_real_ROLLBACK.sql
--
-- Mesa aberta = comanda, com código de 4 números. O cliente (sem login)
-- só grava por fazer_pedido / chamar / conferir_codigo, que conferem o
-- código e devolvem {ok:false, erro} SEM raise (para as tentativas
-- erradas ficarem gravadas). A equipe só grava por abrir_mesa /
-- fechar_mesa / avancar_pedido / atender_aviso, que checam pode_operar.
-- Nenhuma tabela tem política de escrita para quem não é admin.
-- ============================================================

create table if not exists public.operacao_restaurantes (
  restaurante  text primary key
               check (restaurante = any (array['Pizzaria Premium','The Burger Foundry','Bistrô Elegante','Peso & Sabor'])),
  num_mesas    int not null default 12 check (num_mesas between 1 and 200),
  demonstracao boolean not null default false
);
insert into public.operacao_restaurantes (restaurante, num_mesas, demonstracao)
values ('Pizzaria Premium', 12, true) on conflict do nothing;

create table if not exists public.equipe_restaurante (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  restaurante text not null
              check (restaurante = any (array['Pizzaria Premium','The Burger Foundry','Bistrô Elegante','Peso & Sabor']))
);

create table if not exists public.comandas (
  id                 uuid primary key default gen_random_uuid(),
  restaurante        text not null references public.operacao_restaurantes(restaurante),
  mesa               int not null check (mesa > 0),
  codigo             text not null check (codigo ~ '^[0-9]{4}$'),
  aberta_em          timestamptz not null default now(),
  aberta_por         uuid,
  fechada_em         timestamptz,
  valor_pago         numeric(10,2) check (valor_pago is null or valor_pago >= 0),
  tentativas_erradas int not null default 0,
  bloqueada_ate      timestamptz
);
create unique index if not exists comandas_uma_aberta on public.comandas (restaurante, mesa) where fechada_em is null;
create index if not exists comandas_restaurante_aberta on public.comandas (restaurante, aberta_em);

create table if not exists public.pedidos (
  id            uuid primary key default gen_random_uuid(),
  token         uuid not null unique default gen_random_uuid(),
  comanda_id    uuid not null references public.comandas(id) on delete cascade,
  restaurante   text not null,
  mesa          int not null,
  itens         jsonb not null,
  total         numeric(10,2) not null,
  estado        text not null default 'recebido'
                check (estado = any (array['recebido','preparando','pronto','entregue'])),
  criado_em     timestamptz not null default now(),
  preparando_em timestamptz,
  pronto_em     timestamptz,
  entregue_em   timestamptz
);
create index if not exists pedidos_comanda on public.pedidos (comanda_id, criado_em);
create index if not exists pedidos_restaurante on public.pedidos (restaurante, criado_em);

create table if not exists public.avisos (
  id           uuid primary key default gen_random_uuid(),
  comanda_id   uuid not null references public.comandas(id) on delete cascade,
  restaurante  text not null,
  mesa         int not null,
  tipo         text not null check (tipo = any (array['garcom','conta'])),
  criado_em    timestamptz not null default now(),
  atendido_em  timestamptz,
  atendido_por uuid
);
create index if not exists avisos_comanda on public.avisos (comanda_id);
create index if not exists avisos_restaurante on public.avisos (restaurante, criado_em);

-- ---------- Quem pode operar um restaurante ----------
create or replace function public.pode_operar(p_restaurante text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()))
      or exists (select 1 from public.equipe_restaurante e where e.user_id = (select auth.uid()) and e.restaurante = p_restaurante)
      or exists (select 1 from public.perfis_restaurante p where p.user_id = (select auth.uid()) and p.restaurante = p_restaurante);
$$;

-- ---------- RLS ----------
alter table public.operacao_restaurantes enable row level security;
alter table public.equipe_restaurante    enable row level security;
alter table public.comandas              enable row level security;
alter table public.pedidos               enable row level security;
alter table public.avisos                enable row level security;

do $$
declare t text;
begin
  foreach t in array array['operacao_restaurantes','equipe_restaurante','comandas','pedidos','avisos'] loop
    execute format('drop policy if exists "Operacao admin total" on public.%I', t);
    execute format('create policy "Operacao admin total" on public.%I for all
      using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
      with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))', t);
    execute format('drop policy if exists "Operacao colaborador le" on public.%I', t);
    execute format('create policy "Operacao colaborador le" on public.%I for select
      using (exists (select 1 from public.colaboradores c where c.user_id = (select auth.uid())))', t);
  end loop;
  foreach t in array array['operacao_restaurantes','comandas','pedidos','avisos'] loop
    execute format('drop policy if exists "Operacao equipe e dono leem" on public.%I', t);
    execute format('create policy "Operacao equipe e dono leem" on public.%I for select to authenticated
      using (public.pode_operar(restaurante))', t);
  end loop;
end $$;

drop policy if exists "Equipe le o proprio vinculo" on public.equipe_restaurante;
create policy "Equipe le o proprio vinculo" on public.equipe_restaurante
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------- Cliente (sem login) ----------
-- Interna: confere mesa, comanda aberta, bloqueio e código. Grava as tentativas.
create or replace function public._comanda_do_cliente(p_restaurante text, p_mesa int, p_codigo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_num int;
  v_c public.comandas%rowtype;
begin
  select num_mesas into v_num from public.operacao_restaurantes where restaurante = p_restaurante;
  if v_num is null or p_mesa is null or p_mesa < 1 or p_mesa > v_num then
    return jsonb_build_object('ok', false, 'erro', 'mesa_inexistente');
  end if;

  select * into v_c from public.comandas
   where restaurante = p_restaurante and mesa = p_mesa and fechada_em is null
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'mesa_fechada');
  end if;

  if v_c.bloqueada_ate is not null and v_c.bloqueada_ate > now() then
    return jsonb_build_object('ok', false, 'erro', 'bloqueada');
  end if;

  if p_codigo is null or p_codigo <> v_c.codigo then
    if v_c.tentativas_erradas + 1 >= 5 then
      update public.comandas set tentativas_erradas = 0, bloqueada_ate = now() + interval '10 minutes' where id = v_c.id;
      return jsonb_build_object('ok', false, 'erro', 'bloqueada');
    end if;
    update public.comandas set tentativas_erradas = tentativas_erradas + 1 where id = v_c.id;
    return jsonb_build_object('ok', false, 'erro', 'codigo_errado');
  end if;

  if v_c.tentativas_erradas <> 0 then
    update public.comandas set tentativas_erradas = 0 where id = v_c.id;
  end if;
  return jsonb_build_object('ok', true, 'comanda_id', v_c.id);
end;
$$;

create or replace function public.conferir_codigo(p_restaurante text, p_mesa int, p_codigo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare r jsonb;
begin
  r := public._comanda_do_cliente(p_restaurante, p_mesa, p_codigo);
  if not (r->>'ok')::boolean then return r; end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Limites iguais a validarItens em assets/js/operacao.js. Mudou aqui, mude lá.
create or replace function public.fazer_pedido(p_restaurante text, p_mesa int, p_codigo text, p_itens jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  v_comanda uuid;
  v_valido boolean;
  v_itens jsonb;
  v_total numeric;
  v_token uuid;
begin
  r := public._comanda_do_cliente(p_restaurante, p_mesa, p_codigo);
  if not (r->>'ok')::boolean then return r; end if;
  v_comanda := (r->>'comanda_id')::uuid;

  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then
    return jsonb_build_object('ok', false, 'erro', 'itens_invalidos');
  end if;
  if jsonb_array_length(p_itens) < 1 or jsonb_array_length(p_itens) > 50 then
    return jsonb_build_object('ok', false, 'erro', 'itens_invalidos');
  end if;

  select bool_and(coalesce(
           jsonb_typeof(e) = 'object'
       and jsonb_typeof(e->'nome') = 'string'
       and length(btrim(e->>'nome')) between 1 and 80 and length(e->>'nome') <= 80
       and jsonb_typeof(e->'qtd') = 'number'
       and (case when jsonb_typeof(e->'qtd') = 'number'
                 then (e->>'qtd')::numeric = trunc((e->>'qtd')::numeric) and (e->>'qtd')::numeric between 1 and 50
                 else false end)
       and jsonb_typeof(e->'preco') = 'number'
       and (case when jsonb_typeof(e->'preco') = 'number'
                 then (e->>'preco')::numeric between 0 and 1000 else false end)
       and (e->'obs' is null or jsonb_typeof(e->'obs') = 'null'
            or (jsonb_typeof(e->'obs') = 'string' and length(e->>'obs') <= 200)), false))
    into v_valido
    from jsonb_array_elements(p_itens) e;
  if not coalesce(v_valido, false) then
    return jsonb_build_object('ok', false, 'erro', 'itens_invalidos');
  end if;

  if (select count(*) from public.pedidos
       where comanda_id = v_comanda and criado_em > now() - interval '10 minutes') >= 10 then
    return jsonb_build_object('ok', false, 'erro', 'limite');
  end if;

  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'nome', btrim(e->>'nome'),
           'qtd', (e->>'qtd')::numeric::int,
           'preco', round((e->>'preco')::numeric, 2),
           'obs', nullif(btrim(coalesce(e->>'obs', '')), ''))) order by o),
         sum(round((e->>'preco')::numeric * 100) * (e->>'qtd')::numeric::int) / 100
    into v_itens, v_total
    from jsonb_array_elements(p_itens) with ordinality as x(e, o);

  insert into public.pedidos (comanda_id, restaurante, mesa, itens, total)
  values (v_comanda, p_restaurante, p_mesa, v_itens, v_total)
  returning token into v_token;

  return jsonb_build_object('ok', true, 'token', v_token);
end;
$$;

create or replace function public.chamar(p_restaurante text, p_mesa int, p_codigo text, p_tipo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  v_comanda uuid;
begin
  if p_tipo is null or p_tipo <> all (array['garcom','conta']) then
    return jsonb_build_object('ok', false, 'erro', 'itens_invalidos');
  end if;
  r := public._comanda_do_cliente(p_restaurante, p_mesa, p_codigo);
  if not (r->>'ok')::boolean then return r; end if;
  v_comanda := (r->>'comanda_id')::uuid;

  if not exists (select 1 from public.avisos
                  where comanda_id = v_comanda and tipo = p_tipo and atendido_em is null) then
    insert into public.avisos (comanda_id, restaurante, mesa, tipo)
    values (v_comanda, p_restaurante, p_mesa, p_tipo);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.ver_meus_pedidos(p_tokens uuid[])
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('ok', true, 'pedidos', coalesce(jsonb_agg(jsonb_build_object(
           'token', p.token, 'estado', p.estado, 'criado_em', p.criado_em, 'total', p.total)
           order by p.criado_em), '[]'::jsonb))
    from public.pedidos p
    join public.comandas c on c.id = p.comanda_id
   where p.token = any ((p_tokens)[1:20])
     and (c.fechada_em is null or c.fechada_em > now() - interval '2 hours');
$$;

-- ---------- Equipe ----------
create or replace function public.abrir_mesa(p_restaurante text, p_mesa int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_num int;
  v_id uuid;
  v_cod text;
begin
  if not public.pode_operar(p_restaurante) then
    raise exception 'Sem acesso a este restaurante';
  end if;
  select num_mesas into v_num from public.operacao_restaurantes where restaurante = p_restaurante;
  if v_num is null or p_mesa is null or p_mesa < 1 or p_mesa > v_num then
    raise exception 'Mesa inexistente: %', p_mesa;
  end if;

  select id, codigo into v_id, v_cod from public.comandas
   where restaurante = p_restaurante and mesa = p_mesa and fechada_em is null;
  if v_id is null then
    begin
      insert into public.comandas (restaurante, mesa, codigo, aberta_por)
      values (p_restaurante, p_mesa, lpad((floor(random() * 10000))::int::text, 4, '0'), auth.uid())
      returning id, codigo into v_id, v_cod;
    exception when unique_violation then
      select id, codigo into v_id, v_cod from public.comandas
       where restaurante = p_restaurante and mesa = p_mesa and fechada_em is null;
    end;
  end if;
  return jsonb_build_object('comanda_id', v_id, 'codigo', v_cod);
end;
$$;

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

-- Mesma ordem de ESTADOS_PEDIDO em assets/js/operacao.js.
create or replace function public.avancar_pedido(p_pedido uuid)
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

create or replace function public.atender_aviso(p_aviso uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_r text;
begin
  select restaurante into v_r from public.avisos where id = p_aviso;
  if v_r is null or not public.pode_operar(v_r) then
    raise exception 'Aviso não encontrado';
  end if;
  update public.avisos set atendido_em = now(), atendido_por = auth.uid()
   where id = p_aviso and atendido_em is null;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- Permissões de execução ----------
revoke execute on function public.pode_operar(text) from public, anon;
revoke execute on function public._comanda_do_cliente(text, int, text) from public, anon, authenticated;
revoke execute on function public.conferir_codigo(text, int, text) from public;
revoke execute on function public.fazer_pedido(text, int, text, jsonb) from public;
revoke execute on function public.chamar(text, int, text, text) from public;
revoke execute on function public.ver_meus_pedidos(uuid[]) from public;
revoke execute on function public.abrir_mesa(text, int) from public, anon;
revoke execute on function public.fechar_mesa(uuid, numeric) from public, anon;
revoke execute on function public.avancar_pedido(uuid) from public, anon;
revoke execute on function public.atender_aviso(uuid) from public, anon;

grant execute on function public.pode_operar(text) to authenticated;
grant execute on function public.conferir_codigo(text, int, text) to anon, authenticated;
grant execute on function public.fazer_pedido(text, int, text, jsonb) to anon, authenticated;
grant execute on function public.chamar(text, int, text, text) to anon, authenticated;
grant execute on function public.ver_meus_pedidos(uuid[]) to anon, authenticated;
grant execute on function public.abrir_mesa(text, int) to authenticated;
grant execute on function public.fechar_mesa(uuid, numeric) to authenticated;
grant execute on function public.avancar_pedido(uuid) to authenticated;
grant execute on function public.atender_aviso(uuid) to authenticated;

-- ---------- Tempo real ----------
do $$
declare t text;
begin
  foreach t in array array['comandas','pedidos','avisos'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

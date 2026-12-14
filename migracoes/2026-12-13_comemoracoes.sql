-- Tela Hoje e comemorações. NÃO APLICADA ainda: exige OK do Paulo (é produção).
-- Spec: docs/superpowers/specs/2026-12-13-tela-hoje-comemoracoes-design.md
-- Desfazer: 2026-12-13_comemoracoes_ROLLBACK.sql. Teste: testes/2026-12-13_comemoracoes_teste.sql
-- Só acrescenta; não apaga nem muda dados existentes. Os ids dos presentes são os de assets/js/hoje.js.

-- ---------- O que já existe ganha colunas ----------
alter table public.operacao_restaurantes
  add column if not exists plano text not null default 'profissional' check (plano in ('profissional','premium'));
-- A Pizzaria é demonstração: mostra o plano completo.
update public.operacao_restaurantes set plano = 'premium' where restaurante = 'Pizzaria Premium' and demonstracao;

alter table public.avaliacoes add column if not exists cuidado_em timestamptz;

alter table public.avisos add column if not exists festa text;
alter table public.avisos add column if not exists segredo boolean not null default false;
alter table public.avisos drop constraint if exists avisos_tipo_check;
alter table public.avisos add constraint avisos_tipo_check check (tipo in ('garcom','conta','festa'));
alter table public.avisos drop constraint if exists avisos_festa_check;
alter table public.avisos add constraint avisos_festa_check check (
  case when tipo = 'festa' then festa is not null and festa in ('aniversario','casamento','noivado') else festa is null end);

-- ---------- Tabelas novas ----------
create table if not exists public.presentes_casa (
  restaurante text primary key references public.operacao_restaurantes(restaurante) on delete cascade,
  aniversario text not null default 'sobremesa' check (aniversario = any (array['sobremesa','bebida','cartao','nenhum'])),
  casamento   text not null default 'brinde'    check (casamento = any (array['brinde','sobremesa','foto','nenhum'])),
  noivado     text not null default 'brinde'    check (noivado = any (array['brinde','flor','foto','nenhum']))
);

create table if not exists public.comemoracoes (
  id          uuid primary key default gen_random_uuid(),
  restaurante text not null references public.operacao_restaurantes(restaurante) on delete cascade,
  comanda_id  uuid references public.comandas(id) on delete set null,
  tipo        text not null check (tipo in ('aniversario','casamento','noivado')),
  nome        text not null check (length(btrim(nome)) between 1 and 60),
  dia         int not null,
  mes         int not null check (mes between 1 and 12),
  whatsapp    text not null check (whatsapp ~ '^[1-9][0-9]{9,10}$'),
  aceite_em   timestamptz not null default now(),   -- quando a pessoa aceitou receber mensagem
  parabens_em timestamptz,                          -- último parabéns marcado como enviado
  constraint comemoracoes_dia_check check (dia between 1 and case when mes = 2 then 29 when mes in (4,6,9,11) then 30 else 31 end),
  constraint comemoracoes_uma_por_pessoa unique (restaurante, tipo, whatsapp)
);
create index if not exists comemoracoes_comanda on public.comemoracoes (comanda_id);

-- ---------- Quem é dono (a equipe do caixa e da cozinha não é) ----------
create or replace function public.eh_dono(p_restaurante text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()))
      or exists (select 1 from public.perfis_restaurante p where p.user_id = (select auth.uid()) and p.restaurante = p_restaurante);
$$;

alter table public.presentes_casa enable row level security;
alter table public.comemoracoes   enable row level security;
-- Ninguém escreve direto: só pelas funções abaixo.
revoke all on public.presentes_casa, public.comemoracoes from anon, authenticated;
grant select on public.presentes_casa, public.comemoracoes to authenticated;

drop policy if exists "Presentes equipe e dono leem" on public.presentes_casa;
create policy "Presentes equipe e dono leem" on public.presentes_casa for select to authenticated
  using (public.pode_operar(restaurante));
drop policy if exists "Comemoracoes so o dono le" on public.comemoracoes;
create policy "Comemoracoes so o dono le" on public.comemoracoes for select to authenticated
  using (public.eh_dono(restaurante));

insert into public.presentes_casa (restaurante) select restaurante from public.operacao_restaurantes on conflict do nothing;

-- ---------- Cliente (sem login, com o código da mesa) ----------
create or replace function public.avisar_festa(p_restaurante text, p_mesa int, p_codigo text, p_festa text, p_segredo boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  v_comanda uuid;
begin
  if p_festa is null or p_festa not in ('aniversario','casamento','noivado') then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;
  r := public._comanda_do_cliente(p_restaurante, p_mesa, p_codigo);
  if not (r->>'ok')::boolean then return r; end if;
  v_comanda := (r->>'comanda_id')::uuid;
  -- Uma festa de cada tipo por visita: tocar de novo não repete o aviso.
  if not exists (select 1 from public.avisos where comanda_id = v_comanda and tipo = 'festa' and festa = p_festa) then
    insert into public.avisos (comanda_id, restaurante, mesa, tipo, festa, segredo)
    values (v_comanda, p_restaurante, p_mesa, 'festa', p_festa, coalesce(p_segredo, false));
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.guardar_comemoracao(
  p_restaurante text, p_mesa int, p_codigo text, p_tipo text, p_nome text, p_dia int, p_mes int, p_whatsapp text, p_aceite boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  v_comanda uuid;
  v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  v_zap text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
begin
  if length(v_zap) in (12, 13) and left(v_zap, 2) = '55' then v_zap := substr(v_zap, 3); end if;
  if p_aceite is distinct from true then
    return jsonb_build_object('ok', false, 'erro', 'sem_aceite');
  end if;
  if p_tipo is null or p_tipo not in ('aniversario','casamento','noivado')
     or length(v_nome) not between 1 and 60 or v_zap !~ '^[1-9][0-9]{9,10}$'
     or p_mes is null or p_mes not between 1 and 12 or p_dia is null
     or p_dia not between 1 and (case when p_mes = 2 then 29 when p_mes in (4,6,9,11) then 30 else 31 end) then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;

  r := public._comanda_do_cliente(p_restaurante, p_mesa, p_codigo);
  if not (r->>'ok')::boolean then return r; end if;
  v_comanda := (r->>'comanda_id')::uuid;
  if (select count(*) from public.comemoracoes where comanda_id = v_comanda) >= 10 then
    return jsonb_build_object('ok', false, 'erro', 'limite');
  end if;

  -- Mesmo WhatsApp e mesma festa: corrige nome e data em vez de duplicar.
  insert into public.comemoracoes (restaurante, comanda_id, tipo, nome, dia, mes, whatsapp)
  values (p_restaurante, v_comanda, p_tipo, v_nome, p_dia, p_mes, v_zap)
  on conflict on constraint comemoracoes_uma_por_pessoa
  do update set nome = excluded.nome, dia = excluded.dia, mes = excluded.mes,
                comanda_id = excluded.comanda_id, aceite_em = now();
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- Dono ----------
create or replace function public.marcar_parabens(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.comemoracoes set parabens_em = now() where id = p_id and public.eh_dono(restaurante);
  if not found then raise exception 'Comemoração não encontrada'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Para quem pede para sair da lista: apaga de verdade.
create or replace function public.apagar_comemoracao(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.comemoracoes where id = p_id and public.eh_dono(restaurante);
  if not found then raise exception 'Comemoração não encontrada'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.escolher_presente(p_restaurante text, p_tipo text, p_presente text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_dono(p_restaurante) then raise exception 'Sem acesso a este restaurante'; end if;
  insert into public.presentes_casa (restaurante) values (p_restaurante) on conflict do nothing;
  -- Os presentes permitidos são conferidos pelos checks da tabela.
  update public.presentes_casa
     set aniversario = case when p_tipo = 'aniversario' then p_presente else aniversario end,
         casamento   = case when p_tipo = 'casamento'   then p_presente else casamento end,
         noivado     = case when p_tipo = 'noivado'     then p_presente else noivado end
   where restaurante = p_restaurante;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.cuidar_avaliacao(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.avaliacoes set cuidado_em = coalesce(cuidado_em, now()) where id = p_id and public.eh_dono(restaurante);
  if not found then raise exception 'Avaliação não encontrada'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- Permissões de execução ----------
revoke execute on function public.eh_dono(text) from public, anon;
revoke execute on function public.avisar_festa(text, int, text, text, boolean) from public;
revoke execute on function public.guardar_comemoracao(text, int, text, text, text, int, int, text, boolean) from public;
revoke execute on function public.marcar_parabens(uuid) from public, anon;
revoke execute on function public.apagar_comemoracao(uuid) from public, anon;
revoke execute on function public.escolher_presente(text, text, text) from public, anon;
revoke execute on function public.cuidar_avaliacao(uuid) from public, anon;
grant execute on function public.eh_dono(text) to authenticated;
grant execute on function public.avisar_festa(text, int, text, text, boolean) to anon, authenticated;
grant execute on function public.guardar_comemoracao(text, int, text, text, text, int, int, text, boolean) to anon, authenticated;
grant execute on function public.marcar_parabens(uuid) to authenticated;
grant execute on function public.apagar_comemoracao(uuid) to authenticated;
grant execute on function public.escolher_presente(text, text, text) to authenticated;
grant execute on function public.cuidar_avaliacao(uuid) to authenticated;

-- Suporte por chamados. Aplicada em 17/12/2026 com o OK do Paulo. Spec: docs/superpowers/specs/2026-12-17-suporte-chamados-design.md
-- Desfazer: 2026-12-17_suporte_chamados_ROLLBACK.sql. Teste: testes/2026-12-17_suporte_chamados_teste.sql
-- Só acrescenta: duas tabelas novas e funções. Não muda dados existentes.

create sequence if not exists public.chamados_numero_seq;

create table if not exists public.chamados (
  id            uuid primary key default gen_random_uuid(),
  numero        bigint not null unique default nextval('public.chamados_numero_seq'),
  restaurante   text not null check (restaurante = any (array['Pizzaria Premium','The Burger Foundry','Bistrô Elegante','Peso & Sabor'])),
  assunto       text not null check (assunto in ('cardapio','pedidos','avaliacoes','cobranca','outro')),
  titulo        text not null check (length(titulo) between 3 and 80),
  situacao      text not null default 'aberto' check (situacao in ('aberto','andamento','resolvido')),
  aberto_por    uuid references auth.users(id) on delete set null,
  ultima_de     text not null default 'cliente' check (ultima_de in ('cliente','suporte')),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter sequence public.chamados_numero_seq owned by public.chamados.numero;
create index if not exists chamados_restaurante on public.chamados (restaurante, atualizado_em desc);

create table if not exists public.chamado_mensagens (
  id         uuid primary key default gen_random_uuid(),
  chamado_id uuid not null references public.chamados(id) on delete cascade,
  autor      text not null check (autor in ('cliente','suporte')),
  texto      text not null check (length(texto) between 1 and 2000),
  autor_id   uuid references auth.users(id) on delete set null,
  criado_em  timestamptz not null default now()
);
create index if not exists chamado_mensagens_chamado on public.chamado_mensagens (chamado_id, criado_em);

alter table public.chamados          enable row level security;
alter table public.chamado_mensagens enable row level security;
-- Ninguém escreve direto: só pelas funções abaixo.
revoke all on public.chamados, public.chamado_mensagens from anon, authenticated;
grant select on public.chamados, public.chamado_mensagens to authenticated;
revoke all on sequence public.chamados_numero_seq from anon, authenticated;

-- eh_dono (2026-12-13) = dono da casa ou administrador. A equipe do caixa e os colaboradores não entram.
drop policy if exists "Chamados dono e admin leem" on public.chamados;
create policy "Chamados dono e admin leem" on public.chamados for select to authenticated
  using (public.eh_dono(restaurante));
drop policy if exists "Mensagens dono e admin leem" on public.chamado_mensagens;
create policy "Mensagens dono e admin leem" on public.chamado_mensagens for select to authenticated
  using (exists (select 1 from public.chamados c where c.id = chamado_id and public.eh_dono(c.restaurante)));

create or replace function public._autor_suporte()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (select 1 from public.admins a where a.user_id = (select auth.uid())) then 'suporte' else 'cliente' end;
$$;

create or replace function public._nome_assunto(p_assunto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_assunto when 'cardapio' then 'Cardápio' when 'pedidos' then 'Pedidos e mesas'
    when 'avaliacoes' then 'Avaliações' when 'cobranca' then 'Cobrança e plano' else 'Outro' end;
$$;

create or replace function public.abrir_chamado(p_restaurante text, p_assunto text, p_titulo text, p_mensagem text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_titulo text := btrim(regexp_replace(coalesce(p_titulo, ''), '\s+', ' ', 'g'));
  v_texto text := btrim(coalesce(p_mensagem, ''));
  v_autor text := public._autor_suporte();
  v_id uuid; v_num bigint;
begin
  if (select auth.uid()) is null or not public.eh_dono(p_restaurante) then
    return jsonb_build_object('ok', false, 'erro', 'sem_acesso');
  end if;
  if p_assunto is null or p_assunto not in ('cardapio','pedidos','avaliacoes','cobranca','outro')
     or length(v_titulo) not between 3 and 80 or length(v_texto) not between 1 and 2000 then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;
  insert into public.chamados (restaurante, assunto, titulo, aberto_por, ultima_de)
  values (p_restaurante, p_assunto, v_titulo, (select auth.uid()), v_autor)
  returning id, numero into v_id, v_num;
  insert into public.chamado_mensagens (chamado_id, autor, texto, autor_id) values (v_id, v_autor, v_texto, (select auth.uid()));
  if v_autor = 'cliente' then
    insert into public.notificacoes (tipo, titulo, mensagem)
    values ('suporte_chamado', 'Chamado SUP-' || lpad(v_num::text, 6, '0') || ' · ' || p_restaurante,
            'Novo chamado sobre ' || public._nome_assunto(p_assunto) || '. Leia na aba Suporte.');
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'numero', v_num);
end;
$$;

create or replace function public.responder_chamado(p_id uuid, p_texto text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_texto text := btrim(coalesce(p_texto, ''));
  v_autor text := public._autor_suporte();
  c public.chamados;
  v_sit text;
begin
  select * into c from public.chamados where id = p_id;
  if not found or (select auth.uid()) is null or not public.eh_dono(c.restaurante) then
    return jsonb_build_object('ok', false, 'erro', 'nao_encontrado');
  end if;
  if length(v_texto) not between 1 and 2000 then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;
  insert into public.chamado_mensagens (chamado_id, autor, texto, autor_id) values (p_id, v_autor, v_texto, (select auth.uid()));
  update public.chamados
     set ultima_de = v_autor, atualizado_em = now(),
         situacao = case when v_autor = 'cliente' and situacao = 'resolvido' then 'aberto' else situacao end
   where id = p_id
   returning situacao into v_sit;
  if v_autor = 'cliente' then
    insert into public.notificacoes (tipo, titulo, mensagem)
    values ('suporte_resposta', 'Resposta no chamado SUP-' || lpad(c.numero::text, 6, '0') || ' · ' || c.restaurante,
            'O cliente respondeu. Leia na aba Suporte.');
  end if;
  return jsonb_build_object('ok', true, 'situacao', v_sit);
end;
$$;

create or replace function public.mudar_situacao_chamado(p_id uuid, p_situacao text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public._autor_suporte() <> 'suporte' then
    return jsonb_build_object('ok', false, 'erro', 'sem_acesso');
  end if;
  if p_situacao is null or p_situacao not in ('aberto','andamento','resolvido') then
    return jsonb_build_object('ok', false, 'erro', 'dados_invalidos');
  end if;
  update public.chamados set situacao = p_situacao, atualizado_em = now() where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'erro', 'nao_encontrado'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- Permissões de execução ----------
revoke execute on function public._autor_suporte() from public, anon, authenticated;
revoke execute on function public._nome_assunto(text) from public, anon, authenticated;
revoke execute on function public.abrir_chamado(text, text, text, text) from public, anon;
revoke execute on function public.responder_chamado(uuid, text) from public, anon;
revoke execute on function public.mudar_situacao_chamado(uuid, text) from public, anon;
grant execute on function public.abrir_chamado(text, text, text, text) to authenticated;
grant execute on function public.responder_chamado(uuid, text) to authenticated;
grant execute on function public.mudar_situacao_chamado(uuid, text) to authenticated;

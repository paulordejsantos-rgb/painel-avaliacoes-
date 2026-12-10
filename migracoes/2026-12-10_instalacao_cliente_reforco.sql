-- Reforço da autoinstalação (aplicado com OK do Paulo em 10/12/2026).
-- 1) Um lead por restaurante: o painel já confere, agora o banco também garante.
-- 2) O dono só marca passos depois que o manual foi enviado (liberado_em preenchido).

create unique index if not exists leads_restaurante_unico
  on public.leads (restaurante) where restaurante is not null;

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
     and liberado_em is not null
   returning passos into v_passos;

  if v_passos is null then
    raise exception 'Instalação ainda não liberada para este restaurante';
  end if;
  return v_passos;
end;
$$;
revoke execute on function public.marcar_passo_instalacao(text, boolean) from public, anon;
grant execute on function public.marcar_passo_instalacao(text, boolean) to authenticated;

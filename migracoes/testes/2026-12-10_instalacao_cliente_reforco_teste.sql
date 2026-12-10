-- Teste de 2026-12-10_instalacao_cliente_reforco.sql. Termina com raise 'TESTE_OK' → nada fica gravado.
do $$
declare v_dono uuid := gen_random_uuid(); v_passos jsonb;
begin
  insert into auth.users (id, instance_id, aud, role, email) values
    (v_dono, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-dono@exemplo.invalid');
  delete from public.perfis_restaurante where restaurante = 'The Burger Foundry';
  insert into public.perfis_restaurante (user_id, restaurante) values (v_dono, 'The Burger Foundry');

  -- 1) dois leads para o mesmo restaurante: o banco recusa
  update public.leads set restaurante = null where restaurante = 'The Burger Foundry';
  insert into public.leads (restaurante) values ('The Burger Foundry');
  begin
    insert into public.leads (restaurante) values ('The Burger Foundry');
    assert false, 'aceitou dois leads para o mesmo restaurante';
  exception when unique_violation then null;
  end;
  insert into public.leads (restaurante) values (null), (null);   -- leads sem restaurante continuam livres

  -- 2) linha sem liberado_em: dono não marca passo
  insert into public.instalacao_cliente (restaurante, liberado_em) values ('The Burger Foundry', null)
    on conflict (restaurante) do update set liberado_em = null, passos = '{}';
  perform set_config('request.jwt.claims', json_build_object('sub', v_dono, 'role', 'authenticated')::text, true);
  begin
    perform public.marcar_passo_instalacao('conferir_cardapio', true);
    assert false, 'marcou passo antes da liberação';
  exception when others then
    if sqlerrm like 'marcou passo%' then raise; end if;
    assert sqlerrm like 'Instalação ainda não liberada%', 'erro inesperado: ' || sqlerrm;
  end;

  -- 3) depois de liberado: marca e desmarca normalmente
  update public.instalacao_cliente set liberado_em = now() where restaurante = 'The Burger Foundry';
  v_passos := public.marcar_passo_instalacao('conferir_cardapio', true);
  assert v_passos ? 'conferir_cardapio', 'não marcou depois de liberado';
  v_passos := public.marcar_passo_instalacao('conferir_cardapio', false);
  assert not (v_passos ? 'conferir_cardapio'), 'não desmarcou';

  raise exception 'TESTE_OK';
end $$;

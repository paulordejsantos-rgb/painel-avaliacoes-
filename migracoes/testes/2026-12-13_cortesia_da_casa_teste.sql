-- Teste da migração 2026-12-13_cortesia_da_casa.sql.
-- Termina com raise 'TESTE_OK' → nada fica gravado. Qualquer outra mensagem = teste falhou.
do $$
declare
  v_dono uuid := gen_random_uuid(); v_caixa uuid := gen_random_uuid(); v_outro uuid := gen_random_uuid();
  P text := 'Pizzaria Premium'; B text := 'The Burger Foundry';
  v_com uuid; v_burger uuid; c public.comandas%rowtype; v_msg text; x record;
begin
  insert into auth.users (id, instance_id, aud, role, email) values
    (v_dono, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-dono@exemplo.invalid'),
    (v_caixa, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-caixa@exemplo.invalid'),
    (v_outro, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-outro@exemplo.invalid');
  insert into public.perfis_restaurante (user_id, restaurante) values (v_dono, P);
  insert into public.equipe_restaurante (user_id, restaurante) values (v_caixa, P), (v_outro, B);
  update public.comandas set fechada_em = now() where mesa = 12 and fechada_em is null;
  insert into public.comandas (restaurante, mesa, codigo) values (P, 12, '1234') returning id into v_com;
  insert into public.comandas (restaurante, mesa, codigo) values (B, 12, '1234') returning id into v_burger;
  insert into public.pedidos (comanda_id, restaurante, mesa, itens, total) values
    (v_com, P, 12, '[{"nome":"a","qtd":1,"preco":300}]', 300), (v_burger, B, 12, '[{"nome":"a","qtd":1,"preco":50}]', 50);
  update public.presentes_casa set limite_presente = 50, consumo_ligado = false, limite_consumo = 100 where restaurante = P;

  assert not has_function_privilege('anon', 'public.fechar_mesa(uuid,numeric,numeric,text,text,text)', 'execute'), 'anon fecha mesa';
  assert not has_function_privilege('anon', 'public.configurar_cortesia(text,numeric,boolean,numeric)', 'execute'), 'anon muda limite';

  -- Caixa: não muda limite e não passa das regras
  perform set_config('request.jwt.claims', json_build_object('sub', v_caixa, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.configurar_cortesia(P, 5000, true, 5000); assert false, 'caixa mudou o limite';
  exception when raise_exception then null; end;
  for x in select * from (values
    (0::numeric,   0::numeric,   null, null, null, '%abaixo do consumo%'),
    (260,          40,   'presente', null, null, '%comemora%'),
    (260,          40,   null, 'noivado', null, '%o que é a cortesia%'),
    (249.99,       50.01, 'presente', 'noivado', null, '%limite%'),
    (210,          90,   'consumo', 'noivado', null, '%não ligou%'),
    (200,          40,   'presente', 'noivado', null, '%abaixo do consumo%'),
    ('NaN',        0,    null, null, 'teste', '%valor pago%'),
    (300,          'NaN', 'presente', 'noivado', null, '%valor pago%'),
    (300,          -1,   null, null, null, '%valor pago%')
  ) t(pago, cort, tipo, festa, motivo, espera) loop
    v_msg := null;
    begin perform public.fechar_mesa(v_com, x.pago, x.cort, x.tipo, x.festa, x.motivo);
    exception when raise_exception then v_msg := sqlerrm; end;
    assert v_msg like x.espera, 'esperava ' || x.espera || ', veio ' || coalesce(v_msg, 'fechou');
  end loop;
  v_msg := null;
  begin perform public.fechar_mesa(v_com, 0); exception when raise_exception then v_msg := sqlerrm; end;
  assert v_msg like '%abaixo do consumo%', 'a versão antiga escapou da regra';
  begin perform public.fechar_mesa(v_com, 0, 0, null, null, 'inventado'); assert false, 'aceitou motivo inventado';
  exception when check_violation then null; end;
  reset role;

  -- Dono liga o consumo
  perform set_config('request.jwt.claims', json_build_object('sub', v_dono, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.configurar_cortesia(P, 60, true, 100);
  begin perform public.configurar_cortesia(P, -1, true, 100); assert false, 'aceitou limite negativo';
  exception when check_violation then null; end;
  reset role;

  -- Outra casa não fecha esta mesa; a antiga continua como era na casa sem cortesia
  perform set_config('request.jwt.claims', json_build_object('sub', v_outro, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_msg := null;
  begin perform public.fechar_mesa(v_com, 300, 0, null, null, null); exception when raise_exception then v_msg := sqlerrm; end;
  assert v_msg like '%não encontrada%', 'outra casa fechou a mesa';
  v_msg := null;
  begin perform public.fechar_mesa(v_burger, 10, 40, 'presente', 'noivado', null); exception when raise_exception then v_msg := sqlerrm; end;
  assert v_msg like '%não está ligada%', 'cortesia em casa desligada';
  perform public.fechar_mesa(v_burger, 0);
  reset role;

  -- Caixa fecha: casal 90 por conta da casa, convidados pagam 210
  perform set_config('request.jwt.claims', json_build_object('sub', v_caixa, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.fechar_mesa(v_com, 210, 90, 'consumo', 'casamento', 'teste');
  reset role;
  select * into c from public.comandas where id = v_com;
  assert c.fechada_em is not null and c.valor_pago = 210 and c.cortesia = 90 and c.cortesia_tipo = 'consumo'
     and c.cortesia_festa = 'casamento' and c.motivo_diferenca is null, 'registro errado: ' || c::text;

  raise exception 'TESTE_OK';
end $$;

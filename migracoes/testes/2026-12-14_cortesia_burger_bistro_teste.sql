-- Teste das comemorações e da cortesia no Burger e no Bistrô.
-- Termina com raise 'TESTE_OK' → nada fica gravado. Qualquer outra mensagem = teste falhou.
do $$
declare
  v_caixa uuid := gen_random_uuid(); v_casa text; v_com uuid; r jsonb; v_msg text; c public.comandas%rowtype;
begin
  insert into auth.users (id, instance_id, aud, role, email) values
    (v_caixa, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-caixa@exemplo.invalid');
  foreach v_casa in array array['The Burger Foundry', 'Bistrô Elegante'] loop
    assert (select cortesia from public.operacao_restaurantes where restaurante = v_casa), 'cortesia desligada: ' || v_casa;
    assert (select not consumo_ligado and limite_presente = 50 from public.presentes_casa where restaurante = v_casa), 'limites: ' || v_casa;
    delete from public.equipe_restaurante where user_id = v_caixa;
    insert into public.equipe_restaurante (user_id, restaurante) values (v_caixa, v_casa);
    update public.comandas set fechada_em = now() where restaurante = v_casa and mesa = 12 and fechada_em is null;
    insert into public.comandas (restaurante, mesa, codigo) values (v_casa, 12, '1234') returning id into v_com;
    insert into public.pedidos (comanda_id, restaurante, mesa, itens, total) values (v_com, v_casa, 12, '[{"nome":"a","qtd":1,"preco":80}]', 80);

    set local role anon;
    r := public.avisar_festa(v_casa, 12, '1234', 'aniversario', false);
    assert (r->>'ok')::boolean, 'aviso: ' || r::text;
    r := public.guardar_comemoracao(v_casa, 12, '1234', 'noivado', 'Ana e Leo', 29, 2, '21987654321', true);
    assert (r->>'ok')::boolean, 'data: ' || r::text;
    reset role;

    perform set_config('request.jwt.claims', json_build_object('sub', v_caixa, 'role', 'authenticated')::text, true);
    set local role authenticated;
    v_msg := null;
    begin perform public.fechar_mesa(v_com, 0, 0, null, null, null); exception when raise_exception then v_msg := sqlerrm; end;
    assert v_msg like '%abaixo do consumo%', v_casa || ': fechou em 0 sem motivo';
    perform public.fechar_mesa(v_com, 60, 20, 'presente', 'aniversario', null);
    reset role;
    select * into c from public.comandas where id = v_com;
    assert c.valor_pago = 60 and c.cortesia = 20, 'registro: ' || c::text;
  end loop;
  raise exception 'TESTE_OK';
end $$;

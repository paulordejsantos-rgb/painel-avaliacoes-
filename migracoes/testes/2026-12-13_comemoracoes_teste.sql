-- Teste da migração 2026-12-13_comemoracoes.sql.
-- Termina com raise 'TESTE_OK' → nada fica gravado. Qualquer outra mensagem = teste falhou.
do $$
declare
  v_dono uuid := gen_random_uuid(); v_outro uuid := gen_random_uuid(); v_caixa uuid := gen_random_uuid();
  v_com uuid; v_cod text; v_errado text; v_id uuid; v_ava uuid; r jsonb; n int;
  P text := 'Pizzaria Premium';
begin
  insert into auth.users (id, instance_id, aud, role, email) values
    (v_dono, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-dono@exemplo.invalid'),
    (v_outro, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-outro@exemplo.invalid'),
    (v_caixa, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-caixa@exemplo.invalid');
  insert into public.perfis_restaurante (user_id, restaurante) values (v_dono, P), (v_outro, 'The Burger Foundry');
  insert into public.equipe_restaurante (user_id, restaurante) values (v_caixa, P);
  update public.comandas set fechada_em = now() where restaurante = P and mesa = 12 and fechada_em is null;
  insert into public.comandas (restaurante, mesa, codigo) values (P, 12, '1234') returning id, codigo into v_com, v_cod;
  v_errado := '9999';

  -- Cliente: aviso de festa
  assert public.avisar_festa(P, 12, v_errado, 'noivado', true)->>'erro' = 'codigo_errado', 'aceitou código errado';
  assert public.avisar_festa(P, 12, v_cod, 'formatura', true)->>'erro' = 'dados_invalidos', 'aceitou festa inventada';
  assert (public.avisar_festa(P, 12, v_cod, 'noivado', true)->>'ok')::boolean, 'aviso recusado';
  perform public.avisar_festa(P, 12, v_cod, 'noivado', true);
  select count(*) into n from public.avisos where comanda_id = v_com and tipo = 'festa' and festa = 'noivado' and segredo;
  assert n = 1, 'aviso repetido ou sem segredo: ' || n;
  assert (public.chamar(P, 12, v_cod, 'garcom')->>'ok')::boolean, 'chamar garçom quebrou';

  -- Cliente: cadastro da data
  assert public.guardar_comemoracao(P, 12, v_cod, 'aniversario', 'Lúcia', 13, 12, '(21) 98765-4321', false)->>'erro' = 'sem_aceite', 'gravou sem aceite';
  assert public.guardar_comemoracao(P, 12, v_cod, 'aniversario', 'Lúcia', 13, 12, '(21) 98765-4321', null)->>'erro' = 'sem_aceite', 'gravou com aceite nulo';
  assert public.guardar_comemoracao(P, 12, v_errado, 'aniversario', 'Lúcia', 13, 12, '21987654321', true)->>'erro' = 'codigo_errado', 'gravou com código errado';
  assert public.guardar_comemoracao(P, 12, v_cod, 'aniversario', 'Lúcia', 31, 4, '21987654321', true)->>'erro' = 'dados_invalidos', 'aceitou 31 de abril';
  assert public.guardar_comemoracao(P, 12, v_cod, 'aniversario', '   ', 13, 12, '21987654321', true)->>'erro' = 'dados_invalidos', 'aceitou nome vazio';
  assert public.guardar_comemoracao(P, 12, v_cod, 'aniversario', 'Lúcia', 13, 12, '987654321', true)->>'erro' = 'dados_invalidos', 'aceitou sem DDD';
  assert (public.guardar_comemoracao(P, 12, v_cod, 'aniversario', '  Lúcia   Souza ', 12, 12, '+55 (21) 98765-4321', true)->>'ok')::boolean, 'cadastro recusado';
  assert (public.guardar_comemoracao(P, 12, v_cod, 'aniversario', 'Lúcia', 29, 2, '21987654321', true)->>'ok')::boolean, 'correção recusada';
  select count(*) into n from public.comemoracoes where restaurante = P and whatsapp = '21987654321';
  assert n = 1, 'duplicou: ' || n;
  select id into v_id from public.comemoracoes where restaurante = P and whatsapp = '21987654321' and nome = 'Lúcia' and dia = 29 and mes = 2;
  assert v_id is not null, 'não corrigiu os dados';
  for i in 1..9 loop
    assert (public.guardar_comemoracao(P, 12, v_cod, 'aniversario', 'T', 1, 1, '2190000000' || i, true)->>'ok')::boolean, 'recusou o ' || i;
  end loop;
  assert public.guardar_comemoracao(P, 12, v_cod, 'aniversario', 'T', 1, 1, '21911111111', true)->>'erro' = 'limite', 'sem limite por mesa';

  insert into public.avaliacoes (restaurante, tipo, nota_estabelecimento) values (P, 'estabelecimento', 1) returning id into v_ava;

  -- Visitante sem login não lê nem escreve nas tabelas
  assert not has_table_privilege('anon', 'public.comemoracoes', 'select'), 'anon lê comemorações';
  assert not has_table_privilege('anon', 'public.comemoracoes', 'insert'), 'anon grava comemorações';
  assert not has_table_privilege('authenticated', 'public.comemoracoes', 'update'), 'logado altera direto';
  assert not has_function_privilege('anon', 'public.apagar_comemoracao(uuid)', 'execute'), 'anon apaga';
  assert has_function_privilege('anon', 'public.avisar_festa(text,int,text,text,boolean)', 'execute'), 'anon não avisa festa';

  -- Caixa: vê o presente, mas não vê contatos nem mexe
  perform set_config('request.jwt.claims', json_build_object('sub', v_caixa, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.comemoracoes; assert n = 0, 'caixa vê contatos';
  select count(*) into n from public.presentes_casa; assert n = 1, 'caixa não vê os presentes da casa: ' || n;
  begin perform public.escolher_presente(P, 'noivado', 'flor'); assert false, 'caixa mudou presente';
  exception when raise_exception then null; end;
  reset role;

  -- Dono de outra casa: não vê, não marca, não apaga
  perform set_config('request.jwt.claims', json_build_object('sub', v_outro, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.comemoracoes; assert n = 0, 'outro dono vê contatos';
  begin perform public.apagar_comemoracao(v_id); assert false, 'outro dono apagou';
  exception when raise_exception then null; end;
  begin perform public.cuidar_avaliacao(v_ava); assert false, 'outro dono mexeu na avaliação';
  exception when raise_exception then null; end;
  reset role;

  -- Dono da casa
  perform set_config('request.jwt.claims', json_build_object('sub', v_dono, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.comemoracoes; assert n = 10, 'dono deveria ver 10: ' || n;
  perform public.marcar_parabens(v_id);
  select count(*) into n from public.comemoracoes where id = v_id and parabens_em is not null; assert n = 1, 'não marcou';
  perform public.escolher_presente(P, 'noivado', 'flor');
  select count(*) into n from public.presentes_casa where restaurante = P and noivado = 'flor'; assert n = 1, 'não escolheu';
  begin perform public.escolher_presente(P, 'noivado', 'carro'); assert false, 'aceitou presente inventado';
  exception when check_violation then null; end;
  perform public.cuidar_avaliacao(v_ava);
  select count(*) into n from public.avaliacoes where id = v_ava and cuidado_em is not null; assert n = 1, 'não cuidou';
  perform public.apagar_comemoracao(v_id);
  select count(*) into n from public.comemoracoes where id = v_id; assert n = 0, 'não apagou';
  reset role;

  raise exception 'TESTE_OK';
end $$;

-- Teste da migração 2026-12-10_operacao_tempo_real.sql.
-- Roda tudo num bloco e termina com raise 'TESTE_OK' → nada fica gravado.
-- Qualquer outra mensagem de erro = teste falhou.
do $$
declare
  v_admin uuid; v_eqA uuid := gen_random_uuid(); v_eqB uuid := gen_random_uuid();
  r jsonb; v_cod text; v_cod2 text; v_com uuid; v_ped uuid; v_tok uuid; i int; n int; v_ok boolean;
  v_item jsonb := '[{"nome":"Margherita","qtd":1,"preco":59.9}]';
begin
  select user_id into v_admin from public.admins limit 1;
  assert v_admin is not null, 'sem admin para o teste';
  insert into auth.users (id, instance_id, aud, role, email) values
    (v_eqA, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-eqa@exemplo.invalid'),
    (v_eqB, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-eqb@exemplo.invalid');
  insert into public.operacao_restaurantes (restaurante, num_mesas) values ('The Burger Foundry', 5) on conflict do nothing;
  insert into public.equipe_restaurante (user_id, restaurante) values (v_eqA, 'Pizzaria Premium'), (v_eqB, 'The Burger Foundry');

  -- Cliente: mesa fechada / inexistente
  r := public.fazer_pedido('Pizzaria Premium', 3, '0000', v_item);
  assert r->>'erro' = 'mesa_fechada', 'mesa fechada: ' || r::text;
  r := public.fazer_pedido('Pizzaria Premium', 99, '0000', v_item);
  assert r->>'erro' = 'mesa_inexistente', 'mesa 99: ' || r::text;
  r := public.chamar('Restaurante Inventado', 1, '0000', 'garcom');
  assert r->>'erro' = 'mesa_inexistente', 'restaurante inventado: ' || r::text;

  -- Equipe: sem vínculo não abre; admin abre; segunda abertura devolve a mesma
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  begin
    perform public.abrir_mesa('Pizzaria Premium', 3);
    assert false, 'usuário sem vínculo abriu mesa';
  exception when others then
    if sqlerrm like 'usuário sem vínculo abriu mesa' then raise; end if;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  r := public.abrir_mesa('Pizzaria Premium', 3);
  v_com := (r->>'comanda_id')::uuid; v_cod := r->>'codigo';
  assert v_cod ~ '^\d{4}$', 'código: ' || r::text;
  r := public.abrir_mesa('Pizzaria Premium', 3);
  assert (r->>'comanda_id')::uuid = v_com and r->>'codigo' = v_cod, 'reabrir mudou a comanda';
  select count(*) into n from public.comandas where restaurante = 'Pizzaria Premium' and mesa = 3 and fechada_em is null;
  assert n = 1, 'duas comandas abertas';

  -- Cliente: pedido certo, total recalculado, itens normalizados
  r := public.fazer_pedido('Pizzaria Premium', 3, v_cod, '[{"nome":"a","qtd":3,"preco":0.1,"total":0.01,"lixo":1}]');
  assert (r->>'ok')::boolean and r->>'token' is not null, 'pedido certo: ' || r::text;
  v_tok := (r->>'token')::uuid;
  select id into v_ped from public.pedidos where token = v_tok;
  assert (select total from public.pedidos where token = v_tok) = 0.30, 'total não recalculado';
  assert not ((select itens from public.pedidos where token = v_tok)->0 ? 'lixo'), 'item não normalizado';

  -- Itens adulterados
  foreach r in array array['[{"nome":"a","qtd":1,"preco":-1}]','[{"nome":"a","qtd":0,"preco":1}]','[]',
                           '[{"nome":"a","qtd":1.5,"preco":1}]','[{"nome":"","qtd":1,"preco":1}]',
                           '[{"nome":"a","qtd":1,"preco":"10"}]','{"nome":"a"}','[null]','[{"nome":"a","qtd":1,"preco":1},null]']::jsonb[] loop
    assert public.fazer_pedido('Pizzaria Premium', 3, v_cod, r)->>'erro' = 'itens_invalidos', 'aceitou ' || r::text;
  end loop;
  assert public.fazer_pedido('Pizzaria Premium', 3, v_cod,
         (select jsonb_agg(v_item->0) from generate_series(1, 51)))->>'erro' = 'itens_invalidos', 'aceitou 51 itens';

  -- Ver meus pedidos
  r := public.ver_meus_pedidos(array[v_tok]);
  assert jsonb_array_length(r->'pedidos') = 1 and r->'pedidos'->0->>'estado' = 'recebido', 'ver_meus_pedidos: ' || r::text;
  r := public.ver_meus_pedidos(array[gen_random_uuid()]);
  assert jsonb_array_length(r->'pedidos') = 0, 'token inventado viu pedido';

  -- Chamar garçom duas vezes = um aviso pendente
  assert (public.chamar('Pizzaria Premium', 3, v_cod, 'garcom')->>'ok')::boolean, 'chamar falhou';
  assert (public.chamar('Pizzaria Premium', 3, v_cod, 'garcom')->>'ok')::boolean, 'chamar 2 falhou';
  select count(*) into n from public.avisos where comanda_id = v_com and tipo = 'garcom' and atendido_em is null;
  assert n = 1, 'avisos duplicados: ' || n;
  assert public.chamar('Pizzaria Premium', 3, v_cod, 'outro')->>'ok' = 'false', 'tipo inválido aceito';

  -- Limite: 10 pedidos em 10 min passam, o 11º não (já existe 1)
  for i in 1..9 loop
    assert (public.fazer_pedido('Pizzaria Premium', 3, v_cod, v_item)->>'ok')::boolean, 'pedido ' || i;
  end loop;
  assert public.fazer_pedido('Pizzaria Premium', 3, v_cod, v_item)->>'erro' = 'limite', '11º pedido passou';

  -- Avançar pedido
  assert public.avancar_pedido(v_ped, 'recebido')->>'estado' = 'preparando';
  -- toque duplo / tela velha: quem viu 'recebido' não avança de novo
  r := public.avancar_pedido(v_ped, 'recebido');
  assert r->>'estado' = 'preparando' and (r->>'mudou')::boolean, 'avançou com etapa velha: ' || r::text;
  assert (select estado from public.pedidos where id = v_ped) = 'preparando', 'etapa velha mudou o pedido';
  assert public.avancar_pedido(v_ped, 'preparando')->>'estado' = 'pronto';
  assert public.avancar_pedido(v_ped, 'pronto')->>'estado' = 'entregue';
  assert (select preparando_em is not null and pronto_em is not null and entregue_em is not null from public.pedidos where id = v_ped), 'horários';
  begin
    perform public.avancar_pedido(v_ped, 'entregue');
    assert false, 'avançou depois de entregue';
  exception when others then
    if sqlerrm like 'avançou depois de entregue' then raise; end if;
  end;

  -- Atender aviso
  perform public.atender_aviso((select id from public.avisos where comanda_id = v_com limit 1));
  assert (select atendido_em is not null and atendido_por = v_admin from public.avisos where comanda_id = v_com limit 1), 'atender';

  -- RLS: equipe A vê a Pizzaria, equipe B não vê nem opera
  perform set_config('request.jwt.claims', json_build_object('sub', v_eqB, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.comandas; assert n = 0, 'equipe B viu comandas da Pizzaria';
  select count(*) into n from public.pedidos;  assert n = 0, 'equipe B viu pedidos da Pizzaria';
  update public.comandas set codigo = '1111'; get diagnostics n = row_count; assert n = 0, 'equipe B alterou comanda';
  execute 'reset role';
  begin
    perform public.abrir_mesa('Pizzaria Premium', 4);
    assert false, 'equipe B abriu mesa da Pizzaria';
  exception when others then
    if sqlerrm like 'equipe B abriu%' then raise; end if;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_eqA, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.comandas; assert n = 1, 'equipe A não vê a própria comanda: ' || n;
  update public.comandas set codigo = '1111'; get diagnostics n = row_count; assert n = 0, 'equipe A alterou direto (deveria ser só por função)';
  execute 'reset role';
  select public.pode_operar('Pizzaria Premium') into v_ok; assert v_ok, 'pode_operar equipe A';

  -- Fechar e reabrir: código antigo não serve
  perform public.fechar_mesa(v_com, 120.50);
  assert (select valor_pago from public.comandas where id = v_com) = 120.50, 'valor pago';
  r := public.abrir_mesa('Pizzaria Premium', 3);
  v_cod2 := r->>'codigo';
  if v_cod2 <> v_cod then
    assert public.conferir_codigo('Pizzaria Premium', 3, v_cod)->>'erro' = 'codigo_errado', 'código velho aceito';
  end if;
  assert (public.conferir_codigo('Pizzaria Premium', 3, v_cod2)->>'ok')::boolean, 'código novo recusado';

  -- 5 erros seguidos bloqueiam, e o bloqueio fica gravado (sem rollback)
  for i in 1..4 loop
    r := public.conferir_codigo('Pizzaria Premium', 3, 'xxxx');
    assert r->>'erro' = 'codigo_errado', 'erro ' || i || ': ' || r::text;
  end loop;
  assert (select tentativas_erradas from public.comandas where restaurante = 'Pizzaria Premium' and mesa = 3 and fechada_em is null) = 4, 'tentativas não gravadas';
  assert public.conferir_codigo('Pizzaria Premium', 3, 'xxxx')->>'erro' = 'bloqueada', '5º erro não bloqueou';
  assert (select bloqueada_ate > now() from public.comandas where restaurante = 'Pizzaria Premium' and mesa = 3 and fechada_em is null), 'bloqueio não gravado';
  assert public.conferir_codigo('Pizzaria Premium', 3, v_cod2)->>'erro' = 'bloqueada', 'código certo passou durante o bloqueio';

  -- Caixa destrava com um código novo; o velho deixa de valer
  select id into v_com from public.comandas where restaurante = 'Pizzaria Premium' and mesa = 3 and fechada_em is null;
  r := public.novo_codigo(v_com);
  assert r->>'codigo' ~ '^\d{4}$' and r->>'codigo' <> v_cod2, 'novo código: ' || r::text;
  assert (public.conferir_codigo('Pizzaria Premium', 3, r->>'codigo')->>'ok')::boolean, 'novo código não destravou';
  assert public.conferir_codigo('Pizzaria Premium', 3, v_cod2)->>'erro' = 'codigo_errado', 'código velho ainda vale';
  -- equipe de outro restaurante não gera código aqui
  perform set_config('request.jwt.claims', json_build_object('sub', v_eqB, 'role', 'authenticated')::text, true);
  begin
    perform public.novo_codigo(v_com);
    assert false, 'outro restaurante gerou código';
  exception when others then
    if sqlerrm like 'outro restaurante gerou código' then raise; end if;
  end;

  raise exception 'TESTE_OK';
end $$;

-- Teste da migração 2026-12-17_suporte_chamados.sql.
-- Termina com raise 'TESTE_OK' → nada fica gravado. Qualquer outra mensagem = teste falhou.
-- O teste gasta um número da sequência. Com a tabela vazia, depois rode: select setval('public.chamados_numero_seq', 1, false);
do $$
declare
  v_dono uuid := gen_random_uuid(); v_outro uuid := gen_random_uuid(); v_caixa uuid := gen_random_uuid(); v_adm uuid := gen_random_uuid();
  r jsonb; v_id uuid; n int; s text;
  P text := 'Pizzaria Premium';
begin
  insert into auth.users (id, instance_id, aud, role, email) values
    (v_dono, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-dono@exemplo.invalid'),
    (v_outro, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-outro@exemplo.invalid'),
    (v_caixa, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-caixa@exemplo.invalid'),
    (v_adm, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-adm@exemplo.invalid');
  insert into public.perfis_restaurante (user_id, restaurante) values (v_dono, P), (v_outro, 'The Burger Foundry');
  insert into public.equipe_restaurante (user_id, restaurante) values (v_caixa, P);
  insert into public.admins (user_id) values (v_adm);

  -- Dono da Pizzaria
  perform set_config('request.jwt.claims', json_build_object('sub', v_dono, 'role', 'authenticated')::text, true);
  set local role authenticated;
  assert public.abrir_chamado('The Burger Foundry', 'cardapio', 'Preço errado', 'Oi')->>'erro' = 'sem_acesso', 'abriu em casa alheia';
  assert public.abrir_chamado(P, 'piada', 'Preço errado', 'Oi')->>'erro' = 'dados_invalidos', 'aceitou assunto inventado';
  assert public.abrir_chamado(P, 'cardapio', '  a ', 'Oi')->>'erro' = 'dados_invalidos', 'aceitou título curto';
  assert public.abrir_chamado(P, 'cardapio', 'Preço errado', '   ')->>'erro' = 'dados_invalidos', 'aceitou mensagem vazia';
  assert public.abrir_chamado(P, 'cardapio', 'Preço errado', repeat('x', 2001))->>'erro' = 'dados_invalidos', 'aceitou mensagem longa';
  r := public.abrir_chamado(P, 'cardapio', '  Preço   errado ', 'A pizza grande está com preço da pequena.');
  assert (r->>'ok')::boolean and (r->>'numero')::bigint > 0, 'não abriu: ' || r::text;
  v_id := (r->>'id')::uuid;
  select titulo into s from public.chamados where id = v_id;
  assert s = 'Preço errado', 'título não foi limpo: ' || s;
  assert public.mudar_situacao_chamado(v_id, 'resolvido')->>'erro' = 'sem_acesso', 'dono mudou a situação';
  begin
    insert into public.chamados (restaurante, assunto, titulo) values (P, 'outro', 'Direto na tabela');
    raise exception 'gravou direto na tabela';
  exception when insufficient_privilege then null;
  end;
  reset role;

  select count(*) into n from public.notificacoes where tipo = 'suporte_chamado' and titulo like '% · ' || P and mensagem not like '%pizza grande%';
  assert n >= 1, 'sino sem aviso ou com o texto do cliente';

  -- Outro dono e equipe do caixa não veem
  perform set_config('request.jwt.claims', json_build_object('sub', v_outro, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.chamados where id = v_id;
  assert n = 0, 'outro dono leu o chamado';
  select count(*) into n from public.chamado_mensagens where chamado_id = v_id;
  assert n = 0, 'outro dono leu a conversa';
  assert public.responder_chamado(v_id, 'intromissão')->>'erro' = 'nao_encontrado', 'outro dono respondeu';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_caixa, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.chamados where id = v_id;
  assert n = 0, 'caixa leu o chamado';
  assert public.abrir_chamado(P, 'outro', 'Sou do caixa', 'Oi')->>'erro' = 'sem_acesso', 'caixa abriu chamado';
  reset role;

  -- Administrador responde e resolve
  perform set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.chamados where id = v_id;
  assert n = 1, 'admin não leu';
  assert (public.responder_chamado(v_id, 'Corrigido, confira.')->>'ok')::boolean, 'admin não respondeu';
  assert public.mudar_situacao_chamado(v_id, 'fechado')->>'erro' = 'dados_invalidos', 'aceitou situação inventada';
  assert (public.mudar_situacao_chamado(v_id, 'resolvido')->>'ok')::boolean, 'admin não resolveu';
  reset role;
  select ultima_de into s from public.chamados where id = v_id;
  assert s = 'suporte', 'última resposta errada: ' || s;

  -- Cliente responde depois de resolvido: reabre
  perform set_config('request.jwt.claims', json_build_object('sub', v_dono, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := public.responder_chamado(v_id, 'Ainda está errado no celular.');
  assert r->>'situacao' = 'aberto', 'não reabriu: ' || r::text;
  select count(*) into n from public.chamado_mensagens where chamado_id = v_id;
  assert n = 3, 'conversa com ' || n || ' mensagens';
  reset role;
  select count(*) into n from public.notificacoes where tipo = 'suporte_resposta' and titulo like '%· ' || P;
  assert n >= 1, 'sino sem aviso de resposta';

  raise exception 'TESTE_OK';
end $$;

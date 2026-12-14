-- Liga a Cortesia da casa no Burger e no Bistrô. NÃO APLICADA ainda: exige OK do Paulo.
-- Depende de 2026-12-13_cortesia_da_casa.sql. Desfazer: 2026-12-14_cortesia_burger_bistro_ROLLBACK.sql.
-- Publicar o painel antes: o Caixa antigo não mostra a lista de motivos.
update public.operacao_restaurantes set cortesia = true
 where restaurante in ('The Burger Foundry', 'Bistrô Elegante');

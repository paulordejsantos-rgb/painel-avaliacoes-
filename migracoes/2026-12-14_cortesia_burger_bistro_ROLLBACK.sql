-- Desliga a Cortesia da casa no Burger e no Bistrô. Não apaga o que já foi registrado.
update public.operacao_restaurantes set cortesia = false
 where restaurante in ('The Burger Foundry', 'Bistrô Elegante');

# Tela Hoje e comemorações — desenho

Aprovado pelo Paulo em 13/12/2026 a partir do modelo `PROJETO 1\modelo-painel-cliente\hoje.html`. Começa pela Pizzaria Premium.

## Para quê
Aproximar o dono do cliente: mostrar quem precisa dele agora e lembrar das datas importantes. Humanidade antes de números.

## O que entra agora
- Aba **Hoje** no portal (a primeira a abrir): números do dia, "Precisa de você agora", elogio para a equipe, comemorações, presentes da casa, pedidos por hora e mais pedidos. Só dados reais; sem dado, a tela diz isso.
- Cardápio: botão **Comemorar** com aniversário, aniversário de casamento e noivado; aviso à equipe (com opção "É surpresa") e cadastro opcional da data.
- Caixa: mostra o aviso de comemoração e o presente escolhido.

## Regras
- O dia do restaurante vai das 5h às 5h (Brasília), para a noite não zerar à meia-noite.
- Profissional vê hoje e os próximos 7 dias; Premium vê também o mês inteiro (`operacao_restaurantes.plano`).
- Cadastro exige o código da mesa e o aceite. Não pede idade nem ano. WhatsApp: só dono e admin leem; caixa, cozinha e colaboradores não.
- Quem pedir para sair é apagado pelo botão "Apagar" na tela do dono.
- O sistema não envia mensagem sozinho: o dono revisa e envia pelo WhatsApp dele.
- Surpresa: o celular do cliente não deixa na tela o que foi avisado.
- Sem QR Code da mesa (demonstração), nada é gravado.

## Abordagens
1. Aba no portal atual (escolhida): mesmo login, dados já ligados.
2. Página separada: mais um endereço para o dono lembrar.
3. Sistema novo: custo e manutenção sem ganho.

## Fica para depois
Resumo do mês, comparação, pratos parados e reconquista (Premium); contagem de Libras/narração/letra; atalhos por casa; as outras três casas (Peso & Sabor antes precisa gravar vendas).

# Como a casa ganha

Anotações de estudo (12/12/2026), feitas durante o projeto. Valores e regras citados de memória: conferir nas
normas atuais antes de usar em algo sério.

## Aposta esportiva: as alavancas

| Alavanca | Como funciona | No projeto |
|---|---|---|
| Margem embutida na odd | Jogo equilibrado teria odd justa 2,00 dos dois lados; a casa paga 1,90. Somando as probabilidades das odds dá ~105%, e os 5% são o lucro esperado | ✅ 6% (`Setting`) |
| Equilibrar o livro | Quer dinheiro parecido em todos os resultados, para lucrar com qualquer placar. Muito dinheiro num lado → baixa a odd dele e sobe a do outro | Feito na fase 18 (D45): odd se move até ±10%, sem baixar a margem |
| Exposição por resultado | Acompanha "se der X, pago tanto". Passou do limite → mexe na odd, trava ou suspende | Feito na fase 18: /admin/risco mostra o resultado da casa por desfecho; limite de pagamento por seleção |
| Copiar o mercado | Segue as casas "afiadas" e feeds pagos; suspende quando sai notícia | — |
| Limitar quem ganha | Perfila o apostador; quem ganha com frequência tem o valor máximo cortado | Feito na fase 18: perfis Vigiado (×50%) e Limitado (×20%) por ROI em 30 dias |
| Atraso no ao vivo | A aposta ao vivo leva alguns segundos para ser aceita; lance nesse meio-tempo → recusada | Feito na fase 18: 5 s de espera |
| Empurrar a múltipla | A margem se multiplica por seleção: múltipla de 5 jogos ≈ 25% para a casa | (múltiplas existem) |
| Cash out abaixo do justo | O valor para encerrar antes do fim já vem com desconto | ✅ D27 |
| Repassar o risco | Exposição grande demais → aposta do outro lado em outra casa ou numa bolsa | — |

**A margem é visível:** odds 1,90 / 1,90 → 1/1,90 + 1/1,90 = 105,3% → margem de 5,3%. Com 1,80 / 1,80 → 11,1%.
A calculadora de "Como funcionam as odds" faz essa conta.

## A casa sempre ganha?

No conjunto e no longo prazo, sim; em cada aposta, não. Num jogo ou num jogador a casa perde o tempo todo, e é essa
vitória de curto prazo que faz voltar. Quem ganha no longo prazo é o profissional que acha odd mal calculada, e por
isso é limitado. Casa que quebra é por risco mal gerenciado, bônus sem controle ou fraude, não por azar.
Para o apostador comum, quanto mais joga, mais o resultado se aproxima de perder a margem.

## Cassino: a margem é bem menos transparente

Como a casa aumenta a margem dentro da lei:
- **Escolhe a versão que paga menos:** o fornecedor entrega o mesmo jogo com retornos diferentes (ex.: 96%, 94%,
  92%) e a casa ativa o mais lucrativo para ela.
- **Jogo próprio,** com a margem que ela quiser.
- **Bônus com rollover** (apostar o valor várias vezes antes de sacar).

Fora da lei, casa sem licença pode manipular o sorteio e não há como provar.

Por que o jogador não percebe: o retorno declarado só aparece depois de milhões de jogadas. Separar 96% de 94% num
caça-níquel volátil exigiria centenas de milhares de giros anotados (estimativa, não medida). Em 200 giros, a sorte
pesa muito mais que a margem.

O que dá para conferir:
- Licença e certificado de laboratório (GLI, eCOGRA, iTech Labs): resultado auditado.
- O retorno declarado nas regras do jogo.
- **Sorteio verificável** (alguns cassinos de cripto, e a Crava Bet — D31): o hash da semente sai antes da jogada,
  a semente depois, e o jogador confere cada resultado sem precisar confiar na casa.

## O que falta para um projeto assim ser "de verdade" (tirando a parte legal)

Depósito e saque (gateway Pix, webhook, conciliação, antifraude) · ao vivo com feed real · controle de risco ·
verificação de identidade · segurança mais pesada (2FA, teste de invasão) · escala · ferramentas de atendimento.
Para o portfólio foram escolhidas as fases 18 (risco ativo), 19 (depósito e saque simulados) e 20 (2FA).

**Fase 19 feita (D46):** o caminho do dinheiro de uma casa real, só que com crédito fictício. A casa gera a cobrança
Pix; quem confirma o pagamento é o banco (o PSP), por um aviso assinado que pode chegar repetido ou fora de ordem — por
isso o crédito só pode acontecer uma vez por cobrança. O saque sai do saldo na hora do pedido e passa por uma pessoa
antes de ir embora, e a conciliação cruza o que os pedidos dizem com o que o extrato diz: é ali que aparece dinheiro
que entrou sem cobrança ou saiu sem registro.

# Cada pergunta, um gráfico (21/12/2026)

Pedido: continua confuso. Quem não paga, quanto ganho, quanto vale cada imóvel, que rendas estão
baratas, onde estou concentrado; antecipar problemas; gráficos dinâmicos. Liberdade total no
desenho; commit e deploy só com OK.

## Primeiro as contas
- **Última subida de renda** lida dos recibos (`rent.ts`): `rent_updates` está vazia e a app contava
  12 meses desde o início do contrato, dando quase todas as rendas como por atualizar.
- **Coeficientes oficiais** no código (2024 a 2027), com o ano em que a subida produz efeito. A BD
  tinha em 2026 o valor de 2025. A BD continua a servir para anos que o código não conheça.
- **Mercado**: "T?" é habitação para comparar com o INE (é por m²). `classifyUso` (fiscal) não muda.
- **Valor**: habitação = área × mediana de venda do INE; resto = valor das Finanças (VPT), sem
  multiplicador inventado. Rústicos e vendidos ficam sem estimativa. Quota da família abaixo de
  50%: conta só essa parte.
- **Concentração** sobre a renda contratada, não sobre recibos (as fontes têm horizontes diferentes).

## Ecrãs
- **Início**: quem deve (nome, fração, meses, valor) no primeiro ecrã; quanto entra por mês
  (barras, toca-se no mês); quanto vale; o que aí vem.
- **Imóveis**: mapa de áreas (tamanho = valor ou renda, azul = barata), toca-se para ver a ficha;
  cartões com valor, renda e rendimento; ordem por pílulas; terrenos à parte.
- **Finanças**: Resultado, Rendas baratas, Concentração, Impostos, Calendário, Poupança.
  Rendas baratas separa "podes subir já" (coeficiente) de "diferença para o mercado" (nunca somados).
  Concentração por prédio, inquilino, concelho e titular, com "e se perdesses esta renda".
- **Rendas**: totais por secção.

## Regras visuais
Tinta = dinheiro que entra; laranja = dívida, só dívida; azul = estimativa ou o que podia entrar;
tracejado = sem informação. Transições em `transform`/`opacity`, uma vez, com reduced-motion.
Todo o gráfico tem texto equivalente e funciona ao toque e por teclado.

## Fora
Escrita na BD, emissão de recibos, dependências novas, recuperar coeficientes de anos anteriores.

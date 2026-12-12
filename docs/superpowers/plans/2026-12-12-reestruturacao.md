# Reestruturação · caderno de progresso

Desenho: `docs/superpowers/specs/2026-12-12-reestruturacao-design.md`. Ramo: `reestruturacao`.
Para retomar: ler este ficheiro, ver `git status` e `git log` no ramo, e continuar pela primeira
caixa por marcar. O utilizador deu permissão total para a noite de 12 para 13/12, até às 9h:
commits, merge no `main`, deploy em produção e schema aditivo aplicado diretamente na base.
Exceção: **nada de emissão de recibos**.

Método: o Opus coordena e revê; agentes Sonnet fazem o trabalho braçal em ficheiros
distintos, cada um com a sua `CHECK_DIR`.

## Peça 1 · Velocidade
- [x] Servidor em Dublin (`vercel.json`, commit b8599f8 no `main`, em produção).
- [x] Medição depois: Início ~1,0 s (era 9,9 s na abertura), Rendas 0,7 s (era 4,4 s),
  Imóveis 0,5 s (era 2,5 s).
- [ ] Reavaliar o Início novo; cache por recolha só se continuar acima de 1 s.

## Peça 2 · Ecrãs e navegação (agente Sonnet)
- [ ] Regra do dia 8, Início "Quem deve", Rendas, Imóveis, fichas e remoção do diário, dos
  casos e das despesas manuais.
- [ ] Revisão do Opus, gates e browser com dados de produção.

## Peça 4 · Cartas (agente Sonnet, em paralelo)
- [x] Seis minutas reescritas, .docx formal, sugestão de carta pelos meses em atraso.
- [x] Revisão do Opus (texto e base legal): art. 1083.º n.º 3 "igual ou superior a três meses", V. Ex.ª, referência sem morada repetida. Falta morada dos senhorios (fica ____).

## Peça 3 · Dados do Portal
- [x] Schema aditivo aplicado em produção (pf_contract_details, pf_properties, 5 colunas em contracts, categoria selo e origem portal em expenses). tax_notices adiado.
- [ ] Recolha alargada em `dados/recolher_recibos.py`, testada com `--seco` no HP.
- [ ] Import e uso na app: ficha, Impostos, Calendário, Imposto do Selo.

## Fecho
- [ ] Limpeza final de código morto.
- [ ] Gates, commit, merge no `main`, deploy, verificação em produção.
- [ ] Relatório ao utilizador.

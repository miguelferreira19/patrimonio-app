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
- [x] Reavaliar o Início novo; cache por recolha só se continuar acima de 1 s. Medido em produção: Início 0,8 s, Rendas 0,45 s, Imóveis 0,54 s, Finanças 0,62 s. Sem cache.

## Peça 2 · Ecrãs e navegação (agente Sonnet)
- [x] Regra do dia 8, Início "Quem deve", Rendas, Imóveis, fichas e remoção do diário, dos
  casos e das despesas manuais.
- [x] Revisão do Opus, gates e browser com dados de produção.

## Peça 4 · Cartas (agente Sonnet, em paralelo)
- [x] Seis minutas reescritas, .docx formal, sugestão de carta pelos meses em atraso.
- [x] Revisão do Opus (texto e base legal): art. 1083.º n.º 3 "igual ou superior a três meses", V. Ex.ª, referência sem morada repetida. Falta morada dos senhorios (fica ____).

## Peça 3 · Dados do Portal
- [x] Schema aditivo aplicado em produção (pf_contract_details, pf_properties, 5 colunas em contracts, categoria selo e origem portal em expenses). tax_notices adiado.
- [x] Recolha alargada em `dados/recolher_recibos.py`, testada com `--seco` no HP. Pai: 57 contratos, 30 imóveis, 29 VPT, 96 selos. Herança: 0 contratos, 12 imóveis, 5 VPT. Importação real feita a 13/12; segunda corrida idempotente.
- [~] Import e uso na app: ficha, Impostos, Calendário, Imposto do Selo. Feito: ficha (NIF, uso, retenção) e Imposto do Selo como despesa (origem portal, fora do fisco até confirmação). Por fazer: Impostos usar `purpose`.

## Fecho
- [x] Limpeza final de código morto: -985 linhas (diário, casos, sinal "atraso sem contacto" no Controlo, exports mortos).
- [x] Gates, commit, merge no `main`, deploy, verificação em produção (13/12, ~00:20).
- [ ] Relatório ao utilizador.

## Fase 2 · Melhorias contínuas até às 9h (pedido do utilizador: "sê mais ambicioso")
Cada melhoria: gates, browser com dados de produção, commit no `main`, deploy. Sem emissão de recibos.
- [x] Cartas: morada e IBAN dos senhorios (campos em Senhorios, aviso na carta), nomes completos dos locadores do Portal, morada postal com andar.
- [x] Início: "Últimos 7 dias" em cartões (quem pagou, quem passou a atraso).
- [x] Fichas com URL opaco (sem NIF no endereço); formato antigo continua a abrir.
- [x] Início: fração numa linha própria por cima do nome; Rendas com "pago até".
- [ ] Auditoria visual a 375 px (Início, Rendas, Imóveis, prédio, ficha, cartas) e correções.
- [ ] Ficha do inquilino: histórico de 12 meses legível sem abrir Detalhes.
- [ ] Impostos usam a finalidade do Portal (habitação/não habitação) quando existe.
- [ ] Relatório final ao utilizador.

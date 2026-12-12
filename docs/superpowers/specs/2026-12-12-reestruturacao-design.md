# Reestruturação de dezembro de 2026 · desenho

Decidido com o utilizador a 12/12/2026 (caminho A: reformar, não reescrever). Execução autónoma
na noite de 12 para 13/12, com permissão total, exceto a **emissão automática de recibos**, que o
utilizador quer supervisionar: fica fora desta reestruturação.

Base: `docs/reestruturacao-dados-portal.md` (o que o Portal tem) e as respostas às 20 perguntas
(memória `tudo-automatico`).

## Porquê

A app continua confusa:
- não se percebe quem não paga nem que meses faltam;
- é lenta, com 2,5 a 4,4 s por clique (medido);
- tem formulários que ninguém preenche (0 registos de diário, casos e pagamentos manuais);
- as cartas parecem escritas por AI.

Cinco pessoas usam a app, quase sempre no telemóvel e uma vez por semana. Querem duas respostas:
**quem deve e quanto**, e **este mês já pagaram todos?**. O utilizador pensa por casa; os outros
pensam por pessoa.

## Objetivos

1. Cada clique em menos de 1 s.
2. O ecrã de abertura responde às duas perguntas sem scroll, com as dívidas agrupadas por prédio.
3. Só se mostram meses em atraso. Deixa de haver grelha de todos os meses nos ecrãs do dia a dia.
4. Nada depende de introdução manual. Os dados novos vêm do Portal.
5. Cartas com qualidade de escritório de advogados, prontas para correio registado.
6. Código antigo removido de verdade: componentes, ações, loaders e checks sem uso.

## Não-objetivos e anti-objetivos

- Não emitir recibos, nem preparar código que os emita (supervisão do utilizador).
- Não apagar tabelas nem dados da base (schema só aditivo). Remove-se a interface, não os dados.
- Não mexer nos cálculos que já batem certo (atrasos, IRS, art. 72.º, quotas), salvo a regra
  do dia 8.
- Anti-objetivo: um número diferente para a mesma coisa em dois ecrãs. A dívida continua a
  vir de `emAtrasoDaCarteira`.

## Abordagens consideradas

- **A. Reformar a app existente (escolhida).** Mantém a stack e os cálculos testados; refaz
  as superfícies e poda o resto.
- B. App nova de raiz: semanas sem melhoria visível e risco de partir números.
- C. Só arrumar o que se vê: não cumpre o "tudo automático".

## Regras novas

- **Atraso a partir do dia 8.** Um mês M fica em atraso a partir do dia 8 do mês M+1, se não
  houver recibo. Entre os dias 1 e 7 de M+1, o mês M conta como "Por receber", tal como o mês
  corrente. Implementação: `lastDueMonthKey(hoje)` devolve M-1 a partir do dia 8 e M-2 antes
  dele. O vocabulário fica igual (Pago, Em atraso, Por receber, Sem informação, Sem contrato).
- **Só falta o que falta.** Fichas e listas mostram os meses em atraso como pílulas
  ("out 2026, nov 2026") e o último mês pago. A faixa de 24 meses só aparece dentro de
  "Detalhes" na ficha.

## Peça 1 · Velocidade

- O servidor passa para Dublin (`vercel.json` com `regions: ["dub1"]`), ao lado do Supabase
  (eu-west-1). Antes corria em iad1, e cada bloco de 1000 linhas atravessava o Atlântico.
- Medir de novo depois do deploy. Se algum clique continuar acima de 1 s, guardar a carteira em
  cache por recolha (tag invalidada no fim do import e nas ações de escrita).
- Medição de base (produção, 12/12, sessão autenticada): abertura do Início 9,9 s;
  navegação para Rendas 4,4 s e para Imóveis 2,5 s.

## Peça 2 · Ecrãs e navegação

Ficam os cinco destinos (Início, Rendas, Imóveis, Finanças, Mais), com estes papéis:

**Início = "Quem deve"**
```
Dezembro                              [Recolha: há 2 dias]
┌ Em atraso ───────────────────────────────┐
│ 1 950 €  · 3 inquilinos                   │
└──────────────────────────────────────────┘
Este mês  ▓▓▓▓▓▓▓░░░  14 de 21 pagaram

Prédio A ··························· 1 300 €
  1.º Esq · Inquilino X · [out] [nov]  1 300 €
Prédio B ····························· 650 €
  3.º Dto · Inquilino Y · [nov]          650 €
Em dia: 6 prédios →

Sem recibos: conta do avô, desde agosto · 21 frações →
A fazer (até 3 linhas)
```
- Os prédios com dívida aparecem ordenados por valor. Cada linha leva à ficha do inquilino.
- O mês corrente conta pagos sobre contratos ativos com fonte viva. Contratos de fonte parada
  ficam fora da barra e vão para a linha "Sem recibos", agrupada por fonte e não por pessoa.
- "A fazer" fica com 3 linhas no máximo (cartas sugeridas e prazos fiscais); o resto vai para
  `/tarefas`.

**Rendas = por pessoa**: pesquisa e três secções (Em atraso, Em dia, Sem informação), por ordem
alfabética. Cada linha leva nome, fração e estado (pílulas dos meses em atraso). Saem os filtros
em pílulas, "A vigiar" e o modo "registar".

**Imóveis = por casa**: lista de prédios, cada um com um selo ("em dia", "2 em atraso",
"1 vaga"). A página do prédio lista as frações com inquilino, estado e meses em atraso.

**Fichas**:
- No topo de cada ficha há sempre um link de volta ao pai: inquilino para o prédio da sua
  fração, prédio para Imóveis, fração vaga para o prédio.
- A ficha do inquilino abre com o estado: "Em dia · último mês pago: nov 2026" ou
  "Em atraso: out, nov · 1 300 €". Seguem-se os factos do contrato (renda, início, fração,
  finalidade e NIF quando existirem), as cartas e, em Detalhes, a faixa de meses.
- `/fracoes/[id]` com contrato ativo redireciona para a ficha do inquilino. Sem contrato,
  mostra a fração vaga.

**Remover (só interface, ações e loaders; nunca tabelas)**:
- o diário (`registarNoDiario`, formulários de contacto e promessa, a lista do diário na ficha);
- os casos de gestão (`/gestao/[id]`, casos, eventos, despesas de caso);
- o lançamento manual de despesas e o insight snooze/dismiss, se ficar sem uso;
- a escada de cartas baseada no diário;
- todo o componente, função, check e rota que fique sem referências.

O registo de pagamento sem recibo fica só para admin e só na ficha ("Registar pagamento sem
recibo"), porque acontece com os apartamentos do avô.

## Peça 3 · Dados automáticos do Portal

Na recolha do HP (`dados/recolher_recibos.py`), depois dos recibos e com a mesma sessão, lê-se:
1. contratos: lista (`arrendamento/api/obterContratos/locador`) e detalhe (`renderRoot` em
   `arrendamento/detalheContrato/<n>`), com 4 s entre pedidos; só se relê um detalhe quando a
   versão mudou;
2. património: `matrizesinter/api/patrimonio`;
3. cobranças: notas de IMI, AIMI, IS e IRS em `movfin`.

Schema aditivo (`supabase/reforma.sql` e repetido no fim do schema):
- `pf_contract_details` (pf_contract_no, versao, account, raw jsonb, lido_em);
- colunas em `contracts`: `tenant_nif` (já existe), `purpose`, `withholding_regime`,
  `pf_version`;
- `tax_notices` (account, imposto, ano, periodo, valor, regularizado, documento, lido_em);
- o VPT atualizado em `properties` a partir do património.

Na app:
- a ficha mostra o NIF, a finalidade e a retenção;
- Impostos usa a finalidade quando existe;
- o Calendário mostra as notas reais em vez de estimativas;
- o Imposto do Selo entra como despesa automática (`origem = 'portal'`).

Testes só com `--seco` no HP, que lê o Portal sem escrever. Nada no Portal é submetido.

## Peça 4 · Cartas

Seis minutas: lembrete, interpelação, resolução, acordo, atualização de renda e oposição à
renovação. Regras:
- registo formal de escritório: remetente, destinatário, local e data, "Assunto:", referência
  ao contrato (número do Portal e fração);
- factos com valores e meses exatos, artigo da lei aplicável, prazo concreto, consequência,
  "Com os melhores cumprimentos", assinatura;
- frases curtas; sem adjetivos, sem "esperamos que", sem ponto de exclamação, sem travessões e
  sem marcadores no corpo; uma ideia por parágrafo; "Exmo.(a) Senhor(a)";
- menção "Carta registada com aviso de receção" no topo;
- a carta sugerida depende dos meses em atraso (1 a 2: lembrete; 3 ou mais: interpelação),
  e não do diário;
- base legal a confirmar no texto: art. 1041.º CC (mora e indemnização de 20%), art. 1083.º
  CC (resolução por mora de 3 meses ou mais), art. 1084.º CC (comunicação), arts. 24.º e
  seguintes do NRAU (Lei 6/2006; atualização), art. 1097.º CC (oposição pelo senhorio).

## Ordem e publicação

1. Peça 1: deploy imediato.
2. Peças 2 e 4 em paralelo, em ficheiros distintos.
3. Peça 3.
4. Limpeza final.

Cada peça só é publicada com `tsc`, `check` e `build` verdes e confirmação no browser com dados
de produção (só leitura). Commits no ramo `reestruturacao`, depois merge no `main` e deploy.
Rollback: `vercel rollback` ou promover o deploy anterior.

## Deixado ao construtor

Nomes de componentes, divisão de ficheiros (até 400 linhas, funções até 50) e microcopy dentro
das regras do CLAUDE.md (PT-PT, sem travessões nem emojis, `<Money>`, `monthLabel`).

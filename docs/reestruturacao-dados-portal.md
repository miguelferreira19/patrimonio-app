# Dados do Portal das Finanças para a reestruturação

Levantamento de 12/12/2026, só leitura, nas contas do Pai e da herança.
Sem nomes nem NIFs: só campos e contagens.

## Resumo

1. O Portal tem por trás APIs JSON simples, iguais às que a página usa. Uma recolha nova pode ler
   contratos, património e cobranças com a mesma sessão que já descarrega os recibos.
2. O que mais falta à app e o Portal resolve: **NIF dos inquilinos**, **finalidade** (habitação ou
   não), **regime de retenção**, **quotas por contrato**, **histórico de alterações**,
   **Imposto do Selo** e **notas de cobrança de IMI/AIMI/IRS**.
3. O que o Portal **não** tem: prazos. Nenhum dos 21 contratos ativos tem data de termo, todos
   estão como não renováveis e não há comunicações de contratos de longa duração. Os prazos
   continuam a exigir os contratos em papel (Apêndice B do PLANO).
4. A app tem 42 contratos ativos; o Pai tem 21 no Portal, e coincidem um a um. Os outros 21 são
   da conta antiga, sem recibos desde julho/agosto de 2026: é isso que pinta 18 inquilinos como
   "Sem informação". A conta da herança ainda não tem contratos; só 12 dessas frações já
   aparecem no património dela.

## Conta do Pai: o que existe

| Fonte (caminho) | O que traz | A app usa hoje? |
|---|---|---|
| Recibos `arrendamento/api/obterRecibos/locador` | 2620 recibos (2599 emitidos, 21 anulados): contrato, recibo, período, valor, importância, retenção, **data de recebimento** (147 sem ela), estado, imóvel | Sim, pelo Excel exportado (13 colunas) |
| Detalhe do recibo `arrendamento/detalheRecibo/<contrato>/<recibo>` | Data de emissão, emitente, locadores com quota, locatários com NIF e retenção, **tipo de importância** (renda, caução, adiantamento), tipo de contrato | Não |
| Contratos `arrendamento/api/obterContratos/locador` | 57 contratos (21 ativos, 36 cessados): referência, início, renda, estado, artigo | Em parte (import de ficheiro) |
| Detalhe do contrato `arrendamento/detalheContrato/<n>` (JSON em `renderRoot`) | Ver abaixo | Não |
| Património `matrizesinter/api/patrimonio` | 30 prédios: artigo, fração, freguesia, tipo, quota, VPT inicial e atual, ano de inscrição, data da caderneta vigente | Por CSV manual das cadernetas |
| Movimentos financeiros `sitfiscal…/movfin/resumoCobranca` | Notas de cobrança por imposto e ano: IMI, AIMI, IS, IRS, IMT, IUC, com período, valor e regularizado | Não (IMI entra à mão) |
| IRS `irs…/app/consulta` | Declarações por ano: situação, data, montante, nº de liquidação | Não |
| e-fatura `faturas…/json/obterDocumentosAdquirente.action` | Faturas em nome do titular | Não; pouco útil (3 a 6 faturas/ano parecem de imóveis) |
| Alertas, comunicações de longa duração, recibos como herdeiro ou autorizado | Vazios nesta conta | — |

### Detalhe do contrato: campos

- Contrato: número, versão, início, **data de fim** (só em 2 cessados), tipo de declaração,
  tipo de contrato, **finalidade**, unidade de tempo, renda, estado, renovável, RAU/NRAU.
- Imóveis: artigo, fração, freguesia/concelho/distrito com códigos, parte comum, morada.
- Locadores: NIF, **quota-parte**, NIF do cônjuge, regime, sujeito passivo.
- Locatários: **NIF**, país, **regime de retenção** e taxa.
- Histórico: cada submissão, alteração, substituição e cessação com data e nº de declaração.
- Liquidações de **Imposto do Selo**: número, data, valor, tipo (primeira ou adicional), estado.

### Números dos 21 contratos ativos

- Finalidade: 17 habitação permanente, **4 não habitacionais** (taxa de 28%, sem art. 72.º).
- Retenção: 18 sem retenção, **3 com retenção de 25%** (inquilinos empresa).
- Locatários: 18 com um, 2 com dois, 1 com três. Locadores: 20 a meias, 1 com 1/4+1/4+1/2.
- Início: de 2013 a 2026; 6 começaram depois de 07/10/2023 (candidatos à taxa de 25%).
- Versões: todos foram alterados pelo menos uma vez (até 6 versões), sobretudo atualizações de renda.
- Imposto do Selo: 96 liquidações em 46 contratos, 1466 € no total, de 2015 a 2026.

### Cobranças lidas (2025 e 2026)

IMI (duas notas por ano), AIMI, IS, IRS, IMT e IUC, com valor e período. Bastam para lançar
sozinhos o IMI, o AIMI e o Selo nas despesas e para pôr no Calendário valores reais em vez de estimados.

## Conta da herança

- Vazia em contratos, recibos (como locador, emitente ou herdeiro), cobranças, IRS, alertas e comunicações.
- Património: 12 frações urbanas de um só prédio, todas a 1/2, inscritas em 1995, sem caderneta
  vigente emitida. Na app esse prédio tem 13 registos (12 frações e o prédio).
- Os 21 contratos ativos sem fonte são todos dos dois avós, a 50% cada: 12 nessas frações e
  9 noutros prédios que ainda não aparecem no património da herança.
- Leitura: a transferência nas Finanças está a meio. Quando os contratos passarem, a recolha das
  segunda e quinta apanha-os sem mudanças (a conta vazia já conta como sucesso). Os 9 contratos
  fora destas frações podem ficar noutra conta; confirmar quando a herança tiver contratos.
- Um contrato do Pai tem três locadores (1/4+1/4+1/2) e a app só conhece 75%: é o caso de
  quota abaixo de 100% que já aparece como informação na Saúde dos dados.

## O que isto muda na app

| Lacuna de hoje | Fonte | Ganho |
|---|---|---|
| 0 contratos com NIF do inquilino | Detalhe do contrato | Cartas e minutas completas, sem documentos |
| Taxa 25%/28% e art. 72.º adivinhados | Finalidade + início | Impostos e Poupança corretos por contrato |
| Retenção inferida pelos recibos | Regime de retenção | `renda_desalinhada` sem falsos alarmes |
| Quotas só de `property_owners` | Quota por contrato | Senhorios e Impostos sem acerto manual |
| Atualizações de renda: 0 registadas | Histórico de versões | Linha do tempo da renda na ficha |
| IMI e Selo lançados à mão | Movimentos financeiros + liquidações | Despesas sem trabalho, Calendário real |
| VPT por CSV | API do património | VPT atualizado todos os anos |
| Caução e adiantamento misturados com renda | Tipo de importância do recibo | "Pago" sem enganos |
| 21 contratos sem fonte desde agosto | Conta da herança | Fim dos 18 "Sem informação" |

## Como recolher

- Mesma sessão do Playwright que já descarrega os recibos; ler JSON em vez de Excel.
- O Portal corta pedidos seguidos (HTTP 429): um detalhe a cada 4 segundos, 57 contratos em
  ~4 minutos. Os detalhes só mudam quando há nova versão; basta reler os que mudaram.
- Guardar o JSON cru por contrato (como `receipt_observations`) e derivar colunas a partir dele.
- NIFs de inquilinos são dados pessoais: guardar só na base, nunca em `docs/` nem nos logs.

## Por ver

- Conta da herança: repetir quando as Finanças passarem os contratos.
- Comprovativo da declaração de IRS (PDF): deve trazer o Anexo F completo por ano. Confirmar.
- Caderneta (PDF): área, tipologia e afetação, para não depender do CSV.

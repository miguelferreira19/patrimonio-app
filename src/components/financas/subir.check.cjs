const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { carregar, raiz } = require("../carregar.cjs");

const link = { default: ({ children, ...props }) => React.createElement("a", props, children) };
const html = (no) => renderToStaticMarkup(no).replace(/\s/g, " ");
const limpo = (m) => m.replace(/<[^>]+>/g, " ").replace(/ +/g, " ");

const itens = [];
let dados, baratas;
const pagina = carregar("src/components/financas/baratas.tsx", {
  "next/link": link,
  "@/lib/portfolio": { getSnapshot: async () => ({ correntes: [] }) },
  "@/lib/portfolio/baratas": { ehBarata: () => false, rendasBaratas: () => ({ baratas }) },
  // decidir.ts é de outro dono: aqui é simulado, com os tipos do plano.
  "@/lib/portfolio/decidir": {
    decisoesDeRenda: () => dados,
    diferencaPossivel: (ls) => ls.reduce((s, l) => s + (l.novoContrato
      ? Math.max(0, l.novoContrato.possivel - (l.nova ?? l.renda)) : 0), 0),
  },
  "@/components/graficos/halteres": { Halteres: (p) => { itens.length = 0; itens.push(...p.itens); return null; } },
}).default;
const marcado = async (isAdmin = true) => html(await pagina({ isAdmin }));
const texto = async (isAdmin) => limpo(await marcado(isAdmin));

const carta = (id, extra) => ({ contratoId: id, chaveFeito: `k-${id}`, enviarAte: null, emAtraso: false,
  semRecibosDesde: null, ...extra });
function linha(id, ganho, veredito = "sobe", extra = {}) {
  return { contratoId: id, propertyId: `p-${id}`, nome: `Fração ${id}`, inquilino: `Pessoa ${id}`,
    href: `/inquilinos/${id}`, renda: 300, soEsteAno: 300 + ganho / 2, nova: 300 + ganho, ganhoMes: ganho,
    coeficientes: [{ year: 2025, coefficient: 1.0216, caduca: "2028-01-01" },
      { year: 2026, coefficient: 1.0224, caduca: "2029-01-01" }],
    desde: "2026-02-01", parada: "2024-03-01", veredito, carta: carta(id), mesesParaPagarUmVazio: 31,
    taxas: [0.1, 0.25], novoContrato: null, ...extra };
}
const espera = (id, desde) => linha(id, 0, "espera",
  { soEsteAno: null, nova: null, coeficientes: [], desde, carta: null, mesesParaPagarUmVazio: null });
const resumo = (linhas, extra = {}) => {
  const feitas = linhas.filter((l) => l.carta);
  const mes = Math.round(feitas.reduce((s, l) => s + l.ganhoMes * 100, 0)) / 100;
  return { linhas, comCartaFeita: [], porFazer: { n: feitas.length, mes }, feitas: 0, soEsteAno: mes, anosPorAplicar: 0,
    liquidoAno: [mes * 9, mes * 10.8], caduca: null, cincoAnos: [], ...extra };
};
const novo = (possivel, extra) => ({ mercado: possivel, teto: null, possivel, areaGrande: false,
  mesesVaziosQueCompensam: 2.5, ...extra });

async function heroiEGrupos() {
  dados = resumo([
    linha("c2", 20, "sobe", { carta: carta("c2", { enviarAte: "2026-12-23" }) }),
    linha("c3", 9, "confirma", { carta: carta("c3", { semRecibosDesde: "2026-08-01" }) }),
    linha("c1", 7.55, "divida", { carta: carta("c1", { emAtraso: true, semRecibosDesde: "2026-08-01" }) }),
    espera("e1", "2027-05-01"), espera("e2", null),
  ], { liquidoAno: [328.95, 394.74], feitas: 2 });
  const m = await marcado(), t = limpo(m);
  assert.match(t, /Podes subir 3 rendas[\s\S]*36 ?,55 €[\s\S]*a mais por mês, até ao máximo legal/);
  assert.match(t, /são 439 € por ano; depois do IRS ficam entre 329 € e 395 €/);
  assert.match(t, /Outras 2 cartas já estão feitas/);
  assert.match(t, /Sobe já[\s\S]*1 casa[\s\S]*Fração c2[\s\S]*envia a carta até 23 dez[\s\S]*Confirma primeiro[\s\S]*Sem recibos recentes, podem já ter subido\.[\s\S]*Fração c3[\s\S]*Resolve a dívida primeiro[\s\S]*Fração c1[\s\S]*Ainda não[\s\S]*Fração e1[\s\S]*a partir de mai 2027[\s\S]*Fração e2/);
  assert.match(t, /sem recibos desde ago 2026: confirma antes de enviar/);
  assert.match(m, /text-perda[^>]*>tem rendas em atraso/);
  assert.match(m, /<details[^>]*><summary[^>]*>(?:(?!<\/summary>).)*Ainda não/, "Ainda não começa fechado");
  assert.doesNotMatch(m, /<details[^>]*\sopen=/);
  assert.match(m, /href="\/carta\/c2"/);
  assert.doesNotMatch(m, /href="\/carta\/e1"/);
  assert.doesNotMatch(m, /<a [^>]*>(?:(?!<\/a>).)*<a /, "sem ligações dentro de ligações");
  assert.doesNotMatch(await marcado(false), /\/carta\//);
  assert.match(t, /Fazer as contas[\s\S]*Renda hoje[\s\S]*300 €[\s\S]*Só com o coeficiente de 2026[\s\S]*310 €[\s\S]*Máximo legal[\s\S]*320 €[\s\S]*A mais por ano[\s\S]*240 €[\s\S]*Depois do IRS, por ano[\s\S]*180 € a 216 €[\s\S]*2025 1,0216 · 2026 1,0224[\s\S]*Parada desde[\s\S]*mar 2024[\s\S]*Um mês vazio custa 31 meses deste aumento/);
  assert.doesNotMatch(t, /De onde vem o aumento|só valer depois|Quando a casa mudar|Em cinco anos|NaN|Infinity/);
}

async function singularEResto() {
  dados = resumo([linha("c1", 5)], { liquidoAno: [54, 54] });
  const um = await texto(true);
  assert.match(um, /Podes subir 1 renda(?!s)[\s\S]*depois do IRS ficam 54 €[\s\S]*envia a carta já/);
  assert.doesNotMatch(um, /Ver as? outra|ficam entre/);
  dados = resumo([6, 5, 4, 3, 2, 1].map((n) => linha(`c${n}`, n)));
  assert.match(await texto(true), /6 casas[\s\S]*Fração c2[\s\S]*Ver a outra[\s\S]*Fração c1/);
  dados = resumo([7, 6, 5, 4, 3, 2, 1].map((n) => linha(`c${n}`, n)));
  assert.match(await texto(true), /Ver as outras 2/);
}

async function estadosVazios() {
  dados = resumo([espera("e1", "2027-05-01")]);
  const vazio = await texto(true);
  assert.match(vazio, /Nenhuma renda pode subir agora\.[\s\S]*Ainda não[\s\S]*Fração e1[\s\S]*Detalhes/);
  assert.doesNotMatch(vazio, /Podes subir|Sobe já/);
  dados = resumo([], { feitas: 1 });
  assert.match(await texto(true), /As cartas de subida estão todas feitas\./);
}

async function origemECaducidade() {
  dados = resumo([linha("c1", 20)], { soEsteAno: 12, anosPorAplicar: 8,
    caduca: { data: "2028-01-01", mes: 8, rendas: 1 } });
  const t = await texto(true);
  assert.match(t, /De onde vem o aumento[\s\S]*Coeficiente de 2026[\s\S]*12 €[\s\S]*Anos em que a renda não subiu[\s\S]*8 €/);
  assert.match(t, /Se a renda nova só valer depois de 1 jan 2028, perdes 8 € por mês em 1 renda\./);
  dados.caduca.rendas = 2;
  assert.match(await texto(true), /em 2 rendas\./);
}

async function contratoNovoELojas() {
  dados = resumo([
    linha("c1", 10, "sobe", { novoContrato: novo(450.4, { mercado: 600, teto: 450, areaGrande: true }) }),
    linha("c2", 10, "sobe", { novoContrato: novo(330, { mesesVaziosQueCompensam: 1 }) }),
    linha("c3", 10, "sobe", { novoContrato: novo(300) }),
  ]);
  baratas = [{ id: "loja", nome: "Loja de ensaio", inquilino: "Pessoa", href: "/x", renda: 100,
    mercado: null, desvio: null, rendimento: 0.002 }];
  const t = await texto(true);
  assert.match(t, /Quando a casa mudar de inquilino[\s\S]*estimado[\s\S]*160 €[\s\S]*Só num contrato novo\. Nunca se soma ao aumento de cima\./);
  assert.deepEqual(itens.map((i) => [i.id, i.hoje, i.mercado, i.sub]), [["p-c1", 300, 450, "Pessoa c1"]], "só 20% ou mais");
  assert.match(t, /Quanto tempo pode ficar vazia\?[\s\S]*Fração c1[\s\S]*até 2,5 meses[\s\S]*teto legal 450 €[\s\S]*casa grande: esta estimativa costuma ser alta de mais[\s\S]*Fração c2[\s\S]*até 1 mês/);
  assert.equal((t.match(/teto legal/g) ?? []).length, 1);
  assert.match(t, /contrato novo 450 €/, "estimativa sem cêntimos");
  assert.doesNotMatch(t, /contrato novo 300 €/, "sem margem não há degrau");
  assert.match(t, /em 2 casas estimado 160 €/);
  assert.match(t, /Lojas e garagens que rendem pouco[\s\S]*Loja de ensaio[\s\S]*rende 0,2% por ano/);
  baratas = [];
}

async function cincoAnos() {
  dados = resumo([linha("c1", 10)], { cincoAnos: [2027, 2028, 2029, 2030, 2031]
    .map((ano, i) => ({ ano, parado: 3600, subir: 3720 + i * 100 })) });
  const t = await texto(true);
  assert.match(t, /Em cinco anos[\s\S]*estimado[\s\S]*1600 ?€|Em cinco anos[\s\S]*estimado[\s\S]*1 600 €/);
  assert.match(t, /2027[\s\S]*120 €[\s\S]*2028[\s\S]*340 €[\s\S]*2031[\s\S]*1 ?600 €/, "diferença acumulada");
  assert.match(t, /Detalhes[\s\S]*todos os anos o coeficiente de 2027/);
  assert.equal((t.match(/ Detalhes /g) ?? []).length, 1);
}

function escada() {
  const { EscadaDeRenda } = carregar("src/components/graficos/escada-renda.tsx");
  const desenhar = (p) => html(React.createElement(EscadaDeRenda, p));
  const m = desenhar({ hoje: 460, esteAno: 478, maximo: 493, novo: 525 });
  assert.match(limpo(m), /hoje 460 €[\s\S]*só um ano 478 €[\s\S]*máximo 493 €[\s\S]*contrato novo 525 €/);
  assert.match(m, /aria-hidden="true"/);
  assert.doesNotMatch(m, /perda/);
  for (const p of [{ hoje: 300, maximo: 300 }, { hoje: 0, maximo: null }, { hoje: 300, maximo: null, novo: 300 }]) {
    assert.doesNotMatch(desenhar(p), /NaN|Infinity/);
  }
  assert.doesNotMatch(limpo(desenhar({ hoje: 300, esteAno: 320, maximo: 320 })), /só um ano|contrato novo/);
}

function estilo() {
  for (const f of ["financas/baratas", "financas/subir", "graficos/escada-renda"]) {
    const fonte = fs.readFileSync(path.join(raiz, `src/components/${f}.tsx`), "utf8");
    assert.doesNotMatch(fonte, /text-\[(?:[0-9]|1[01])px\]|text-(?:2xs|3xs)|"use client"|—/, f);
  }
}

(async () => {
  baratas = [];
  estilo();
  escada();
  await heroiEGrupos();
  await singularEResto();
  await estadosVazios();
  await origemECaducidade();
  await contratoNovoELojas();
  await cincoAnos();
  console.log("OK: Subir rendas (dados sintéticos).");
})().catch((erro) => { console.error(erro); process.exitCode = 1; });

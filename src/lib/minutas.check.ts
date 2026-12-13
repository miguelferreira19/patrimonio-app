// Self-check do ENQUADRAMENTO das minutas. Corre com `npm run check`.
// O que está aqui é a regra de quem vê que carta: se se partir, a app volta a oferecer
// uma oposição à renovação que é ineficaz ou uma interpelação a quem está em dia — e uma
// carta destas produz efeitos jurídicos.
import assert from "node:assert/strict";
import {
  ANOS_ATE_OPOSICAO, MINUTAS, MINUTA_RENDA, MINUTA_TIPOS, enquadrarMinutas,
  isMinutaTipo, minutaAtualizacaoRenda, type FactosDaFracao, type MinutaDados,
} from "./minutas";
import { efeitosDaRenda } from "./minutas-contrato";
import { paragrafosDaFolha } from "./minutas-docx";
import { faltaNoRemetente, montarFolha, moradaPostal, remetenteDosSenhorios, textoDaFolha } from "./minutas-folha";

const BASE: FactosDaFracao = {
  hoje: "2026-07-30",
  temContratoAtivo: true,
  inicioContrato: "2015-01-01",
  rendaElegivel: true,
  rendaElegivelDesde: "2026-01-01",
  temCoeficiente: true,
  mesesEmAtraso: 0,
};

function bloqueio(f: Partial<FactosDaFracao>, chave: string): string | null {
  const m = enquadrarMinutas({ ...BASE, ...f }).find((x) => x.chave === chave);
  assert.ok(m, `minuta ${chave} desapareceu da lista`);
  return m.bloqueio;
}

function disponiveis(f: Partial<FactosDaFracao>): string[] {
  return enquadrarMinutas({ ...BASE, ...f })
    .filter((m) => m.bloqueio === null)
    .map((m) => m.chave);
}

// A) Sem contrato ativo não há carta nenhuma: todas elas identificam um locado e um
//    arrendatário que aqui não existem.
{
  assert.deepEqual(disponiveis({ temContratoAtivo: false }), []);
  assert.match(
    bloqueio({ temContratoAtivo: false }, "renda") ?? "",
    /não tem contrato/,
    "o bloqueio tem de dizer que falta contrato, não outra coisa qualquer",
  );
}

// B) Atualização de renda: o caso que motivou tudo isto. Só aparece quando o contrato é
//    mesmo elegível, e o bloqueio diz a partir de quando.
{
  assert.equal(bloqueio({}, "renda"), null);
  assert.match(
    bloqueio({ rendaElegivel: false, rendaElegivelDesde: "2027-03-01" }, "renda") ?? "",
    /2027/,
    "a data de elegibilidade tem de aparecer na razão",
  );
  // Sem coeficiente do ano a carta saía sem o número que é o seu objeto.
  assert.match(bloqueio({ temCoeficiente: false }, "renda") ?? "", /coeficiente/);
  // Elegível mas sem coeficiente continua bloqueada: a ordem das razões importa.
  assert.notEqual(bloqueio({ temCoeficiente: false, rendaElegivel: true }, "renda"), null);
  // Sem data de início nem elegibilidade calculada: razão própria, não a da data.
  assert.match(
    bloqueio({ rendaElegivel: false, rendaElegivelDesde: null }, "renda") ?? "",
    /data de início/,
  );
}

// C) Cartas de cobrança: só os meses em atraso mandam. 1 a 2 meses, lembrete; 3 ou mais,
//    interpelação, e só então a resolução aparece como opção. Mandar uma carta destas a quem
//    está em dia é um erro que fica por escrito.
{
  for (const chave of ["lembrete", "interpelacao", "resolucao", "acordo"]) {
    assert.notEqual(bloqueio({ mesesEmAtraso: 0 }, chave), null, `${chave} sem atraso`);
  }
  for (const mesesEmAtraso of [1, 2]) {
    assert.equal(bloqueio({ mesesEmAtraso }, "lembrete"), null);
    assert.notEqual(bloqueio({ mesesEmAtraso }, "interpelacao"), null);
    assert.notEqual(bloqueio({ mesesEmAtraso }, "resolucao"), null, "sem resolução com menos de três meses");
    assert.equal(bloqueio({ mesesEmAtraso }, "acordo"), null);
  }
  for (const mesesEmAtraso of [3, 5]) {
    assert.notEqual(bloqueio({ mesesEmAtraso }, "lembrete"), null);
    assert.equal(bloqueio({ mesesEmAtraso }, "interpelacao"), null);
    assert.equal(bloqueio({ mesesEmAtraso }, "resolucao"), null);
    assert.equal(bloqueio({ mesesEmAtraso }, "acordo"), null);
  }
}

// D) Oposição à renovação: artigo 1097.º n.º 3, três anos de contrato. A fronteira é o
//    próprio dia do terceiro aniversário (já se pode).
{
  const inicio = "2024-03-15";
  const vespera = { inicioContrato: inicio, hoje: "2027-03-14" };
  const dia = { inicioContrato: inicio, hoje: "2027-03-15" };
  assert.notEqual(bloqueio(vespera, "oposicao"), null, "na véspera dos 3 anos ainda não pode");
  assert.equal(bloqueio(dia, "oposicao"), null, "no dia do 3.º aniversário já pode");
  assert.match(bloqueio(vespera, "oposicao") ?? "", /2027/);
  assert.equal(ANOS_ATE_OPOSICAO, 3);
  assert.match(bloqueio({ inicioContrato: null }, "oposicao") ?? "", /data de início/);
}

// E) Revogação e cessão dependem só de haver contrato: são acordos entre as partes, sem
//    prazo legal a cumprir.
{
  assert.equal(bloqueio({ mesesEmAtraso: 0, inicioContrato: null }, "revogacao"), null);
  assert.equal(bloqueio({ mesesEmAtraso: 0, inicioContrato: null }, "cessao"), null);
}

// F) A lista sai sempre inteira e pela mesma ordem: a página esconde as bloqueadas, mas
//    quem quiser mostrar a razão tem de as receber.
{
  const todas = enquadrarMinutas(BASE).map((m) => m.chave);
  assert.deepEqual(todas,
    ["renda", "lembrete", "interpelacao", "resolucao", "acordo", "oposicao", "revogacao", "cessao"]);
  assert.deepEqual(enquadrarMinutas({ ...BASE, temContratoAtivo: false }).map((m) => m.chave), todas);
  for (const m of enquadrarMinutas(BASE)) {
    assert.ok(m.label.length > 0 && m.descricao.length > 0 && m.base.length > 0, m.chave);
  }
}

// G) Um contrato novo em dia e ainda não atualizável: sobram as duas de acordo. É o caso
//    da maioria das frações, e é o que a página tem de conseguir mostrar sem parecer vazia.
{
  assert.deepEqual(
    disponiveis({ inicioContrato: "2025-06-01", hoje: "2026-01-10", rendaElegivel: false, rendaElegivelDesde: "2026-06-01" }),
    ["revogacao", "cessao"],
  );
}

const DADOS: MinutaDados = {
  senhorio: "Senhorio de ensaio", senhorioNif: null, inquilino: "Arrendatário de ensaio",
  inquilinoNif: null, morada: "Rua de Ensaio, 1", fracaoRef: "1.º esquerdo",
  contratoNo: null, inicio: null, renda: 500, hoje: "2026-11-13",
};

// H) As seis minutas, em registo de escritório, com dados mínimos e completos.
{
  const completos: MinutaDados = {
    ...DADOS, senhorioNif: "100000000", inquilinoNif: "200000000", contratoNo: "ENSAIO-1",
    inicio: "2020-02-01", fimContrato: "2027-02-01", antecedenciaDias: 120,
    divida: { meses: [{ mes: "2026-09-01", valor: 500 }, { mes: "2026-10-01", valor: 500 }], total: 1000 },
  };
  const renda = { ano: 2027, coeficiente: 1.02, novaRenda: 510, desde: "2027-02-01" };
  const seis = (d: MinutaDados) => ({
    lembrete: MINUTAS.lembrete.construir(d), interpelacao: MINUTAS.interpelacao.construir(d),
    resolucao: MINUTAS.resolucao.construir(d), acordo: MINUTAS.acordo.construir(d),
    oposicao: MINUTAS.oposicao.construir(d), renda: minutaAtualizacaoRenda(d, renda),
  });
  const PROIBIDO = /!|—|–|esperamos|gostaríamos|hesite|undefined|NaN|\bnull\b| {2}|\p{Extended_Pictographic}/u;
  const LEI = /art(?:igo|s?\.)[^\n]*\d+\.º/;
  for (const d of [DADOS, completos]) {
    for (const [nome, m] of Object.entries(seis(d))) {
      const folha = montarFolha(m, d);
      const texto = textoDaFolha(folha);
      assert.doesNotMatch(texto, PROIBIDO, nome);
      assert.doesNotMatch(m.paragrafos.join("\n"), /^\s*(?:[-•*]|\d+[.)]\s)/m, `${nome}: sem marcadores`);
      assert.match(m.paragrafos.join("\n"), LEI, `${nome}: cita a lei`);
      assert.ok(m.nota.length > 0 && m.assinaturas.length > 0, nome);
      assert.ok(m.paragrafos.every((p) => p.length > 0 && !p.includes("Rever com advogado")), nome);
    }
  }
  const cartas = seis(completos);
  // Estrutura da carta: mencao, remetente, destinatário, local e data, assunto, referência,
  // saudação, fecho e assinatura.
  for (const nome of ["lembrete", "interpelacao", "resolucao", "oposicao", "renda"] as const) {
    const f = montarFolha(cartas[nome], completos);
    assert.equal(f.mencao, "Carta registada com aviso de receção", nome);
    assert.deepEqual(f.remetente, ["Senhorio de ensaio, NIF 100000000", `Morada: ${"_".repeat(24)}`]);
    assert.deepEqual(f.destinatario, ["Arrendatário de ensaio", "Rua de Ensaio, 1", "NIF 200000000"]);
    assert.equal(f.localData, `${"_".repeat(24)}, 13 de novembro de 2026`);
    assert.ok(f.assunto && f.assunto.length < 80, `${nome}: assunto curto`);
    assert.match(f.referencia ?? "", /^Contrato de arrendamento n\.º ENSAIO-1 \(Portal das Finanças\), relativo à fração sita em Rua de Ensaio, 1\.$/);
    assert.equal(f.abertura, "Exmo.(a) Senhor(a) Arrendatário de ensaio,");
    assert.equal(f.fecho, "Com os melhores cumprimentos,");
    assert.deepEqual(f.assinaturas, [{ legenda: "O Senhorio", nomes: ["Senhorio de ensaio"] }]);
  }
  const t = (m: { paragrafos: string[] }) => m.paragrafos.join("\n");
  // As cartas falam com o próprio arrendatário: V. Ex.ª, nunca "o arrendatário".
  for (const nome of ["lembrete", "interpelacao", "resolucao", "oposicao", "renda"] as const) {
    assert.doesNotMatch(cartas[nome].paragrafos.join("\n"), /arrendatário/, nome);
  }
  assert.match(t(cartas.interpelacao), /vimos interpelar V\. Ex\.ª|venho interpelar V\. Ex\.ª/);
  assert.match(t(cartas.interpelacao), /Fica V\. Ex\.ª interpelado\(a\) para pagar/);
  assert.match(t(cartas.interpelacao), /o senhorio exigirá/);
  const pl = { ...completos, senhorios: [{ nome: "Ana", nif: null }, { nome: "Rui", nif: null }] };
  assert.match(t(MINUTAS.interpelacao.construir(pl)), /os senhorios exigirão[^\n]*e poderão resolver/);
  assert.match(t(MINUTAS.resolucao.construir(pl)), /os senhorios recorrerão/);
  const plural = montarFolha(cartas.lembrete, { ...completos, senhorios: [
    { nome: "Ana", nif: "1" }, { nome: "Rui", nif: null }] });
  assert.deepEqual(plural.assinaturas, [{ legenda: "Os Senhorios", nomes: ["Ana", "Rui"] }]);
  assert.equal(plural.remetente[1], `Rui, NIF ${"_".repeat(24)}`);
  // O acordo é um texto a duas vozes: sem saudação, sem fecho, sem destinatário.
  const acordo = montarFolha(cartas.acordo, completos);
  assert.equal(acordo.abertura, null);
  assert.equal(acordo.fecho, null);
  assert.equal(acordo.mencao, null);
  assert.equal(acordo.titulo, "ACORDO DE PAGAMENTO DE RENDAS EM ATRASO");
  assert.deepEqual(acordo.assinaturas.map((a) => a.nomes), [["Senhorio de ensaio"], ["Arrendatário de ensaio"]]);

  // Prazos e datas limite exatos (hoje = 13 de novembro de 2026).
  assert.match(t(cartas.lembrete), /até ao dia 28 de novembro de 2026, ou seja, no prazo de 15 dias/);
  assert.match(t(cartas.lembrete), /1038\.º, alínea a\)/);
  assert.match(t(cartas.lembrete), /setembro de 2026 \(500,00.{1,2}€\) e de outubro de 2026 \(500,00.{1,2}€\)/);
  assert.match(t(cartas.lembrete), /000,00.{1,2}€ \(mil euros\)/);
  assert.match(t(cartas.interpelacao), /até ao dia 28 de novembro de 2026/);
  assert.match(t(cartas.interpelacao), /artigo 1041\.º/);
  assert.match(t(cartas.interpelacao), /20% do valor em dívida, que neste caso é de 200,00/);
  assert.match(t(cartas.interpelacao), /1083\.º e 1084\.º/);
  assert.doesNotMatch(t(cartas.interpelacao), /1083\.º, n\.º 3/, "2 meses: ainda sem fundamento de resolução");
  const tres = { meses: ["2026-08-01", "2026-09-01", "2026-10-01"].map((mes) => ({ mes, valor: 500 })), total: 1500 };
  assert.match(t(MINUTAS.interpelacao.construir(completos, tres)), /abrange 3 meses\.[^\n]*1083\.º, n\.º 3/);
  const resolucao = t(cartas.resolucao);
  for (const artigo of ["1083.º, n.º 3", "1084.º, n.º 1", "artigos 9.º e 10.º da Lei n.º 6/2006"]) {
    assert.ok(resolucao.includes(artigo), artigo);
  }
  assert.match(resolucao, /mora igual ou superior a três meses/);
  assert.match(resolucao, /1084\.º, n\.º 3[^\n]*sem efeito[^\n]*prazo de um mês/);
  assert.match(resolucao, /até ao dia 13 de dezembro de 2026, no prazo de 30 dias/);
  assert.doesNotMatch(resolucao, /20%|indemniza/, "1041.º: sem indemnização quando o contrato é resolvido");
  const oposicao = t(cartas.oposicao);
  assert.match(oposicao, /1097\.º/);
  assert.match(oposicao, /termina no dia 1 de fevereiro de 2027/);
  assert.match(oposicao, /80 dias de antecedência/);
  assert.match(oposicao, /1043\.º/);
  assert.doesNotMatch(oposicao, /\d{2}\/\d{2}\/\d{4}/);
  assert.match(t(MINUTAS.oposicao.construir(DADOS)), /____ dias de antecedência/);
  const rendaTxt = t(cartas.renda);
  assert.match(rendaTxt, /artigo 24\.º da Lei n\.º 6\/2006/);
  assert.match(rendaTxt, /1,0200/);
  assert.match(rendaTxt, /510,00/);
  assert.match(rendaTxt, /a partir do dia 1 de fevereiro de 2027/);
  assert.match(rendaTxt, /30 dias/);
  const acordoTxt = t(cartas.acordo);
  for (const x of ["405.º", "781.º", "Cláusula 1.ª", "setembro de 2026 e outubro de 2026"]) {
    assert.ok(acordoTxt.includes(x), x);
  }

  for (const tipo of MINUTA_TIPOS) {
    assert.equal(isMinutaTipo(tipo), true);
    assert.ok(MINUTAS[tipo].nota.length > 0);
    assert.ok(["simples", "registada"].includes(MINUTAS[tipo].envio));
  }
  assert.equal(isMinutaTipo("desconhecida"), false);
  for (const tipo of ["resolucao", "oposicao"] as const) {
    assert.ok(MINUTAS[tipo].nota.includes("Rever com advogado antes de enviar."));
  }
  for (const tipo of ["lembrete", "interpelacao", "resolucao", "oposicao"] as const) {
    assert.equal(MINUTAS[tipo].envio, "registada", tipo);
  }
  assert.equal(MINUTA_RENDA.envio, "registada");
  assert.ok(MINUTA_RENDA.nota.includes("24.º"));
  assert.match(MINUTAS.oposicao.construir(completos).nota, /120 dias/);
}

// I) Atualização de renda: nunca com efeitos a menos de 30 dias da carta.
{
  assert.equal(efeitosDaRenda("2026-11-13", "2027-02-01"), "2027-02-01");
  assert.equal(efeitosDaRenda("2026-11-13", "2026-01-01"), "2027-01-01", "30 dias a partir de 13/11 é 13/12: sobe ao dia 1 seguinte");
  assert.equal(efeitosDaRenda("2026-10-31", "2026-01-01"), "2026-12-01", "30 dias a partir de 31/10 é 30/11: dia 1 seguinte");
  assert.equal(efeitosDaRenda("2026-11-01", "2026-11-05"), "2026-12-01", "30 dias a partir de 1/11 é 1/12");
  assert.equal(efeitosDaRenda("2026-11-13", "2026-12-13"), "2026-12-13", "exatamente 30 dias: mantém");
}

// J) A folha vira parágrafos de .docx pela ordem da carta: remetente, registo, destinatário
//    recuado, local e data, assunto, referência, saudação, corpo, fecho e assinatura.
{
  const d: MinutaDados = { ...DADOS, contratoNo: "ENSAIO-1", divida: { meses: [{ mes: "2026-10-01", valor: 500 }], total: 500 } };
  const paragrafos = paragrafosDaFolha(montarFolha(MINUTAS.interpelacao.construir(d), d));
  const textos = paragrafos.map((p) => p.texto);
  const ordem = [/^Senhorio de ensaio, NIF/, /^Carta registada com aviso de receção$/, /^Arrendatário de ensaio\nRua de Ensaio, 1/,
    /, 13 de novembro de 2026$/, /^Assunto: /, /^Referência: Contrato de arrendamento n\.º ENSAIO-1/,
    /^Exmo\.\(a\) Senhor\(a\) Arrendatário de ensaio,$/];
  ordem.forEach((re, i) => assert.match(textos[i], re, `posição ${i}`));
  assert.ok(paragrafos[2].recuoEsquerdo && paragrafos[2].recuoEsquerdo > 4000, "destinatário recuado");
  assert.equal(paragrafos[4].negrito, true);
  assert.equal(paragrafos[6].alinhamento, "left");
  assert.equal(paragrafos[7].alinhamento, undefined, "corpo justificado por omissão");
  assert.equal(textos[textos.length - 2], "Com os melhores cumprimentos,");
  const ultimo = paragrafos[paragrafos.length - 1];
  assert.equal(ultimo.texto, "O Senhorio\nSenhorio de ensaio");
  assert.ok(ultimo.linhaAcima, "linha de assinatura");
  // Acordo: sem remetente nem fecho; local e data no fim, antes das assinaturas.
  const ac = paragrafosDaFolha(montarFolha(MINUTAS.acordo.construir(d), d)).map((p) => p.texto);
  assert.equal(ac[0], "ACORDO DE PAGAMENTO DE RENDAS EM ATRASO");
  assert.match(ac[ac.length - 3], /, 13 de novembro de 2026$/);
}

console.log("minutas.check: OK");

// Remetente: morada e IBAN vêm dos senhorios; sem eles a carta fica com a linha e o ecrã avisa.
{
  const IBAN = "PT50000201231234567890154"; // IBAN de ensaio com dígitos de controlo válidos
  const umaMorada = remetenteDosSenhorios([{ address: "Rua de Ensaio, 2, 1000-001 Lisboa", iban: null }]);
  assert.equal(umaMorada.senhorioMorada, "Rua de Ensaio, 2, 1000-001 Lisboa");
  assert.equal(umaMorada.senhorioIban, null);
  // Vários senhorios com a mesma morada: uma linha só; o IBAN é o do primeiro que o tenha.
  const varios = remetenteDosSenhorios([
    { address: "Rua de Ensaio, 2", iban: null }, { address: "Rua de Ensaio, 2", iban: IBAN },
    { address: "Rua de Ensaio, 2", iban: "PT50999" },
  ]);
  assert.equal(varios.senhorioMorada, "Rua de Ensaio, 2");
  assert.equal(varios.senhorioIban, IBAN);
  // Moradas diferentes: ambas, por ordem.
  assert.equal(remetenteDosSenhorios([{ address: "A" }, { address: "B" }]).senhorioMorada, "A; B");
  assert.deepEqual(remetenteDosSenhorios([{}]), { senhorioMorada: null, senhorioIban: null });

  const divida = { meses: [{ mes: "2026-10-01", valor: 500 }], total: 500 };
  const completa = { ...DADOS, ...varios, divida };
  const folha = textoDaFolha(montarFolha(MINUTAS.lembrete.construir(completa, divida), completa));
  assert.match(folha, /Morada: Rua de Ensaio, 2\n/);
  assert.match(folha, /IBAN PT50 0002 0123 1234 5678 9015 4,/);
  assert.doesNotMatch(folha, /Morada: _|IBAN _/);
  assert.equal(faltaNoRemetente(MINUTAS.lembrete.construir(completa, divida), completa), null);

  const vazia = { ...DADOS, divida };
  const m = MINUTAS.lembrete.construir(vazia, divida);
  assert.match(textoDaFolha(montarFolha(m, vazia)), /Morada: _{10,}[\s\S]*IBAN _{10,}/);
  assert.equal(faltaNoRemetente(m, vazia), "Falta a morada e o IBAN do senhorio");
  const semIban = { ...vazia, senhorioMorada: "Rua de Ensaio, 2" };
  assert.equal(faltaNoRemetente(m, semIban), "Falta o IBAN do senhorio");

  // Morada postal: "Nº:" do Portal vira vírgula, freguesia fora, concelho sem gritar,
  // andar só em frações de propriedade horizontal.
  const base = { id: "p", name: "2PESQ", address: "Rua Nova da Esculca Nº: 54", postal_code: "3500-001",
    municipality: "VISEU", parish: "UNIÃO DAS FREGUESIAS", matriz_article: "1-U-4260-2PES", typology: null };
  assert.equal(moradaPostal(base as never), "Rua Nova da Esculca, 54, 2.º Post. Esq., 3500-001 Viseu");
  assert.equal(moradaPostal({ ...base, name: "Casa", matriz_article: "1-U-99" } as never), "Rua Nova da Esculca, 54, 3500-001 Viseu");
  assert.equal(moradaPostal({ ...base, address: "Rua de Ensaio", matriz_article: null } as never), "Rua de Ensaio, 3500-001 Viseu");
}

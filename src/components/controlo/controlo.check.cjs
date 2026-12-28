const assert = require("node:assert/strict");
const { carregar } = require("../carregar.cjs");

function controlo() {
  const m = carregar("src/components/controlo/modelo.ts");
  const contrato = { id: "c1", pf_contract_no: "pf1", tenant_name: "Oficina Azul, Lda", tenant_nif: null };
  const atualizacao = { contract_id: "c1", new_rent: 510 };
  const ctx = m.contextoDoControlo([contrato], [atualizacao], "2026-11-13");
  assert.equal(ctx.contratos[0].empresa, true);
  assert.deepEqual(ctx.contratos[0].atualizacoes, [atualizacao]);
  for (const nif of ["512345678", "612345678", "912345678"]) {
    assert.equal(m.eEmpresa({ tenant_nif: nif, tenant_name: "Azul" }), true);
  }
  for (const nome of ["Azul, Lda.", "Azul S.A.", "Azul Unipessoal"]) {
    assert.equal(m.eEmpresa({ tenant_nif: null, tenant_name: nome }), true);
  }
  assert.equal(m.eEmpresa({ tenant_nif: "212345678", tenant_name: "Joana Silva" }), false);
  const sinais = [{ id: "a", tipo: "emissao_tardia" }, { id: "b", tipo: "anulado_reemitido" },
    { id: "c", tipo: "valor_diferente" }, { id: "d", tipo: "valor_diferente" }];
  const estados = [{ kind: "controlo", subject: "a", dismissed_at: "2026-11-13", note: "Visto" },
    { kind: "controlo", subject: "b", dismissed_at: "2026-11-13", note: "Justificado" },
    { kind: "prazo", subject: "c", dismissed_at: "2026-11-13" }];
  const lista = m.listaDeSinais(sinais, estados, "por_ver");
  assert.deepEqual(lista.visiveis.map((s) => s.id), ["c", "d"]);
  assert.equal(lista.contagens.emissao, 1);
  assert.equal(lista.contagens.anulados, 1);
  assert.equal(lista.estados.get("b"), "Justificado");
  assert.deepEqual(m.listaDeSinais(sinais, estados, "emissao").visiveis.map((s) => s.id), ["a"]);
  // O URL da ficha é opaco (idPublico): o nome/NIF não aparece.
  assert.match(m.ligacaoDoContrato("pf1", [contrato]), /^\/inquilinos\/i[0-9a-z]+$/);
  assert.equal(m.ligacaoDoContrato("desconhecido", [contrato]), undefined);
}

async function autorizacao() {
  for (const [role, isAdmin] of [["viewer", false], ["gestor", false], ["viewer", true]]) {
    let leituras = 0;
    const pagina = carregar("src/app/(app)/controlo/page.tsx", {
      "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
      "@/lib/data": { getSession: async () => ({ role, isAdmin }) },
      "@/lib/controlo-load": { carregarObservacoes: async () => { leituras++; } },
      "@/components/controlo/painel": { default: () => null },
      "@/components/controlo/carregar": { carregarControlo: async () => { leituras++; } },
    });
    await assert.rejects(() => pagina.default({ searchParams: Promise.resolve({}) }), /redirect:\//);
    assert.equal(leituras, 0);
  }
  let leituras = 0;
  const vazio = () => null;
  const pagina = carregar("src/app/(app)/controlo/page.tsx", {
    "next/navigation": { redirect: () => { throw new Error("redirect inesperado"); } },
    "@/lib/data": { getSession: async () => ({ role: "admin", isAdmin: true }) },
    "@/lib/controlo-load": { carregarObservacoes: async () => ({ tabelaEmFalta: true }) },
    "@/components/ui": { EmptyState: vazio },
    "@/components/controlo/painel": { default: () => null },
    "@/components/controlo/carregar": { carregarControlo: async () => { leituras++; } },
  });
  const resultado = await pagina.default({ searchParams: Promise.resolve({}) });
  assert.equal(resultado.type, vazio);
  assert.match(resultado.props.children, /depois de aplicar a migração e da primeira recolha/);
  assert.equal(leituras, 0);
}

controlo();
autorizacao().then(() => console.log("OK: Controlo, sinais, autorização e tabela em falta (dados sintéticos)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });

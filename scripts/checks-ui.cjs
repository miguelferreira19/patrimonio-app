const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

function encontrar(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? encontrar(p) : e.name.endsWith(".check.cjs") ? [p] : [];
  }).sort();
}

/** Cada check corre no seu processo: instala mocks próprios no loader de módulos. */
function correr(ficheiro) {
  return new Promise((resolver) => {
    const filho = spawn(process.execPath, [ficheiro], { stdio: ["ignore", "pipe", "pipe"] });
    let saida = "";
    for (const canal of [filho.stdout, filho.stderr]) canal.on("data", (d) => { saida += d; });
    filho.on("error", (erro) => resolver({ ok: false, saida: String(erro) }));
    filho.on("close", (codigo) => resolver({ ok: codigo === 0, saida }));
  });
}

async function executar(dir) {
  const checks = encontrar(dir);
  if (!checks.length) throw new Error("Nenhum check de componentes encontrado.");
  const porCorrer = [...checks];
  let falhas = 0;
  const trabalhador = async () => {
    for (let f = porCorrer.shift(); f; f = porCorrer.shift()) {
      const { ok, saida } = await correr(f);
      process.stdout.write(saida);
      if (!ok) { falhas++; console.error(`FALHOU: ${path.relative(dir, f)}`); }
    }
  };
  // Até 4 de cada vez: há mais equipas a correr checks no mesmo computador.
  await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, trabalhador));
  console.log(`\n${checks.length - falhas}/${checks.length} checks de componentes OK.`);
  if (falhas) process.exitCode = 1;
}

executar(path.join(__dirname, "../src/components")).catch((erro) => { console.error(erro); process.exitCode = 1; });

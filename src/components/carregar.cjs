// Carrega um módulo .ts/.tsx com mocks, para os checks de ecrã. Uso: carregar(ficheiro, mocks).
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const raiz = path.resolve(__dirname, "../..");
const cache = new Map();

/** Com mocks, a cache vale só para esta chamada: sem ela, cada módulo era compilado a cada import. */
function carregar(ficheiro, mocks = {}, feitos = Object.keys(mocks).length ? new Map() : cache) {
  const absoluto = path.join(raiz, ficheiro);
  if (feitos.has(absoluto)) return feitos.get(absoluto);
  const fonte = fs.readFileSync(absoluto, "utf8");
  const js = ts.transpileModule(fonte, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const modulo = { exports: {} };
  feitos.set(absoluto, modulo.exports); // antes de correr, como o Node: aguenta imports em círculo
  const importar = (nome) => {
    if (nome in mocks) return mocks[nome];
    if (!nome.startsWith(".") && !nome.startsWith("@/")) return require(nome);
    const destino = nome.startsWith("@/") ? path.join(raiz, "src", nome.slice(2)) :
      path.resolve(path.dirname(absoluto), nome);
    const ext = [".ts", ".tsx", "/index.ts"].find((e) => fs.existsSync(destino + e));
    return carregar(path.relative(raiz, destino + ext), mocks, feitos);
  };
  new Function("require", "module", "exports", js)(importar, modulo, modulo.exports);
  feitos.set(absoluto, modulo.exports);
  return modulo.exports;
}

module.exports = { carregar, raiz };

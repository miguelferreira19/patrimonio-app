// SSR com dados sintéticos; sem servidor Next nem sessão.
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const raiz = process.cwd();
const carregar = Module._load;
Module._load = function (nome, parent, main) {
  if (nome === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
  return carregar.call(this, nome.startsWith("@/") ? path.join(raiz, "src", nome.slice(2)) : nome, parent, main);
};
for (const extensao of [".ts", ".tsx"]) {
  require.extensions[extensao] = (modulo, ficheiro) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(ficheiro, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
      fileName: ficheiro,
    });
    modulo._compile(outputText, ficheiro);
  };
}
const html = (componente, props) => renderToStaticMarkup(React.createElement(componente, props)).replace(/[\u00a0\u202f]/g, " ");
const conta = (texto, padrao) => (texto.match(padrao) || []).length;
// A animação acaba em opacity 1: nunca no mesmo elemento que a opacidade de seleção.
const semChoque = (r) => require("node:assert/strict").doesNotMatch(r, /class="[^"]*(celula-in[^"]*opacity-45|opacity-45[^"]*celula-in)/);

module.exports = { html, conta, semChoque };

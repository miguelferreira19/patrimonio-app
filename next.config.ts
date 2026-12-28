import type { NextConfig } from "next";
import { SUPABASE_URL } from "./src/lib/env";

// Cabeçalhos de segurança (2026-10-03). Até aqui não havia nenhum: a app mostra NIFs,
// moradas e rendas de inquilinos e podia ser embebida num iframe alheio (clickjacking).
//
// O browser só fala com a própria app e com o Supabase (auth, Storage do arquivo). O INE
// e o Portal das Finanças são lidos no servidor ou abertos como links, e por isso não
// entram aqui.
//
// ponytail: `script-src 'unsafe-inline'` e não um nonce por pedido. O Next precisa de
// scripts inline para hidratar; com nonce, o middleware teria de o gerar e todas as
// páginas o propagar. As páginas são todas dinâmicas e o React escapa o que desenha, por
// isso o ganho seria pequeno para a complexidade. Se um dia entrar HTML de terceiros na
// app, o upgrade é o nonce (docs do Next: "Content Security Policy").
const dev = process.env.NODE_ENV === "development";
const supabase = new URL(SUPABASE_URL);

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${supabase.origin} wss://${supabase.host}${dev ? " ws:" : ""}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Cada equipa trabalha numa cópia dentro de .worktrees/ com o seu package-lock: sem isto o
  // Next escolhia a pasta de fora como raiz.
  outputFileTracingRoot: process.cwd(),
  // Rotas antigas que só redirecionavam: num sítio, em vez de um ficheiro de página cada
  // (PLANO_CLAREZA.md, Fase 7). /dinheiro e /relatorios ficam como páginas porque o destino
  // depende do separador pedido.
  async redirects() {
    return [
      { source: "/cobrancas/extrato", destination: "/rendas/extrato", permanent: true },
      { source: "/cobrancas/:id", destination: "/rendas/:id", permanent: true },
      { source: "/cobrancas", destination: "/rendas", permanent: true },
      { source: "/rentabilidade", destination: "/financas", permanent: true },
      { source: "/impostos", destination: "/financas?tab=impostos", permanent: false },
      { source: "/pagamentos", destination: "/rendas", permanent: false },
      { source: "/atrasos", destination: "/rendas", permanent: false },
      { source: "/carteira", destination: "/rendas", permanent: false },
      { source: "/fracoes", destination: "/imoveis", permanent: false },
      { source: "/irs", destination: "/impostos", permanent: false },
      { source: "/gestao", destination: "/tarefas", permanent: false },
      // Os casos de gestão deixaram de existir (reestruturação de 12/12/2026): tudo vai para as tarefas.
      { source: "/gestao/:id", destination: "/tarefas", permanent: false },
      { source: "/manutencao", destination: "/tarefas", permanent: false },
      { source: "/vagas", destination: "/tarefas", permanent: false },
      // Separadores da Rentabilidade e corpo dos Impostos (AUDITORIA_CLAREZA.md, ponto 4).
      // Eram rotas a sério, vivas ao mesmo tempo que os separadores que mostram o mesmo
      // ecrã: duas moradas para o mesmo conteúdo. Aqui, e não num `redirect()` de página,
      // porque com streaming esse devolve 200 e só se resolve no cliente.
      { source: "/mercado", destination: "/financas?tab=baratas", permanent: false },
      { source: "/despesas", destination: "/financas?tab=despesas", permanent: false },
      { source: "/analise", destination: "/financas?tab=projecao", permanent: false },
      { source: "/ano/:ano", destination: "/impostos?ano=:ano", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
};

export default nextConfig;

import { carregarControlo } from "@/components/controlo/carregar";
import { sinaisPorVer } from "@/components/controlo/modelo";
import { Figure, Linha, Seccao } from "@/components/kit";
import { carregarObservacoes } from "@/lib/controlo-load";
import { getSession } from "@/lib/data";
import { pode } from "@/lib/papeis";
import { getSnapshotComRaw } from "@/lib/portfolio";
import type { Role } from "@/lib/types";
import { pendentesDoMais, type Pendentes } from "./pendentes";

const GESTAO = [
  { href: "/tarefas", titulo: "Tarefas" },
  { href: "/contratos", titulo: "Contratos" },
  { href: "/arquivo", titulo: "Documentos" },
  { href: "/cartas", titulo: "Cartas" },
];
const ADMINISTRACAO = [
  { href: "/controlo", titulo: "Controlo" },
  { href: "/senhorios", titulo: "Senhorios" },
  { href: "/saude", titulo: "Saúde dos dados" },
  { href: "/admin", titulo: "Administração" },
];
/** Com pendentes, o toque abre logo a lista deles. */
const LISTA_DOS_PENDENTES: Partial<Record<string, string>> = { "/contratos": "/contratos?estado=desconhecido" };

function Lista({ itens, pendentes }: { itens: typeof GESTAO; pendentes: Pendentes }) {
  return <div className="divide-y divide-regua">{itens.map((item) => {
    const p = pendentes[item.href];
    return <Linha key={item.href} {...item} href={(p && LISTA_DOS_PENDENTES[item.href]) ?? item.href} valor={p && <Figure value={p.n} unit={p.unidade} escala="lg" />} />;
  })}</div>;
}

/** Sem `pendentes` é o menu nu: aparece logo e serve enquanto se conta. */
export function Menu({ role, pendentes = {}, falhou = false }: {
  role: Role; pendentes?: Pendentes; falhou?: boolean;
}) {
  const admin = ADMINISTRACAO.filter((i) => i.href !== "/controlo" || pode(role, "ver_controlo"));
  return <>
    <Seccao titulo="Gestão">
      <Lista itens={GESTAO} pendentes={pendentes} />
      {falhou && <p role="status" className="mt-2 text-sm text-tinta-2">Não foi possível contar os pendentes.</p>}
    </Seccao>
    {pode(role, "administrar") && <Seccao titulo="Administração"><Lista itens={admin} pendentes={pendentes} /></Seccao>}
  </>;
}

async function contar(): Promise<Pendentes> {
  const { supabase, role, isAdmin } = await getSession();
  const porVer = async () => {
    if (!isAdmin || !pode(role, "ver_controlo")) return 0;
    const lidas = await carregarObservacoes(supabase);
    if (lidas.tabelaEmFalta) return 0;
    const { sinais, estados } = await carregarControlo(lidas.observacoes);
    return sinaisPorVer(sinais, estados);
  };
  const [{ snap, raw }, sinais] = await Promise.all([getSnapshotComRaw(), porVer()]);
  return pendentesDoMais(snap, raw, isAdmin, sinais);
}

/** Uma falha a contar nunca tira o menu: é daqui que se chega a tudo o resto. */
export async function MenuComPendentes({ role }: { role: Role }) {
  try {
    return <Menu role={role} pendentes={await contar()} />;
  } catch (erro) {
    console.error("Pendentes do Mais:", erro instanceof Error ? erro.message : "erro desconhecido");
    return <Menu role={role} falhou />;
  }
}

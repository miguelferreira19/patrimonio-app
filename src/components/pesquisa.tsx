"use client";

// A PESQUISA GLOBAL (V4, REDESENHO.md §3.2): Ctrl K (ou Cmd K), ou a lupa.
// `<dialog>` nativo, como a Folha. O índice vive no módulo, comum às duas instâncias:
// pede-se quando o browser fica parado e vale 5 minutos.
import { useEffect, useId, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { Building2, FileText, Home, Search, User, X } from "lucide-react";
import { buttonClass, cn } from "./ui";
import { Money } from "./kit/money";
import { procurar, type ItemPesquisa, type TipoResultado } from "@/lib/portfolio/pesquisa";

const ICONE: Record<TipoResultado, typeof Home> = { predio: Building2, fracao: Home, inquilino: User, documento: FileText };
const URLS = { base: "/api/pesquisa", docs: "/api/pesquisa?docs=1" };
const VALIDADE = 5 * 60_000;

type Parte = keyof typeof URLS;
type Recurso = { itens: ItemPesquisa[] | null; falhou: boolean; em: number; pedido: Promise<void> | null };

const VAZIO: Recurso = { itens: null, falhou: false, em: 0, pedido: null };
const recursos: Record<Parte, Recurso> = { base: VAZIO, docs: VAZIO };
const ouvintes = new Set<() => void>();

export const indiceAtual = (parte: Parte) => recursos[parte];

function guardar(parte: Parte, mudanca: Partial<Recurso>) {
  recursos[parte] = { ...recursos[parte], ...mudanca };
  ouvintes.forEach((avisar) => avisar());
}

function subscrever(avisar: () => void) {
  ouvintes.add(avisar);
  return () => { ouvintes.delete(avisar); };
}

/** Um pedido de cada vez por parte. Uma falha não fica guardada nem apaga o que já havia,
 *  salvo sem sessão (403). Só se chama em efeitos e eventos, nunca no servidor. */
export function pedirIndice(parte: Parte): Promise<void> {
  const r = recursos[parte];
  if (r.pedido) return r.pedido;
  if (r.itens && !r.falhou && Date.now() - r.em < VALIDADE) return Promise.resolve();
  const pedido = fetch(URLS[parte])
    .then(async (resposta) => {
      if (!resposta.ok) throw resposta.status;
      guardar(parte, { itens: await resposta.json(), em: Date.now(), pedido: null });
    })
    .catch((motivo) => guardar(parte, { falhou: true, pedido: null, ...(motivo === 403 && { itens: null }) }));
  guardar(parte, { falhou: false, pedido });
  return pedido;
}

function pedirTudo() {
  void pedirIndice("base");
  void pedirIndice("docs");
}

const useRecurso = (parte: Parte) => useSyncExternalStore(subscrever, () => recursos[parte], () => VAZIO);

function usePrecarregar() {
  useEffect(() => {
    // O Safari não tem requestIdleCallback.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(pedirTudo);
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(pedirTudo, 1500);
    return () => window.clearTimeout(id);
  }, []);
}

/** Há duas instâncias; só a visível responde ao atalho. */
function useAtalho(compacta: boolean, abrir: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (window.matchMedia("(max-width: 767px)").matches !== compacta) return;
      if (document.querySelector("dialog[open], [aria-modal='true']")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        abrir();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
}

export function Pesquisa({ compacta }: { compacta?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  function abrir() {
    ref.current?.showModal();
    pedirTudo();
  }
  usePrecarregar();
  useAtalho(!!compacta, abrir);

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        onPointerEnter={pedirTudo}
        onFocus={pedirTudo}
        aria-label="Procurar na carteira"
        className={cn(
          "flex items-center gap-2 rounded-full border border-regua bg-papel text-[13px] text-tinta-3 transition-colors hover:border-regua-forte hover:text-tinta-2",
          compacta ? "size-11 justify-center" : "min-h-11 w-full justify-between px-3 py-2",
        )}
      >
        <span className="flex items-center gap-2">
          <Search size={15} />
          {!compacta && "Procurar…"}
        </span>
        {!compacta && <kbd className="rounded-md border border-regua-forte px-1.5 font-sans text-xs text-tinta-2">Ctrl K</kbd>}
      </button>
      <Janela janela={ref} />
    </>
  );
}

function Janela({ janela }: { janela: RefObject<HTMLDialogElement | null> }) {
  const router = useRouter();
  const id = useId();
  const base = useRecurso("base");
  const docs = useRecurso("docs");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const resultados = procurar([...(base.itens ?? []), ...(docs.itens ?? [])], q);
  useEffect(() => {
    document.getElementById(`${id}-r-${sel}`)?.scrollIntoView({ block: "nearest" });
  }, [sel, id]);

  const fechar = () => janela.current?.close();
  const ir = (item: ItemPesquisa) => { fechar(); router.push(item.href); };
  function teclas(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") setSel((s) => Math.min(s + 1, Math.max(0, resultados.length - 1)));
    else if (e.key === "ArrowUp") setSel((s) => Math.max(s - 1, 0));
    else if (e.key === "Enter" && resultados[sel]) ir(resultados[sel]);
    else return;
    e.preventDefault();
  }

  return (
    <dialog
      ref={janela}
      aria-label="Pesquisa da carteira"
      onClick={(e) => e.target === janela.current && fechar()}
      onClose={() => { setQ(""); setSel(0); }}
      className="mx-auto mt-[8vh] max-h-[84dvh] w-[min(560px,calc(100%-24px))] overflow-hidden rounded-2xl border border-regua bg-elevado p-0 text-tinta shadow-[0_24px_60px_-20px_rgba(15,21,23,0.45)] backdrop:bg-[rgba(15,21,23,0.35)] open:animate-modal-in"
    >
      <Campo q={q} lista={`${id}-lista`} ativo={resultados[sel] ? `${id}-r-${sel}` : undefined}
        onMudar={(v) => { setQ(v); setSel(0); }} onTecla={teclas} onFechar={fechar} />
      <Avisos base={base} docs={docs} total={resultados.length} />
      <ul id={`${id}-lista`} aria-label="Resultados da pesquisa" className="max-h-[50dvh] overflow-y-auto overscroll-contain p-2" role="listbox">
        <Mensagem base={base} docs={docs} q={q} total={resultados.length} />
        {resultados.map((r, i) => (
          <Resultado key={`${r.tipo}:${r.id}`} id={`${id}-r-${i}`} r={r} escolhido={i === sel}
            onEscolher={() => setSel(i)} onAbrir={() => ir(r)} />
        ))}
      </ul>
      <p className="hidden border-t border-regua px-4 py-3 text-xs text-tinta-3 md:block">Setas para escolher · Enter para abrir · Esc para fechar</p>
    </dialog>
  );
}

function Campo({ q, lista, ativo, onMudar, onTecla, onFechar }: {
  q: string; lista: string; ativo: string | undefined;
  onMudar: (q: string) => void; onTecla: (e: React.KeyboardEvent) => void; onFechar: () => void;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-regua px-4">
      <Search size={18} aria-hidden="true" className="shrink-0 text-tinta-3" />
      <input
        value={q}
        onChange={(e) => onMudar(e.target.value)}
        onKeyDown={onTecla}
        placeholder="Nome ou casa"
        aria-label="Procurar"
        role="combobox"
        aria-expanded={ativo !== undefined}
        aria-autocomplete="list"
        aria-controls={lista}
        aria-activedescendant={ativo}
        autoComplete="off"
        className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-tinta-3"
      />
      <button type="button" onClick={onFechar} aria-label="Fechar pesquisa" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-vellum"><X size={18} /></button>
    </div>
  );
}

function Avisos({ base, docs, total }: { base: Recurso; docs: Recurso; total: number }) {
  const falhou = base.falhou && !base.itens;
  return (
    <>
      <p role="status" className="sr-only">{falhou ? "Pesquisa indisponível" : !base.itens ? "A carregar pesquisa" : `${total} resultados`}</p>
      {falhou && (
        <div className="space-y-3 px-3 py-6 text-center">
          <p className="text-sm text-tinta">Não foi possível carregar a pesquisa.</p>
          <button type="button" onClick={pedirTudo} className={buttonClass({ variant: "outline" })}>Tentar de novo</button>
        </div>
      )}
      {!falhou && docs.falhou && !docs.itens && <p role="status" className="px-4 pt-3 text-xs text-tinta-2">Documentos indisponíveis</p>}
    </>
  );
}

function Mensagem({ base, docs, q, total }: { base: Recurso; docs: Recurso; q: string; total: number }) {
  const texto = !base.itens
    ? (base.falhou ? null : "A carregar…")
    : q.trim() === "" ? "Escreve um nome, uma rua ou um NIF."
      : total === 0 && !docs.itens && !docs.falhou ? "A carregar documentos…"
      : total === 0 ? "Sem resultados. Experimenta uma parte do nome ou o artigo matricial." : null;
  if (!texto || total > 0) return null;
  return <li role="presentation" className="px-3 py-6 text-center text-sm text-tinta-3">{texto}</li>;
}

export function Resultado({ r, id, escolhido, onEscolher, onAbrir }: {
  r: ItemPesquisa; id: string; escolhido: boolean; onEscolher: () => void; onAbrir: () => void;
}) {
  const Icone = ICONE[r.tipo];
  const { estado } = r;
  return (
    <li id={id} role="option" aria-selected={escolhido}>
      <button
        type="button"
        onMouseEnter={onEscolher}
        onClick={onAbrir}
        tabIndex={-1}
        className={cn("flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left", escolhido && "bg-vellum")}
      >
        <Icone size={16} aria-hidden="true" className="shrink-0 text-tinta-3" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words text-sm font-medium">{r.titulo}</span>
          <span className="block truncate text-xs text-tinta-3">{r.sub}</span>
        </span>
        {estado && (
          <span className="flex max-w-[40%] shrink-0 flex-col items-end text-right text-xs text-tinta-2">
            {estado.valor !== undefined && <Money value={estado.valor} tom="perda" escala="lg" />}
            <span className={cn(estado.tom === "perda" && "text-perda", estado.tom === "tinta" && "text-tinta")}>{estado.texto}</span>
            {estado.detalhe && <span>{estado.detalhe}</span>}
          </span>
        )}
      </button>
    </li>
  );
}

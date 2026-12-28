"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { marcarSinais } from "@/lib/actions/insights";
import { marcarEmBlocos } from "./modelo";

type Aviso = { texto: string; erro?: boolean };
type Nota = "Visto" | "Justificado";
const Avisar = createContext<(aviso: Aviso) => void>(() => {});

/** A mensagem vive acima dos grupos: depois de gravar, o grupo marcado desaparece de "Por ver". */
export function AvisoDoLote({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso>({ texto: "" });
  return <Avisar.Provider value={setAviso}>
    <p role="status" aria-live="polite"
      className={aviso.texto ? `text-sm font-semibold ${aviso.erro ? "text-perda" : "text-tinta"}` : "sr-only"}>
      {aviso.texto}
    </p>
    {children}
  </Avisar.Provider>;
}

/** Marcar vários não tem desfazer no ecrã: o primeiro toque só pede confirmação. */
export function BotoesDoGrupo({ ids }: { ids: string[] }) {
  const [confirmar, setConfirmar] = useState<Nota | null>(null);
  const [cancelada, setCancelada] = useState<Nota | null>(null);
  const [pendente, iniciar] = useTransition();
  const avisar = useContext(Avisar);
  if (ids.length < 2) return null;
  const como = (nota: Nota) => nota === "Visto" ? "vistos" : "justificados";

  function marcar(nota: Nota) {
    avisar({ texto: `A guardar ${ids.length} sinais.` });
    iniciar(async () => {
      const r = await marcarEmBlocos(ids, nota, marcarSinais);
      avisar(r.erro
        ? { texto: `Ficaram ${r.marcados} de ${ids.length} como ${como(nota)}. ${r.erro}`, erro: true }
        : { texto: `${r.marcados} sinais marcados como ${como(nota)}.` });
      setConfirmar(null);
    });
  }

  return <div className="flex flex-wrap gap-2 py-2">
    {confirmar ? <>
      <Button key="confirmar" type="button" size="sm" disabled={pendente} autoFocus
        onClick={() => marcar(confirmar)}>Confirmar: {ids.length} como {como(confirmar)}</Button>
      <Button key="cancelar" type="button" variant="outline" size="sm" disabled={pendente}
        onClick={() => { setCancelada(confirmar); setConfirmar(null); }}>Cancelar</Button>
    </> : (["Visto", "Justificado"] as const).map((nota) => <Button key={nota} type="button"
      variant="outline" size="sm" autoFocus={cancelada === nota} onClick={() => setConfirmar(nota)}>
      {nota === "Visto" ? "Marcar todos como vistos" : "Justificar todos"}
    </Button>)}
  </div>;
}

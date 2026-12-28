"use client";

import { useEffect } from "react";

/** Quem chega por `#contrato-<id>` encontra o bloco aberto. O contrato fica no endereço: corrigir o
 *  nome ou o NIF muda a chave da ficha, e sem ele a página refrescava para "não encontrado". */
export function AbrirNaAncora({ contrato }: { contrato: string | undefined }) {
  useEffect(() => {
    if (contrato) {
      const url = new URL(window.location.href);
      url.searchParams.set("contrato", contrato);
      window.history.replaceState(null, "", url);
    }
    const abrir = () => {
      const alvo = document.getElementById(window.location.hash.slice(1));
      if (!(alvo instanceof HTMLDetailsElement)) return;
      alvo.open = true;
      alvo.scrollIntoView();
    };
    abrir();
    window.addEventListener("hashchange", abrir);
    return () => window.removeEventListener("hashchange", abrir);
  }, [contrato]);
  return null;
}

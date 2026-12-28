"use client";

import { useEffect } from "react";

/** Quem chega por `#contrato-<id>` encontra o bloco aberto. */
export function AbrirNaAncora() {
  useEffect(() => {
    const abrir = () => {
      const alvo = document.getElementById(window.location.hash.slice(1));
      if (!(alvo instanceof HTMLDetailsElement)) return;
      alvo.open = true;
      alvo.scrollIntoView();
    };
    abrir();
    window.addEventListener("hashchange", abrir);
    return () => window.removeEventListener("hashchange", abrir);
  }, []);
  return null;
}

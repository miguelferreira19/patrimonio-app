import { cache } from "react";
import { createClient } from "./supabase/server";
import type { Role } from "./types";

/** Sessão + papel do utilizador atual (para uso nas páginas server).
 *
 *  Em `cache()` (2026-10-03): o layout e a página chamavam isto cada um por si, e cada
 *  chamada é um `getUser()` (pedido de rede ao Supabase Auth) mais uma leitura do perfil.
 *  Com o middleware eram TRÊS idas ao Auth por página; assim são duas, e o perfil lê-se
 *  uma vez. Sem argumentos de propósito, como o `getSnapshot`: é o que deixa o cache
 *  deduplicar dentro do mesmo pedido.
 *
 *  `perfilErro` existe para o layout: sem perfil legível a app cai para "leitura", e o
 *  utilizador tem de saber porquê. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let role: Role = "viewer";
  let perfilErro: { code: string; message: string } | null = null;
  if (user) {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (error) perfilErro = { code: error.code, message: error.message };
    if (profile?.role === "admin" || profile?.role === "gestor") role = profile.role;
  }
  return {
    supabase,
    user,
    role,
    isAdmin: role === "admin",
    isGestor: role === "admin" || role === "gestor",
    perfilErro,
  };
});

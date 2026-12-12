import { Button, Field, Input } from "@/components/ui";
import type { Minuta, MinutaDados } from "@/lib/minutas";
import { montarFolha } from "@/lib/minutas-folha";
import { FolhaDaCarta } from "./folha";
import type { QueryCarta } from "./dados";

export function PlanoAcordo({ query, hoje }: { query: QueryCarta; hoje: string }) {
  return <form method="get" className="space-y-3 rounded-2xl bg-carta p-4">
    <Field label="Número de prestações"><Input name="prestacoes" type="number" min={1} max={24}
      defaultValue={query.prestacoes ?? "3"} required className="min-h-11" /></Field>
    <Field label="Data da primeira prestação"><Input name="primeira" type="date"
      defaultValue={query.primeira ?? hoje} required className="min-h-11" /></Field>
    <Button type="submit">Recalcular acordo</Button>
  </form>;
}

export function LeituraCarta({ minuta, dados }: { minuta: Minuta; dados: MinutaDados }) {
  return <FolhaDaCarta folha={montarFolha(minuta, dados)} />;
}

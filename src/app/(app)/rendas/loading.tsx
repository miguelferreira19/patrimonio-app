// Esqueleto das Rendas: título, barra, pesquisa e linhas.
import { Esqueleto, Titulo, Traco } from "@/components/esqueleto";

export default function Loading() {
  return <div className="mx-auto w-full max-w-2xl">
    <Esqueleto>
      <Titulo sub={false} />
      <Traco className="h-3 w-full rounded-full" />
      <Traco className="h-11 w-full" />
      <div className="divide-y divide-regua">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex justify-between gap-4 py-4">
          <Traco className="h-9 w-48 max-w-full" />
          <Traco className="h-6 w-20" />
        </div>)}
      </div>
    </Esqueleto>
  </div>;
}

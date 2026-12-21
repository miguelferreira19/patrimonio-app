import { Cartao, Esqueleto, Titulo, Traco } from "@/components/esqueleto";

export default function Loading() {
  return <div className="mx-auto w-full max-w-2xl">
    <Esqueleto>
      <Titulo sub={false} />
      <Cartao className="space-y-2">
        <Traco className="h-9 w-40 max-w-full" />
        <Traco className="h-4 w-32" />
      </Cartao>
      <div className="divide-y divide-regua">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="space-y-2 py-3">
          <div className="flex justify-between gap-4"><Traco className="h-5 w-40" /><Traco className="h-5 w-16" /></div>
          <Traco className="h-3 w-2/3" />
        </div>)}
      </div>
      <Cartao><Traco className="h-32 w-full" /></Cartao>
    </Esqueleto>
  </div>;
}

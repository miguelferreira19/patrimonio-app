import { Cartao, Esqueleto, Titulo, Traco } from "@/components/esqueleto";

const Linhas = ({ n }: { n: number }) => <div className="divide-y divide-regua">
  {Array.from({ length: n }, (_, i) => <div key={i} className="space-y-2 py-3">
    <div className="flex justify-between gap-4"><Traco className="h-5 w-40" /><Traco className="h-5 w-16" /></div>
    <Traco className="h-3 w-2/3" />
  </div>)}
</div>;

export default function Loading() {
  return <div data-largo className="mx-auto w-full max-w-2xl lg:max-w-none">
    <Esqueleto>
      <Titulo sub={false} />
      <div className="grid gap-x-10 gap-y-7 lg:grid-cols-2 lg:items-start">
        <div className="space-y-7">
          <Cartao className="space-y-2">
            <Traco className="h-9 w-40 max-w-full" />
            <Traco className="h-4 w-32" />
          </Cartao>
          <Linhas n={5} />
          <Linhas n={3} />
        </div>
        <Cartao><Traco className="h-64 w-full" /></Cartao>
      </div>
    </Esqueleto>
  </div>;
}

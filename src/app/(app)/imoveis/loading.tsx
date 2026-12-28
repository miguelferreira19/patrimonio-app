// Esqueleto dos Imóveis: valor e mapa de um lado, filtros e lista de prédios do outro.
import { Esqueleto, Titulo, Traco } from "@/components/esqueleto";

export default function Loading() {
  return (
    <Esqueleto>
      <div data-largo className="mx-auto w-full max-w-2xl space-y-6 lg:max-w-none">
        <Titulo />
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <div className="space-y-6">
            <div className="h-36 rounded-[20px] bg-carta" />
            <div className="hidden aspect-[2/1] rounded-[20px] bg-carta md:block lg:aspect-[4/3]" />
          </div>
          <div className="space-y-4">
            <div className="flex gap-2 overflow-hidden">
              {[0, 1, 2, 3].map((i) => <Traco key={i} className="h-11 w-24 shrink-0 rounded-full" />)}
            </div>
            <div className="h-[560px] rounded-[20px] bg-carta" />
          </div>
        </div>
      </div>
    </Esqueleto>
  );
}

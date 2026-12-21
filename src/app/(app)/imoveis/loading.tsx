// Esqueleto dos Imóveis: título, valor total, mapa, pílulas e cartões de prédio.
import { Esqueleto, Titulo, Traco } from "@/components/esqueleto";

export default function Loading() {
  return (
    <Esqueleto>
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <Titulo />
        <div className="h-36 rounded-[20px] bg-carta" />
        <div className="h-56 rounded-[20px] bg-carta" />
        <div className="flex gap-2 overflow-hidden">
          {[0, 1, 2, 3].map((i) => <Traco key={i} className="h-11 w-24 shrink-0 rounded-full" />)}
        </div>
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-[20px] bg-carta" />)}
        </div>
      </div>
    </Esqueleto>
  );
}

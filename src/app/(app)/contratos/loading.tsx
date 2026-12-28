import { Cartao, Esqueleto, Titulo, Traco } from "@/components/esqueleto";

export default function Loading() {
  return <div className="mx-auto w-full max-w-2xl"><Esqueleto>
    <Titulo /><Traco className="h-11 w-full" />
    <Cartao><Traco className="h-64 w-full" /></Cartao>
  </Esqueleto></div>;
}

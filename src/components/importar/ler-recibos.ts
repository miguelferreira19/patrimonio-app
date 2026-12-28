import { parseSpreadsheetFile } from "@/lib/spreadsheet";
import { guessHeader, parseAmount, parseDateISO } from "@/lib/parse";
import type { LinhaRecibo } from "@/lib/import/plano";

/** As colunas do Portal são fixas, por isso reconhecem-se sozinhas. */
function colunas(h: string[]) {
  return {
    nContrato: guessHeader(h, ["n.º de contrato", "nº de contrato", "contrato"]),
    nRecibo: guessHeader(h, ["n.º de recibo", "nº de recibo", "recibo"]),
    matriz: guessHeader(h, ["imóvel", "imovel"]),
    locatario: guessHeader(h, ["locatário", "locatario", "inquilino"]),
    dataInicio: guessHeader(h, ["data de início", "data de inicio", "início", "inicio"]),
    dataFim: guessHeader(h, ["data de fim", "fim"]),
    dataRecibo: guessHeader(h, ["data de recebimento", "data do recibo", "recebimento"]),
    valor: guessHeader(h, ["valor"]),
    recebida: guessHeader(h, ["importância recebida", "importancia recebida", "recebida"]),
    estado: guessHeader(h, ["estado"]),
  };
}

export async function lerRecibos(file: File): Promise<LinhaRecibo[]> {
  const sheet = await parseSpreadsheetFile(file);
  const col = colunas(sheet.headers);
  const emFalta = (["nContrato", "nRecibo", "matriz", "valor"] as const).filter((k) => !col[k]);
  if (emFalta.length > 0) {
    throw new Error(`Não reconheci as colunas: ${emFalta.join(", ")}. É mesmo o ListaRecibos do Portal?`);
  }
  return sheet.rows.map((r) => ({
    nContrato: String(r[col.nContrato] ?? "").trim(),
    nRecibo: String(r[col.nRecibo] ?? "").trim(),
    matriz: String(r[col.matriz] ?? "").trim(),
    locatario: col.locatario ? String(r[col.locatario] ?? "").trim() : null,
    dataInicio: parseDateISO(r[col.dataInicio]),
    dataFim: parseDateISO(r[col.dataFim]),
    dataRecibo: col.dataRecibo ? parseDateISO(r[col.dataRecibo]) : null,
    valor: parseAmount(r[col.valor]),
    importanciaRecebida: col.recebida ? parseAmount(r[col.recebida]) : null,
    estado: col.estado ? String(r[col.estado] ?? "").trim() : "Emitido",
  }));
}

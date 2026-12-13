// Guardas de entrada das server actions (2026-10-03). Módulo PURO.
//
// Só o admin escreve, por isso isto não é uma questão de segurança: é de integridade. Um
// formulário com um bug, ou um número mal lido, gravava `NaN`, uma renda negativa ou uma
// quota de 250% sem que a BD se queixasse (as colunas são `numeric` sem CHECK), e esse
// valor seguia direto para o Anexo F e para o AIMI.
//
// ponytail: guardas à mão em vez de zod. São seis formas de dados; uma dependência nova
// para isto pesava mais do que o código que substitui.


/** Lança com uma mensagem que o utilizador lê tal e qual (`fail()` passa-a ao formulário). */
export function exigir(cond: unknown, mensagem: string): asserts cond {
  if (!cond) throw new Error(mensagem);
}

export function eNumero(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** `YYYY-MM-DD` de um dia que existe (2026-02-30 não passa). */
export function eData(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Soma das quotas pode ficar ABAIXO de 100 (compropriedade fora da família, o tio
 *  Ilídio sem exports: CLAUDE.md, "o que NÃO é anomalia"), mas nunca acima. */
export function validarTitulares(owners: Array<{ landlord_id: string; quota: number }>): void {
  const ids = new Set<string>();
  let soma = 0;
  for (const o of owners) {
    exigir(o.landlord_id, "Há um proprietário por escolher.");
    exigir(!ids.has(o.landlord_id), "O mesmo senhorio aparece duas vezes nos proprietários.");
    ids.add(o.landlord_id);
    exigir(
      eNumero(o.quota) && o.quota > 0 && o.quota <= 100,
      "Cada quota tem de estar entre 0 e 100%.",
    );
    soma += o.quota;
  }
  // Tolerância de um cêntimo de ponto: 33,33 × 3 é 99,99, e 33,34 + 33,33 × 2 é 100,00.
  exigir(soma <= 100.01, `As quotas somam ${Math.round(soma * 100) / 100}%, mais do que 100%.`);
}

export function validarContrato(c: {
  tenant_name: string;
  rent: number;
  due_day: number;
  start_date?: string | null;
  end_date?: string | null;
}): void {
  exigir(c.tenant_name?.trim(), "Falta o nome do inquilino.");
  exigir(eNumero(c.rent) && c.rent >= 0, "A renda tem de ser um valor igual ou acima de zero.");
  exigir(
    Number.isInteger(c.due_day) && c.due_day >= 1 && c.due_day <= 28,
    "O dia de vencimento tem de estar entre 1 e 28.",
  );
  exigir(!c.start_date || eData(c.start_date), "A data de início não é uma data válida.");
  exigir(!c.end_date || eData(c.end_date), "A data de fim não é uma data válida.");
  exigir(
    !c.start_date || !c.end_date || c.end_date >= c.start_date,
    "A data de fim é anterior à de início.",
  );
}

export function validarAtualizacaoRenda(u: { new_rent: number; effective_date: string }): void {
  exigir(eNumero(u.new_rent) && u.new_rent > 0, "A nova renda tem de ser acima de zero.");
  exigir(eData(u.effective_date), "A data de efeito não é uma data válida.");
}

/** Área e VPT: ou não vêm, ou são positivos. */
export function validarPositivoOpcional(v: number | null | undefined, campo: string): void {
  exigir(v == null || (eNumero(v) && v > 0), `${campo} tem de ser um valor acima de zero.`);
}

/** IBAN sem espaços e em maiúsculas. */
export function normalizarIban(v: string): string {
  return v.replace(/\s+/g, "").toUpperCase();
}

/** Estrutura + mod-97 (ISO 13616); IBAN português tem 25 caracteres. */
export function ibanValido(v: string): boolean {
  const s = normalizarIban(v);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s) || (s.startsWith("PT") && s.length !== 25)) return false;
  let resto = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) {
    resto = Number.parseInt(c, 36) < 10 ? (resto * 10 + Number(c)) % 97 : (resto * 100 + Number.parseInt(c, 36)) % 97;
  }
  return resto === 1;
}

/** Vazio dá null; inválido lança com mensagem para o utilizador. */
export function validarIban(v: string | null | undefined): string | null {
  const s = normalizarIban(v ?? "");
  if (!s) return null;
  exigir(ibanValido(s), "O IBAN não é válido. Confirma os dígitos.");
  return s;
}

/** Morada do remetente: texto curto, até 200 caracteres; vazio dá null. */
export function validarMorada(v: string | null | undefined): string | null {
  const s = (v ?? "").replace(/\s*\n\s*/g, ", ").trim();
  exigir(s.length <= 200, "A morada tem de ter no máximo 200 caracteres.");
  return s || null;
}

export function fmtIban(s: string): string {
  return s.replace(/(.{4})/g, "$1 ").trim();
}

/** PT50 •••• •••• 1234, para leitura no ecrã. */
export function mascararIban(s: string): string {
  return `${s.slice(0, 4)} •••• •••• ${s.slice(-4)}`;
}

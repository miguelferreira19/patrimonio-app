// Self-check de validar.ts. Corre com `npm run check`.
import assert from "node:assert/strict";
import {
  eData,
  fmtIban,
  ibanValido,
  mascararIban,
  validarIban,
  validarMorada,
  validarAtualizacaoRenda,
  validarContrato,
  validarTitulares,
} from "./validar";

// A. Datas: só dias que existem.
assert.equal(eData("2026-10-03"), true);
assert.equal(eData("2026-02-30"), false);
assert.equal(eData("03/10/2026"), false);
assert.equal(eData(""), false);

// B. Quotas: abaixo de 100 é legítimo (compropriedade fora da família), acima não.
validarTitulares([{ landlord_id: "a", quota: 50 }]);
validarTitulares([
  { landlord_id: "a", quota: 33.33 },
  { landlord_id: "b", quota: 33.33 },
  { landlord_id: "c", quota: 33.34 },
]);
assert.throws(() => validarTitulares([{ landlord_id: "a", quota: 60 }, { landlord_id: "b", quota: 60 }]), /120%/);
assert.throws(() => validarTitulares([{ landlord_id: "a", quota: Number.NaN }]), /entre 0 e 100/);
assert.throws(() => validarTitulares([{ landlord_id: "a", quota: 0 }]), /entre 0 e 100/);
assert.throws(
  () => validarTitulares([{ landlord_id: "a", quota: 50 }, { landlord_id: "a", quota: 50 }]),
  /duas vezes/,
);

// C. Contrato: o NaN que um formulário partido mandava, e datas trocadas.
const base = { tenant_name: "Ana", rent: 850, due_day: 8 };
validarContrato(base);
validarContrato({ ...base, start_date: "2024-01-01", end_date: null });
assert.throws(() => validarContrato({ ...base, rent: Number.NaN }), /renda/);
assert.throws(() => validarContrato({ ...base, rent: -1 }), /renda/);
assert.throws(() => validarContrato({ ...base, due_day: 31 }), /vencimento/);
assert.throws(() => validarContrato({ ...base, tenant_name: "  " }), /inquilino/);
assert.throws(
  () => validarContrato({ ...base, start_date: "2025-01-01", end_date: "2024-01-01" }),
  /anterior/,
);

// D. Atualizações de renda.
validarAtualizacaoRenda({ new_rent: 868.7, effective_date: "2026-11-01" });
assert.throws(() => validarAtualizacaoRenda({ new_rent: 0, effective_date: "2026-11-01" }), /acima de zero/);

// E. IBAN (de ensaio): mod-97, espaços/minúsculas normalizados, vazio dá null.
const IBAN = "PT50000201231234567890154";
assert.equal(ibanValido(IBAN), true);
assert.equal(validarIban("pt50 0002 0123 1234 5678 9015 4"), IBAN);
assert.equal(validarIban("  "), null);
assert.equal(validarIban(null), null);
assert.equal(ibanValido("PT50000201231234567890155"), false); // dígito trocado
assert.equal(ibanValido("PT5000020123123456789015"), false); // PT tem 25 caracteres
assert.equal(ibanValido("GB82WEST12345698765432"), true); // exemplo público da norma
assert.throws(() => validarIban("PT50 0002 0123 1234 5678 9015 5"), /IBAN não é válido/);
assert.throws(() => validarIban("abc"), /IBAN não é válido/);
assert.equal(fmtIban(IBAN), "PT50 0002 0123 1234 5678 9015 4");
assert.equal(mascararIban(IBAN), "PT50 •••• •••• 0154");

// F. Morada: até 200 caracteres, quebras de linha viram vírgulas, vazio dá null.
assert.equal(validarMorada("Rua de Ensaio, 2\n1000-001 Lisboa"), "Rua de Ensaio, 2, 1000-001 Lisboa");
assert.equal(validarMorada("   "), null);
assert.throws(() => validarMorada("x".repeat(201)), /200 caracteres/);

console.log("validar.check.ts: OK (A, B, C, D, E, F)");

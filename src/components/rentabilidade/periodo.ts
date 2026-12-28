/** Sem `de` nem `ate`, as Despesas abrem no ano corrente: inteiro, porque as
 *  despesas anuais têm data de 31-12. O mês corrente abria quase sempre a zero. */
export function periodoDasDespesas<T extends { de?: string; ate?: string }>(q: T, hoje: string): T {
  return q.de || q.ate ? q : { ...q, de: `${hoje.slice(0, 4)}-01`, ate: `${hoje.slice(0, 4)}-12` };
}

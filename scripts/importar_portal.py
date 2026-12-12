"""Import dos contratos e do património lidos do Portal (dados/<Conta>/contratos.json e
portal_patrimonio.json) para a base. Numa só transação; --seco reverte.

Nunca cria nem apaga contratos ou frações: só atualiza os que já existem.
Uso: python scripts/importar_portal.py <Conta> [--seco]
"""
import json
import os
import sys
from fractions import Fraction
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / 'dados'
sys.path.insert(0, str(DATA))

# Imposto do Selo: categoria e origem aceites pelos CHECK de expenses (bloco do Portal em reforma.sql).
SELO_CATEGORIA = 'selo'
SELO_ORIGEM = 'portal'
VPT_SUSPEITO = 50  # razão novo/atual acima da qual o valor parece estar noutra unidade


def rotulo(v):
    """(código, label) de um campo {codigo, label} do Portal (ou texto simples)."""
    if isinstance(v, dict):
        return (v.get('codigo'), v.get('label'))
    return (str(v), None) if v not in (None, '') else (None, None)


def extrair_campos(numero: str, estado_lista, contrato: dict) -> dict:
    locs = [x for x in contrato.get('locatarios') or [] if isinstance(x, dict)]
    nifs = [str(x['nif']) for x in locs if x.get('nif')]
    cod, lab = rotulo(contrato.get('finalidadeContrato'))
    ret = rotulo(locs[0].get('retencao')) if locs else (None, None)
    est = rotulo(contrato.get('estado') or estado_lista)
    versao = contrato.get('versao')
    return {'numero': numero, 'nif': ' / '.join(nifs) or None, 'purpose': cod, 'purpose_label': lab or cod,
            'retencao': ret[1] or ret[0], 'versao': int(versao) if str(versao).isdigit() else None,
            'estado': est[1] or est[0],
            'liquidacoes': [x for x in contrato.get('liquidacoes') or [] if isinstance(x, dict)]}


def normalizar(chave: str) -> str:
    return chave.replace('º', '').replace('ª', '').replace(' ', '').upper()


def codigo_freguesia(p: dict) -> str:
    return f"{str(p.get('distrito')):0>2}{str(p.get('concelho')):0>2}{str(p.get('freguesia')):0>2}"


def chave_matriz(p: dict) -> str:
    """DDCCFF-U-ARTIGO[-FRACAO], como properties.matriz_article, normalizada."""
    base = f"{codigo_freguesia(p)}-{p.get('tipo')}-{p.get('artigo')}"
    return normalizar(base + (f"-{p['fraccao']}" if (p.get('fraccao') or '').strip() else ''))


def vpt_inteiro(p: dict):
    """valor vem em cêntimos e já multiplicado pela quota: VPT inteiro = valor / 100 / quota."""
    try:
        q = Fraction(str(p['quotaParte']).strip())
        return round(float(p['valor']) / 100 / float(q), 2) if q > 0 else None
    except (KeyError, ValueError, TypeError, ZeroDivisionError):
        return None


def chave_unica(patrimonio: list[dict]) -> dict:
    por = {}
    for p in patrimonio:
        por.setdefault(chave_matriz(p), []).append(p)
    return {k: v[0] for k, v in por.items() if len(v) == 1}


def euros(centimos):
    return None if centimos is None else round(centimos / 100, 2)


def selo_linhas(campos: dict) -> list[dict]:
    out = []
    for liq in campos['liquidacoes']:
        n, data = liq.get('numero'), liq.get('dataLiquidacao')
        valor = liq.get('numericValorPagamento')
        if valor is None:
            valor = str(liq.get('valorPagamento') or '').replace('€', '').replace(' ', '').replace('.', '').replace(',', '.') or None
        if n is not None and data and valor is not None:
            out.append({'chave': f"Imposto do Selo (liquidação {n}, contrato {campos['numero']})",
                        'data': str(data)[:10], 'valor': float(valor)})
    return out


def executar(pasta: str, seco: bool) -> dict | None:
    d = (DATA / pasta).resolve()
    if d.parent != DATA.resolve() or not (d / 'contratos.json').is_file():
        return None
    cache = json.loads((d / 'contratos.json').read_text(encoding='utf-8'))
    pf = d / 'portal_patrimonio.json'
    patrimonio = json.loads(pf.read_text(encoding='utf-8')) if pf.is_file() else []
    campos = [extrair_campos(n, e.get('estado'), e['contrato']) for n, e in cache.items() if e.get('contrato')]
    import psycopg
    from psycopg.types.json import Jsonb
    st = dict.fromkeys(('detalhes', 'contratos_atualizados', 'sem_contrato_na_app', 'sem_nif', 'sem_finalidade',
                        'patrimonio', 'vpt_atualizados', 'vpt_suspeitos', 'selo_por_lancar', 'selo_lancado'), 0)
    unicos = chave_unica(patrimonio)
    with psycopg.connect(os.environ['SUPABASE_DB_URL'], connect_timeout=15) as con:
        with con.transaction(force_rollback=seco), con.cursor() as cur:
            cur.execute("set local statement_timeout='60s'")
            for c in campos:
                e = cache[c['numero']]
                cur.execute('insert into public.pf_contract_details (pf_contract_no, account, versao, estado, raw, lido_em) '
                            'values (%s,%s,%s,%s,%s, now()) on conflict (pf_contract_no, account) do update set '
                            'versao=excluded.versao, estado=excluded.estado, raw=excluded.raw, lido_em=now()',
                            (c['numero'], pasta, c['versao'], c['estado'], Jsonb(e['contrato'])))
                cur.execute('update public.contracts set tenant_nif=coalesce(%s,tenant_nif), purpose=coalesce(%s,purpose), '
                            'purpose_label=coalesce(%s,purpose_label), withholding_regime=coalesce(%s,withholding_regime), '
                            'pf_version=coalesce(%s,pf_version), pf_state=coalesce(%s,pf_state) where pf_contract_no=%s',
                            (c['nif'], c['purpose'], c['purpose_label'], c['retencao'], c['versao'], c['estado'], c['numero']))
                st['detalhes'] += 1
                st['contratos_atualizados'] += cur.rowcount
                st['sem_contrato_na_app'] += cur.rowcount == 0
                st['sem_nif'] += c['nif'] is None
                st['sem_finalidade'] += c['purpose'] is None
                for s in selo_linhas(c):
                    if SELO_CATEGORIA is None:
                        st['selo_por_lancar'] += 1
                        continue
                    cur.execute('insert into public.expenses (property_id, expense_date, category, amount, description, origem) '
                                'select c.property_id, %s, %s, %s, %s, %s from public.contracts c where c.pf_contract_no=%s '
                                'and not exists (select 1 from public.expenses x where x.description=%s)',
                                (s['data'], SELO_CATEGORIA, s['valor'], s['chave'], SELO_ORIGEM, c['numero'], s['chave']))
                    st['selo_lancado'] += cur.rowcount
            for p in patrimonio:
                cur.execute('insert into public.pf_properties (account, artigo, fraccao, freguesia, tipo, quota, valor, '
                            'valor_inicial, ano_inscricao, raw, lido_em) values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, now()) '
                            'on conflict (account, freguesia, tipo, artigo, fraccao) do update set quota=excluded.quota, '
                            'valor=excluded.valor, valor_inicial=excluded.valor_inicial, ano_inscricao=excluded.ano_inscricao, '
                            'raw=excluded.raw, lido_em=now()',
                            (pasta, str(p.get('artigo')), (p.get('fraccao') or '').strip(), codigo_freguesia(p), str(p.get('tipo')),
                             (p.get('quotaParte') or '').strip(), euros(p.get('valor')), euros(p.get('valorInicial')),
                             p.get('anoInscricaoMatriz'), Jsonb(p)))
                st['patrimonio'] += 1
            cur.execute('select id, vpt, matriz_article from public.properties')
            na_app = {}
            for i, vpt, m in cur.fetchall():
                na_app.setdefault(normalizar(m or ''), []).append((i, vpt))
            for k, p in unicos.items():
                novo, linhas = vpt_inteiro(p), na_app.get(k, [])
                if novo is None or len(linhas) != 1 or (linhas[0][1] is not None and round(float(linhas[0][1]), 2) == novo):
                    continue
                atual = float(linhas[0][1] or 0)
                if atual and not (1 / VPT_SUSPEITO < novo / atual < VPT_SUSPEITO):
                    st['vpt_suspeitos'] += 1
                    continue
                cur.execute('update public.properties set vpt=%s where id=%s', (novo, linhas[0][0]))
                st['vpt_atualizados'] += 1
    return st


def autoteste() -> None:
    cont = {'versao': 3, 'finalidadeContrato': {'codigo': 'H_PERM', 'label': 'Habitação permanente'},
            'locatarios': [{'nif': '111', 'retencao': {'codigo': 'R', 'label': 'Retenção 25%', 'taxa': 25}}, {'nif': '222'}],
            'liquidacoes': [{'numero': 'L1', 'dataLiquidacao': '2024-01-05T00:00', 'numericValorPagamento': 12.5},
                            {'numero': 'L2', 'dataLiquidacao': '2024-02-01', 'valorPagamento': '1.234,50 €'}, {'numero': None}]}
    c = extrair_campos('9', {'codigo': 'ACTIVO'}, cont)
    assert (c['nif'], c['purpose'], c['purpose_label'], c['retencao'], c['versao'], c['estado']) == \
        ('111 / 222', 'H_PERM', 'Habitação permanente', 'Retenção 25%', 3, 'ACTIVO'), c
    assert [x['valor'] for x in selo_linhas(c)] == [12.5, 1234.5] and selo_linhas(c)[0]['data'] == '2024-01-05'
    assert extrair_campos('1', None, {'finalidadeContrato': {'codigo': 'NH'}})['purpose'] == 'NH'
    p = {'distrito': '18', 'concelho': '23', 'freguesia': '41', 'tipo': 'U', 'artigo': '2306', 'fraccao': '1º FDT',
         'quotaParte': ' 1/2', 'valor': 3396449}
    assert chave_matriz(p) == '182341-U-2306-1FDT' == normalizar('182341-U-2306-1ºFDT')
    assert vpt_inteiro(p) == 67928.98
    assert chave_matriz({**p, 'fraccao': ' '}) == '182341-U-2306'
    assert list(chave_unica([p, dict(p)])) == [] and list(chave_unica([p])) == ['182341-U-2306-1FDT']
    print('autoteste importar_portal OK.')


if __name__ == '__main__':
    if sys.argv[1:] == ['--autoteste']:
        autoteste()
    elif len(sys.argv) in (2, 3) and (len(sys.argv) == 2 or sys.argv[2] == '--seco'):
        from dotenv import load_dotenv
        load_dotenv(DATA / '.env')
        print(executar(sys.argv[1], len(sys.argv) == 3))
    else:
        raise SystemExit('Uso: python scripts/importar_portal.py <Conta> [--seco] | --autoteste')

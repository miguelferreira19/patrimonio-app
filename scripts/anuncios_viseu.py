"""Calcula os números dos anúncios usados em src/lib/portfolio/mercado-viseu.ts.

Uso: python scripts/anuncios_viseu.py <caminho do viseu.json>
Só lê, e só escreve no ecrã a variação e as medianas: nem anúncios, nem moradas.
"""
import json
import statistics
import sys


def quartis(anuncios):
    distintos = {(a["preco_pedido"], a["area_total"], a["tipologia"]) for a in anuncios}
    return statistics.quantiles([p / m2 for p, m2, _ in distintos], n=4), len(distintos)


dados = json.load(open(sys.argv[1], encoding="utf-8"))
usados = [a for a in dados["anuncios"] if a["negocio"] == "comprar" and a["tipo"] == "apartamento"
          and a["novo"] is False and not a["saiu"] and a["area_total"] and a["preco_pedido"]]
(p25, meio, p75), n = quartis([a for a in usados if a["ano"] and 1970 <= int(a["ano"]) < 2015])
assert n >= 15, "amostra curta de mais"
print(f"VARIACAO: baixo {p25 / meio:.2f}, alto {p75 / meio:.2f}, amostra {n}")
loja = next(r for r in dados["resumo"] if r["negocio"] == "comprar" and r["tipo"] == "loja"
            and r["novo"] is False and not r["tipologia"] and not r["freguesia"])
print("LOJAS_PEDIDO:", loja["preco_pedido_m2_total"], "amostra", loja["n_m2_total"], "| recolha", dados["ultima_recolha"])

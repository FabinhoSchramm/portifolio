"""Gera en.html a partir de index.html, com os textos de traducoes.py.

    python tools/ingles.py

Para com erro se uma frase mudou no português e ficou sem tradução.
"""
import re
import sys
from pathlib import Path

from traducoes import HTML, IGUAIS, TEXTOS

RAIZ = Path(__file__).parent.parent


def trocar(html, antes, depois, frase):
    if antes not in html:
        sys.exit(f"não achei: {frase}")
    return html.replace(antes, depois)


def textos(html):
    corpo = html.split("<body>")[1]
    return {texto.strip() for texto in re.findall(r">([^<>]+)<", corpo) if texto.strip()}


def traduzir(portugues):
    html = portugues
    for pt, en in HTML:
        html = trocar(html, pt, en, pt)
    for pt, en in TEXTOS:
        html = trocar(html, f">{pt}<", f">{en}<", pt)
    faltam = sorted((textos(html) & textos(portugues)) - IGUAIS)
    if faltam:
        sys.exit("sem tradução:\n  " + "\n  ".join(faltam))
    return html


if __name__ == "__main__":
    portugues = (RAIZ / "index.html").read_text(encoding="utf8")
    (RAIZ / "en.html").write_text(traduzir(portugues), encoding="utf8", newline="\n")
    print("en.html gerado")

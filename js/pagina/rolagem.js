import { limita } from "../comum/numeros.js";

const raiz = document.documentElement;
const fundo = document.querySelector("#fundo");

export const cenas = [...document.querySelectorAll("[data-cena]")].map((el) => ({
  el,
  nome: el.dataset.cena,
  texto: el.querySelector(".txt"),
  titulo: el.querySelector("h1"),
  passos: [...el.querySelectorAll("[data-passos] li")],
  ini: 0,
  fim: 0,
}));
export const folha = { el: document.querySelector("#trajetoria"), nome: "trajetoria", ini: 0, fim: 0 };
export const pagina = { y: scrollY, altura: 1, total: 1 };

const topoDe = (el) => el.getBoundingClientRect().top + scrollY;

export function medir() {
  // no celular a barra de endereço muda innerHeight no meio da rolagem; a camada fixa (100lvh) não muda
  pagina.altura = fundo.offsetHeight || innerHeight;
  raiz.classList.toggle("baixa", innerWidth <= 800 && cenas[0].texto.offsetHeight <= 740);
  pagina.total = Math.max(1, raiz.scrollHeight - pagina.altura);
  for (const cena of cenas) {
    cena.ini = topoDe(cena.el);
    cena.fim = Math.max(cena.ini, cena.ini + cena.el.offsetHeight - pagina.altura);
  }
  folha.ini = topoDe(folha.el);
  folha.fim = folha.ini + folha.el.offsetHeight;
}

// Cena atual (i), próxima (j), mistura entre as duas e progresso (p) dentro da atual.
export function localizar(y) {
  let i = 0;
  while (i < cenas.length - 1 && y >= cenas[i + 1].ini) i++;
  const atual = cenas[i];
  const seguinte = cenas[i + 1];
  return {
    i,
    j: seguinte ? i + 1 : i,
    mistura: seguinte && y > atual.fim ? limita((y - atual.fim) / (seguinte.ini - atual.fim)) : 0,
    passou: Math.max(0, y - atual.ini) / pagina.altura,
    p: atual.fim > atual.ini ? limita((y - atual.ini) / (atual.fim - atual.ini)) : 0,
  };
}

export function secaoAtual() {
  const meio = pagina.y + pagina.altura / 2;
  if (meio >= folha.ini && meio < folha.fim) return folha.nome;
  return cenas.findLast((cena) => cena.ini <= meio)?.nome;
}

medir();
new ResizeObserver(medir).observe(document.body);
addEventListener("resize", medir);

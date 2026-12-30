import * as T from "three";
import { fala } from "../comum/idioma.js";
import { limita } from "../comum/numeros.js";
import { U } from "./uniformes.js";

const CUSTODIA = fala(
  ["Aguardando coleta", "Coletado", "Lacrado", "Em trânsito", "Recebido", "Em custódia"],
  ["Awaiting collection", "Collected", "Sealed", "In transit", "Received", "In custody"],
);

// ponto: posição no mundo; haste: altura em pixels (hasteCel nas telas em pé);
// aPartirDe: progresso da cena em que aparece; valor: texto recalculado a cada quadro.
const ETIQUETAS = [
  {
    cena: "custodia", ponto: [0, 1.4, 0.15], haste: 70, hasteCel: 40,
    texto: fala("Situação do vestígio", "Evidence status"),
    valor: ({ progresso }) => CUSTODIA[limita(Math.floor((progresso - 0.08) / 0.192) + 1, 0, 5)],
  },
  {
    cena: "telemetria", ponto: [0, 1.4, 0.15], haste: 50, hasteCel: 40, esquerda: true,
    texto: "GPS", titulo: fala("25,4297 S", "25.4297 S"),
  },
  {
    cena: "telemetria", ponto: [-0.2, 0.72, -1.45], haste: 128, hasteCel: 74,
    texto: "RPM",
    valor: ({ vel }) => Math.round((900 + vel * 95) / 10) * 10,
  },
  {
    cena: "telemetria", ponto: [0.35, 0.72, -0.75], haste: 170, hasteCel: 132,
    texto: "OBD-II",
    valor: ({ vel }) => `${Math.round(vel * 3.6)} km/h`,
  },
  {
    cena: "telemetria", ponto: [0.4, 0.45, -1.95], haste: 60, soPc: true, esquerda: true,
    texto: fala("Temperatura", "Temperature"),
    valor: ({ agora }) => `${88 + Math.round(Math.sin(agora * 0.4) * 2)} °C`,
  },
  { cena: "sigma", ponto: [0, 1.3, 0], haste: 56, classe: "livre", titulo: fala("Disponível", "Available") },
  { cena: "sigma", ponto: [2.75, 1.3, 6.1], haste: 44, classe: "uso", titulo: fala("Emprestado", "On loan") },
  { cena: "sigma", ponto: [-2.75, 1.3, 0], haste: 44, classe: "oficina", titulo: fala("Em manutenção", "In maintenance") },
  {
    cena: "sinapsi", ponto: [0, 1.4, 0.15], haste: 56, hasteCel: 34, aPartirDe: 0.12,
    titulo: fala("Exame agendado", "Exam scheduled"),
  },
  {
    cena: "geocode", ponto: [0, 1.4, 0], haste: 84,
    texto: fala("25,4297 S, 49,2719 O", "25.4297 S, 49.2719 W"),
    valor: ({ progresso }) =>
      progresso > 0.3
        ? fala("Praça Tiradentes, Centro", "Praça Tiradentes, Downtown")
        : fala("buscando endereço", "looking up address"),
  },
];

const TOPO = 68;
const BORDA = 12;

function criarElemento({ classe = "", haste, titulo = "", texto = "" }) {
  const raiz = document.createElement("div");
  const linha = document.createElement("i");
  const cartao = document.createElement("p");
  const legenda = document.createElement("span");
  const destaque = document.createElement("b");
  raiz.className = `et ${classe}`;
  raiz.style.setProperty("--h", `${haste}px`);
  legenda.textContent = texto;
  destaque.textContent = titulo;
  cartao.append(legenda, destaque);
  raiz.append(linha, cartao);
  return { raiz, cartao, destaque };
}

export function criarEtiquetas(caixa) {
  const etiquetas = ETIQUETAS.map((dados) => ({ ...dados, ...criarElemento(dados), opacidade: 0, hasteAtual: null }));
  caixa.append(...etiquetas.map((e) => e.raiz));
  const projetado = new T.Vector3();

  function mostrar(etiqueta, opacidade) {
    if (etiqueta.opacidade !== opacidade) etiqueta.raiz.style.opacity = etiqueta.opacidade = opacidade;
  }

  function opacidade(etiqueta, { nome, m, progresso, emPe, temVaga }) {
    const [x, , z] = etiqueta.ponto;
    if (etiqueta.cena !== nome || (etiqueta.soPc && emPe)) return 0;
    if (nome === "sigma" && !temVaga(x, z)) return 0;
    const saindo = 1 - limita(m * 4);
    if (nome === "telemetria") return saindo * limita((U.varre.value - z) * 5);
    if (etiqueta.aPartirDe) return saindo * limita((progresso - etiqueta.aPartirDe) * 12);
    return saindo;
  }

  function posicionar(etiqueta, camera, { largura, altura, emPe }) {
    const { raiz, cartao, ponto, esquerda, haste, hasteCel } = etiqueta;
    projetado.set(...ponto).project(camera);
    const x = (projetado.x * 0.5 + 0.5) * largura;
    const y = (0.5 - projetado.y * 0.5) * altura;

    const tamanho = cartao.offsetWidth;
    const desvio = Math.max(BORDA - x, Math.min(esquerda ? -tamanho : 0, largura - BORDA - tamanho - x));
    cartao.style.transform = `translateX(${Math.round(desvio)}px)`;

    const desejada = emPe && hasteCel ? hasteCel : haste;
    const cabe = Math.max(emPe ? 0 : 16, Math.min(desejada, y - TOPO - cartao.offsetHeight));
    if (etiqueta.hasteAtual !== cabe) raiz.style.setProperty("--h", `${(etiqueta.hasteAtual = cabe)}px`);
    raiz.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  return {
    esconder() {
      for (const e of etiquetas) mostrar(e, 0);
    },
    atualizar(camera, tela, situacao) {
      for (const etiqueta of etiquetas) {
        const forca = opacidade(etiqueta, { ...situacao, emPe: tela.emPe });
        mostrar(etiqueta, forca);
        if (!forca) continue;
        posicionar(etiqueta, camera, tela);
        if (!etiqueta.valor) continue;
        const texto = String(etiqueta.valor(situacao));
        if (etiqueta.destaque.textContent !== texto) etiqueta.destaque.textContent = texto;
      }
    },
  };
}

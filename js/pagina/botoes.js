import { fala } from "../comum/idioma.js";
import { secaoAtual } from "./rolagem.js";

const EMAIL = "fabio.schramm.filho@gmail.com";

for (const botao of document.querySelectorAll("[data-ficha]")) {
  botao.addEventListener("click", () => {
    const ficha = document.getElementById(botao.dataset.ficha);
    ficha.showModal();
    ficha.scrollTop = 0;
  });
}

for (const ficha of document.querySelectorAll("dialog")) {
  ficha.addEventListener("click", (e) => {
    if (e.target === ficha && e.clientX < ficha.getBoundingClientRect().left) ficha.close();
  });
}

document.querySelector("#copiar").addEventListener("click", async (e) => {
  const botao = e.currentTarget;
  try {
    await navigator.clipboard.writeText(EMAIL);
    botao.textContent = fala("Copiado", "Copied");
  } catch {
    botao.textContent = fala("Selecione e copie ao lado", "Select and copy it");
  }
  setTimeout(() => (botao.textContent = fala("Copiar", "Copy")), 2200);
});

// a troca de idioma mantém a seção em que a pessoa está
document.querySelector("#idioma").addEventListener("click", (e) => {
  const link = e.currentTarget;
  const secao = secaoAtual();
  const ancora = secao && secao !== "inicio" ? `#${secao}` : "";
  link.href = link.getAttribute("href").split("#")[0] + ancora;
});

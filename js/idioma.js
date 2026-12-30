// a página diz o idioma (lang do html); os textos criados por script vêm daqui
export const ingles = document.documentElement.lang === "en";
export const fala = (pt, en) => (ingles ? en : pt);

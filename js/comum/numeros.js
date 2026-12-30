export const limita = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
export const suave = (x) => x * x * (3 - 2 * x);
export const faixa = (x, ini, fim) => suave(limita((x - ini) / (fim - ini)));
export const mistura = (a, b, x) => a + (b - a) * x;
export const radianos = (graus) => (graus * Math.PI) / 180;
// aproximação exponencial: mesmo resultado em 60 ou 144 quadros por segundo
export const amortece = (dt, ritmo) => 1 - Math.exp(-dt * ritmo);

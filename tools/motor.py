"""Monta assets/motor.mp3 e js/pagina/tomadas.js a partir de uma gravação real, sem síntese nem mudança de tom.

Gravação: "Ferrari F40 LM 1991, t5, Turbo Wastegate, DPA4061", Pole Position Production,
Sonniss GDC 2019 Game Audio Bundle.

    ffmpeg -i f40.flac -ac 1 -ar 44100 -f f32le f44.f32
    python tools/motor.py js/pagina/tomadas.js
    ffmpeg -f f32le -ar 44100 -ac 1 -i motor.f32 -b:a 128k assets/motor.mp3
"""
import json
import sys

import numpy as np

TAXA = 44100
PASSO = 0.05  # segundos entre duas velocidades
SILENCIO = int(0.25 * TAXA)

PARTIDA = (1.2, 6.5)
LENTA = (6.5, 14.5)
# início e fim na gravação, trechos de acelerador aberto, velocidade de entrada e máxima em km/h, entrada suave em s
TOMADAS = {
    "saida": (22.0, 27.3, [(22.0, 25.65)], 0, 72, 0.08),
    "subida": (58.4, 65.1, [(58.4, 63.7)], 0, 96, 0.08),
    "blip": (103.5, 109.2, [(104.3, 107.6)], 0, 78, 0.08),
    "longa": (109.25, 142.6, [(109.3, 114.45), (115.15, 119.0), (119.75, 123.45), (124.3, 125.7)], 0, 186, 0.25),
    "noite": (154.6, 160.4, [(154.6, 159.5)], 0, 124, 0.3),
    "curta": (183.9, 191.4, [(184.1, 186.5)], 0, 88, 0.3),
    "chegada": (86.9, 95.9, [], 110, 110, 0.4),
}


def espectro_plano(trecho, tamanho):
    """Espectro em log, sem a inclinação geral, para os harmônicos do motor aparecerem."""
    janela = trecho * np.hanning(len(trecho))
    espectro = np.log(np.abs(np.fft.rfft(janela, tamanho)) + 1e-3)
    soma = np.cumsum(np.pad(espectro, (201, 200), "edge"))
    media = (soma[400:] - soma[:-400])[: len(espectro)] / 400
    return espectro - media


def giro(audio, inicio, fim, menor=60, maior=560):
    """Frequência de ignição a cada PASSO, pelo caminho mais provável entre os harmônicos."""
    tamanho = 1 << 15
    janela = 6900
    candidatas = 260
    frequencias = np.arange(tamanho // 2 + 1) * TAXA / tamanho
    grade = np.geomspace(menor, maior, candidatas)

    evidencias = []
    for t in np.arange(inicio, fim, PASSO):
        i = int(t * TAXA)
        espectro = espectro_plano(audio[i : i + janela], tamanho)
        evidencias.append(np.mean([np.interp(grade * k, frequencias, espectro) for k in (1, 1.5, 2, 3)], 0))

    indices = np.arange(candidatas)
    custo_do_salto = np.minimum(np.abs(np.subtract.outer(indices, indices)) * 0.02, 0.9)
    pontos = evidencias[0]
    origens = []
    for evidencia in evidencias[1:]:
        chegadas = pontos[None] - custo_do_salto
        origens.append(chegadas.argmax(1))
        pontos = chegadas.max(1) + evidencia

    caminho = [pontos.argmax()]
    for origem in reversed(origens):
        caminho.append(origem[caminho[-1]])
    return grade[caminho[::-1]]


def desaceleracao(quantidade):
    s = np.linspace(0, 1, quantidade)
    if quantidade < 200:
        return (1 - s) ** 1.35
    freando = 0.65 * (np.maximum(1 - s, 0) / 0.45) ** 1.3
    return np.where(s < 0.55, 1 - 0.35 * s / 0.55, freando)


def velocidade(audio, inicio, fim, puxadas, entrada, maxima):
    """A velocidade acompanha o giro em cada marcha, fica na troca e cai quando o pé sai."""
    tempo = np.arange(inicio, fim, PASSO)
    vel = np.full(len(tempo), float(entrada))
    ate = 0
    ultima = 1.0
    for marcha, (abre, fecha) in enumerate(puxadas):
        trecho = np.flatnonzero((tempo >= abre) & (tempo < fecha))
        quantidade = len(trecho)
        rotacao = np.maximum.accumulate(giro(audio, abre, fecha)[:quantidade])
        rotacao = np.convolve(np.pad(rotacao, 4, "edge"), np.ones(9) / 9, "valid")
        if marcha == 0:
            curva = rotacao / rotacao[0] - 1
        else:
            curva = rotacao / rotacao[0] * ultima
            vel[ate : trecho[0]] = ultima
        vel[trecho] = np.pad(curva, (0, quantidade - len(curva)), "edge")
        ate = trecho[-1] + 1
        ultima = vel[ate - 1]
    if puxadas:
        vel = vel / ultima * maxima
    vel[ate:] = maxima * desaceleracao(len(tempo) - ate)

    inercia = np.hanning(15)
    vel = np.convolve(np.pad(vel, 6, "edge"), inercia[1:-1] / inercia.sum(), "valid")
    return [round(float(max(0, v)), 1) for v in vel]


def fechar_laco(som, emenda):
    """Corta onde o fim mais se parece com o começo e cruza os dois, para repetir sem estalo."""
    comeco = som[:emenda]

    def semelhanca(i):
        trecho = som[i : i + emenda]
        return (comeco * trecho).sum() / np.sqrt((trecho**2).sum())

    fim = max(range(len(som) - emenda - 4000, len(som) - emenda, 2), key=semelhanca)
    sobe = np.linspace(0, 1, emenda)
    laco = som[:fim].copy()
    laco[:emenda] = comeco * np.sqrt(sobe) + som[fim : fim + emenda] * np.sqrt(1 - sobe)
    return laco


class Faixa:
    """Junta os trechos num arquivo só e devolve onde cada um ficou: [início, duração] em segundos."""

    def __init__(self):
        self.partes = []
        self.posicao = 0

    def incluir(self, som, laco=False):
        antes = som[-SILENCIO:] if laco else som[:0]
        depois = som[:SILENCIO] if laco else np.zeros(SILENCIO)
        onde = [round((self.posicao + len(antes)) / TAXA, 4), round(len(som) / TAXA, 4)]
        self.partes += [antes, som, depois]
        self.posicao += len(antes) + len(som) + len(depois)
        return onde

    def finalizar(self):
        return np.tanh(np.concatenate(self.partes) * 2.1) * 0.85


def escrever_tomadas(arquivo, tomadas):
    linhas = [f"  {json.dumps(nome)}: {json.dumps(dados, separators=(',', ':'))}," for nome, dados in tomadas.items()]
    texto = [
        "// Gerado por tools/motor.py. em: [início, duração] no motor.mp3, em segundos; vel: km/h a cada PASSO.",
        f"export const PASSO = {PASSO};",
        "export const TOMADAS = {",
        *linhas,
        "};",
    ]
    with open(arquivo, "w", encoding="utf8", newline="\n") as f:
        f.write("\n".join(texto) + "\n")


def main():
    audio = np.fromfile("f44.f32", np.float32).astype(float)

    def cortar(inicio, fim):
        return audio[int(inicio * TAXA) : int(fim * TAXA)].copy()

    faixa = Faixa()
    tomadas = {
        "partida": faixa.incluir(cortar(*PARTIDA)),
        "lenta": faixa.incluir(fechar_laco(cortar(*LENTA), 9000), laco=True),
    }
    for nome, (inicio, fim, puxadas, entrada, maxima, suave) in TOMADAS.items():
        tomadas[nome] = {
            "em": faixa.incluir(cortar(inicio, fim)),
            "entra": suave,
            "vel": velocidade(audio, inicio, fim, puxadas, entrada, maxima),
        }

    faixa.finalizar().astype(np.float32).tofile("motor.f32")
    escrever_tomadas(sys.argv[1], tomadas)


if __name__ == "__main__":
    main()

# Monta assets/motor.mp3 e js/tomadas.js. Tudo sai de uma gravação só, sem síntese, camadas nem mudança de tom:
# "Ferrari F40 LM 1991, t5, Turbo Wastegate, DPA4061", Pole Position Production, Sonniss GDC 2019 Game Audio Bundle.
#   ffmpeg -i f40.flac -ac 1 -ar 44100 -f f32le f44.f32
#   python tools/motor.py <saida tomadas.js>
#   ffmpeg -f f32le -ar 44100 -ac 1 -i motor.f32 -b:a 128k assets/motor.mp3
import numpy as np,json,sys
sr=44100;PASSO=.05;x=np.fromfile('f44.f32',np.float32).astype(float)
# tomada: início e fim na gravação, puxadas (acelerador aberto), velocidade de entrada e máxima em km/h, entrada suave em s
TOMADAS={
 'saida':   (22.0,27.3,[(22.0,25.65)],0,72,.08),
 'subida':  (58.4,65.1,[(58.4,63.7)],0,96,.08),
 'blip':    (103.5,109.2,[(104.3,107.6)],0,78,.08),
 'longa':   (109.25,142.6,[(109.3,114.45),(115.15,119.0),(119.75,123.45),(124.3,125.7)],0,186,.25),
 'noite':   (154.6,160.4,[(154.6,159.5)],0,124,.3),
 'curta':   (183.9,191.4,[(184.1,186.5)],0,88,.3),
 'chegada': (86.9,95.9,[],110,110,.4),
}
def giro(a,z,lo=60,hi=560):
    """frequência de ignição a cada PASSO, seguindo os harmônicos; no V8, rpm = hz * 15"""
    N=1<<15;w=6900;f=np.arange(N//2+1)*sr/N;g=np.geomspace(lo,hi,260);E=[]
    for t in np.arange(a,z,PASSO):
        i=int(t*sr);S=np.log(np.abs(np.fft.rfft(x[i:i+w]*np.hanning(w),N))+1e-3);c=np.cumsum(np.pad(S,(201,200),'edge'));S=S-(c[400:]-c[:-400])[:len(S)]/400
        E.append(np.mean([np.interp(g*k,f,S) for k in(1,1.5,2,3)],0))
    p=np.minimum(np.abs(np.subtract.outer(np.arange(260),np.arange(260)))*.02,.9);D=E[0];B=[]
    for m in E[1:]:
        q=D[None]-p;b=q.argmax(1);B.append(b);D=q.max(1)+m
    k=[D.argmax()]
    for b in B[::-1]:k.append(b[k[-1]])
    return g[k[::-1]]
def velocidade(a,z,puxadas,v0,vmax):
    """a velocidade acompanha o giro em cada marcha, fica na troca e cai quando o pé sai"""
    t=np.arange(a,z,PASSO);v=np.full(len(t),float(v0));fim=0;ult=1.
    for i,(p,q) in enumerate(puxadas):
        m=(t>=p)&(t<q);r=np.maximum.accumulate(giro(p,q)[:m.sum()]);r=np.convolve(np.pad(r,4,'edge'),np.ones(9)/9,'valid')
        r=r/r[0]*ult if i else r/r[0]-1
        if i: v[fim:np.argmax(m)]=ult
        v[m]=r[:m.sum()] if len(r)>=m.sum() else np.pad(r,(0,m.sum()-len(r)),'edge');fim=len(m)-np.argmax(m[::-1]);ult=v[fim-1]
    if puxadas: v=v/ult*vmax
    s=np.linspace(0,1,len(t)-fim);v[fim:]=vmax*(1-s)**1.35 if len(s)<200 else vmax*np.where(s<.55,1-.35*s/.55,.65*((1-s)/.45)**1.3)
    v=np.convolve(np.pad(v,6,'edge'),np.hanning(15)[1:-1]/np.hanning(15).sum(),'valid')  # carro tem inércia
    return [round(float(max(0,k)),1) for k in v]
def fecha(z,cf):
    A=z[:cf];b=max(range(len(z)-cf-4000,len(z)-cf,2),key=lambda m:(A*z[m:m+cf]).sum()/np.sqrt((z[m:m+cf]**2).sum()));u=np.linspace(0,1,cf);y=z[:b].copy();y[:cf]=A*np.sqrt(u)+z[b:b+cf]*np.sqrt(1-u);return y
P=int(.25*sr);out=[];pos=0;T={}
def poe(z,laco=False):
    global pos
    y=np.concatenate([z[-P:],z,z[:P]] if laco else [z,np.zeros(P)]);r=[round((pos+(P if laco else 0))/sr,4),round(len(z)/sr,4)];out.append(y);pos+=len(y);return r
corte=lambda a,z:x[int(a*sr):int(z*sr)].copy()
T['partida']=poe(corte(1.2,6.5));T['lenta']=poe(fecha(corte(6.5,14.5),9000),True)
for n,(a,z,pux,v0,vm,ent) in TOMADAS.items(): T[n]={'em':poe(corte(a,z)),'entra':ent,'vel':velocidade(a,z,pux,v0,vm)}
y=np.concatenate(out);y=np.tanh(y*2.1)*.85;y.astype(np.float32).tofile('motor.f32');print(len(y)/sr,abs(y).max())
open(sys.argv[1],'w',encoding='utf8',newline='\n').write('// Gerado por tools/motor.py: em = [início, duração] no motor.mp3, em segundos; vel = km/h a cada 0,05 s.\nexport const PASSO = 0.05;\nexport const TOMADAS = '+json.dumps(T,separators=(',',':')).replace('},"','},\n  "').replace('{"partida','{\n  "partida')+';\n')

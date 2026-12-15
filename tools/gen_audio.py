#!/usr/bin/env python3
"""AGRI EMPIRE 音源ジェネレータ。全音源をnumpyで合成する(外部素材なし・自作・CC0)。
使い方: python3 tools/gen_audio.py [bgm|sfx|amb|all]  -> audio/{bgm,sfx,amb}/*.mp3 と audio/manifest.json"""
import numpy as np, subprocess, os, sys, json, wave
from scipy import signal
SR=32000
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','audio')
rng=np.random.default_rng(20261215)
def mid(n): return 440*2**((n-69)/12)
def t_(d): return np.arange(int(d*SR))/SR
def env(n,a=.01,d=.1,s=.7,r=.2):
    e=np.ones(n);A=int(a*SR);D=int(d*SR);R=int(r*SR)
    A=min(A,n);e[:A]=np.linspace(0,1,A,endpoint=False) if A else e[:A]
    D2=min(D,max(0,n-A));
    if D2:e[A:A+D2]=np.linspace(1,s,D2)
    e[A+D2:]=s
    R=min(R,n)
    if R:e[n-R:]*=np.linspace(1,0,R)
    return e
def osc(f,d,kind='sin',ph=0):
    t=t_(d);p=2*np.pi*f*t+ph
    if kind=='sin':return np.sin(p)
    if kind=='tri':return signal.sawtooth(p,.5)
    if kind=='saw':return signal.sawtooth(p)*.6
    if kind=='sq':return signal.square(p,.4)*.5
    if kind=='soft':return np.sin(p)+.3*np.sin(2*p)+.12*np.sin(3*p)
    return np.sin(p)
def noise(d,color='white'):
    n=rng.standard_normal(int(d*SR))
    if color=='pink':
        b=[0.049922035,-0.095993537,0.050612699,-0.004408786];a=[1,-2.494956002,2.017265875,-0.522189400];n=signal.lfilter(b,a,n)*6
    return n
def filt(x,kind,f,q=None,order=2):
    nyq=SR/2
    if kind=='bp':
        lo,hi=f;return signal.sosfilt(signal.butter(order,[lo/nyq,min(hi,nyq*.95)/nyq],'band',output='sos'),x)
    return signal.sosfilt(signal.butter(order,min(f,nyq*.95)/nyq,kind,output='sos'),x)
def norm(x,peak=.8):
    m=np.max(np.abs(x))+1e-9;return x/m*peak
def pluck(f,d,decay=3.0,bright=.5):
    n=int(d*SR);N=int(SR/f);buf=rng.uniform(-1,1,N)*bright+np.sin(np.arange(N)/N*2*np.pi)*(1-bright)
    out=np.zeros(n);i=0
    for k in range(n):
        out[k]=buf[i];nxt=(i+1)%N;buf[i]=.5*(buf[i]+buf[nxt])*(1-decay/ (SR/f*20+1)*.0+0) *.9985 if False else .5*(buf[i]+buf[nxt])*.998
        i=nxt
    return out
def kps(f,d):
    # vectorized-ish KS via IIR comb approximation
    n=int(d*SR);N=max(2,int(round(SR/f)));x=np.zeros(n);x[:N]=rng.uniform(-1,1,N)
    a=np.zeros(N+1);a[0]=1;a[N]=-.499;a[N-1 if N>1 else 0]+= -.499 if N>1 else 0
    y=signal.lfilter([1],a,x)
    return y
def bell(f,d,ratio=3.5,idx=3):
    t=t_(d);return np.sin(2*np.pi*f*t+idx*np.exp(-t*3)*np.sin(2*np.pi*f*ratio*t))*np.exp(-t*3.2/(d+.3)*1.5)
def mix(parts,total):
    total=max([total]+[st+len(x)/SR for st,x,g in parts])
    out=np.zeros(int(total*SR))
    for st,x,g in parts:
        i=int(st*SR);j=min(len(out),i+len(x))
        if i<len(out):out[i:j]+=x[:j-i]*g
    return out
def reverb(x,wet=.25,t=1.2):
    n=int(t*SR);ir=noise(t)*np.exp(-np.arange(n)/SR*5/t*2.2);ir=filt(ir,'low',4000)
    ir[0]=0;y=signal.fftconvolve(x,ir/np.sqrt(np.sum(ir**2)+1e-9)*.35)[:len(x)]
    return x*(1-wet*.5)+y*wet
def fade(x,a=.005,r=.02):
    A=int(a*SR);R=int(r*SR);x=x.copy();x[:A]*=np.linspace(0,1,A);x[-R:]*=np.linspace(1,0,R);return x
def save(path,x,mono_kbps=64,peak=.85):
    x=norm(np.tanh(x*1.0),peak) if np.max(np.abs(x))>1 else norm(x,peak)
    os.makedirs(os.path.dirname(path),exist_ok=True)
    w=path[:-4]+'.wav';
    with wave.open(w,'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(SR);f.writeframes((x*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-codec:a','libmp3lame','-b:a',f'{mono_kbps}k','-ar',str(SR),path],check=True);os.remove(w)

# ================= SFX =================
def S(f):return f
def tone_env(f,dur,kind='sin',**k):
    x=osc(f,dur,kind);return x*env(len(x),**k)
def thump(d=.25,f0=120,f1=45):
    t=t_(d);fr=f1+(f0-f1)*np.exp(-t*25);return np.sin(2*np.pi*np.cumsum(fr)/SR)*np.exp(-t*14)
def click(d=.05,f=2400):
    n=filt(noise(d),'bp',(f*.6,f*1.6));return n*np.exp(-t_(d)*90)
def sweep(f0,f1,d,kind='sin'):
    t=t_(d);fr=np.geomspace(f0,f1,len(t));ph=2*np.pi*np.cumsum(fr)/SR
    return (np.sin(ph) if kind=='sin' else signal.sawtooth(ph)*.5)
def arp(notes,step,kind='soft',d=.4,dec=6):
    parts=[]
    for i,n in enumerate(notes):
        x=osc(mid(n),d,kind);x*=np.exp(-t_(d)*dec);parts.append((i*step,x,1))
    return mix(parts,len(notes)*step+d)
def coin(f=1318):
    return mix([(0,tone_env(f,.08,'sq',a=.002,d=.03,s=.5,r=.03)*.6,1),(.07,tone_env(f*1.5,.35,'sq',a=.002,d=.05,s=.4,r=.3)*.6,1)],.5)
def rustle(d,lo=1500,hi=6000,rate=None):
    n=filt(noise(d),'bp',(lo,hi));
    e=env(len(n),.02,.1,.6,.1)*(1+.5*np.sin(2*np.pi*(rate or 9)*t_(d)));return n*e
def engine(d,f=55):
    t=t_(d);x=np.zeros_like(t)
    for h in range(1,7):x+=np.sin(2*np.pi*f*h*t*(1+.02*np.sin(2*np.pi*3*t)))/h
    x*=(1+.4*np.sign(np.sin(2*np.pi*f*t)))
    return filt(x,'low',700)
SFX={}
def reg(name,cat,label,x):SFX[name]=(cat,label,x)
# 農業 10
x=mix([(0,thump(.18,200,70)*.8,1),(.03,rustle(.25,800,3000),.35),(.2,rustle(.2,1000,3500),.3)],.5);reg('plant','farm','種まき・植え付け',x)
x=mix([(i*.07,filt(noise(.12),'bp',(300,1800))*np.exp(-t_(.12)*30),.5) for i in range(5)]+[(0,thump(.15,150,60),.5),(.4,coin(880)*.5,1)],.7);reg('harvest','farm','収穫',x)
x=mix([(0,filt(noise(.5),'low',700)*env(int(.5*SR),.05,.1,.6,.2),.7),(0,engine(.5,60),.4),(.05,thump(.2,90,40),.5)],.6);reg('plow','farm','耕す',x)
x=mix([(0,filt(noise(.7),'bp',(2500,9000))*env(int(.7*SR),.05,.2,.8,.2),.5)]+[(.1+i*.11,np.sin(2*np.pi*(900+i*120)*t_(.06))*np.exp(-t_(.06)*60),.2) for i in range(5)],.8);reg('water','farm','水やり・潅水',x)
x=mix([(i*.06,filt(noise(.1),'bp',(2000,6000))*np.exp(-t_(.1)*35),.55) for i in range(8)]+[(.1,thump(.1,300,150),.2)],.65);reg('fertilize','farm','肥料まき',x)
x=mix([(0,filt(noise(.6),'bp',(4000,12000))*env(int(.6*SR),.03,.1,.7,.25),.5),(0,sweep(300,200,.6)*env(int(.6*SR),.02,.1,.4,.3),.12)],.6);reg('spray','farm','防除・散布',x)
x=mix([(0,engine(.9,48)*env(int(.9*SR),.15,.1,.9,.3),.9),(0,filt(noise(.9),'low',500),.15)],.9);reg('tractor','farm','トラクター',x)
x=mix([(0,engine(.8,70)*env(int(.8*SR),.05,.1,.8,.35),.6),(.0,filt(noise(.8),'bp',(400,1400))*env(int(.8*SR),.05,.2,.5,.4),.2),(.62,click(.06,1200)*3,.4),(.7,tone_env(659,.15,'tri',a=.002,d=.05,s=.4,r=.1),.2)],.95);reg('ship','farm','出荷・トラック',x)
x=mix([(0,thump(.3,100,40),.7),(.05,filt(noise(.3),'low',900)*np.exp(-t_(.3)*10),.6),(.25,click(.05,900)*2,.4),(.3,rustle(.25,600,2500),.25)],.7);reg('storage','farm','貯蔵・倉庫',x)
x=mix([(0,click(.05,3000)*3,.5),(.08,click(.05,2000)*3,.5),(.16,thump(.15,180,80),.5),(.25,arp([72,76,79,84],.07,'soft',.4,5),.5)],.8);reg('greenhouse','farm','ハウス建設',x)
# 株式・経営 8
reg('stock_buy','biz','株を買う',mix([(0,coin(1046),.9),(.1,coin(1568)*.8,.7)],.7))
reg('stock_sell','biz','株を売る',mix([(0,coin(1568),.8),(.1,coin(1046)*.8,.8),(.25,coin(784)*.6,.7)],.8))
reg('price_up','biz','株価上昇',arp([67,71,74,79],.06,'tri',.3,7))
reg('price_down','biz','株価下落',arp([74,70,65,60],.08,'tri',.35,5))
reg('loan','biz','借入',mix([(0,thump(.2,120,70),.5),(.05,tone_env(392,.4,'soft',a=.01,d=.1,s=.5,r=.3),.5),(.15,tone_env(523,.5,'soft',a=.01,d=.1,s=.4,r=.4),.5)],.7))
reg('repay','biz','返済',mix([(0,tone_env(523,.25,'soft',a=.01,d=.05,s=.5,r=.2),.5),(.12,tone_env(392,.3,'soft',a=.01,d=.05,s=.5,r=.25),.5),(.25,coin(1318)*.8,.6)],.65))
reg('coin','biz','入金・コイン',mix([(i*.05,coin(1200+i*100)*(.9-.1*i),1) for i in range(4)],.8))
reg('dividend','biz','配当',mix([(0,thump(.1,200,100),.4),(.05,click(.04,5000)*4,.4)]+[(.1+i*.045,coin(1500+i*90)*.5,1) for i in range(6)],.8))
# 対戦・交渉 8
reg('bid','duel','入札',mix([(0,tone_env(392,.12,'sq',a=.003,d=.04,s=.4,r=.08),.5),(.1,tone_env(587,.25,'sq',a=.003,d=.05,s=.4,r=.2),.5)],.4))
reg('bid_lost','duel','競り負け',mix([(0,tone_env(392,.18,'tri',a=.005,d=.05,s=.6,r=.1),.7),(.16,tone_env(311,.4,'tri',a=.005,d=.1,s=.5,r=.3),.7)],.6))
reg('deal_offer','duel','取引を申し込む',mix([(0,tone_env(659,.12,'soft',a=.005,d=.05,s=.5,r=.08),.6),(.14,tone_env(784,.3,'soft',a=.005,d=.05,s=.5,r=.25),.6)],.5))
reg('deal_ok','duel','取引成立',mix([(0,arp([60,64,67,72],.08,'soft',.5,4),.8),(.1,click(.06,1800)*2,.3)],.8))
reg('deal_no','duel','取引辞退',mix([(0,tone_env(220,.2,'sq',a=.003,d=.05,s=.5,r=.12),.5),(.18,tone_env(185,.3,'sq',a=.003,d=.05,s=.5,r=.25),.5)],.55))
reg('chat','duel','チャット着信',mix([(0,bell(1568,.25),.5),(.09,bell(2093,.3),.4)],.4))
reg('contract','duel','契約締結',mix([(0,thump(.12,150,70),.7),(.06,click(.04,2200)*4,.5),(.2,arp([67,72,76],.1,'soft',.6,3),.7)],.8))
reg('acquire','duel','企業買収',mix([(0,thump(.4,100,35),.9),(.0,filt(osc(110,.9,'saw'),'low',600)*env(int(.9*SR),.05,.2,.6,.5),.35),(.2,arp([55,62,67,74],.12,'tri',.6,3),.5)],1.0))
# イベント 6
reg('season','event','季節の切り替わり',mix([(i*.14,bell(mid(n),1.2),.5) for i,n in enumerate([72,76,79,84])],1.8))
x=mix([(0,filt(noise(1.2),'bp',(200,2500))*env(int(1.2*SR),.3,.3,.8,.5),.8),(.1,thump(.7,70,35),.6),(.4,filt(noise(.8),'bp',(100,700))*np.exp(-t_(.8)*2),.6)],1.3);reg('storm','event','台風・嵐',x)
x=mix([(0,filt(noise(1.2),'low',500)*env(int(1.2*SR),.3,.2,.9,.5),.9),(.2,filt(noise(.9),'bp',(800,3000))*env(int(.9*SR),.2,.2,.5,.4),.4)],1.3);reg('flood','event','洪水・長雨',x)
x=mix([(0,filt(noise(1.2),'bp',(150,500))*env(int(1.2*SR),.4,.2,.8,.5),.6),(.0,osc(70,1.2,'sin')*env(int(1.2*SR),.3,.1,.5,.6),.5),(.3,click(.03,800)*2,.3)],1.3);reg('drought','event','干ばつ・猛暑',x)
x=mix([(0,thump(.2,200,100),.5)]+[(.1+i*.12,bell(mid(n),.8,2.76,1.5),.5) for i,n in enumerate([67,72,76,79,84])]+[(.2,rustle(.8,3000,9000,14),.15)],1.4);reg('festival','event','祭り・収穫祭',x)
reg('news','event','ニュース',mix([(0,tone_env(880,.1,'sq',a=.003,d=.03,s=.5,r=.06),.4),(.12,tone_env(880,.1,'sq',a=.003,d=.03,s=.5,r=.06),.4),(.26,tone_env(1175,.25,'sq',a=.003,d=.05,s=.5,r=.2),.4)],.6))
# 操作 5
reg('click','ui','決定・クリック',click(.06,2600)*3+tone_env(1200,.06,'sin',a=.001,d=.02,s=.3,r=.03)*.3)
reg('tab','ui','画面切替',mix([(0,tone_env(660,.06,'soft',a=.002,d=.02,s=.5,r=.04),.5),(.05,tone_env(880,.08,'soft',a=.002,d=.02,s=.5,r=.06),.5)],.2))
reg('open','ui','窓を開く',sweep(500,1000,.15)*env(int(.15*SR),.01,.05,.5,.08)*.6)
reg('close','ui','窓を閉じる',sweep(900,450,.13)*env(int(.13*SR),.01,.05,.5,.08)*.6)
reg('error','ui','エラー・できない',mix([(0,tone_env(150,.12,'sq',a=.002,d=.04,s=.6,r=.08),.6),(.13,tone_env(120,.2,'sq',a=.002,d=.04,s=.6,r=.15),.6)],.4))
# 結果 3
reg('goal','result','目標達成',mix([(0,arp([72,76,79,84],.09,'soft',.7,3),.8),(.35,bell(1568,1.0),.4)],1.4))
reg('levelup','result','レベルアップ',mix([(i*.08,tone_env(mid(n),.4,'tri',a=.004,d=.1,s=.5,r=.3),.6) for i,n in enumerate([60,64,67,72,76,79,84])],1.2))
reg('fanfare','result','称号・ファンファーレ',mix([(0,tone_env(mid(60),.3,'saw',a=.01,d=.1,s=.6,r=.1),.4),(.3,tone_env(mid(67),.3,'saw',a=.01,d=.1,s=.6,r=.1),.4),(.6,filt(osc(mid(72),1.0,'saw')+osc(mid(76),1.0,'saw')+osc(mid(79),1.0,'saw'),'low',2500)*env(int(1.0*SR),.02,.2,.7,.5),.5)],1.7))
assert len(SFX)==40,len(SFX)

# ================= AMBIENCE =================
def loopfix(x,xf=1.0):
    n=int(xf*SR);y=x.copy();w=np.linspace(0,1,n);y[:n]=x[:n]*w+x[-n:]*(1-w);return y[:-n]
AMB={}
def chirp(f0,f1,d,vib=0):
    t=t_(d);fr=np.linspace(f0,f1,len(t))*(1+vib*np.sin(2*np.pi*35*t));return np.sin(2*np.pi*np.cumsum(fr)/SR)*np.sin(np.pi*t/d)
def birds(D=22):
    parts=[]
    for _ in range(26):
        st=rng.uniform(0,D-1.0);f=rng.uniform(2200,4500);k=rng.integers(2,5)
        for j in range(k):
            parts.append((st+j*.11,chirp(f,f*rng.uniform(.7,1.4),.09,.02)*.4,rng.uniform(.4,1)))
    x=mix(parts,D)+filt(noise(D,'pink'),'low',500)*.02;return loopfix(x)
def wind(D=20,lo=150,hi=900,gust=.3):
    n=noise(D,'pink');b=filt(n,'bp',(lo,hi),order=2);g=1+gust*np.sin(2*np.pi*t_(D)*.17+1)+gust*.5*np.sin(2*np.pi*t_(D)*.41)
    return loopfix(b*g)
def rain(D=20,heavy=False):
    n=filt(noise(D),'bp',(1500,9000 if not heavy else 11000))*.5+filt(noise(D,'pink'),'low',700)*(.3 if heavy else .1)
    drops=np.zeros(int(D*SR))
    for _ in range(int(D*(60 if heavy else 25))):
        i=rng.integers(0,len(drops)-400);drops[i:i+300]+=np.sin(2*np.pi*rng.uniform(1500,4000)*np.arange(300)/SR)*np.exp(-np.arange(300)/25)*rng.uniform(.1,.4)
    return loopfix(n+drops*.4)
def cicada(D=20):
    t=t_(D);am=(np.sign(np.sin(2*np.pi*14*t))*.5+.5)*(.6+.4*np.sin(2*np.pi*.25*t)**2)
    c=np.sin(2*np.pi*(6200+250*np.sin(2*np.pi*.3*t))*t)*.5+np.sin(2*np.pi*3100*t)*.2
    x=filt(c*am,'bp',(2500,8000))+filt(noise(D),'bp',(5000,9000))*.05
    # 2nd layer, different rhythm
    am2=(np.sign(np.sin(2*np.pi*11*t+1))*.5+.5);x+=filt(np.sin(2*np.pi*5400*t)*am2,'bp',(2500,8000))*.4
    return loopfix(x)
def crickets(D=20):
    t=t_(D);x=np.zeros_like(t)
    for f,r,ph in [(4300,5.2,0),(4700,6.1,1.3),(3900,4.4,2.1)]:
        gate=(np.sin(2*np.pi*r*t+ph)>0.2)*(np.sin(2*np.pi*(r/4)*t)>-.3)
        x+=np.sin(2*np.pi*f*t)*gate*.3
    return loopfix(filt(x,'bp',(3000,6000))+filt(noise(D,'pink'),'low',400)*.02)
def thunder(D=7):
    n=filt(noise(D),'low',350)*(np.exp(-t_(D)*.7)*(1+.6*np.sin(2*np.pi*3*t_(D)*np.exp(-t_(D)*.3)))); n[:int(.05*SR)]*=np.linspace(0,1,int(.05*SR));return n
AMB['birds']=('小鳥(春・朝)',birds());AMB['wind']=('そよ風',wind(20,200,1000,.3));AMB['wind_cold']=('冬の風',wind(20,100,700,.5)+wind(20,900,2500,.6)*.3)
AMB['rain']=('雨',rain(20));AMB['storm_rain']=('豪雨',rain(20,True));AMB['cicada']=('セミ(夏)',cicada());AMB['crickets']=('虫の声(秋)',crickets());AMB['thunder']=('雷(単発)',thunder())

# ================= BGM =================
NOTE={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
SCALES={'maj':[0,2,4,5,7,9,11],'min':[0,2,3,5,7,8,10],'dor':[0,2,3,5,7,9,10],'mix':[0,2,4,5,7,9,10],'pent':[0,2,4,7,9],'mpent':[0,3,5,7,10],'lyd':[0,2,4,6,7,9,11],'dim':[0,2,3,5,6,8,9,11]}
def chord_notes(root,kind):
    return {'M':[0,4,7],'m':[0,3,7],'7':[0,4,7,10],'M7':[0,4,7,11],'m7':[0,3,7,10],'d':[0,3,6],'s':[0,5,7],'a':[0,4,8]}[kind]
def inst(kind,f,d,g=1):
    n=int(d*SR)
    if kind=='pad':
        x=(osc(f,d,'saw')+osc(f*1.004,d,'saw')+osc(f*.5,d,'sin')*.7);x=filt(x,'low',1400);return x*env(n,min(.5,d*.4),.2,.8,min(.6,d*.4))*.22*g
    if kind=='pad2':
        x=osc(f,d,'tri')+osc(f*1.003,d,'tri')*.8;return filt(x,'low',2200)*env(n,min(.4,d*.3),.1,.85,min(.5,d*.4))*.25*g
    if kind=='harp':
        x=kps(f,min(d+.6,2.5));x=x[:int(min(d+.6,2.5)*SR)];return fade(x,.001,.05)*.55*g
    if kind=='bell':return bell(f,min(d+.8,2.2),3.5,2)*.4*g
    if kind=='bell2':return bell(f,min(d+.8,2.2),2.76,1.2)*.45*g
    if kind=='flute':
        x=osc(f,d,'sin')+.15*osc(2*f,d,'sin');vib=1+.004*np.sin(2*np.pi*5*t_(d));x=np.sin(2*np.pi*np.cumsum(f*vib)/SR)+.2*np.sin(4*np.pi*np.cumsum(f*vib)/SR)
        return (x+filt(noise(d),'bp',(f*2,f*6))*.03)*env(n,.06,.1,.8,.12)*.38*g
    if kind=='bass':
        x=osc(f,d,'tri')+.4*osc(2*f,d,'sin');return filt(x,'low',500)*env(n,.01,.1,.7,.12)*.55*g
    if kind=='bassp':
        x=kps(f,d)[:n];return filt(x,'low',800)*fade(np.ones(n),.001,.03)*.9*g
    if kind=='brass':
        x=osc(f,d,'saw')+osc(f*1.006,d,'saw');return filt(x,'low',1700)*env(n,.08,.1,.8,.15)*.3*g
    if kind=='string':
        x=osc(f,d,'saw')+osc(f*1.007,d,'saw')+osc(f*.993,d,'saw');return filt(x,'low',2600)*env(n,.15,.1,.85,.2)*.2*g
    if kind=='pizz':
        x=kps(f,min(d,.6));return fade(x,.001,.05)*.7*g
    if kind=='marimba':
        t=t_(min(d+.3,1));return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*4*t)*np.exp(-t*30))*np.exp(-t*7)*.5*g
    return osc(f,d)*g
def drum(kind,vel=1):
    if kind=='k':return thump(.22,130,45)*vel*.9
    if kind=='s':return (filt(noise(.14),'bp',(1500,6000))*np.exp(-t_(.14)*28)*.6+np.sin(2*np.pi*190*t_(.14))*np.exp(-t_(.14)*30)*.3)*vel
    if kind=='h':return filt(noise(.05),'high',6000)*np.exp(-t_(.05)*70)*.3*vel
    if kind=='sh':return filt(noise(.12),'bp',(4000,9000))*np.exp(-t_(.12)*25)*.35*vel
    if kind=='t':return np.sin(2*np.pi*(120+60*np.exp(-t_(.3)*10))*t_(.3))*np.exp(-t_(.3)*9)*vel*.8
    if kind=='w':return filt(noise(.04),'bp',(1000,3000))*np.exp(-t_(.04)*90)*.4*vel
def compose(spec,seed):
    r=np.random.default_rng(seed)
    bpm=spec['bpm'];beat=60/bpm;bars=spec['bars'];prog=spec['prog'];tonic=spec['tonic'];sc=SCALES[spec['scale']]
    total=bars*4*beat;N=int(total*SR);tail=3.0;buf=np.zeros(N+int(tail*SR))
    def put(st,x,g=1):
        i=int(st*SR);j=min(len(buf),i+len(x));
        if i<len(buf):buf[i:j]+=x[:j-i]*g
    pl=len(prog)
    # melody motif: generate per 2 bars repeated with variation (loopable)
    mel_oct=spec.get('moct',0)
    for b in range(bars):
        ch=prog[b%pl];root=tonic+ch[0];notes=[root+o for o in chord_notes(root,ch[1])]
        t0=b*4*beat
        # pad
        if 'pad' in spec:
            for nn in notes:put(t0,inst(spec['pad'],mid(nn+12),4*beat+.3),spec.get('padg',1))
        # bass
        if 'bass' in spec:
            pat=spec.get('bpat',[0,2])
            for k in pat:
                put(t0+k*beat,inst(spec['bass'],mid(root-12+ (12 if spec.get('bhigh') else 0)),beat*(spec.get('bdur',1.8))),spec.get('bassg',1))
        # arpeggio / accompaniment
        if 'acc' in spec:
            step=spec.get('astep',.5);cnt=int(4/step)
            for k in range(cnt):
                nn=notes[(k*(spec.get('aseq',1)))%len(notes)]+12*(1+(k//len(notes))%2 if spec.get('aoct',True) else 1)
                put(t0+k*step*beat,inst(spec['acc'],mid(nn),step*beat*1.5),spec.get('accg',1)*(1 if k%2==0 else .75))
        # melody
        if 'mel' in spec:
            rb=np.random.default_rng(seed*100+(b%spec.get('mlen',4)))
            pos=0.0;idx=rb.integers(0,len(sc))
            rhy=spec.get('rhy',[1,1,2,.5,.5,1,1])
            while pos<4-1e-6:
                dur=float(rb.choice(rhy));dur=min(dur,4-pos)
                if rb.random()<spec.get('rest',.15):pos+=dur;continue
                idx=int(np.clip(idx+rb.choice([-2,-1,-1,0,1,1,2]),0,len(sc)*2-1))
                deg=sc[idx%len(sc)]+12*(idx//len(sc))
                # snap strong beats to chord tones
                nn=tonic+deg+12+mel_oct
                if pos%2==0:
                    cands=[c+o for c in notes for o in (-12,0,12,24)]+[0];nn=min(cands[:-1],key=lambda c:abs(c-nn));nn+=0
                put(t0+pos*beat,inst(spec['mel'],mid(nn+12),dur*beat),spec.get('melg',1))
                pos+=dur
        # drums
        dp=spec.get('drums')
        if dp:
            for kind,pattern in dp.items():
                for k,v in enumerate(pattern):
                    if v:put(t0+k*beat/ (len(pattern)/4),drum(kind,v),spec.get('drumg',.7))
    # wrap tail onto start for seamless loop, then trim
    out=buf[:N].copy();tl=buf[N:];out[:len(tl)]+=tl
    out=reverb(out,spec.get('rev',.3),1.4)
    # soft limiter & gentle LP
    out=filt(out,'low',spec.get('lp',9000),order=1)
    return out
P=lambda *a:list(a)
BGM={
 'title':dict(l='タイトル',bpm=72,bars=16,tonic=60,scale='pent',prog=[(0,'M7'),(9,'m7'),(5,'M7'),(7,'s')],pad='pad2',padg=.9,acc='harp',astep=.5,aseq=1,accg=1,mel='flute',rhy=[2,1,1,2,.5,.5],rest=.25,melg=1.1,bass='bass',bpat=[0],bdur=3,rev=.4,mlen=8),
 'start':dict(l='ゲーム開始',bpm=100,bars=16,tonic=62,scale='maj',prog=[(0,'M'),(7,'M'),(9,'m'),(5,'M')],pad='pad2',padg=.7,acc='marimba',astep=.5,accg=1,mel='bell2',rhy=[1,.5,.5,1,2],rest=.2,melg=.9,bass='bass',bpat=[0,2],drums={'k':[1,0,0,0,.8,0,0,0],'h':[0,0,.6,0,0,0,.6,0]},drumg=.5,mlen=4),
 'spring':dict(l='春',bpm=96,bars=16,tonic=65,scale='lyd',prog=[(0,'M7'),(2,'m7'),(4,'m7'),(7,'7')],pad='pad2',padg=.7,acc='harp',astep=.5,accg=.9,mel='flute',rhy=[1,1,.5,.5,2],rest=.2,melg=1,bass='bass',bpat=[0],bdur=3,rev=.4,mlen=4),
 'summer':dict(l='夏',bpm=118,bars=16,tonic=67,scale='mix',prog=[(0,'M'),(10,'M'),(5,'M'),(0,'M')],pad='pad2',padg=.5,acc='marimba',astep=.5,accg=1,mel='bell2',rhy=[.5,.5,1,.5,.5,1],rest=.15,melg=.95,bass='bassp',bpat=[0,1.5,2,3.5],bdur=.9,drums={'k':[1,0,0,0,1,0,0,0],'h':[.6,.4,.6,.4,.6,.4,.6,.4],'s':[0,0,0,0,1,0,0,0]},drumg=.55,mlen=4),
 'autumn':dict(l='秋',bpm=84,bars=16,tonic=57,scale='dor',prog=[(0,'m7'),(5,'7'),(10,'M7'),(7,'m7')],pad='string',padg=.8,acc='harp',astep=1,accg=1,mel='flute',rhy=[2,1,1,1,.5,.5],rest=.25,melg=1,bass='bass',bpat=[0],bdur=3.5,rev=.45,mlen=4),
 'winter':dict(l='冬',bpm=64,bars=16,tonic=62,scale='min',prog=[(0,'m'),(8,'M'),(3,'M'),(10,'M')],pad='pad',padg=.6,acc='bell',astep=1,accg=.6,mel='bell',rhy=[2,2,1,1],rest=.35,melg=.8,bass='bass',bpat=[0],bdur=3.8,rev=.55,mlen=4),
 'stock':dict(l='株式市場',bpm=128,bars=16,tonic=57,scale='min',prog=[(0,'m'),(0,'m'),(8,'M'),(7,'M')],pad='string',padg=.5,acc='pizz',astep=.25,aseq=2,accg=.8,mel='brass',rhy=[1,.5,.5,.5,.5,1],rest=.3,melg=.7,bass='bassp',bpat=[0,.75,1.5,2,2.75,3.5],bdur=.4,drums={'k':[1,0,0,0,1,0,0,0],'h':[1,1,1,1,1,1,1,1],'s':[0,0,0,0,1,0,0,0]},drumg=.6,mlen=4),
 'bank':dict(l='銀行・経営',bpm=88,bars=16,tonic=60,scale='maj',prog=[(0,'M7'),(9,'m7'),(2,'m7'),(7,'7')],pad='pad2',padg=.7,acc='marimba',astep=1,aseq=1,accg=.9,mel='bell2',rhy=[1,1,2,.5,.5],rest=.3,melg=.8,bass='bassp',bpat=[0,2],bdur=1.5,drums={'h':[0,.5,0,.5,0,.5,0,.5],'w':[1,0,0,0,0,0,1,0]},drumg=.5,mlen=4),
 'negotiate':dict(l='交渉',bpm=104,bars=16,tonic=62,scale='dor',prog=[(0,'m7'),(0,'m7'),(5,'7'),(5,'7')],pad='string',padg=.35,acc='pizz',astep=.5,aseq=1,accg=1,mel='flute',rhy=[.5,.5,1,1,.5,.5],rest=.4,melg=.8,bass='bassp',bpat=[0,2.5],bdur=.8,drums={'w':[1,0,0,1,0,0,1,0],'h':[0,0,1,0,0,0,1,0]},drumg=.5,mlen=2),
 'mna':dict(l='企業買収',bpm=108,bars=16,tonic=55,scale='min',prog=[(0,'m'),(0,'m'),(8,'M'),(6,'d')],pad='string',padg=.7,acc='brass',astep=2,aseq=1,aoct=False,accg=.5,mel='brass',rhy=[1,1,2,.5,.5],rest=.3,melg=.8,bass='bass',bpat=[0,1.5,2,3],bdur=.9,drums={'k':[1,0,0,1,0,0,1,0],'t':[0,0,0,0,0,0,0,1],'h':[0,0,1,0,0,0,1,0]},drumg=.7,mlen=4),
 'crisis':dict(l='災害・経営危機',bpm=96,bars=16,tonic=52,scale='dim',prog=[(0,'d'),(1,'m'),(0,'d'),(6,'m')],pad='string',padg=.8,acc='pizz',astep=.5,aseq=1,accg=.8,mel='brass',rhy=[2,1,1,.5,.5],rest=.45,melg=.55,bass='bass',bpat=[0,2],bdur=1.8,drums={'t':[1,0,0,0,0,0,1,1],'k':[0,0,0,0,1,0,0,0]},drumg=.7,mlen=4),
 'recover':dict(l='経営再建',bpm=100,bars=16,tonic=57,scale='maj',prog=[(0,'m'),(5,'M'),(0,'m'),(7,'M')],pad='pad2',padg=.8,acc='harp',astep=.5,aseq=1,accg=1,mel='flute',rhy=[1,1,2,.5,.5],rest=.2,melg=1,bass='bass',bpat=[0,2],bdur=1.7,drums={'k':[1,0,0,0,0,0,0,0],'h':[0,0,1,0,0,0,1,0]},drumg=.45,mlen=4),
 'final':dict(l='最終年度',bpm=116,bars=16,tonic=57,scale='min',prog=[(0,'m'),(8,'M'),(3,'M'),(10,'M')],pad='string',padg=.9,acc='marimba',astep=.5,aseq=1,accg=.8,mel='brass',rhy=[1,1,.5,.5,1,2],rest=.15,melg=.8,bass='bass',bpat=[0,1,2,3],bdur=.9,drums={'k':[1,0,0,0,1,0,0,0],'s':[0,0,0,0,1,0,0,1],'h':[1,1,1,1,1,1,1,1],'t':[0,0,0,0,0,0,0,0]},drumg=.75,mlen=4),
 'win':dict(l='優勝',bpm=124,bars=16,tonic=60,scale='maj',prog=[(0,'M'),(7,'M'),(9,'m'),(5,'M')],pad='string',padg=.8,acc='bell2',astep=.5,aseq=1,accg=.7,mel='brass',rhy=[1,.5,.5,1,1],rest=.1,melg=1,bass='bass',bpat=[0,1,2,3],bdur=.9,drums={'k':[1,0,0,0,1,0,0,0],'s':[0,0,0,0,1,0,0,0],'h':[1,0,1,0,1,0,1,0]},drumg=.7,mlen=4),
 'lose':dict(l='敗北・終了',bpm=68,bars=16,tonic=57,scale='min',prog=[(0,'m'),(5,'M'),(3,'M'),(7,'m')],pad='pad',padg=.8,acc='harp',astep=1,aseq=1,accg=.9,mel='flute',rhy=[2,2,1,1],rest=.3,melg=.9,bass='bass',bpat=[0],bdur=3.8,rev=.5,mlen=4),
}
assert len(BGM)==15
def main(which):
    man={'bgm':{},'sfx':{},'amb':{}}
    if which in('all','bgm'):
        for i,(k,s) in enumerate(BGM.items()):
            x=compose(s,i+7);save(f'{OUT}/bgm/{k}.mp3',x,72,.8);print('bgm',k,len(x)/SR)
    if which in('all','sfx'):
        for k,(c,l,x) in SFX.items():
            x=fade(np.asarray(x,float),.002,.03);save(f'{OUT}/sfx/{k}.mp3',x,56,.7)
    if which in('all','amb'):
        for k,(l,x) in AMB.items():save(f'{OUT}/amb/{k}.mp3',x,48,.6)
    # manifest
    for k,s in BGM.items():man['bgm'][k]={'label':s['l'],'sec':round(s['bars']*4*60/s['bpm'],2)}
    for k,(c,l,x) in SFX.items():man['sfx'][k]={'cat':c,'label':l,'sec':round(len(x)/SR,2)}
    for k,(l,x) in AMB.items():man['amb'][k]={'label':l,'sec':round(len(x)/SR,2)}
    json.dump(man,open(f'{OUT}/manifest.json','w'),ensure_ascii=False,indent=1)
if __name__=='__main__':main(sys.argv[1] if len(sys.argv)>1 else 'all')

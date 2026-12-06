import numpy as np, json, os
from PIL import Image, ImageFilter
from collections import deque
RAW='raw/'; OUT='/home/user/BrawlTank/Game/assets/'; os.makedirs(OUT,exist_ok=True)
meta={'tanks':{},'props':{}}

def flood_alpha(rgb, thr=238):
    """alpha from border-connected near-white"""
    h,w,_=rgb.shape; mn=rgb.min(axis=2); white=mn>=thr
    bg=np.zeros((h,w),bool); dq=deque()
    for x in range(w):
        for y in (0,h-1):
            if white[y,x] and not bg[y,x]: bg[y,x]=True; dq.append((y,x))
    for y in range(h):
        for x in (0,w-1):
            if white[y,x] and not bg[y,x]: bg[y,x]=True; dq.append((y,x))
    while dq:
        y,x=dq.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=y+dy,x+dx
            if 0<=ny<h and 0<=nx<w and white[ny,nx] and not bg[ny,nx]: bg[ny,nx]=True; dq.append((ny,nx))
    a=np.where(bg,0,255).astype(np.uint8)
    # soft edge: partially transparent for light pixels adjacent to bg
    im=Image.fromarray(a); er=np.array(im.filter(ImageFilter.MinFilter(3)))
    edge=(a==255)&(er==0)
    soft=np.clip((250-mn.astype(int))*255//60,0,255).astype(np.uint8)
    a[edge]=soft[edge]
    return a

def key_alpha(rgb, lo=228, hi=246):
    mn=rgb.min(axis=2).astype(float)
    return np.clip((hi-mn)/(hi-lo)*255,0,255).astype(np.uint8)

def bbox(a,t=20):
    ys,xs=np.where(a>t); return xs.min(),ys.min(),xs.max()+1,ys.max()+1

def proc_tank(name, target_w=520):
    rgb=np.array(Image.open(RAW+f'tank_{name}.png').convert('RGB')); a=flood_alpha(rgb)
    # drop small specks: keep only largest region roughly -> use bbox on dense mask
    x0,y0,x1,y1=bbox(a); rgb=rgb[y0:y1,x0:x1]; a=a[y0:y1,x0:x1]; h,w=a.shape
    op=a>128
    holes=rgb.min(axis=2)>=246   # eingeschlossene weisse Luecken (zwischen Laufrollen), erst nach der Rohr-Erkennung anwenden
    # barrel: walk from muzzle (right) to the left following the topmost-run through barrel centre
    def run_at(x,yc):
        col=op[:,x]
        if not col[yc]: return None
        t=yc
        while t>0 and col[t-1]: t-=1
        b=yc
        while b<h-1 and col[b+1]: b+=1
        return t,b
    xm=w-1
    col=np.where(op[:,xm-3])[0]; yc=int(col.mean())
    runs={}
    x=xm; thick=[]
    # first pass thickness median over outer part
    while x>w*0.5:
        r=run_at(x,yc)
        if r is None:
            # try nearby
            cands=np.where(op[max(0,yc-6):yc+7,x])[0]
            if len(cands)==0: x-=1; continue
            yc2=max(0,yc-6)+int(cands.mean()); r=run_at(x,yc2)
        runs[x]=r; thick.append(r[1]-r[0]+1); x-=1
    med=float(np.median(thick[:max(20,len(thick)//3)]))
    xs=xm
    bad=0
    for x in range(xm,int(w*0.5),-1):
        r=runs.get(x)
        if r is None:
            if x>xm-12: continue
            break
        t=r[1]-r[0]+1
        if t>med*2.9:
            bad+=1
            if bad>6: break
        else:
            bad=0; xs=x
    # gun image
    gy0=min(runs[x][0] for x in range(xs,xm+1) if runs.get(x)); gy1=max(runs[x][1] for x in range(xs,xm+1) if runs.get(x))+1
    gun=np.zeros((gy1-gy0,xm+1-xs,4),np.uint8)
    a=a.copy(); a[holes]=0
    hull_a=a.copy()
    for x in range(xs,xm+1):
        r=runs.get(x)
        if not r: continue
        t,b=r
        gun[t-gy0:b+1-gy0,x-xs,:3]=rgb[t:b+1,x]; gun[t-gy0:b+1-gy0,x-xs,3]=a[t:b+1,x]
        # include antialiased fringe
        for yy in (t-1,b+1):
            if 0<=yy<h and gy0<=yy<gy1: gun[yy-gy0,x-xs,:3]=rgb[yy,x]; gun[yy-gy0,x-xs,3]=a[yy,x]
        hull_a[max(0,t-2):b+3,x]=0
    # pivot row: centre of barrel near its root
    root=[runs[x] for x in range(xs,min(xs+25,xm)) if runs.get(x)]
    py=int(np.mean([(t+b)/2 for t,b in root]))
    # extend gun to the left with a stub (hidden behind turret)
    stub=int(med*0.7); first=gun[:,0:1,:].copy()
    gun=np.concatenate([np.repeat(first,stub,axis=1),gun],axis=1)
    hull=np.dstack([rgb,hull_a])
    hx0,hy0,hx1,hy1=bbox(hull_a)
    hull=hull[hy0:hy1,hx0:hx1]
    sc=target_w/(hx1-hx0)
    def save(arr,fn):
        im=Image.fromarray(arr,'RGBA'); im=im.resize((max(1,round(arr.shape[1]*sc)),max(1,round(arr.shape[0]*sc))),Image.LANCZOS); im.save(OUT+fn,optimize=True); return im.size
    hs=save(hull,f'tank_{name}.png'); gs=save(gun,f'tank_{name}_gun.png')
    meta['tanks'][name]={'w':hs[0],'h':hs[1],'px':round((xs-hx0)*sc,1),'py':round((py-hy0)*sc,1),
      'gw':gs[0],'gh':gs[1],'gpx':round(stub*sc,1),'gpy':round((py-gy0)*sc,1),'glen':round((xm-xs)*sc,1)}
    print(name,meta['tanks'][name],'med',med)

for n in ['leopard2','abrams','t34','tiger','sherman','challenger2','t72','panther']: proc_tank(n)

# plane
rgb=np.array(Image.open(RAW+'plane.png').convert('RGB')); a=flood_alpha(rgb); x0,y0,x1,y1=bbox(a)
im=Image.fromarray(np.dstack([rgb,a])[y0:y1,x0:x1],'RGBA'); im=im.resize((640,round(640*im.height/im.width)),Image.LANCZOS); im.save(OUT+'plane.png',optimize=True); meta['plane']={'w':im.width,'h':im.height}

# props sheet 4x2
rgb=np.array(Image.open(RAW+'props.png').convert('RGB')); a=key_alpha(rgb); H,W=a.shape
names=[['pine','bare','palm','pole'],['hedgehog','wire','ruin','rock']]
# find row split & column splits by empty gaps
colsum=(a>40).sum(axis=0); rowsum=(a>40).sum(axis=1)
def segs(v,minlen=20):
    out=[];s=None
    for i,x in enumerate(v):
        if x>0 and s is None: s=i
        if x==0 and s is not None:
            if i-s>=minlen: out.append((s,i))
            s=None
    if s is not None: out.append((s,len(v)))
    return out
rows=segs(rowsum); print('rows',rows)
tgt={'pine':300,'bare':260,'palm':300,'pole':300,'hedgehog':120,'wire':110,'ruin':200,'rock':110}
for ri,(r0,r1) in enumerate(rows[:2]):
    cs=segs((a[r0:r1]>40).sum(axis=0)); print('cols',cs)
    for ci,(c0,c1) in enumerate(cs[:4]):
        n=names[ri][ci]; sub=np.dstack([rgb,a])[r0:r1,c0:c1]; bx=bbox(sub[:,:,3]); sub=sub[bx[1]:bx[3],bx[0]:bx[2]]
        im=Image.fromarray(sub,'RGBA'); hh=tgt[n]; im=im.resize((round(im.width*hh/im.height),hh),Image.LANCZOS); im.save(OUT+f'prop_{n}.png',optimize=True); meta['props'][n]={'w':im.width,'h':im.height}

# backgrounds
for n in ['steppe','winter','desert','night','city']:
    im=Image.open(RAW+f'bg_{n}.png').convert('RGB'); im=im.resize((3600,round(3600*im.height/im.width)),Image.LANCZOS); im.save(OUT+f'bg_{n}.jpg',quality=84,optimize=True)
# soils -> nahtlos durch Versatz-Ueberblendung (keine Spiegelung)
for n in ['earth','sand','rubble','frozen']:
    im=np.array(Image.open(RAW+f'soil_{n}.png').convert('RGB').resize((768,768),Image.LANCZOS)).astype(float)
    sh=np.roll(im,(384,384),axis=(0,1))
    t=np.linspace(-1,1,768); mx=np.clip((1-np.abs(t))/0.35,0,1); m=np.minimum.outer(mx,mx)[:,:,None]; m=m*m*(3-2*m)
    out=im*m+sh*(1-m)
    Image.fromarray(out.astype(np.uint8)).save(OUT+f'soil_{n}.jpg',quality=84,optimize=True)
Image.open(RAW+'icon.png').convert('RGB').resize((1024,1024),Image.LANCZOS).save('/home/user/BrawlTank/ios/BrawlTank/Assets.xcassets/AppIcon.appiconset/icon-1024.png')
Image.open(RAW+'icon.png').convert('RGB').resize((512,512),Image.LANCZOS).save(OUT+'keyart.jpg',quality=85)
open('/home/user/BrawlTank/Game/js/sprites.js','w').write('/* generiert von tools/process_assets.py */\nconst SPRITE_META = '+json.dumps(meta,indent=1)+';\n')
# preview sheet of split tanks on magenta
tk=list(meta['tanks']); sh=Image.new('RGB',(1300,4*330),'#a03080')
for i,n in enumerate(tk):
    hull=Image.open(OUT+f'tank_{n}.png'); gun=Image.open(OUT+f'tank_{n}_gun.png').rotate(25,expand=True,resample=Image.BICUBIC)
    ox,oy=(i%2)*650+20,(i//2)*330+90; sh.paste(hull,(ox,oy),hull); sh.paste(gun,(ox+hull.width-40,oy-80),gun)
sh.save('split.jpg')

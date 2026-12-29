import re,json,numpy as np,trimesh,zlib,sys
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import minimum_spanning_tree
from skimage.graph import MCP_Geometric
from ld import load
H=.0025
z=np.load('skin.npz');D=z['d'].astype(np.float32);LO=z['lo'];g=np.load('grid.npz');BONE,VES,ORG,MUS=[g[k] for k in('bone','ves','org','mus')]
GD=np.stack([nd.gaussian_filter(D,1.5,order=o) for o in((1,0,0),(0,1,0),(0,0,1))],-1).astype(np.float32)
DB=nd.distance_transform_edt(~BONE).astype(np.float32)*H-nd.distance_transform_edt(BONE).astype(np.float32)*H
GB=np.stack([nd.sobel(nd.gaussian_filter(DB,1),axis=a) for a in range(3)],-1).astype(np.float32)
N=np.array(D.shape)
def ix(p): return tuple(np.clip(((np.asarray(p)-LO)/H).astype(int),0,N-1).T)
def samp(A,p): return nd.map_coordinates(A,((np.asarray(p)-LO)/H-.5).T,order=1,mode='nearest')
def grad(A,p):
    v=np.stack([samp(A[...,k],p) for k in range(3)],-1);return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9)
VP=load('vaisseaux');LP=load('lymphatique');ALLV={}
for n,m,v,i,_ in VP: ALLV.setdefault(n,[]).append((v,i))
from vox import samples
def pts(names):
    out=[]
    for n in names:
        if n not in ALLV: print('!! absent',n);continue
        out+= [samples(v,i,.002) for v,i in ALLV[n]]
    return np.concatenate(out)
rng=np.random.default_rng(7)
def push(P,dmin,ends=True,it=12):
    P=P.copy()
    for _ in range(it):
        s=samp(D,P);bad=s<dmin
        if bad.any():P[bad]+=grad(GD,P[bad])*np.minimum(dmin-s[bad],.003)[:,None]
        b=samp(DB,P);bad=b<.0018
        if bad.any():P[bad]+=grad(GB,P[bad])*np.minimum(.002-b[bad],.002)[:,None]
    return P
def resamp(P,step):
    P=np.asarray(P);L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))];k=np.r_[True,np.diff(L)>1e-7];P,L=P[k],L[k]
    n=max(2,int(round(L[-1]/step))+1);t=np.linspace(0,L[-1],n);return np.stack([np.interp(t,L,P[:,a]) for a in range(3)],-1)
def smooth(P,sig,step=.002):
    P=resamp(P,step);n=len(P)
    if n<4:return P
    k=max(1,int(sig/step));a,b=P[0],P[-1];Q=np.concatenate([2*a-P[1:4*k+1][::-1],P,2*b-P[-4*k-1:-1][::-1]]);o=len(P[1:4*k+1]);Q=nd.gaussian_filter1d(Q,sig/step,axis=0)[o:o+n];Q[0],Q[-1]=a,b;return Q
def route(a,b,guide=None,shell=None,pad=.05,dmin=.0045,seed=0):
    a,b=np.array(a,float),np.array(b,float)
    lo=np.maximum(np.minimum(a,b)-pad,LO+H);hi=np.maximum(a,b)+pad;i0=np.clip(((lo-LO)/H).astype(int),0,N-2);i1=np.clip(((hi-LO)/H).astype(int)+1,1,N);s=tuple(slice(p,q) for p,q in zip(i0,i1))
    d=D[s]
    if shell is not None: c=1+np.minimum(((d-shell)/.0022)**2,40);c[d<.002]=3000
    else:
        c=np.ones(d.shape,np.float32)+1.2*MUS[s]+4*VES[s]+9*ORG[s];c[d<dmin]=200;c[d<.002]=3000;c=np.where(d<.007,c+2,c)
    c=np.where(BONE[s],900 if shell is None else 60,c);
    if guide is not None:
        P=guide[((guide>lo-.01)&(guide<hi+.01)).all(1)]
        if len(P):
            q=np.stack(np.meshgrid(*[LO[k]+(np.arange(i0[k],i1[k])+.5)*H for k in range(3)],indexing='ij'),-1).reshape(-1,3);dd=cKDTree(P).query(q,distance_upper_bound=.03)[0].reshape(d.shape);c=c*np.where(dd<.007,.28,np.where(dd<.015,.6,1))
    r=np.random.default_rng(seed);nz=nd.gaussian_filter(r.random(d.shape),2.2);nz=(nz-nz.mean())/(nz.std()+1e-9);c=c*np.clip(1+.16*nz,.6,1.5)
    def near(p):
        k=np.clip(((p-LO)/H).astype(int)-i0,0,np.array(d.shape)-1)
        if c[tuple(k)]<800 :return tuple(k)
        f=np.argwhere(c<800);return tuple(f[np.argmin(((f-k)**2).sum(1))])
    m=MCP_Geometric(c);ka,kb=near(a),near(b);m.find_costs([ka],[kb]);p=np.array(m.traceback(kb));P=LO+(p+i0+.5)*H
    return np.concatenate([[a],P[1:-1],[b]])
TUBES={}
def tube(name,P,r,bead=.16,r1=None):TUBES.setdefault(name,[]).append((P,r,bead,r1 or r))
def way(W,**k):
    seed=k.pop('seed',0);return np.concatenate([route(W[i],W[i+1],seed=seed+i,**k)[0 if i==0 else 1:] for i in range(len(W)-1)])
def fin(P,sig=.007,dmin=.005):
    for _ in range(3):P=push(smooth(P,sig),dmin)
    return smooth(P,.004)
# ---- noeuds : centres des composantes
NODE={}
for n,m,v,i,_ in LP:
    if 'node' not in n.lower() and 'tonsil' not in n:continue
    b=n[1:-1] if n.startswith('(') and n.endswith(')') else n
    t=trimesh.Trimesh(v,i,process=True);C=[c for c in t.split(only_watertight=False) if len(c.vertices)>8]
    NODE.setdefault(n,[]).extend(c.vertices.mean(0) for c in C)
NODE={k:np.array(v) for k,v in NODE.items()}
SIDE={'r':-1,'l':1}
def nk(b,s):
    for k in(b+'.'+s,'('+b+').'+s,b,'('+b+')'):
        if k in NODE:return k
    print('?? noeud',b);return None
def centre(names):  # ligne centrale d'un vaisseau du modèle, échantillons bruts
    return pts(names)
def mainline(names,a,b):
    P=pts(names);T=cKDTree(P);lo=P.min(0)-.02;i0=np.clip(((lo-LO)/H).astype(int),0,N-2);i1=np.clip(((P.max(0)+.02-LO)/H).astype(int)+1,1,N);sh=i1-i0;m=np.ones(sh,np.float32)*60;k=((P-LO)/H).astype(int)-i0;m[k[:,0],k[:,1],k[:,2]]=1
    pa,pb=P[np.argmin(((P-a)**2).sum(1))],P[np.argmin(((P-b)**2).sum(1))];q=lambda p:tuple(((p-LO)/H).astype(int)-i0);M=MCP_Geometric(m);M.find_costs([q(pa)],[q(pb)]);return smooth(LO+(np.array(M.traceback(q(pb)))+i0+.5)*H,.008,.004)
def shellpt(p,depth):
    p=np.array(p,float)[None]
    for _ in range(60):
        e=depth-samp(D,p)
        if abs(e[0])<3e-4:break
        p=p+grad(GD,p)*np.clip(e,-.004,.004)[:,None]
    return p[0]
def offset(L,o,depth):  # décale une ligne de o(t) mètres le long de la peau, à profondeur donnée
    n=len(L);t=np.linspace(0,1,n);T=np.gradient(L,axis=0);T/=np.linalg.norm(T,axis=1,keepdims=True)+1e-9;P=L.copy()
    for _ in range(8):P+=grad(GD,P)*np.clip(depth-samp(D,P),-.004,.004)[:,None]
    of=np.array([o(x) for x in t]);k=int(np.ceil(np.abs(of).max()/.0015))
    for _ in range(max(1,k)):
        n_=grad(GD,P);B=np.cross(n_,T);B/=np.linalg.norm(B,axis=1,keepdims=True)+1e-9;P=P+B*(of/max(1,k))[:,None]
        for _ in range(3):P+=grad(GD,P)*np.clip(depth-samp(D,P),-.003,.003)[:,None]
    return smooth(P,.010,.003)
def cyl(y,ang,s,cx,cz):return
def surf(p,dirn,last=False):
    p=np.array(p,float);u=np.array(dirn,float);u/=np.linalg.norm(u);t=np.arange(0,.3,.001);q=p+u*t[:,None];s=samp(D,q);k=(len(s)-1-np.argmax(s[::-1]>.004)) if last else np.argmax(s<.004);return q[k]
for s,sg in SIDE.items():
    R=lambda n:n+'.'+s
    X=lambda x,y,z_:np.array([sg*x,y,z_])
    h=lambda *a:zlib.crc32(('|'.join(map(str,a))).encode())%99991
    nod=lambda b:NODE[nk(b,s)]
    # --- membre inférieur, superficiels médiaux (suivent la grande veine saphène)
    GSV=[R('Great saphenous vein')];L=mainline(GSV,X(.06,.06,-.02),X(.045,.855,.05));INF=nod('Inferior superficial inguinal nodes');INF=INF[np.argsort(INF[:,1])]
    nmL='Superficial lymphatic vessel of lower limb.'+s
    toes=[X(.079,.022,.078),X(.090,.022,.076),X(.100,.021,.070),X(.110,.020,.062)]
    prof=lambda t,a:np.interp(t,[0,.12,.32,.5,.75,.93,1],[.45,.6,1,.7,1.25,.6,.3])*a
    for k,o in enumerate([-.024,-.013,-.004,.006,.016]):
        A=offset(L[4:-8],lambda t:prof(t,o)*sg,.0062+.0012*(k%3));st=A[0];tg=INF[k%len(INF)]
        head=way([shellpt(toes[min(k,3)],.0035),st],shell=.0038,seed=h('toe',s,k)) if k<4 else A[:1]
        tail=way([A[-1],tg],shell=.009,seed=h('ing',s,k));P=fin(np.concatenate([head[:-1],A,tail[1:]]),.008,.0042);tube(nmL,P,.00085)
        if k==2:  # anastomoses entre collecteurs
            REF=P
    # face antéro-latérale de la cuisse -> noeuds inguinaux
    SL,SM=nod('Superolateral superficial inguinal nodes'),nod('Superomedial superficial inguinal nodes')
    for k,(y,a) in enumerate([(.50,35),(.56,75),(.64,105),(.70,55)]):
        an=np.radians(a);p=surf(X(.085,y,-.005),[sg*np.sin(an),0,np.cos(an)]);tg=INF[(k+1)%len(INF)] if k!=2 else SL[0]
        tube(nmL,fin(way([shellpt(p,.0055),tg],shell=.0068,seed=h('th',s,k)),.011,.0045),.0008)
    # face postérieure de la jambe (petite veine saphène) -> noeuds poplités superficiels
    SP=nod('Superficial popliteal nodes');L=mainline([R('Small saphenous vein')],X(.1,.05,-.05),X(.078,.485,-.05))
    for k,o in enumerate([-.010,0.003,.014]):
        A=offset(L[3:-10],lambda t:np.interp(t,[0,.2,.6,1],[.5,.8,1,.35])*o,.006);st=shellpt(X([.118,.124,.105][k],[.022,.03,.03][k],[.035,.02,-.03][k]),.0035)
        P=np.concatenate([way([st,A[0]],shell=.0042,seed=h('ft',s,k))[:-1],A,way([A[-1],SP[k%len(SP)]],seed=h('pp',s,k))[1:]]);tube(nmL,fin(P,.008,.0042),.0008)
    # --- profonds du membre inférieur
    DP=nod('Deep popliteal nodes');at,pt,fb=nod('Anterior tibial node')[0],nod('Posterior tibial node')[0],nod('Fibular node')[0]
    GA=pts([R('Anterior tibial artery'),R('Dorsalis pedis artery')]);GP=pts([R('Posterior tibial artery'),R('Plantar arch')]);GF=pts([R('Fibular artery')]);GPOP=pts([R('Popliteal artery'),R('Popliteal vein')])
    GT=np.concatenate([GA,GP,GPOP])
    for k in range(2):
        tube('Tibial group of lymphatic vessels.'+s,fin(way([X(.081+.006*k,.060,.045),X(.076+.008*k,.10,-.012),X(.092,.2,-.018),at,DP[k%2]],guide=GT,seed=h('at',s,k)*3+k),.007),.00095)
        tube('Tibial group of lymphatic vessels.'+s,fin(way([X(.078+.008*k,.032,.01),X(.060,.075,-.052),X(.072,.2,-.05),pt,DP[k%2]],guide=GT,seed=h('pt',s,k)*3+k),.007),.00095)
    for k in range(2):tube('Fibular group of lymphatic vessels.'+s,fin(way([X(.098+.004*k,.065,-.06),fb,DP[k%2]],guide=np.concatenate([GF,GPOP]),seed=h('fb',s,k)*3+k),.007),.0009)
    DI=nod('Proximal deep inguinal node')[0];DI2=nod('Intermediate deep inguinal node')[0];GFE=pts([R('Popliteal artery'),R('Popliteal vein'),R('Femoral artery'),R('Femoral vein')])
    for k in range(3):tube('Femoral group of lymphatic vessels.'+s,fin(way([DP[k%len(DP)],X(.066,.60,-.004),X(.064,.72,.03),[DI2,DI,DI2][k]],guide=GFE,seed=h('fe',s,k)*3+k),.008),.00105)
    # --- paroi abdominale, fesse, périnée -> noeuds inguinaux superficiels
    nw='Superficial lymphatic vessels of abdominal wall and buttock.'+s
    for k,(c,dr,tg) in enumerate([(X(.05,1.035,.03),[0,0,1],SM[0]),(X(.075,1.02,.03),[sg*.35,0,1],SL[1]),(X(.09,1.01,0),[sg*1,0,.5],SL[2]),(X(.09,.99,-.02),[sg*1,0,-.35],SL[0]),(X(.07,.93,-.05),[sg*.5,0,-1],SL[1]),(X(.09,.86,-.05),[sg*1,0,-.8],INF[-1]),(X(.022,1.0,.03),[0,0,1],SM[1])]):
        tube(nw,fin(way([shellpt(surf(c,dr),.006),tg],shell=.0085,pad=.09,seed=h('ab',s,k)),.012,.0045),.0008)
    # --- membre supérieur superficiel
    CEP=mainline([R('Cephalic vein')],X(.28,.835,.02),X(.11,1.39,.0));BAS=mainline([R('Basilic vein')],X(.24,.85,.01),X(.152,1.305,-.01));MED=mainline([R('Median antebrachial vein')],X(.27,.87,.03),X(.2,1.07,.0))
    INFC=nod('Infraclavicular nodes');LAX=nod('Lateral axillary nodes');AXW=X(.150,1.318,-.022);BRN=nod('Brachial nodes');STR=nod('Supratrochlear nodes');CUB=nod('Cubital nodes')
    hand=lambda x,y,z_:shellpt(X(x,y,z_),.003)
    for k,(o,st) in enumerate([(-.010,(.292,.80,.005)),(0.001,(.302,.812,.012)),(.011,(.282,.79,.004))]):
        A=offset(CEP[3:-14],lambda t:np.interp(t,[0,.2,.5,.8,1],[.6,1,.8,.9,.3])*o,.0055);tg=INFC[k%len(INFC)]
        tube('Radial group of lymphatic vessels.'+s,fin(np.concatenate([way([hand(*st),A[0]],shell=.0036,seed=h('hr',s,k))[:-1],A,way([A[-1],tg],seed=h('if',s,k))[1:]]),.008,.004),.00085)
    for k,(o,st) in enumerate([(-.012,(.262,.785,.004)),(-.003,(.252,.79,.008)),(.007,(.243,.80,.014)),(.015,(.24,.82,.01))]):
        A=offset(BAS[3:-6],lambda t:np.interp(t,[0,.2,.5,.8,1],[.6,1,.7,.7,.3])*o,.0058)
        tg=[LAX[0],LAX[1],STR[0],LAX[0]][k]
        if k==2:A=A[A[:,1]<STR[0][1]-.012]
        tube('Ulnar group of lymphatic vessels.'+s,fin(np.concatenate([way([hand(*st),A[0]],shell=.0036,seed=h('hu',s,k))[:-1],A,way([A[-1],tg],seed=h('ax',s,k))[1:]]),.008,.004),.00085)
    for k,o in enumerate([-.006,.007]):
        A=offset(MED[2:-3],lambda t:np.interp(t,[0,.3,1],[.7,1,.6])*o,.0055);tube('Median group of lymphatic vessels.'+s,fin(np.concatenate([A,way([A[-1],CUB[k]],seed=h('cu',s,k))[1:]]),.008,.004),.0008)
    # profonds du membre supérieur
    GR=pts([R('Radial artery'),R('Brachial artery')]);GU=pts([R('Ulnar artery'),R('Superficial palmar arch'),R('Brachial artery')]);GB_=pts([R('Brachial artery'),R('Brachial veins'),R('Axillary vein'),R('Axillary artery')]);nd_='Deep lymphatic vessels of upper limb.'+s
    ra=pts([R('Radial artery')]);ua=pts([R('Ulnar artery')]);lowp=lambda P,y:P[np.argmin(abs(P[:,1]-y))]
    for k in range(2):
        tube(nd_,fin(way([lowp(ra,.855),lowp(ra,.97),CUB[k]],guide=GR,seed=h('dr',s,k)*3+k),.007),.0009);tube(nd_,fin(way([lowp(ua,.865),lowp(ua,.97),CUB[k+2]],guide=GU,seed=h('du',s,k)*3+k),.007),.0009)
    for k in range(2):tube(nd_,fin(way([CUB[[0,3][k]],lowp(pts([R('Brachial artery')]),1.2),BRN[k]],guide=GB_,seed=h('db',s,k)*3+k),.007),.001)
    # paroi thoracique antérieure et dos -> aisselle
    AA=nod('Anterior axillary nodes');PA=nod('Posterior axillary nodes');nt='Superficial lymphatic vessels of thoracic wall.'+s
    for k,(c,dr,tg) in enumerate([(X(.03,1.30,.03),[0,0,1],AA[0]),(X(.05,1.20,.03),[sg*.1,0,1],AA[1]),(X(.085,1.13,.03),[sg*.4,0,1],AA[2]),(X(.07,1.255,.03),[0,0,1],AA[3]),(X(.03,1.32,-.05),[0,0,-1],PA[0]),(X(.05,1.22,-.05),[sg*.1,0,-1],PA[1]),(X(.08,1.12,-.04),[sg*.4,0,-1],PA[2])]):
        wp=shellpt(X(.138,1.262+.012*(k-4),-.05),.012);P=way([shellpt(surf(c,dr),.006),wp],shell=.0088,pad=.06,seed=h('tw',s,k)) if k>3 else way([shellpt(surf(c,dr),.006),tg],shell=.0088,pad=.09,seed=h('tw',s,k));P=np.concatenate([P[:-1],route(wp,tg,pad=.03,seed=k)]) if k>3 else P;tube(nt,fin(P,.012,.0045),.0008)
    # cuir chevelu et face
    nf='Superficial lymphatic vessels of head.'+s
    HD=X(.0,1.62,-.01)
    for k,(dr,tn) in enumerate([([sg*.35,.55,.95],'Pre-auricular nodes'),([sg*.8,.9,.35],'Pre-auricular nodes'),([sg*.9,.9,-.25],'Mastoid nodes'),([sg*.6,.9,-.8],'Occipital nodes'),([sg*.25,.6,-1],'Occipital nodes')]):
        tn_=nod(tn);tube(nf,fin(way([shellpt(surf(HD,dr,True),.0042),tn_[k%len(tn_)]],shell=.0045,pad=.08,seed=h('hd',s,k)),.010,.003),.0007)
# --- chaînes et liens entre noeuds
FLOW={}  # groupe -> cible(s)
def F(a,*b):FLOW[a]=b
F('Occipital nodes','Superficial lateral cervical nodes');F('Mastoid nodes','Superficial lateral cervical nodes');F('Infra-auricular nodes','Superficial lateral cervical nodes');F('Pre-auricular nodes','Superficial parotid nodes');F('Superficial parotid nodes','Jugulodigastric node');F('Intraglandular parotid nodes','Jugulodigastric node')
F('Nasolabial node','Bucinator node');F('Bucinator node','Mandibular node');F('Mandibular node','Submandibular nodes');F('Submental nodes','Submandibular nodes');F('Submandibular nodes','Jugulodigastric node');F('Jugulodigastric node','Lateral superior jugular node');F('Palatine tonsil','Jugulodigastric node');F('Retropharyngeal nodes','Lateral superior jugular node')
F('Lateral superior jugular node','Anterior inferior jugular nodes');F('Anterior inferior jugular nodes','Inferior deep lateral cervical nodes');F('Superficial lateral cervical nodes','Inferior deep lateral cervical nodes');F('Superficial anterior cervical nodes','Inferior deep lateral cervical nodes.r','Inferior deep lateral cervical nodes.l');F('Thyroid nodes','Pretracheal nodes');F('Pretracheal nodes','Paratracheal cervical nodes');F('Paratracheal cervical nodes','Inferior deep lateral cervical nodes.r','Inferior deep lateral cervical nodes.l')
F('Inferior deep lateral cervical nodes','Supraclavicular nodes');F('Supraclavicular nodes','@angle')
F('Supratrochlear nodes','Lateral axillary nodes');F('Cubital nodes','Brachial nodes');F('Brachial nodes','Lateral axillary nodes');F('Lateral axillary nodes','Central axillary nodes');F('Anterior axillary nodes','Central axillary nodes');F('Posterior axillary nodes','Central axillary nodes');F('Interpectoral nodes','Apical axillary nodes');F('Central axillary nodes','Apical axillary nodes');F('Infraclavicular nodes','@angle');F('Apical axillary nodes','Infraclavicular nodes')
F('Parasternal nodes','@angle');F('Intercostal nodes','@duct');F('Prevertebral nodes','@duct');F('Superior diaphragmatic nodes','Juxta-oesophageal nodes');F('Inferior diaphragmatic nodes','Coeliac nodes');F('Juxta-oesophageal nodes','Inferior tracheobronchial nodes');F('Intrapulmonary nodes','Inferior tracheobronchial nodes');F('Inferior tracheobronchial nodes','Superior tracheobronchial nodes');F('Superior tracheobronchial nodes','Paratracheal thoracic nodes');F('Paratracheal thoracic nodes','@angle.r','@angle.l');F('Node of arch of azygos vein','Superior tracheobronchial nodes');F('Node of ligamentum arteriosum','Paratracheal thoracic nodes');F('Lateral pericardial nodes','Prepericardial nodes');F('Prepericardial nodes','Brachiocephalic nodes');F('Brachiocephalic nodes','@angle.r')
F('Right gastric nodes','Coeliac nodes');F('Right gastro-omental nodes','(Subpyloric nodes)');F('(Suprapyloric node)','Coeliac nodes');F('(Subpyloric nodes)','Superior pancreaticoduodenal nodes');F('(Retropyloric nodes)','Coeliac nodes');F('Cystic node','Coeliac nodes');F('Splenic nodes','Superior pancreatic nodes');F('Superior pancreatic nodes','Coeliac nodes');F('Inferior pancreatic nodes','Central superior mesenteric nodes');F('Superior pancreaticoduodenal nodes','Coeliac nodes');F('Coeliac nodes','@cist')
F('Appendicular nodes','Ileocolic nodes');F('Precaecal nodes','Ileocolic nodes');F('Retrocaecal nodes','Ileocolic nodes');F('Ileocolic nodes','Central superior mesenteric nodes');F('Right colic nodes','Central superior mesenteric nodes');F('Middle colic nodes','Central superior mesenteric nodes');F('Juxta-intestinal mesenteric nodes','Paracolic superior mesenteric nodes');F('Paracolic superior mesenteric nodes','Central superior mesenteric nodes');F('Central superior mesenteric nodes','@cist');F('Left colic nodes','Pre-aortic nodes');F('Sigmoid nodes','Left colic nodes');F('Pararectal nodes','Sigmoid nodes')
F('Prevesical nodes','Medial external iliac nodes.r','Medial external iliac nodes.l');F('Lateral vesical nodes','Medial external iliac nodes');F('Postvesical nodes','Obturator nodes.r','Obturator nodes.l');F('Obturator nodes','Medial external iliac nodes');F('Superior gluteal nodes','Medial common iliac nodes');F('Inferior gluteal nodes','Superior gluteal nodes');F('Lateral sacral nodes','Superior gluteal nodes');F('Median sacral nodes','Medial common iliac nodes')
F('Intermediate external iliac nodes','Lateral common iliac nodes');F('Medial external iliac nodes','Medial common iliac nodes');F('Lateral common iliac nodes','Subaortic nodes');F('Medial common iliac nodes','Subaortic nodes');F('Intermediate common iliac nodes','Subaortic nodes');F('Subaortic nodes','@lumb.r','@lumb.l');F('Inferior epigastric nodes','Intermediate external iliac nodes')
F('Lateral aortic nodes','@cist');F('Pre-aortic nodes','@cist');F('Retro-aortic nodes','@cist');F('Lateral caval nodes','@cist');F('Precaval nodes','@cist');F('Retrocaval nodes','@cist');F('Intermediate lumbar nodes','@cist')
F('Inferior superficial inguinal nodes','Superomedial superficial inguinal nodes');F('Superolateral superficial inguinal nodes','(Lateral lacunar node)');F('Superomedial superficial inguinal nodes','(Proximal deep inguinal node)');F('(Intermediate deep inguinal node)','(Proximal deep inguinal node)');F('(Proximal deep inguinal node)','(Medial lacunar node)');F('(Medial lacunar node)','Medial external iliac nodes');F('(Intermediate lacunar node)','Intermediate external iliac nodes');F('(Lateral lacunar node)','Intermediate external iliac nodes');F('Superficial popliteal nodes','Deep popliteal nodes')
OLD={n:v for n,m,v,i,_ in load('vaisseaux_lymphatiques')};OI={n:i for n,m,v,i,_ in load('vaisseaux_lymphatiques')}
duct=np.concatenate([OLD['Thoracic part of thoracic duct'],OLD['Abdominal part of thoracic duct']])
ANG={'l':np.array([.036,1.424,.022]),'r':np.array([-.036,1.424,.022])}
def tgt(k,side,p):
    if k.startswith('@angle'):sd=k[7:] or side or ('l' if p[0]>0 else 'r');return ANG[sd][None]
    if k=='@duct':return duct
    if k=='@cist':return OLD['(Cisterna chyli)']
    if k.startswith('@lumb'):q=OLD[('Right' if k[-1]=='r' else 'Left')+' lumbar lymphatic trunk'];return q[q[:,1]<q[:,1].min()+.006]
    if re.search(r'\.[rl]$',k):return NODE[k]
    b=[x for x in(k+'.'+(side or 'x'),k) if x in NODE];return NODE[b[0]] if b else (_ for _ in ()).throw(KeyError(k))
big=pts([n for n in ALLV if re.search('iliac|aorta|vena cava|jugular|subclavian|mesenteric|colic|coeliac|gastric|splenic|thoracic artery|axillary|facial|ileal|sigmoid|appendic',n)])
for n,C in NODE.items():
    m=re.match(r'^(.*)\.([rl])$',n);base,sd=(m[1],m[2]) if m else (n,None)
    if base not in FLOW:print('sans flux',n);continue
    nm='Lymphatic vessels of '+n;nb=len(C)
    if nb>1:
        dm=np.linalg.norm(C[:,None]-C[None],axis=-1);T=minimum_spanning_tree(dm).tocoo()
        for a,b,w in zip(T.row,T.col,T.data):
            mid=C[[a,b]].mean(0)
            if w>.085 or (abs(C[a][0])>.012 and abs(C[b][0])>.012 and C[a][0]*C[b][0]<0 and w>.05):continue
            tube(nm,fin(route(C[a],C[b],guide=big,pad=.02,dmin=.0035,seed=zlib.crc32(f'{n}{a}{b}'.encode())%9999),.0045,.0035),.0007)
    for t in FLOW[base]:
        Q=tgt(t,sd,C.mean(0));dd=np.linalg.norm(C[:,None]-Q[None],axis=-1);nl=2 if nb>3 and len(Q)>1 and not t.startswith('@') else 1;used=set()
        for f in np.argsort(dd.ravel()):
            a,b=divmod(int(f),len(Q))
            if a in used:continue
            used.add(a);tube(nm,fin(route(C[a],Q[b],guide=big,pad=.03,dmin=.0035,seed=zlib.crc32(f'{n}{t}{a}'.encode())%9999),.0055,.0035),.0008)
            if len(used)>=nl:break
# troncs subclaviers : le long de la veine axillaire / subclavière
for s,W in(('r','Right'),('l','Left')):
    A=NODE['Apical axillary nodes.'+s];nm=[n for n in ALLV if re.match(r'(Axillary vein|Subclavian vein|Subclavian artery|Axillary artery)\.'+s,n)]
    tube(W+' subclavian lymphatic trunk',fin(route(A[np.argmax(A[:,1])],ANG[s],guide=pts(nm),pad=.05,seed=5),.010),.0016,.1)
KEEP=[n for n in OLD if 'Lymphatic vessels of' not in n and 'group of' not in n and 'subclavian' not in n and 'vessel of lower' not in n]
# ---- maillage
def mesh(P,r,bead,r1,side=6,step=.0032):
    P=resamp(P,step);n=len(P)
    if n<3:P=resamp(P,.001);n=len(P)
    L=np.arange(n)*step;T=np.gradient(P,axis=0);T/=np.linalg.norm(T,axis=1,keepdims=True)+1e-12;u=np.cross(T[0],[0,0,1.]);u=u if np.linalg.norm(u)>.1 else np.cross(T[0],[1.,0,0]);U=[]
    for t in T:u=u-t*(u@t);u/=np.linalg.norm(u);U.append(u)
    U=np.array(U);B=np.cross(T,U);R=np.linspace(r,r1,n)*(1+bead*np.sin(L*2*np.pi/.0145)**2*1.6-bead*.6);R[0]*=.6;R[-1]*=.6
    a=np.arange(side)*2*np.pi/side;V=(P[:,None]+(np.cos(a)[None,:,None]*U[:,None]+np.sin(a)[None,:,None]*B[:,None])*R[:,None,None]).reshape(-1,3);NR=(np.cos(a)[None,:,None]*U[:,None]+np.sin(a)[None,:,None]*B[:,None]).reshape(-1,3)
    i=np.arange(n-1)[:,None]*side;j=np.arange(side)[None];j2=(j+1)%side;q=np.stack([i+j,i+side+j,i+side+j2,i+j,i+side+j2,i+j2],-1).reshape(-1,3)
    c0=[[0,k+1,k] for k in range(1,side-1)];c1=[[(n-1)*side,(n-1)*side+k,(n-1)*side+k+1] for k in range(1,side-1)];F=np.concatenate([q,c0,c1])
    return V,NR,F
OUT={};tot=0
for n,T in TUBES.items():
    v,nn,f=[],[],[];o=0
    for P,r,b,r1 in T:
        V,NR,F_=mesh(P,r,b,r1);v.append(V);nn.append(NR);f.append(F_+o);o+=len(V)
    OUT[n]=(np.concatenate(v).astype(np.float32),np.concatenate(nn).astype(np.float32),np.concatenate(f).astype(np.uint32));tot+=len(OUT[n][2])
for n in KEEP:
    v=OLD[n].copy();t=trimesh.Trimesh(v,OI[n],process=False);OUT[n]=(v,t.vertex_normals.astype(np.float32),OI[n])
import pickle;pickle.dump(OUT,open('lymph.pkl','wb'));print('objets',len(OUT),'tris',tot)
bad=0
for n,(v,_,f) in OUT.items():
    q=samp(D,v);b=samp(DB,v);
    if (q<.0015).any() or (b<-.004).mean()>.04:print('PB',n,'peau',round(float(q.min()*1000),1),'os%',round(float((b<-.004).mean()),2),'pire os',round(float(b.min()*1000),1))

for n in NODE:
    pass
for n,m,v,i,_ in LP:
    if 'node' in n.lower():
        q=samp(D,v)
        if q.min()<.001:print('noeud',n,round(float(q.min()*1000),1),grad(GD,v.mean(0)[None])[0].round(2),v.mean(0).round(3))
with open('lymph.bin','wb') as fb:
    idx=[];o=0
    for n,(v,nn,f) in OUT.items():
        idx.append([n,o,len(v),len(f)]);
        for a in(v.astype('<f4'),nn.astype('<f4'),f.astype('<u4')):b=a.tobytes();fb.write(b);o+=len(b)
json.dump(idx,open('lymph.idx.json','w'))

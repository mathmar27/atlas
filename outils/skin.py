from ld import load
import numpy as np,trimesh,json
from scipy.spatial import cKDTree
import scipy.sparse as sp
from scipy import ndimage as nd
from vox import samples
R=load('regions');_r=[]
_L={(n,m) for n,m,*_ in R};print('sans côté',{n for n,*_ in R if not n.endswith(('.l','.r'))})
for n,m,v,i,nd_ in R:
    if n.endswith('.l'):continue
    _r.append((n,m,v,i,nd_))
    if n.endswith('.r'):_r.append((n[:-2]+'.l',m,(v*[-1,1,1]).astype(np.float32),i[:,[0,2,1]].copy(),nd_))
R=_r;O=[r for r in R if r[1] not in('Skin-in','Black','Nail','Ligament')]
V=np.concatenate([r[2] for r in O]).astype(float);off=np.cumsum([0]+[len(r[2]) for r in O]);F=np.concatenate([r[3].astype(int)+o for r,o in zip(O,off)]);own=np.concatenate([np.full(len(r[3]),k) for k,r in enumerate(O)])
T=cKDTree(V);pr=T.query_pairs(1.2e-4,output_type='ndarray');_,lab=sp.csgraph.connected_components(sp.coo_matrix((np.ones(len(pr)),(pr[:,0],pr[:,1])),(len(V),)*2),False)
n=lab.max()+1;W=np.stack([np.bincount(lab,V[:,k],n) for k in range(3)],1)/np.bincount(lab,minlength=n)[:,None]
F=lab[F];k=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]);F,own=F[k],own[k]
def norms(W,F):
    a,b,c=W[F[:,0]],W[F[:,1]],W[F[:,2]];N=np.zeros_like(W);fn=np.cross(b-a,c-a);l=np.linalg.norm(fn,axis=1,keepdims=True)+1e-15
    for i,(p,q,r) in enumerate(((a,b,c),(b,c,a),(c,a,b))):
        u,v=q-p,r-p;an=np.arccos(np.clip((u*v).sum(1)/(np.linalg.norm(u,axis=1)*np.linalg.norm(v,axis=1)+1e-15),-1,1));np.add.at(N,F[:,i],fn/l*an[:,None])
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def sub(W,F,own):
    N=norms(W,F);e=np.sort(np.stack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]],1).reshape(-1,2),1);u,inv=np.unique(e,axis=0,return_inverse=True);inv=inv.reshape(-1,3)
    a,b=W[u[:,0]],W[u[:,1]];na,nb=N[u[:,0]],N[u[:,1]];m=(a+b)/2;pa=m-((m-a)*na).sum(1,keepdims=True)*na;pb=m-((m-b)*nb).sum(1,keepdims=True)*nb
    dp=(pa+pb)/2-m;ok=((na*nb).sum(1)>.5)[:,None];m=m+np.where(ok,dp*.75,0)
    mi=inv+len(W);F2=np.concatenate([np.stack(x,1) for x in((F[:,0],mi[:,0],mi[:,2]),(mi[:,0],F[:,1],mi[:,1]),(mi[:,2],mi[:,1],F[:,2]),(mi[:,0],mi[:,1],mi[:,2]))]);return np.concatenate([W,m]),F2,np.tile(own,4)
W2,F2,own2=sub(W,F,own);N2=norms(W2,F2)
# plis parasites du tronc et des membres (chevauchement de bords de régions) : lissage local
_E=np.concatenate([F2[:,[0,1]],F2[:,[1,2]],F2[:,[2,0]]]);_A=sp.coo_matrix((np.ones(len(_E)*2),(np.r_[_E[:,0],_E[:,1]],np.r_[_E[:,1],_E[:,0]])),(len(W2),)*2).tocsr();_A.data[:]=1;_d=np.asarray(_A.sum(1)).ravel()
fn=np.cross(W2[F2[:,1]]-W2[F2[:,0]],W2[F2[:,2]]-W2[F2[:,0]]);fn/=np.linalg.norm(fn,axis=1,keepdims=True)+1e-15;dv=np.ones(len(W2))
for q in range(3):np.minimum.at(dv,F2[:,q],(fn*N2[F2[:,q]]).sum(1))
_u,_c=np.unique(np.sort(_E,1),axis=0,return_counts=True);_b=np.zeros(len(W2),bool);_b[np.unique(_u[_c==1])]=True
X,Y,Z=W2.T;tr=(~_b)&((Y>.92)&(Y<1.29)&(abs(X)<.16)&(Z>0))&~((abs(X)<.03)&(Y<1.12)&(Y>1.0))&~((abs(abs(X)-.111)<.013)&(abs(Y-1.281)<.011))
m=(tr&(dv<.86)).astype(float);print('plis',int(m.sum()))
for _ in range(3):m=np.maximum(m,(_A@m>0)*.85*1.0*(tr))
m=m[:,None]
for _ in range(40):W2=W2+m*((_A@W2)/_d[:,None]-W2)*.6
N2=norms(W2,F2);print(len(W2),len(F2))
# --- attributs : r=rougeur, g=occlusion, b=veines, a=lèvres/mamelons
mesh=trimesh.Trimesh(W2,F2,process=False);np.savez('skinmesh.npz',v=W2,f=F2)
rng=np.random.default_rng(1);K=40;occ=np.zeros(len(W2));
for k in range(K):
    z=(k+.5)/K;ph=k*2.39996;d=np.array([np.sqrt(1-z*z)*np.cos(ph),np.sqrt(1-z*z)*np.sin(ph),z])
    t=np.cross(N2,np.where(abs(N2[:,:1])>.8,[[0,1.,0]],[[1.,0,0]]));t/=np.linalg.norm(t,axis=1,keepdims=True);b=np.cross(N2,t);dr=t*d[0]+b*d[1]+N2*d[2]
    h=mesh.ray.intersects_location(W2+N2*8e-4,dr,multiple_hits=False);dist=np.full(len(W2),9.);dist[h[1]]=np.linalg.norm(h[0]-W2[h[1]],axis=1);occ+=z*np.exp(-dist/.05)*(dist<9)
AO=1-occ/sum((k+.5)/K for k in range(K));print('ao',AO.min(),AO.mean())
E_=np.concatenate([F2[:,[0,1]],F2[:,[1,2]],F2[:,[2,0]]]);A=sp.coo_matrix((np.ones(len(E_)*2),(np.r_[E_[:,0],E_[:,1]],np.r_[E_[:,1],E_[:,0]])),(len(W2),)*2).tocsr();A.data[:]=1;Dg=np.asarray(A.sum(1)).ravel()+1
sm=lambda x,k:(lambda y:[y:=(A@y+y)/Dg for _ in range(k)][-1])(x)
AO=sm(AO,2)
x,y,zz=W2.T;ax=abs(x)
up=np.interp(ax,[0,.0075,.016,.0255],[1.5377,1.5398,1.5368,1.5318]);dn=np.interp(ax,[0,.010,.018,.0255],[1.5195,1.5202,1.5235,1.5308])
lip=np.where((zz>.08)&(ax<.027),np.clip((up-y)/.0009+.5,0,1)*np.clip((y-dn)/.0016+.5,0,1)*np.clip((.0258-ax)/.002+.5,0,1),0)
mam=(y>1.255)&(y<1.31)&(zz>.08)&(ax>.08)&(ax<.135);L=sp.identity(len(W2))-sp.diags(1/(Dg-1))@A;cv=(L@W2*N2).sum(1);cv=sm(cv,1)
nip=[];tm=cKDTree(W2);mir=tm.query(W2*[-1,1,1])[1];sc=cv+cv[mir]
i=np.where(mam&(x<0)&(ax>.1)&(ax<.122)&(y>1.262)&(y<1.29))[0];j=i[np.argmax(sc[i])];nip=[W2[j],W2[mir[j]]];print('mamelon',nip)
nip=np.array(nip);dn_=cKDTree(nip).query(W2)[0];are=np.clip((.0125-dn_)/.003+.5,0,1)*.62+np.clip((.0045-dn_)/.0015+.5,0,1)*.3
G=lambda p,r:np.exp(-(((W2*[1,1,1]-np.array(p))**2).sum(1))/(r*r))
Gs=lambda p,r:G(p,r)+G([-p[0],p[1],p[2]],r)
red=.75*Gs([.043,1.553,.078],.019)+.65*G([0,1.558,.108],.014)+.35*Gs([.03,1.6,.082],.012)+.3*G([0,1.505,.09],.02)
name=[r[0] for r in O];ear=np.zeros(len(W2))
def reg(rx,w):
    import re
    m=np.zeros(len(W2));f=np.array([bool(re.search(rx,nm)) for nm in name])[own2];m[np.unique(F2[f])]=1;return sm(m,10)*w
red+=reg('uricle|elix|ragus|concha|scapha|Triangular fossa',.55)+reg('Posterior region of elbow|Anterior region of knee|Heel',.42)+reg('Dorsal surfaces of digits',.4)+reg('Palm|Sole|Palmar|Plantar|eminence|arch of foot',.55)
# os sous-cutanés : peau plus claire
B=load('squelette');bp=np.concatenate([samples(v,i,.003) for _,_,v,i,_ in B]);bd=cKDTree(bp).query(W2,distance_upper_bound=.03)[0];bony=np.clip(1-bd/.012,0,1);bony=sm(bony,6)
VE=[r for r in load('vaisseaux') if any(k in r[0] for k in('Cephalic vein','Basilic vein','Median antebrachial','Median cubital','saphenous','Dorsal venous arch','Dorsal metatarsal veins','Dorsal metacarpal'))]
vp=np.concatenate([samples(v,i,.0015) for _,_,v,i,_ in VE]);vd=cKDTree(vp).query(W2,distance_upper_bound=.03)[0];vein=sm(np.clip(1-vd/.0075,0,1),1)**1.2
red=np.clip(red,0,1);a_=np.clip(np.maximum(lip,are),0,1);r_=np.clip(.5+red*.5-bony*.28,0,1)
C=np.stack([r_,AO,vein,a_],1).astype(np.float32);print(C.min(0),C.mean(0),C.max(0))
# --- sortie par région (toutes teintes fusionnées)
idx=[];fb=open('skin.bin','wb');o=0
def put(nm,v,nn,f,mat,c=None):
    global o;idx.append([nm,o,len(v),len(f),mat,c is not None])
    for a in(v,nn):b=a.astype('<f4').tobytes();fb.write(b);o+=len(b)
    b=f.astype('<u4').tobytes();fb.write(b);o+=len(b)
    if c is not None:b=c.astype('<f4').tobytes();fb.write(b);o+=len(b)
for nm in dict.fromkeys(name):
    f=F2[np.isin(own2,[k for k,q in enumerate(name) if q==nm])];u,inv=np.unique(f,return_inverse=True);put(nm,W2[u],N2[u],inv.reshape(-1,3),'Skin',C[u])
tn=lambda v,i:trimesh.Trimesh(v,i,process=False).vertex_normals
inn={}
for nm,m,v,i,_ in R:
    if m=='Skin-in':inn.setdefault(nm,[]).append((v,i))
    elif m in('Black','Nail','Ligament'):put(nm,v,tn(v,i),i,m)
for nm,l in inn.items():
    v=np.concatenate([a for a,_ in l]);of=np.cumsum([0]+[len(a) for a,_ in l]);f=np.concatenate([b.astype(int)+q for (_,b),q in zip(l,of)]);put(nm,v,tn(v,f),f,'Skin-in')
# yeux : sclère, iris, pupille
NV=load('nerfs_seuls')
for s in 'lr':
    for a,m in(('Sclera','Sclera'),('Iris','Iris')):
        for nm,_,v,i,_ in NV:
            if nm==a+'.'+s:put('Eye of face.'+s,v,tn(v,i),i,m)
    ir=np.concatenate([v for nm,_,v,i,_ in NV if nm=='Iris.'+s]);c=ir.mean(0);co=np.concatenate([v for nm,_,v,i,_ in NV if nm=='Cornea.'+s]);cc=co.mean(0);ax_=np.array([0,0,1.]);t=np.linspace(0,2*np.pi,25)[:-1];z0=ir[:,2].max()-.0002
    P=np.c_[c[0]+.0024*np.cos(t),c[1]+.0024*np.sin(t),np.full(24,z0)];P=np.r_[[[c[0],c[1],z0]],P];f=np.array([[0,k+1,(k+1)%24+1] for k in range(24)]);put('Eye of face.'+s,P,np.tile([0,0,1.],(25,1)),f,'Pupil')
fb.close();json.dump(idx,open('skin.idx.json','w'));print(len(idx))

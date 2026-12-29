from vox import *
import trimesh
from scipy.spatial import cKDTree
m=np.load('skinmesh.npz');V,F=m['v'],m['f'];M=trimesh.Trimesh(V,F,process=False)
g=G(V.min(0)-.02,V.max(0)+.02);vote=np.zeros(g.n,np.int8);n=g.n
for ax in range(3):
    a,b=[k for k in range(3) if k!=ax];A,B=np.meshgrid(np.arange(n[a]),np.arange(n[b]),indexing='ij');A,B=A.ravel(),B.ravel()
    o=np.zeros((len(A),3));o[:,a]=g.lo[a]+(A+.5)*H+1.3e-5;o[:,b]=g.lo[b]+(B+.5)*H+1.7e-5;o[:,ax]=g.lo[ax]-.01;d=np.zeros_like(o);d[:,ax]=1
    loc,ri,_=M.ray.intersects_location(o,d,multiple_hits=True);t=np.clip(np.ceil((loc[:,ax]-g.lo[ax])/H-.5).astype(int),0,n[ax]);tg=np.zeros((len(A),n[ax]+1),np.int32);np.add.at(tg,(ri,t),1);ins=(np.cumsum(tg,1)[:,:-1]%2)==1;ins=ins.reshape(n[a],n[b],n[ax]);vote+=np.moveaxis(ins,2,ax)
ins=vote>=2;ins|=ins[::-1];ins=nd.binary_fill_holes(nd.binary_opening(nd.binary_closing(ins))|(vote==3));lab,k=nd.label(ins);ins=lab==(np.argmax(np.bincount(lab.ravel())[1:])+1)
S=samples(V,F,.0016);ext=nd.distance_transform_edt(ins)*H-nd.distance_transform_edt(~ins)*H;near=np.abs(ext)<.02;idx=np.argwhere(near);dd=cKDTree(S).query(g.lo+(idx+.5)*H,workers=-1)[0]
out=ext.astype(np.float32);out[near]=np.where(ins[near],dd,-dd);print('litres',ins.sum()*H**3*1000,len(S));np.savez_compressed('skin.npz',d=out.astype(np.float16),lo=g.lo)

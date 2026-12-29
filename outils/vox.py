import numpy as np,trimesh
from scipy import ndimage as nd
from ld import load
H=.0025
def samples(v,f,h):
    # échantillonnage dense des triangles
    a,b,c=v[f[:,0]],v[f[:,1]],v[f[:,2]];L=np.maximum(np.maximum(np.linalg.norm(a-b,axis=1),np.linalg.norm(b-c,axis=1)),np.linalg.norm(c-a,axis=1))
    n=np.clip(np.ceil(L/h).astype(int),1,400);out=[]
    for k in np.unique(n):
        s=n==k;i,j=np.meshgrid(np.arange(k+1),np.arange(k+1));m=i+j<=k;u=(i[m]/k)[None,:,None];w=(j[m]/k)[None,:,None]
        A,B,C=a[s][:,None],b[s][:,None],c[s][:,None];out.append((A+(B-A)*u+(C-A)*w).reshape(-1,3).astype(np.float32))
    return np.concatenate(out) if out else np.zeros((0,3))
class G:
    def __init__(s,lo,hi): s.lo=np.array(lo);s.n=np.ceil((np.array(hi)-s.lo)/H).astype(int)
    def ix(s,p): return np.clip(((p-s.lo)/H).astype(int),0,s.n-1)
    def mark(s,parts):
        g=np.zeros(s.n,bool)
        for v,f in parts:
            i=s.ix(samples(v,f,H*.7));g[i[:,0],i[:,1],i[:,2]]=True
        return g
    def pt(s,i): return s.lo+(np.asarray(i)+.5)*H

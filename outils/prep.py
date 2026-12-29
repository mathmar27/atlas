# grilles d'obstacles
from vox import *
import re
z=np.load('skin.npz');d=z['d'].astype(np.float32);g=G(z['lo'],z['lo']);g.n=np.array(d.shape)
def solid(parts,fill=True):
    w=g.mark([(v,i) for _,_,v,i,_ in parts])
    return nd.binary_fill_holes(nd.binary_closing(w)) if fill else w
bone=solid([p for p in load('squelette')])
# canaux/fosses remplis par erreur : on garde le remplissage
V=load('vaisseaux');ves=g.mark([(v,i) for _,_,v,i,_ in V if 1]);ves=ves
heart=solid([p for p in V if re.search('atrium|ventricle',p[0])])
vis=load('visceres_seuls');hol=[p for p in vis if not re.search('lung|bronch|pleura|omentum|meso',p[0],re.I)]
org=np.zeros_like(bone)
for n in {p[0] for p in hol}: org|=solid([p for p in hol if p[0]==n])
mus=solid([p for p in load('muscles_seuls')],False);nrv=[p for p in load('nerfs_seuls') if re.search('gyr|lobul|medulla|pons|midbrain|eyeball|spinal',p[0],re.I)]
org|=solid(nrv)|heart
np.savez_compressed('grid.npz',bone=bone,ves=ves,org=org,mus=mus);print(bone.mean(),ves.mean(),org.mean(),mus.mean())

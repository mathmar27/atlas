import json,numpy as np
def load(f):
    b=open(f'/home/claude/tools/dump/{f}.bin','rb').read();r=[]
    for o in json.load(open(f'/home/claude/tools/dump/{f}.json')):
        v=np.frombuffer(b,np.float32,o['v'][1],o['v'][0]).reshape(-1,3);i=np.frombuffer(b,np.uint32,o['i'][1],o['i'][0]).reshape(-1,3);r.append((o['name'],o['mat'],v,i,o['node']))
    return r

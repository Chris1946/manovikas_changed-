"""Train only on simulated tracking coverage. No files or participant data as input. Run at project root with NumPy."""
import numpy as np,json
from pathlib import Path
rng=np.random.default_rng(93)
def simulate(n):
    y=rng.integers(4,size=n)
    x=np.array([[1,1,1,1],[0,0,0,0],[1,1,0,0],[0,0,1,1]],float)[y]
    return np.clip(x+rng.normal(0,.16,x.shape),0,1),y
x,y=simulate(800)
k=rng.normal(0,.5,(2,6)); b=np.full(6,.2); w=rng.normal(0,.3,(18,4));c=np.zeros(4)
def run(x):
    patches=np.lib.stride_tricks.sliding_window_view(x,2,axis=1)
    h=np.maximum(0,patches@k+b).reshape(len(x),18)
    z=h@w+c
    return patches,h,z
for step in range(360):
    patches,h,z=run(x)
    p=np.exp(z-z.max(1,keepdims=True))
    d=(p/p.sum(1,keepdims=True)-np.eye(4)[y])/len(y)
    dh=((d@w.T)*(h>0)).reshape(-1,6)
    k-=.08*(patches.reshape(-1,2).T@dh)
    b-=.08*dh.sum(0)
    w-=.08*h.T@d
    c-=.08*d.sum(0)
xx,yy=simulate(200)
assert (run(xx)[2].argmax(1)==yy).mean()>.95
Path('electron/lib/coverageWeights.json').write_text(json.dumps({a:v.round(7).tolist() for a,v in zip('kbwc',[k,b,w,c])}))

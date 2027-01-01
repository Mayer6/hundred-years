"""No real artwork or face data in tests. Synthetic feature control geometry."""
import copy
import numpy as np
from fit_rig import fit
from fit_render_gate import assess,FEATURES
rng=np.random.default_rng(618)
pupils=np.array([[-.03,1.45,.13],[.03,1.45,.13]])
hit={'groups':{'leftPupil':[{'point':pupils[0].tolist()}],'rightPupil':[{'point':pupils[1].tolist()}]}}
target={'faceCount':1,'imageWidth':640,'imageHeight':640,'leftPupil':[[260,300]],'rightPupil':[[380,300]]}
# Coherent symmetric lower-face feature displacement. Random synthetic
# sample positions are not a face generator and never shipped as asset.
for k in FEATURES:
    ps=np.column_stack([rng.uniform(-.05,.05,8),rng.uniform(1.375,1.423,8),rng.uniform(.09,.14,8)])
    hit['groups'][k]=[{'point':p.tolist()} for p in ps]
    t=ps.copy();t[:,1]-=.002
    target[k]=np.column_stack([320+2000*t[:,0],300-2000*(t[:,1]-1.45)]).tolist()
f,report,rows=fit(target,hit)
assert report['fit_points']>=35 and report['withheld_points']>=4
assert np.allclose(f(pupils),0)
a=np.array([[.04,1.40,.13],[-.04,1.40,.13]])
d=f(a);assert np.allclose(d[0]*[-1,1,1],d[1],atol=1e-7)
assert np.max(np.linalg.norm(d,axis=1))<=.008
bad=copy.deepcopy(target);bad['rightPupil']=[[265,300]]
try:fit(bad,hit)
except ValueError:pass
else:raise AssertionError('tiny reference must fail')
before=copy.deepcopy(target)
for k in FEATURES:
    before[k]=(np.array(before[k])+[0,8]).tolist()
after=copy.deepcopy(target)
for k in FEATURES:
    after[k]=(np.array(after[k])+[0,3]).tolist()
camera={'meta':{'camera':np.eye(4).ravel().tolist(),'projection':np.eye(4).ravel().tolist()},'errors':[]}
assert not assess(target,before,after)['technical_observation_pass']
assert assess(target,before,after,camera,camera)['technical_observation_pass']
wrong=copy.deepcopy(camera);wrong['meta']['camera'][12]=2
try:assess(target,before,after,camera,wrong)
except ValueError:pass
else:raise AssertionError('mismatched camera must fail')
regress=copy.deepcopy(after);regress['leftEye']=(np.array(regress['leftEye'])+[0,20]).tolist()
assert not assess(target,before,regress,camera,camera)['technical_observation_pass']
assert not assess(target,before,before,camera,camera)['technical_observation_pass']
print('PASS: bounded symmetric displacement, fixed eye sockets, withheld controls and independent detector regression gates')

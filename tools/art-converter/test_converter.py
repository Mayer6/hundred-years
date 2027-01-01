"""Independent analytic reference captures: a painted pottery calibration object.
Not a historical scan, AI original, or user NPC; held-out images not used to fit."""
from pathlib import Path
import json, tempfile, struct, math, os
import numpy as np
from PIL import Image
from converter import camera,convert,load_manifest
ROOT=Path(__file__).parent
d=ROOT/'demo'; d.mkdir(exist_ok=True)
def capture(az,el,size=384):
    r,u,f=camera(az,el); span=1.8
    xx,yy=np.meshgrid((np.arange(size)-(size-1)/2)*span/size,-(np.arange(size)-(size-1)/2)*span/size)
    base=xx.ravel()[:,None]*r+yy.ravel()[:,None]*u
    p=np.zeros_like(base); done=np.zeros(len(p),bool)
    # analytic asymmetric vessel; profile and pigment defined independently of reconstruction
    levels=np.array([-.60,-.56,-.44,-.26,-.02,.19,.37,.48,.56,.60])
    radii=np.array([.20,.27,.43,.50,.47,.36,.20,.19,.25,.25])
    for z in np.linspace(.90,-.90,230):
        remain=np.where(~done)[0]; q=base[remain]+z*f
        x,y,w=q.T; theta=np.arctan2(x,w)
        radius=np.interp(y,levels,radii)
        radius*=1+ .037*np.sin(3*theta+.8)+.021*np.cos(5*theta-y*4)
        inside=(y>=levels[0])&(y<=levels[-1])&(np.hypot(x,w)<=radius)
        ids=remain[inside];p[ids]=q[inside];done[ids]=True
    x,y,z=p[done].T; a=np.arctan2(x,z)
    cream=np.array([205.,173.,120.]); blue=np.array([42.,75.,91.]); brown=np.array([146,68,36.])
    rgb=np.tile(cream,(len(x),1))
    band=(np.abs(y-.35)<.021)|(np.abs(y+.38)<.024)|(np.abs(y+.31)<.012)
    motif=(np.abs(np.sin(6*a+3*np.sin(y*7)))<.20)&(np.abs(y)<.24)
    drops=(np.sin(8*a)*np.sin(15*y)>.35)&(np.abs(y)<.18)
    rgb[motif|band]=blue;rgb[drops]=brown
    noise=3*np.sin(a*63+y*311)+2*np.cos(a*137-y*59)
    rgba=np.zeros((len(p),4),np.uint8);rgba[done,:3]=np.clip(rgb+noise[:,None],0,255).astype(np.uint8);rgba[done,3]=255
    return Image.fromarray(rgba.reshape(size,size,4))
views=[]
for a,e,role in [(a,0,'fit') for a in range(0,360,45)]+[(45,35,'fit'),(225,-35,'fit'),(22.5,15,'holdout'),(202.5,-15,'holdout')]:
    name=f'view-{a}-{e}.png'
    if not (os.environ.get('HY_REUSE_TEST_CAPTURES')=='1' and (d/name).exists()): capture(a,e).save(d/name)
    views.append(dict(file=name,azimuth_deg=a,elevation_deg=e,role=role))
m=dict(schema="hy-calibrated-views-v1",asset_id="calibration-painted-vessel",source_rights="Original analytic test fixture, project-owned, not an actual historic vessel",span_m=1.8,bounds_m=[[-.8,-.8,-.8],[.8,.8,.8]],origin_m=[0,0,0],views=views)
manifest=d/'manifest.json';manifest.write_text(json.dumps(m,indent=2))
report=convert(manifest,d/'output',96)
print(json.dumps(report,indent=2))
assert min(report["fit_mask_iou"].values())>.95, report
assert min(report["heldout_mask_iou"].values())>.90, report
assert report["geometry_boundary_edges"]==0 and report["geometry_nonmanifold_edges"]==0
assert report["triangles"]>1000 and report["rigged"] is False and report["release_ready"] is False
glb=(d/'output'/'asset.glb').read_bytes(); magic,version,total=struct.unpack("<4sII",glb[:12]);assert magic==b"glTF" and version==2 and total==len(glb)
# Regression: reject uncalibrated or insufficient art; held-out view never enters texture fit.
assert len(report['texture_view_assignment'])==10
bad=dict(m,views=m['views'][:1]);(d/'bad.json').write_text(json.dumps(bad))
try:load_manifest(d/'bad.json')
except ValueError:pass
else:raise AssertionError("single view incorrectly accepted")
bad=dict(m,views=m['views'][:4]+[m['views'][0]]);(d/'bad2.json').write_text(json.dumps(bad))
try:load_manifest(d/'bad2.json')
except ValueError:pass
else:raise AssertionError("duplicate/poor coverage accepted")
print('PASS: fit and independent silhouette, output structural GLB, held-out separation, insufficient/duplicate calibration rejection.')

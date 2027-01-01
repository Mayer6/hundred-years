"""Single-image *observed landmark* constrained deformation of existing GLB.

The input hit locations must be from the actual rest mesh (same coordinate space)
and matching landmark groups. This is not image-to-full-3D or hidden-side recovery.
Preserves topology, skinning, bone transforms, materials and animation bytes.
No photograph is baked onto the face. Unknown depth remains inherited.
"""
import argparse, json, struct, hashlib
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.distance import cdist

def read_glb(p):
    raw=Path(p).read_bytes()
    magic,ver,ln=struct.unpack_from("<4sII",raw)
    if (magic,ver,ln)!=(b"glTF",2,len(raw)):raise ValueError("invalid GLB")
    n,kind=struct.unpack_from("<I4s",raw,12)
    if kind!=b"JSON":raise ValueError("missing JSON")
    g=json.loads(raw[20:20+n])
    size,kind=struct.unpack_from("<I4s",raw,20+n)
    if kind!=b"BIN\0" or 28+n+size!=len(raw):raise ValueError("one embedded BIN required")
    return g,bytearray(raw[28+n:])
def accessor(g,b,i):
    a=g['accessors'][i];v=g['bufferViews'][a['bufferView']]
    dt={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
    dims={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
    if a.get('sparse') or v.get('byteStride',dims*np.dtype(dt).itemsize)!=dims*np.dtype(dt).itemsize:raise ValueError("packed accessor required")
    return np.frombuffer(b,dtype=dt,count=a['count']*dims,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,dims)
def write_glb(p,g,b):
    j=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode();j+=b' '*((-len(j))%4)
    p.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(j)+len(b))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(b),b'BIN\0')+b)
def axes(yaw,pitch):
    f=np.array([np.sin(yaw),np.sin(pitch),np.cos(yaw)]); f/=np.linalg.norm(f)
    right=np.cross([0,1,0],f);right/=np.linalg.norm(right);up=np.cross(f,right)
    return np.stack([right,-up])
def plane_projection(p,q,center):
    yaw,pitch,roll,logscale,tx,ty=q
    u=(p-center)@axes(yaw,pitch).T
    R=np.array([[np.cos(roll),-np.sin(roll)],[np.sin(roll),np.cos(roll)]])
    return np.exp(logscale)*u@R.T+np.array([tx,ty])
def fit(target,src_hits,max_deform=.008):
    groups=src_hits['groups'];rows=[]
    supported={'faceContour','innerLips','outerLips','leftEye','rightEye','leftEyebrow','rightEyebrow','leftPupil','rightPupil','medianLine','nose','noseCrest'}
    for k,vs in groups.items():
        if k not in supported or k not in target or len(vs)!=len(target[k]):continue
        for i,(hit,t) in enumerate(zip(vs,target[k])):
            if not hit:continue
            p=np.asarray(hit['point']);t=np.asarray(t)
            if p.shape!=(3,) or t.shape!=(2,) or not np.isfinite(np.r_[p,t]).all():raise ValueError("invalid hit")
            rows.append((k,i,p,t,hit))
    if len(rows)<35 or not all(any(r[0]==k for r in rows) for k in ['leftPupil','rightPupil','nose','outerLips']):raise ValueError("insufficient observed features")
    P=np.array([r[2] for r in rows]);T=np.array([r[3] for r in rows])
    eye=[next(i for i,r in enumerate(rows) if r[0]==k) for k in ('leftPupil','rightPupil')]
    center=P[eye].mean(0);tcenter=T[eye].mean(0);baseline=np.linalg.norm(T[eye[0]]-T[eye[1]])
    if baseline<24:raise ValueError("reference face too small for reliable landmark fitting")
    Q=(T-tcenter)/baseline;weight=np.array([.35 if r[0]=='faceContour' else 2 if r[0].endswith('Pupil') else 1 for r in rows])
    held=np.array([i%4==2 and not k.endswith('Pupil') and k!='faceContour' for k,i,*_ in rows]);train=~held
    if held.sum()<4:raise ValueError('insufficient withheld landmarks')
    q0=np.array([0.,0.,0.,np.log(1/np.linalg.norm(P[eye[0]]-P[eye[1]])),0.,0.])
    bounds=([-0.8,-.5,-.5,q0[3]-.5,-.5,-.5],[.8,.5,.5,q0[3]+.5,.5,.5])
    def error(q):return ((plane_projection(P,q,center)-Q)[train]*weight[train,None]).ravel()
    q=least_squares(error,q0,bounds=bounds,loss='soft_l1',f_scale=.10).x
    pred=plane_projection(P,q,center);delta2=(Q-pred)/np.exp(q[3]);roll=q[2];R=np.array([[np.cos(roll),-np.sin(roll)],[np.sin(roll),np.cos(roll)]])
    disp=(delta2@R)@axes(*q[:2]);disp[eye]=0
    # Compact displacement cap, robust regularization, left/right eye centers
    # anchored and pupils excluded from changing the eyeball geometry.
    def cap(v,limit):
        return v*np.minimum(1,limit/np.maximum(np.linalg.norm(v,axis=1),1e-15))[:,None]
    disp=cap(disp,max_deform)
    # Reference-only points are not true dimensional observations. Do not
    # infer depth or alter the camera-axis component. Fit only local fields.
    X=P[train];D=disp[train];sigma=.013
    K=np.exp(-cdist(X,X,'sqeuclidean')/(2*sigma*sigma))
    coef=np.linalg.solve(K+np.diag(.1/(weight[train]**2)),D)
    def raw_field(p):
        out=np.empty_like(p,dtype=float)
        for j in range(0,len(p),4096):
            chunk=p[j:j+4096];k=np.exp(-cdist(chunk,X,'sqeuclidean')/(2*sigma*sigma));out[j:j+4096]=cap(k@coef,max_deform)
        return out
    # The rig's neutral head is symmetric about its local x midpoint. A
    # single tilted photograph cannot establish lasting left/right asymmetry.
    # Preserve the eye socket interface (the eyeballs and joint transforms
    # remain unchanged) and prevent a forced gaze / stretched eyelid.
    mid=float(center[0]);eyes=P[eye]
    def field(p):
        other=p.copy();other[:,0]=2*mid-other[:,0]
        mirrored=raw_field(other);mirrored[:,0]*=-1
        d=(raw_field(p)+mirrored)*.5
        near=cdist(p,eyes).min(1)
        u=np.clip((near-.012)/.016,0,1)
        return d*(u*u*(3-2*u))[:,None]
    F=field(P);after=plane_projection(P+F,q,center)
    def meanerr(v,idx):return float(np.mean(np.linalg.norm(v[idx]-Q[idx],axis=1))*baseline)
    return field,{'points':len(P),'fit_points':int(train.sum()),'withheld_points':int(held.sum()),'eye_baseline_px':float(baseline),'camera_yaw_pitch_roll_rad':q[:3].tolist(),'camera_scale_units_per_m':float(np.exp(q[3])),'reference_baseline_center_px':tcenter.tolist(),'fit_center_m':center.tolist(),'fit_before_px':meanerr(pred,train),'fit_after_px':meanerr(after,train),'withheld_before_px':meanerr(pred,held),'withheld_after_px':meanerr(after,held),'unobserved_depth':'no depth calibrated; symmetry regularization, inherited template depth','control_projection_metrics_only':True,'eye_socket_guard':True,'max_requested_displacement_m':max_deform},rows
def convert(base,hits,target,output):
    g,b=read_glb(base);orig=bytes(b)
    if len(g.get('meshes',[]))!=1 or len(g.get('skins',[]))!=1:raise ValueError("one skinned shared mesh expected")
    prims=g['meshes'][0]['primitives'];attrs=prims[0]['attributes']
    if not all(p['attributes']==attrs and not p.get('targets') for p in prims):raise ValueError("shared packed vertex attributes and no morph targets required")
    pos=accessor(g,b,attrs['POSITION']);norm=accessor(g,b,attrs['NORMAL']);P=pos.copy().astype(float);N=norm.copy().astype(float)
    h=json.loads(Path(hits).read_text());tar=json.loads(Path(target).read_text())
    if tar.get('faceCount')!=1:raise ValueError("exactly one target face required")
    f,report,rows=fit(tar,h)
    # Reject hits from a different geometry / accidental screenshot.
    for k,i,pt,t,hit in rows:
        face=np.asarray(hit['face'],int)
        if len(face)!=3 or np.any(face<0) or np.any(face>=len(P)):raise ValueError("bad hit triangle")
        a,c,d=P[face];bc=np.linalg.lstsq(np.stack([c-a,d-a],axis=1),pt-a,rcond=None)[0]
        approx=a+bc[0]*(c-a)+bc[1]*(d-a)
        if np.linalg.norm(approx-pt)>.0005 or min(bc.min(),1-bc.sum())<-.015:raise ValueError("hit does not match source mesh")
    allowed={'Skin','Skin details','Eyebrows','Eyelashes'}
    eligible=set();protected=set();faces=[]
    for p in prims:
        tri=accessor(g,b,p['indices']).reshape(-1,3).astype(int);faces.append(tri)
        ids=np.unique(tri);name=g['materials'][p['material']].get('name')
        (eligible if name in allowed else protected).update(ids.tolist())
    idx=np.array(sorted(eligible-protected));V=P[idx];d=f(V)
    # Ensure far/hidden areas remain at source template, not invented.
    report['unseen_geometry']='template retained; only local visible-region displacements; eye/hair/cloth untouched'
    eps=.0001;J=np.repeat(np.eye(3)[None,:,:],len(V),axis=0)
    for k in range(3):
        v=V.copy();v[:,k]+=eps;J[:,:,k]+=(f(v)-d)/eps
    # Limit deformation if any Jacobian becomes too compressed.
    scale=1.0
    while np.min(np.linalg.det(np.eye(3)+scale*(J-np.eye(3))))<.45:
        scale*=.75
        if scale<.1:raise ValueError("deformation singular")
    pos[idx]=(V+d*scale).astype(np.float32)
    nn=np.linalg.solve(np.transpose(np.eye(3)+scale*(J-np.eye(3)),(0,2,1)),N[idx,:,None])[:,:,0]
    norm[idx]=(nn/np.maximum(np.linalg.norm(nn,axis=1)[:,None],1e-12)).astype(np.float32)
    # Verify actual surface winding/strain. Keep topology, bones, eye and
    # clothing vertices, weights, skin and all animation accessors intact.
    F=np.concatenate(faces);changed=np.max(np.linalg.norm(pos-P,axis=1)[F],axis=1)>1e-6;F=F[changed]
    v0=P[F];v1=pos[F].astype(float);a=np.cross(v0[:,1]-v0[:,0],v0[:,2]-v0[:,0]);c=np.cross(v1[:,1]-v1[:,0],v1[:,2]-v1[:,0]);area=np.linalg.norm(a,axis=1);active=area>1e-10
    ratio=np.linalg.norm(c,axis=1)[active]/area[active];flips=int(np.sum(np.sum(a[active]*c[active],axis=1)<0))
    if flips or ratio.min()<.15 or ratio.max()>4:raise ValueError(f"deformed surface failed area/winding gate: {flips}, {ratio.min()}, {ratio.max()}")
    assert np.array_equal(pos[list(protected)],P[list(protected)])
    for key, arr in [('POSITION',pos),('NORMAL',norm)]:
        acc=g['accessors'][attrs[key]]
        if 'min' in acc:acc['min']=arr.min(0).astype(float).tolist()
        if 'max' in acc:acc['max']=arr.max(0).astype(float).tolist()
    affected_ranges=[]
    for key in ['POSITION','NORMAL']:
        a0=g['accessors'][attrs[key]];v0=g['bufferViews'][a0['bufferView']];start=v0.get('byteOffset',0)+a0.get('byteOffset',0);affected_ranges.append((start,start+a0['count']*12))
    for i,j in sorted(affected_ranges,reverse=True):orig=orig[:i]+bytes(j-i)+orig[j:]
    check=bytearray(b)
    for i,j in affected_ranges:check[i:j]=bytes(j-i)
    if bytes(check)!=orig:raise ValueError("unexpected binary edits")
    output=Path(output);write_glb(output,g,b)
    report.update({'status':'technical one-view fit only; not visual or identity approval','bones':len(g['skins'][0]['joints']),'vertex_count':len(P),'deformed_vertices':int(np.sum(np.linalg.norm(pos-P,axis=1)>1e-6)),'protected_vertices':len(protected),'binary_unchanged_except_position_normal':True,'animation_count':len(g.get('animations',[])),'applied_scale':scale,'max_displacement_mm':float(np.max(np.linalg.norm(pos-P,axis=1))*1000),'affected_triangles':int(len(F)),'flips':flips,'area_ratio_min':float(ratio.min()),'area_ratio_max':float(ratio.max()),'source_sha256':hashlib.sha256(Path(base).read_bytes()).hexdigest(),'output_sha256':hashlib.sha256(output.read_bytes()).hexdigest()})
    output.with_suffix('.fit.json').write_text(json.dumps(report,indent=2));return report
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('base');ap.add_argument('hits');ap.add_argument('target');ap.add_argument('output');a=ap.parse_args();print(json.dumps(convert(a.base,a.hits,a.target,a.output),indent=2))

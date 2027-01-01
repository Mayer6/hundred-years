"""A separate 2D observation gate, not a photorealism or 3D identity test."""
import argparse,json
from pathlib import Path
import numpy as np
FEATURES=('faceContour','innerLips','outerLips','leftEye','rightEye','leftEyebrow','rightEyebrow','nose','noseCrest','medianLine')
def normalized(lm):
    if lm.get('faceCount')!=1:raise ValueError('one face required')
    eye=np.vstack([lm['leftPupil'],lm['rightPupil']]);v=eye[1]-eye[0];b=float(np.linalg.norm(v))
    if eye.shape!=(2,2) or b<24 or not np.isfinite(eye).all():raise ValueError('insufficient eye baseline')
    R=np.array([[v[0],v[1]],[-v[1],v[0]]])/b
    data={}
    for k in FEATURES:
        a=np.asarray(lm[k],float)
        if len(a)<3 or a.ndim!=2 or a.shape[1]!=2 or not np.isfinite(a).all():raise ValueError('missing or invalid feature '+k)
        data[k]=(a-eye.mean(0))@R.T/b
    return data,b
def assess(reference,before,after,before_camera=None,after_camera=None):
    camera_verified=False
    if (before_camera is None)!=(after_camera is None):raise ValueError('paired camera reports required')
    if before_camera is not None:
        for k in ('camera','projection'):
            a=np.asarray(before_camera.get('meta',{}).get(k),float);c=np.asarray(after_camera.get('meta',{}).get(k),float)
            if a.shape!=(16,) or c.shape!=(16,) or not np.isfinite(a).all() or not np.allclose(a,c,rtol=0,atol=1e-8):raise ValueError('camera or projection mismatch')
        if before_camera.get('errors',[]) or after_camera.get('errors',[]):raise ValueError('renderer errors')
        camera_verified=True
    if any(before.get(k)!=after.get(k) for k in ('imageWidth','imageHeight')):raise ValueError('matched render dimensions required')
    ref,b=normalized(reference);base,b0=normalized(before);new,b1=normalized(after)
    if not .96<=b1/b0<=1.04:raise ValueError('render scale/eye anchor changed')
    def compare(x):
        diffs={}
        for k in FEATURES:
            if ref[k].shape!=x[k].shape:raise ValueError('incompatible landmark counts: '+k)
            diffs[k]=np.linalg.norm(ref[k]-x[k],axis=1)*b
        return {k:float(v.mean()) for k,v in diffs.items()},float(np.concatenate(list(diffs.values())).mean())
    m0,e0=compare(base);m1,e1=compare(new)
    improvement=(e0-e1)/max(e0,1e-9)
    # Conservative experimental gate. Even PASS means only an observed
    # improvement for review; no claim of equivalence, texture, 3D or animation.
    checks={'matched_camera_report':camera_verified,'overall_improvement_at_least_15pct':improvement>=.15,'all_groups_not_regressing_over_half_reference_pixel':all(m1[k]<=m0[k]+.5 for k in FEATURES),'eye_openings_not_regressing_over_quarter_reference_pixel':all(m1[k]<=m0[k]+.25 for k in ('leftEye','rightEye'))}
    return {'reference_eye_baseline_px':b,'before_render_eye_baseline_px':b0,'after_render_eye_baseline_px':b1,'before_group_mean_px':m0,'after_group_mean_px':m1,'before_mean_px':e0,'after_mean_px':e1,'improvement_fraction':improvement,'checks':checks,'technical_observation_pass':all(checks.values()),'visual_art_acceptance':False,'meaning':'Independent 2D detector comparison in matched renders, pupil-normalized. Not a face recognition score or depth/identity/realism validation.'}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('reference');p.add_argument('before');p.add_argument('after');p.add_argument('out');p.add_argument('--before-camera',required=True);p.add_argument('--after-camera',required=True);a=p.parse_args()
    r=assess(*[json.loads(Path(x).read_text()) for x in (a.reference,a.before,a.after,a.before_camera,a.after_camera)])
    Path(a.out).write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2))

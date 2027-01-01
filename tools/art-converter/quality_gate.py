"""Separate calibrated static quality checks; never an artistic or identity certification.
Inputs must be actual independent renders with matched camera/light, not source images pasted
over render outputs. Regions are explicitly supplied (e.g. eye/nose/mouth boxes).
"""
from hashlib import sha256
import numpy as np
from scipy.ndimage import binary_erosion

def compare(ref, actual, source_depth, reconstructed_depth, regions):
    a,b=np.asarray(ref),np.asarray(actual)
    if a.shape!=b.shape or a.ndim!=3 or a.shape[-1]!=4: raise ValueError("matched RGBA render dimensions required")
    da,db=np.asarray(source_depth),np.asarray(reconstructed_depth)
    if da.shape!=a.shape[:2] or db.shape!=da.shape: raise ValueError("matched calibrated depth required")
    m=a[:,:,3]>=128;n=b[:,:,3]>=128;valid=binary_erosion(m&n,iterations=2)
    if not valid.any(): raise ValueError("no comparable visible surface")
    if not (np.isfinite(da[m]).all() and np.isfinite(db[n]).all()): raise ValueError("invalid depth")
    rgb=np.abs(a[:,:,:3].astype(float)-b[:,:,:3].astype(float));depth=np.abs(da-db)*1000
    def stats(d,mask):
        if not mask.any(): return None
        v=d[mask];return dict(mae=float(v.mean()),p95=float(np.quantile(v,.95)))
    entries={}
    for k,box in regions.items():
        x,y,X,Y=box
        if not 0<=x<X<=a.shape[1] or not 0<=y<Y<=a.shape[0]:raise ValueError("invalid ROI")
        r=np.s_[y:Y,x:X];original=m[r]
        entries[k]={"coverage":float((original&n[r]).sum()/max(1,original.sum())),"rgb":stats(rgb[r],valid[r]),"depth_mm":stats(depth[r],valid[r])}
    return {"iou":float((m&n).sum()/max(1,(m|n).sum())),"reference_pixels_sha256":sha256(a.tobytes()).hexdigest(),"render_pixels_sha256":sha256(b.tobytes()).hexdigest(),"rgb":stats(rgb,valid),"depth_mm":stats(depth,valid),"roi":entries}

def calibrated_gate(views, required_regions=("eyes","nose","mouth")):
    """views: [{role:fit|holdout, albedo:compare(...), relight:[compare(...), compare(...)]}].
    Requires at least one real fit and one independent holdout render, distinct lights,
    and all requested region checks on at least one fit view. A boolean technical pass
    cannot claim input views are the same person, plausible unseen geometry, or usable skinning.
    """
    failures=[]
    if not any(v.get("role")=="fit" for v in views) or not any(v.get("role")=="holdout" for v in views): failures.append("fit and independent holdout needed")
    checked=set()
    fit_hashes={v.get("albedo",{}).get("reference_pixels_sha256") for v in views if v.get("role")=="fit"}
    hold_hashes={v.get("albedo",{}).get("reference_pixels_sha256") for v in views if v.get("role")=="holdout"}
    if not fit_hashes or not hold_hashes or None in fit_hashes|hold_hashes or fit_hashes&hold_hashes:failures.append("heldout reference pixel hash must differ from fit")
    def within(v,max_mean,max_p95):return bool(v is not None and v["mae"]<=max_mean and v["p95"]<=max_p95)
    for i,v in enumerate(views):
        label=v.get("name",str(i)); a=v.get("albedo",{}); lights=v.get("relight",[])
        if v.get("role") not in ("fit","holdout"): failures.append(label+": invalid role")
        if a.get("iou",0)<.97 or not within(a.get("depth_mm"),1.5,4) or not within(a.get("rgb"),6,22):failures.append(label+": silhouette/depth/color")
        if len(lights)<2 or len(set(v.get("light_ids",[])))<2 or len(v.get("light_ids",[]))!=len(lights) or len({z.get("reference_pixels_sha256") for z in lights})<2 or len({z.get("render_pixels_sha256") for z in lights})<2:failures.append(label+": two distinct matched light renders required")
        for j,z in enumerate(lights):
            if z.get("iou",0)<.97 or not within(z.get("rgb"),7,25):failures.append(label+": relight "+str(j))
        for region in required_regions:
            roi=a.get("roi",{}).get(region)
            if roi is None:continue
            if v.get("role")=="fit":checked.add(region)
            if roi["coverage"]<.95 or not within(roi["rgb"],6,18) or not within(roi["depth_mm"],1.5,3.5):failures.append(label+": region "+region)
            for j,z in enumerate(lights):
                r=z.get("roi",{}).get(region)
                if r is None or r["coverage"]<.95 or not within(r["rgb"],8,25):failures.append(label+": relight "+str(j)+" region "+region)
    for r in required_regions:
        if r not in checked:failures.append("missing fit ROI: "+r)
    return {"static_calibrated_pass":not failures,"failures":failures,"artistic_acceptance":False,"identity_certification":False,"animation_verified":False}

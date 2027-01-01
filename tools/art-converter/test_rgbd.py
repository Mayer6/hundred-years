"""Analytic calibrated sphere and same-outline corrupted face-ROI negative control."""
import json, tempfile, struct
from pathlib import Path
import numpy as np
from PIL import Image
from converter import convert,camera,load_manifest
from quality_gate import compare,calibrated_gate
with tempfile.TemporaryDirectory() as tmp:
    d=Path(tmp); n=256; span=1.5; radius=.46
    xx,yy=np.meshgrid((np.arange(n)-(n-1)/2)*span/n,-(np.arange(n)-(n-1)/2)*span/n)
    mask=xx*xx+yy*yy<radius*radius;depth=np.sqrt(np.maximum(0,radius*radius-xx*xx-yy*yy))
    views=[]
    for az,el,role in [(az,0,"fit") for az in range(0,360,45)]+[(45,35,"fit"),(225,-35,"fit"),(22.5,15,"holdout")]:
        r,u,f=camera(az,el);p=xx[:,:,None]*r+yy[:,:,None]*u+depth[:,:,None]*f
        img=np.zeros((n,n,4),np.uint8)
        img[:,:,:3]=np.clip((p/radius*.35+.5)*255,0,255).astype(np.uint8);img[:,:,3]=mask*255
        name=str(az)+"_"+str(el);Image.fromarray(img).save(d/(name+".png"))
        encoded=np.where(mask,np.round((depth+span)/(2*span)*65535),0).astype("<u2");encoded.tofile(d/(name+".raw"))
        views.append(dict(file=name+".png",depth=name+".raw",azimuth_deg=az,elevation_deg=el,role=role))
    manifest=dict(schema="hy-calibrated-views-v1",asset_id="analytic-calibration-sphere",source_rights="original analytic test",span_m=span,bounds_m=[[-.7]*3,[.7]*3],depth_encoding="uint16le_front_dot_span_v1",views=views)
    p=d/"manifest.json";p.write_text(json.dumps(manifest));a=convert(p,d/"out",96,depth_assisted=True)
    assert a["geometry_boundary_edges"]==0 and a["geometry_nonmanifold_edges"]==0
    assert min(a["heldout_mask_iou"].values())>.95 and a["normal_sha256"],a["heldout_mask_iou"]
    glb=(d/"out"/"asset.glb").read_bytes();js_length=struct.unpack_from("<I",glb,12)[0];g=json.loads(glb[20:20+js_length]);assert g["materials"][0]["normalTexture"]["index"]==1
    assert not a["rigged"] and not a["release_ready"]
    bad=dict(manifest,views=[dict(v) for v in views]);bad["views"][0]["depth"]="absent.raw";(d/"bad.json").write_text(json.dumps(bad))
    try:load_manifest(d/"bad.json",True)
    except ValueError:pass
    else:raise AssertionError("Accepted missing calibrated depth")
    # A bad same-outline crop and incorrect dark light must fail even with IoU=1.
    front=np.array(Image.open(d/"0_0.png"));regions={"eyes":[92,74,164,106],"nose":[104,108,152,136],"mouth":[96,140,160,170]}
    good=compare(front,front,depth,depth,regions)
    held=np.array(Image.open(d/"22.5_15.png"));hold=compare(held,held,depth,depth,{})
    def light_variant(source,offset,roi):
        rendered=source.copy();rendered[:,:,:3]=np.clip(source[:,:,:3].astype(int)+offset,0,255).astype(np.uint8)
        return compare(rendered,rendered,depth,depth,roi)
    a_l=light_variant(front,-15,regions);a_r=light_variant(front,16,regions)
    b_l=light_variant(held,-15,{});b_r=light_variant(held,16,{})
    views_report=[dict(name="fit",role="fit",albedo=good,relight=[a_l,a_r],light_ids=["L","R"]),dict(name="hold",role="holdout",albedo=hold,relight=[b_l,b_r],light_ids=["L","R"])]
    assert calibrated_gate(views_report)["static_calibrated_pass"]
    bad=front.copy();bad[74:106,92:164,:3]=255-bad[74:106,92:164,:3];neg=compare(front,bad,depth,depth,regions);assert neg["iou"]==1.0
    views_report[0]["albedo"]=neg;assert not calibrated_gate(views_report)["static_calibrated_pass"]
    views_report[0]["albedo"]=good;views_report[0]["relight"]=[a_l,neg];assert not calibrated_gate(views_report)["static_calibrated_pass"]
    views_report[0]["relight"]=[a_l,a_l];assert not calibrated_gate(views_report)["static_calibrated_pass"]
    views_report[0]["relight"]=[a_l,a_r];views_report[1]["albedo"]=good;assert not calibrated_gate(views_report)["static_calibrated_pass"]
    print(json.dumps({"triangles":a["triangles"],"heldout_iou":a["heldout_mask_iou"],"depth_required":True,"normal_atlas":True,"negative_same_outline_rejected":True,"negative_relight_rejected":True,"artistic_acceptance":False}))

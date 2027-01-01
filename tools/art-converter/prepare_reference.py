"""Prepare one observed artwork for local relative-depth inference.
Preserve aspect (no stretch) and record source mapping. This is not multi-view
calibration and relative-depth results must never be accepted as RGB-D meters.
"""
import argparse, hashlib, json
from pathlib import Path
import numpy as np
from PIL import Image

def prepare(image,output,width=518,height=392,landmarks=None):
    if not 64<=width<=2048 or not 64<=height<=2048:raise ValueError("input dimensions")
    output.mkdir(parents=True,exist_ok=True)
    im=Image.open(image).convert("RGB")
    boxes={"full":[0,0,im.width,im.height]}
    if landmarks:
        lm=json.loads(landmarks.read_text())
        if lm.get("faceCount")!=1 or lm.get("imageWidth")!=im.width or lm.get("imageHeight")!=im.height:raise ValueError("one matching face landmark observation required")
        pts=np.array(sum([lm.get(k,[]) for k in ["faceContour","leftEye","rightEye","leftEyebrow","rightEyebrow","outerLips"]],[]))
        if pts.ndim!=2 or pts.shape[1]!=2 or len(pts)<25 or not np.isfinite(pts).all():raise ValueError("invalid face landmarks")
        lo,hi=pts.min(0),pts.max(0);c=(lo+hi)/2;radius=(hi-lo).max()*.85
        boxes["face"]=[max(0,int(c[0]-radius)),max(0,int(c[1]-radius)),min(im.width,int(c[0]+radius)),min(im.height,int(c[1]+radius))]
    transforms={}
    for label,box in boxes.items():
        p=im.crop(box);scale=min(width/p.width,height/p.height);w,h=max(1,round(p.width*scale)),max(1,round(p.height*scale));x,y=(width-w)//2,(height-h)//2
        pixels=np.asarray(p.resize((w,h),Image.Resampling.LANCZOS));pad=np.pad(pixels,((y,height-y-h),(x,width-x-w),(0,0)),mode="edge")
        dest=output/(label+"-input.png");Image.fromarray(pad).save(dest)
        transforms[label]={"source_box":box,"scaled_size":[w,h],"origin_xy":[x,y],"input_size":[width,height],"scale":scale,"sha256":hashlib.sha256(dest.read_bytes()).hexdigest()}
    r={"schema":"hy-single-art-reference-v1","source_sha256":hashlib.sha256(image.read_bytes()).hexdigest(),"visible_views":1,"hidden_geometry_known":False,"metric_calibrated_depth":False,"artistic_acceptance":False,"transforms":transforms}
    (output/"reference-transform.json").write_text(json.dumps(r,indent=2));return r
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("image",type=Path);p.add_argument("out",type=Path);p.add_argument("--landmarks",type=Path);p.add_argument("--width",type=int,default=518);p.add_argument("--height",type=int,default=392);a=p.parse_args();print(json.dumps(prepare(a.image,a.out,a.width,a.height,a.landmarks),indent=2))

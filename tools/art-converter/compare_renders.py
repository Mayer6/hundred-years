"""Actual Blender render vs input and held-out angular photographs."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import binary_erosion
import numpy as np,json
d=Path(__file__).parent/'demo'; out=d/'output'
pairs=[('Front (fit)','view-0-0.png','front.png'),('Held-out 22.5 / 15','view-22.5-15.png','holdout.png'),('Held-out 202.5 / -15','view-202.5--15.png','holdout-back.png')]
sheet=Image.new('RGB',(2*384,3*420+55),(28,33,40));draw=ImageDraw.Draw(sheet)
fnt=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',18)
draw.text((15,12),'CPU image-to-3D | source vs actual GLB render',font=fnt,fill='white')
draw.text((15,35),'Original calibration input',font=fnt,fill='#d4edf0');draw.text((399,35),'Blender 4.3 output',font=fnt,fill='#d4edf0')
metrics={}
for j,(label,source,result) in enumerate(pairs):
    p=Image.open(d/source).convert('RGBA'); q=Image.open(out/result).convert('RGBA')
    a=np.asarray(p);b=np.asarray(q);m=a[:,:,3]>=128;n=b[:,:,3]>=128
    both=binary_erosion(m&n,iterations=2)
    err=np.abs(a[:,:,:3].astype(float)-b[:,:,:3].astype(float))[both]
    metrics[label]=dict(mask_iou=float((m&n).sum()/(m|n).sum()),interior_rgb_mae=float(err.mean()),interior_rgb_rmse=float(np.sqrt(np.mean(err**2))))
    y=55+j*420
    for x,im in ((0,p),(384,q)): sheet.paste(im,(x,y),im)
    draw.text((12,y+388),label+' | silhouette '+f'{metrics[label]["mask_iou"]:.1%}'+' | color error '+f'{metrics[label]["interior_rgb_mae"]:.1f}/255',font=fnt,fill='white')
sheet.save(out/'compare.png')
(out/'render-metrics.json').write_text(json.dumps(metrics,indent=2))
print(json.dumps(metrics,indent=2))
assert all(m['mask_iou']>.90 for m in metrics.values())

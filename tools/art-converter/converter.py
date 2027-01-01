"""Calibrated RGBA multi-view silhouette, optional RGB-D carving and UV texture converter.
No learned depth, GPU, model download, or animation claim. Python >=3.10.
"""
import argparse, hashlib, json, math, struct, time
from pathlib import Path
import numpy as np
from scipy.ndimage import distance_transform_edt, map_coordinates, maximum_filter, gaussian_filter
from PIL import Image

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()

def camera(az,el):
    a,e=np.radians([az,el])
    r=np.array([np.cos(a),0,-np.sin(a)],np.float32)
    d=np.array([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)],np.float32)
    return r,np.cross(d,r),d

def project(P,cam,shape,span,origin):
    h,w=shape; r,u,d=cam; q=P-origin
    return (q@r)*w/span+(w-1)/2, -(q@u)*h/span+(h-1)/2, q@d

def load_manifest(path,depth_assisted=False):
    data=json.loads(path.read_text())
    if data.get("schema")!="hy-calibrated-views-v1": raise ValueError("schema mismatch")
    if not isinstance(data.get("asset_id"),str) or not data["asset_id"]: raise ValueError("asset id required")
    if not isinstance(data.get("source_rights"),str) or not data["source_rights"].strip(): raise ValueError("missing source provenance/permission")
    if not isinstance(data.get("views"),list) or not 4<=len(data["views"])<=24: raise ValueError("4–24 views required")
    span=float(data["span_m"]); b=np.array(data["bounds_m"],np.float32); origin=np.array(data.get("origin_m",[0,0,0]),np.float32)
    if b.shape!=(2,3) or origin.shape!=(3,) or not np.isfinite(b).all() or not np.isfinite(origin).all() or not (b[1]>b[0]).all() or not 0<span<10000: raise ValueError("bad calibration")
    views=[]
    if depth_assisted and data.get("depth_encoding")!="uint16le_front_dot_span_v1": raise ValueError("calibrated depth encoding required")
    root=path.parent.resolve()
    for v in data["views"]:
        p=(root/v["file"]).resolve()
        if not p.is_relative_to(root) or not p.is_file(): raise ValueError("invalid local image path")
        az,el=float(v["azimuth_deg"]),float(v["elevation_deg"])
        if not math.isfinite(az+el) or not -90<=el<=90: raise ValueError("invalid camera")
        with Image.open(p) as im:
            if im.mode!="RGBA" or im.width!=im.height or not 64<=im.width<=2048: raise ValueError("square calibrated RGBA required")
            img=np.asarray(im)
        mask=img[:,:,3]>=128
        if mask.mean()>.95 or mask.mean()<.001 or mask[0].any() or mask[-1].any() or mask[:,0].any() or mask[:,-1].any(): raise ValueError("cropped/empty/full mask")
        item=dict(path=p,img=img,mask=mask,cam=camera(az,el),az=az%360,el=el,role=v.get("role","fit"),sha=sha(p),name=v["file"])
        if depth_assisted:
            z=(root/v["depth"]).resolve()
            if not z.is_relative_to(root) or not z.is_file() or z.stat().st_size!=2*mask.size: raise ValueError("bad depth path/shape")
            dep=np.fromfile(z,dtype="<u2").reshape(mask.shape)
            if (dep[mask]==0).mean()>.03: raise ValueError("missing calibrated foreground depth")
            item.update(depth=(dep.astype(np.float32)/65535*2*span-span),depth_sha256=sha(z),depth_file=v["depth"])
        views.append(item)
    if any(v["role"] not in ("fit","holdout") for v in views): raise ValueError("invalid view role")
    fit=[v for v in views if v["role"]=="fit"]; valid=[v for v in views if v["role"]=="holdout"]
    if len(views)>24 or len(fit)<4: raise ValueError("4–24 views required")
    horizon=sorted(set(round(v["az"],3) for v in fit if abs(v["el"])<45))
    if len(horizon)<4 or max(np.diff(horizon+[horizon[0]+360]))>100: raise ValueError("insufficient around-object view coverage")
    if len(set(v["sha"] for v in fit))!=len(fit): raise ValueError("duplicate input images")
    return data,b,origin,span,fit,valid

def field_from_views(b,origin,span,views,n,tol,depth_assisted=False):
    axes=[np.linspace(b[0,i],b[1,i],n,dtype=np.float32) for i in range(3)]
    Y,Z=np.meshgrid(axes[1],axes[2],indexing="ij")
    field=np.full((n,n,n),np.inf,np.float32)
    for v in views:
        mask=v["mask"]; h,w=mask.shape
        sdf=((distance_transform_edt(mask)-distance_transform_edt(~mask))*span/w).astype(np.float32)
        if depth_assisted:
            # Conservative frontmost calibrated depth on a 3x3 fringe,
            # interior only. No claim that RGB alone provides these depths.
            raw=np.where(mask,v["depth"],-span)
            front=maximum_filter(raw,size=3)
            # At reliable smooth depth pixels use bilinear subpixel value;
            # use conservative frontmost at depth jumps and near silhouette.
            low=-maximum_filter(-np.where(mask,raw,span),size=3)
            reliable=mask & ((front-low)<2.5*span/w)
            depth=np.where(reliable,raw,front).astype(np.float32)
            conf=(distance_transform_edt(mask)>2).astype(np.float32)
            depth_tol=float(np.min((b[1]-b[0])/(n-1)))*.30
        for i,x in enumerate(axes[0]):
            P=np.column_stack((np.full(Y.size,x,np.float32),Y.ravel(),Z.ravel()))
            a,c,depth_z=project(P,v["cam"],mask.shape,span,origin)
            S=map_coordinates(sdf,[c,a],order=1,mode="constant",cval=-span,prefilter=False).reshape(n,n)
            s= S+tol
            if depth_assisted:
                z=map_coordinates(depth,[c,a],order=1,mode="constant",cval=-span,prefilter=False)
                ok=map_coordinates(conf,[c,a],order=0,mode="constant",cval=0,prefilter=False)>0
                carve=(z-depth_z+depth_tol).reshape(n,n)
                s=np.minimum(s,np.where(ok.reshape(n,n),carve,np.inf))
            field[i]=np.minimum(field[i],s)
    if not (field>0).any(): raise ValueError("inconsistent masks/camera calibration: empty volume")
    if any(np.take(field,j,axis=i).max()>0 for i in range(3) for j in (0,-1)): raise ValueError("shape touches crop boundary")
    return field

# Six shared-diagonal tetrahedra per cell; interpolate actual zero level set.
C=np.array([[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]],np.int32)
T=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]]
def iso_mesh(F,b,smooth_normals=False):
    n=F.shape[0]
    # Keep zero crossings from collapsing onto corners under float32 export.
    eps=float(np.min((b[1]-b[0])/(n-1)))*1e-3
    F=np.where(np.abs(F)<eps,np.where(F>=0,eps,-eps),F).astype(np.float32)
    vals=[F[x:x+n-1,y:y+n-1,z:z+n-1] for x,y,z in C]
    boundary=np.argwhere((np.minimum.reduce(vals)<0)&(np.maximum.reduce(vals)>=0))
    ids=(boundary[:,None,:]+C).astype(np.int64)
    ids=(ids[:,:,0]*n+ids[:,:,1])*n+ids[:,:,2]
    val=F.ravel()[ids]
    batches=[]
    for tet in T:
        ti=ids[:,tet]; s=val[:,tet]>=0
        code=(s*np.array([1,2,4,8])).sum(1)
        for k in range(1,15):
            group=ti[code==k]
            if not len(group): continue
            inside=[i for i in range(4) if k&(1<<i)]; outside=[i for i in range(4) if not k&(1<<i)]
            def edge(i,j): return np.sort(group[:,[i,j]],axis=1)
            if len(inside)==1:
                batches.append(np.stack([edge(inside[0],j) for j in outside],1))
            elif len(outside)==1:
                batches.append(np.stack([edge(i,outside[0]) for i in inside],1))
            else:
                a,c=inside; d,e=outside
                p,q,r,t=edge(a,d),edge(a,e),edge(c,d),edge(c,e)
                batches.extend([np.stack([p,q,r],1),np.stack([q,t,r],1)])
    edges=np.concatenate(batches).reshape(-1,2)
    E,inv=np.unique(edges,axis=0,return_inverse=True)
    faces=inv.reshape(-1,3).astype(np.uint32)
    coords=np.array(np.unravel_index(E.ravel(),F.shape)).T.reshape(-1,2,3)
    va,vb=F.ravel()[E].T
    weight=np.clip(va/(va-vb),0,1)
    g=coords[:,0]+(coords[:,1]-coords[:,0])*weight[:,None]
    V=(b[0]+g*(b[1]-b[0])/(n-1)).astype(np.float32)
    A=V[faces]; cross=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0])
    nonzero=np.linalg.norm(cross,axis=1)>1e-18
    faces=faces[nonzero]; cross=cross[nonzero]
    grads=np.gradient(F,*((b[1]-b[0])/(n-1)))
    gp=g[faces].mean(1)
    grad=np.column_stack([map_coordinates(x,gp.T,order=1,prefilter=False) for x in grads])
    flip=(cross*grad).sum(1)>0
    faces[flip]=faces[flip][:,[0,2,1]]
    # Remove unused and zero-level duplicates; smooth by shared-vertex normal, not shape.
    used,ix=np.unique(faces,return_inverse=True)
    V=V[used]; g=g[used]; faces=ix.reshape(-1,3).astype(np.uint32)
    A=V[faces]; cross=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]); normal=np.zeros_like(V)
    for i in range(3): np.add.at(normal,faces[:,i],cross)
    if smooth_normals:
        gs=np.gradient(gaussian_filter(F,1.05),*((b[1]-b[0])/(n-1)))
        custom=-np.column_stack([map_coordinates(x,g.T,order=1,prefilter=False) for x in gs])
        normal=np.where((np.linalg.norm(custom,axis=1)>1e-8)[:,None],custom,normal).astype(np.float32)
    normal/=np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-12)
    return V,faces,normal

def mask_iou(V,F,view,span,origin):
    from PIL import ImageDraw
    h,w=view["mask"].shape; x,y,_=project(V,view["cam"],(h,w),span,origin)
    im=Image.new("L",(w,h)); draw=ImageDraw.Draw(im)
    P=np.column_stack([x,y]).round().astype(int)
    for face in P[F]: draw.polygon([tuple(p) for p in face],fill=1)
    result=np.asarray(im).astype(bool); truth=view["mask"]
    return float((result&truth).sum()/max(1,(result|truth).sum()))

def texture_mesh(V,F,N,views,span,origin,step,atlas_path,field=None,bounds=None):
    maxsize=max(v["img"].shape[0] for v in views)
    pad=4; tile=maxsize+2*pad; cols=math.ceil(math.sqrt(len(views))); rows=math.ceil(len(views)/cols)
    aw,ah=cols*tile,rows*tile
    if aw>8192 or ah>8192: raise ValueError("atlas exceeds 8192 pixels; use smaller source or fewer views")
    atlas=np.empty((ah,aw,3),np.uint8); atlas[:]=128
    normal_atlas=np.empty_like(atlas);normal_atlas[:]=[128,128,255]
    if field is not None: grads=np.gradient(gaussian_filter(field,1.05),*((bounds[1]-bounds[0])/(field.shape[0]-1)))
    A=V[F]; ctr=A.mean(1); nr=N[F].mean(axis=1) if field is not None else np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]); nr/=np.maximum(np.linalg.norm(nr,axis=1,keepdims=True),1e-12)
    score=np.full((len(F),len(views)),-10,np.float32)
    for i,v in enumerate(views):
        rgb=v["img"][:,:,:3]; mask=v["mask"]; h,w=mask.shape
        # nearest valid foreground extends edge colors, preventing black UV edges
        nearest=distance_transform_edt(~mask,return_distances=False,return_indices=True)
        filled=rgb[nearest[0],nearest[1]]
        if h!=maxsize: filled=np.asarray(Image.fromarray(filled).resize((maxsize,maxsize),Image.Resampling.LANCZOS)); h=w=maxsize
        ox=i%cols*tile; oy=i//cols*tile; atlas[oy:oy+tile,ox:ox+tile]=np.pad(filled,((pad,pad),(pad,pad),(0,0)),mode="edge")
        if field is not None:
            h,w=mask.shape; rr,uu,dd=v["cam"]; dep=v["depth"]
            masked=np.where(mask,dep,0)
            smooth=gaussian_filter(masked,.63)/np.maximum(gaussian_filter(mask.astype(np.float32),.63),1e-6)
            gy,gx=np.gradient(smooth,span/h,span/w)
            true=dd[None,None,:]-gx[:,:,None]*rr+gy[:,:,None]*uu
            true/=np.maximum(np.linalg.norm(true,axis=2,keepdims=True),1e-8)
            ix0,iy0=np.meshgrid((np.arange(w)-(w-1)/2)*span/w,-(np.arange(h)-(h-1)/2)*span/h)
            xyz=origin+ix0[:,:,None]*rr+iy0[:,:,None]*uu+dep[:,:,None]*dd
            coords=(xyz-bounds[0])/(bounds[1]-bounds[0])*(field.shape[0]-1)
            # Query reconstructed surface's smoothly varying normal at the calibrated pixel.
            base=-np.stack([map_coordinates(g,np.moveaxis(coords,-1,0),order=1,mode="nearest",prefilter=False) for g in grads],axis=2)
            base/=np.maximum(np.linalg.norm(base,axis=2,keepdims=True),1e-8)
            tangent=rr-(base*rr).sum(2,keepdims=True)*base
            tangent/=np.maximum(np.linalg.norm(tangent,axis=2,keepdims=True),1e-8)
            bit=-uu-((-uu*base).sum(2,keepdims=True))*base-((-uu*tangent).sum(2,keepdims=True))*tangent
            bit/=np.maximum(np.linalg.norm(bit,axis=2,keepdims=True),1e-8)
            nt=np.stack([(true*tangent).sum(2),(true*bit).sum(2),(true*base).sum(2)],2)
            confidence=np.clip((distance_transform_edt(mask)-2)/4,0,1)*np.clip((base*dd).sum(2),0,1)
            confidence*=np.where(nt[:,:,2]>.25,1,0)
            # Preserve localized residuals, attenuate unstable grazing/boundary samples.
            residual=np.stack([nt[:,:,0]*confidence,nt[:,:,1]*confidence,np.maximum(.18,nt[:,:,2])*confidence+1-confidence],2)
            residual/=np.maximum(np.linalg.norm(residual,axis=2,keepdims=True),1e-8)
            residual[:,:,1]*=-1
            png=np.clip(np.rint((residual*.5+.5)*255),0,255).astype(np.uint8)
            if h!=maxsize:png=np.asarray(Image.fromarray(png).resize((maxsize,maxsize),Image.Resampling.BILINEAR))
            normal_atlas[oy:oy+tile,ox:ox+tile]=np.pad(png,((pad,pad),(pad,pad),(0,0)),mode="edge")
        x,y,z=project(V,v["cam"],mask.shape,span,origin)
        ch,cw=mask.shape
        ix=np.clip(np.rint(x).astype(int),0,cw-1); iy=np.clip(np.rint(y).astype(int),0,ch-1)
        depth=np.full((ch,cw),-np.inf,np.float32); np.maximum.at(depth,(iy,ix),z)
        x,y,z=project(ctr,v["cam"],mask.shape,span,origin)
        ix=np.clip(np.rint(x).astype(int),0,cw-1); iy=np.clip(np.rint(y).astype(int),0,ch-1)
        np.maximum.at(depth,(iy,ix),z)
        depth=maximum_filter(depth,size=3)
        visible=(depth[iy,ix]-z)<(3*step+3*span/cw)
        alignment=nr@v["cam"][2]; on=(x>=0)&(x<cw)&(y>=0)&(y<ch)&mask[iy,ix]
        score[:,i]=alignment-2*(~visible)-3*(~on)
    assignment=score.argmax(1); best=score[np.arange(len(F)),assignment]; unsupported=best<=.05
    # split UV seams only; preserve shared topology for source geometry / normals.
    pairs=np.column_stack([F.ravel(),np.repeat(assignment,3)])
    P,indices=np.unique(pairs,axis=0,return_inverse=True)
    X=V[P[:,0]]; normals=N[P[:,0]]; UV=np.zeros((len(P),2),np.float32)
    for i,v in enumerate(views):
        sel=P[:,1]==i
        x,y,_=project(X[sel],v["cam"],(maxsize,maxsize),span,origin)
        ox=i%cols*tile+pad; oy=i//cols*tile+pad
        UV[sel,0]=(ox+np.clip(x,0,maxsize-1)+.5)/aw
        UV[sel,1]=(oy+np.clip(y,0,maxsize-1)+.5)/ah
    Image.fromarray(atlas).save(atlas_path)
    if field is not None:Image.fromarray(normal_atlas).save(atlas_path.with_name("normal.png"))
    return X,normals,UV,indices.astype(np.uint32).reshape(-1,3),float(unsupported.mean()),[int((assignment==i).sum()) for i in range(len(views))]

def write_glb(path,V,N,UV,F,texture,normal=None):
    arrays=[V.astype("<f4"),N.astype("<f4"),UV.astype("<f4"),F.astype("<u4").ravel()]
    blobs=[]; views=[]; offset=0
    def append(data,target=None):
        nonlocal offset
        views.append(dict(buffer=0,byteOffset=offset,byteLength=len(data),**({"target":target} if target else {})))
        data+=b"\0"*((-len(data))%4); blobs.append(data); offset+=len(data)
    for i,a in enumerate(arrays): append(a.tobytes(),34963 if i==3 else 34962)
    append(texture.read_bytes())
    if normal:append(normal.read_bytes())
    acc=[dict(bufferView=i,componentType=5125 if i==3 else 5126,count=len(a),type=("VEC3","VEC3","VEC2","SCALAR")[i]) for i,a in enumerate(arrays)]
    acc[0].update(min=V.min(0).tolist(),max=V.max(0).tolist())
    g=dict(asset={"version":"2.0","generator":"HY visual hull v1"},scene=0,scenes=[{"nodes":[0]}],nodes=[{"mesh":0}],meshes=[{"primitives":[{"attributes":{"POSITION":0,"NORMAL":1,"TEXCOORD_0":2},"indices":3,"material":0}]}],materials=[{"pbrMetallicRoughness":{"baseColorTexture":{"index":0},"metallicFactor":0,"roughnessFactor":.8}}],textures=[{"source":0,"sampler":0}],samplers=[{"magFilter":9729,"minFilter":9729,"wrapS":33071,"wrapT":33071}],images=[{"bufferView":4,"mimeType":"image/png"}],buffers=[{"byteLength":offset}],bufferViews=views,accessors=acc)
    if normal:
        g["images"].append({"bufferView":5,"mimeType":"image/png"})
        g["textures"].append({"source":1,"sampler":0})
        g["materials"][0]["normalTexture"]={"index":1,"scale":.35}
    js=json.dumps(g,separators=(",",":")).encode();js+=b" "*((-len(js))%4); bin=b"".join(blobs)
    path.write_bytes(struct.pack("<4sII",b"glTF",2,12+8+len(js)+8+len(bin))+struct.pack("<I4s",len(js),b"JSON")+js+struct.pack("<I4s",len(bin),b"BIN\0")+bin)

def convert(manifest,out,n=96,tol_px=.6,depth_assisted=False):
    if not 32<=n<=224: raise ValueError("CPU resolution limit 32–224")
    t=time.monotonic(); out.mkdir(parents=True,exist_ok=True)
    d,b,o,s,fit,hold=load_manifest(manifest,depth_assisted)
    Fld=field_from_views(b,o,s,fit,n,s/max(v["mask"].shape[0] for v in fit)*tol_px,depth_assisted)
    if depth_assisted: Fld=gaussian_filter(Fld,.45)
    V,F,N=iso_mesh(Fld,b,smooth_normals=depth_assisted); edge=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),axis=1); _,edge_counts=np.unique(edge,axis=0,return_counts=True); boundary_edges=int((edge_counts==1).sum()); nonmanifold_edges=int((edge_counts>2).sum()); step=float(np.max((b[1]-b[0])/(n-1)))
    X,NN,UV,FF,unknown,counts=texture_mesh(V,F,N,fit,s,o,step,out/"atlas.png",Fld if depth_assisted else None,b)
    write_glb(out/"asset.glb",X,NN,UV,FF,out/"atlas.png",out/"normal.png" if depth_assisted else None)
    iou={v["name"]:mask_iou(V,F,v,s,o) for v in fit+hold}
    report=dict(schema="hy-conversion-report-v1",asset_id=d["asset_id"],method="CPU calibrated depth carving + silhouette and projective UV atlas" if depth_assisted else "CPU calibrated visual hull and projective UV atlas",stage="static-reconstruction-only",source_rights=d["source_rights"],manifest_sha256=sha(manifest),input_views=[dict(file=v["name"],sha256=v["sha"],role=v["role"],azimuth_deg=v["az"],elevation_deg=v["el"],**({"depth_file":v["depth_file"],"depth_sha256":v["depth_sha256"]} if depth_assisted else {})) for v in fit+hold],resolution=n,vertices=len(V),uv_vertices=len(X),triangles=len(F),geometry_boundary_edges=boundary_edges,geometry_nonmanifold_edges=nonmanifold_edges,texture_view_assignment=counts,unsupported_surface_triangle_fraction=unknown,fit_mask_iou={v["name"]:iou[v["name"]] for v in fit},heldout_mask_iou={v["name"]:iou[v["name"]] for v in hold},bounds_m=[V.min(0).tolist(),V.max(0).tolist()],elapsed_seconds=round(time.monotonic()-t,3),glb_sha256=sha(out/"asset.glb"),atlas_sha256=sha(out/"atlas.png"),normal_sha256=sha(out/"normal.png") if depth_assisted else None,rigged=False,release_ready=False,limitations=["depth-assisted mode reconstructs observed calibrated RGB-D surfaces; RGB-only cannot infer unseen concavities or material lighting","camera calibration and masks are required; single image is insufficient for this backend","texture projection can exhibit seams or bake source lighting","no animation or historical validation"])
    (out/"report.json").write_text(json.dumps(report,indent=2,ensure_ascii=False))
    return report
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("manifest",type=Path);p.add_argument("out",type=Path);p.add_argument("--resolution",type=int,default=96);p.add_argument("--depth-assisted",action="store_true")
    a=p.parse_args();print(json.dumps(convert(a.manifest,a.out,a.resolution,depth_assisted=a.depth_assisted),ensure_ascii=False,indent=2))

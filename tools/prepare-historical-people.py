#!/usr/bin/env python3
"""Build historical candidate index only; birthplace is NOT influence geography."""
import bz2, csv, gzip, hashlib, json, pathlib, re, sys
from collections import Counter
SOURCE = "https://storage.googleapis.com/pantheon-public-data/person_2025_update.csv.bz2"
DIGEST = "11962cce36e2928fbf868b4b1b686bfc9abe7a72b9ded49e35ea4d50b432c662"
def compact(row):
    try:
        born,died=int(row['birthyear']),int(row['deathyear'])
        if not (-3500<=born<=1500 and -2000<=died and born<=died and born and died and died-born-(born<0<died)<=120) or row['alive']!='FALSE' or row['is_group']!='FALSE' or not re.fullmatch(r'Q[1-9][0-9]*',row['wd_id']): return
    except ValueError: return
    def place(k):
        label=row[k+'place_name'].strip()
        if not label:return None
        try:
            a,b=float(row[k+'place_lat']),float(row[k+'place_lon'])
            coords=[round(a,5),round(b,5)] if -90<=a<=90 and -180<=b<=180 else None
        except ValueError: coords=None
        return [label,coords]
    return [row['wd_id'],row['name'],born,died,row['occupation'],place('b'),place('d')]
def main(src,dst):
    src=pathlib.Path(src); dst=pathlib.Path(dst)
    assert hashlib.sha256(src.read_bytes()).hexdigest()==DIGEST, 'Unexpected source revision; review before updating'
    with bz2.open(src,'rt',encoding='utf-8') as f:
        reader=csv.DictReader(f); rows={}; source_count=0
        for r in reader:
            source_count+=1
            p=compact(r)
            if p:
                if p[0] in rows: raise ValueError('duplicate '+p[0])
                rows[p[0]]=p
    records=sorted(rows.values(),key=lambda r:(r[2],int(r[0][1:])))
    payload={'schema':'hy-historical-candidates/1','source':SOURCE,'sourceSha256':DIGEST,'license':'CC-BY-SA-4.0','sourceRows':source_count,'columns':['qid','name','birthYear','deathYear','occupation','birthPlace','deathPlace'],'records':records}
    data=json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode()
    dst.parent.mkdir(parents=True,exist_ok=True)
    dst.write_bytes(gzip.compress(data,mtime=0))
    print(json.dumps({'sourceRows':source_count,'candidates':len(records),'occupation':len(set(x[4] for x in records)),'compressedBytes':dst.stat().st_size,'sha256':hashlib.sha256(dst.read_bytes()).hexdigest()},ensure_ascii=False))
if __name__=='__main__':
    if len(sys.argv)!=3:sys.exit('Usage: prepare-historical-people.py pantheon-2025.csv.bz2 output.json.gz')
    main(*sys.argv[1:])

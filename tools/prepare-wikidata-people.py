#!/usr/bin/env python3
"""Normalize independently licensed CC0 Wikidata facts retrieved via QLever.
No biographies, images, actual influence or assumed daily residence.
Usage: prepare-wikidata-people.py people.tsv occupations.tsv labels.tsv output-dir
"""
import csv,gzip,hashlib,json,pathlib,re,sys
from collections import Counter,defaultdict
from datetime import datetime,timezone
Q=re.compile(r'<http://www.wikidata.org/entity/(Q[1-9][0-9]*)>')
def qid(v):
 m=Q.fullmatch(v);return m[1] if m else None
def label(v):
 m=re.fullmatch(r'(".*")@([a-zA-Z0-9-]+)',v)
 if not m:return None
 try:n=json.loads(m[1])
 except ValueError:return None
 return [n,m[2]] if isinstance(n,str) and n.strip() and len(n)<=240 else None
def year(v):
 m=re.match(r'^(-?\d+)-\d\d-\d\dT',v)
 if not m:raise ValueError(v)
 n=int(m[1])
 # QLever's RDF date representation is astronomical (0=1 BCE).
 # Checked against source identities Caesar, Qin Shi Huang, Confucius.
 return n-1 if n<=0 else n
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):
 with p.open(encoding='utf-8',newline='') as f:yield from csv.DictReader(f,delimiter='\t',quoting=csv.QUOTE_NONE)
def main(a,b,c,out):
 a,b,c,out=map(pathlib.Path,(a,b,c,out));out.mkdir(parents=True,exist_ok=True)
 default={qid(r['?person']):label(r['?nativeLabel']) for r in read(c) if qid(r['?person']) and label(r['?nativeLabel'])}
 occupations=defaultdict(set);names={}
 for r in read(b):
  p,o=qid(r['?person']),qid(r['?occupation'])
  if not p or not o:continue
  occupations[p].add(o);v=label(r['?label'])
  if v:names[o]=v[0]
 records=[];seen=set();stats=Counter()
 for r in read(a):
  stats['rawRows']+=1;p=qid(r['?person'])
  if not p or p in seen:raise ValueError('invalid or duplicate QID')
  seen.add(p)
  try:lo,hi,du,dv=[year(r[k]) for k in ['?birthMin','?birthMax','?deathMin','?deathMax']]
  except ValueError:stats['badDate']+=1;continue
  age=du-lo-(lo<0<du)
  if lo!=hi or du!=dv:stats['conflictingYear']+=1;continue
  if not(-3500<=lo<=1500 and -2000<=du and 0<=age<=120):stats['implausibleYear']+=1;continue
  en,zh=label(r['?enLabel']),label(r['?zhLabel']);n=en or zh or default.get(p)
  if not n:stats['noLabel']+=1;continue
  if n[1]!='en' and n[1]!='zh':stats['nativeFallback']+=1
  if zh:stats['zh']+=1
  oc=sorted(occupations.get(p,[]),key=lambda x:int(x[1:]))
  if oc:stats['withOccupation']+=1
  if age==0:stats['sameYear']+=1
  records.append([p,lo,du,n[0],n[1],zh[0] if zh else None,oc])
 records.sort(key=lambda r:(r[1],int(r[0][1:])))
 manifest={'schema':'hy-wikidata-candidate-shards/1','source':'Wikidata structured data via https://qlever.dev/api/wikidata','license':'CC0-1.0','sourceFiles':{p.name:sha(p) for p in [a,b,c]},'columns':['qid','birthYear','deathYear','name','labelLang','zhLabel','occupationQids'],'rows':len(records),'stats':dict(stats),'occupationLabels':{k:names.get(k,k) for k in sorted({o for row in records for o in row[6]},key=lambda x:int(x[1:]))},'shards':[]}
 for j in range(0,len(records),8500):
  row=records[j:j+8500];name=f'people-{j//8500:02d}.json.gz';data=gzip.compress(json.dumps(row,ensure_ascii=False,separators=(',',':')).encode(),mtime=0);(out/name).write_bytes(data);manifest['shards'].append({'file':name,'rows':len(row),'sha256':hashlib.sha256(data).hexdigest()})
 (out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({**dict(stats),'accepted':len(records),'shards':len(manifest['shards']),'occupationTypes':len(manifest['occupationLabels']),'compressedBytes':sum((out/s['file']).stat().st_size for s in manifest['shards'])},ensure_ascii=False))
if __name__=='__main__':main(*sys.argv[1:])

#!/usr/bin/env python3
"""Fetch a bounded batch of public CC0 Wikidata statements; no automatic scope approval."""
import gzip, json, pathlib, re, sys, time, urllib.request, urllib.parse
API='https://www.wikidata.org/w/api.php'
def request(ids):
    q={'action':'wbgetentities','ids':'|'.join(ids),'props':'labels|claims|info','languages':'zh|en','format':'json','maxlag':'5'}
    url=API+'?'+urllib.parse.urlencode(q)
    for retry in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'HundredYearsCatalog/1.0 (https://github.com/Mayer6/hundred-years)','Accept-Encoding':'gzip'}),timeout=30) as r:
                raw=r.read()
                if r.headers.get('Content-Encoding')=='gzip':raw=gzip.decompress(raw)
                d=json.loads(raw)
                if 'error' in d:raise RuntimeError(d['error'])
                return d['entities']
        except Exception:
            if retry==2:raise
            time.sleep(3*(retry+1))
def vals(claim,p):return [v['datavalue']['value'] for v in claim.get('qualifiers',{}).get(p,[]) if v.get('snaktype')=='value']
def extract(e):
    claims=e.get('claims',{})
    if not any(c.get('mainsnak',{}).get('datavalue',{}).get('value',{}).get('id')=='Q5' and c.get('rank')!='deprecated' for c in claims.get('P31',[])):return None
    def date(v):
        if isinstance(v,dict) and v.get('precision',0)>=9:return {k:v[k] for k in ['time','precision','calendarmodel']}
    def qid(v):return v.get('id') if isinstance(v,dict) and re.fullmatch(r'Q[1-9][0-9]*',v.get('id','')) else None
    result=[]
    for prop in ['P937','P39']:
        for c in claims.get(prop,[]):
            if c.get('rank')=='deprecated':continue
            v=qid(c.get('mainsnak',{}).get('datavalue',{}).get('value'))
            if not v:continue
            dates={p:[d for x in vals(c,p) if (d:=date(x))] for p in ['P580','P582','P585']}
            locations=[x for p in ['P1001','P276','P131'] for a in vals(c,p) if (x:=qid(a))]
            if prop=='P937':locations=[v]
            # Only dated statements with explicit geographic qualifier or work location.
            if not locations or not (dates['P585'] or dates['P580'] and dates['P582']):continue
            refs=[]
            for ref in c.get('references',[]):
                snaks=ref.get('snaks',{})
                # Include reference URL and/or stated-in source, not bare imported-from Wikipedia.
                evidence={p:[x['datavalue']['value'] for x in snaks.get(p,[]) if x.get('snaktype')=='value'] for p in ['P248','P854','P304','P813']}
                if evidence['P248'] or evidence['P854']:refs.append({'hash':ref.get('hash'),**evidence})
            if not refs:continue
            result.append({'statement':c['id'],'property':prop,'value':v,'locations':locations,'dates':dates,'references':refs,'status':'source-statement-review-required'})
    return {'qid':e['id'],'revision':e.get('lastrevid'),'labels':{k:x['value'] for k,x in e.get('labels',{}).items()},'activity':result}
def main(catalog,out,max_people):
    d=json.loads(gzip.decompress(pathlib.Path(catalog).read_bytes()))
    # evenly sample ordered catalog (different centuries); expand in later runs
    ids=[d['records'][i][0] for i in range(0,len(d['records']),max(1,len(d['records'])//max_people))][:max_people]
    # also popular China and international figures for identity checks
    ids=list(dict.fromkeys(['Q4604','Q7192','Q9701','Q868','Q762','Q1048','Q3044','Q7331','Q7333']+ids))
    target=pathlib.Path(out); rows={}
    if target.exists():
        old=json.loads(target.read_text());rows={x['qid']:x for x in old['records']}
    remaining=[x for x in ids if x not in rows]
    for start in range(0,len(remaining),20):
        batch=remaining[start:start+20]
        for e in request(batch).values():
            r=extract(e)
            if r and r['revision']:rows[r['qid']]=r
        result={'schema':'hy-person-activity-evidence/1','license':'CC0-1.0','source':API,'records':sorted(rows.values(),key=lambda r:r['qid'])}
        tmp=target.with_suffix('.tmp');tmp.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')));tmp.replace(target)
        print('fetched',len(rows),'with dated referenced location',sum(bool(x['activity']) for x in rows.values()),'statements',sum(len(x['activity']) for x in rows.values()),flush=True)
        time.sleep(1)
if __name__=='__main__':main(sys.argv[1],sys.argv[2],int(sys.argv[3]))

#!/usr/bin/env python3
"""Normalize open EDH person attestations and independently join EpiDoc metadata.

Only structured names, source IDs, dates, object geography and status links.
No modern commentary, transcription, photographs, inferred living interval,
inferred migration route or cross-inscription identity merge is exported.
"""
import argparse, collections, gzip, hashlib, json, pathlib, re, subprocess, xml.etree.ElementTree as ET
PERSON_RE=re.compile(r'^<https://edh-www\.adw\.uni-heidelberg\.de/edh/person/(HD\d{6})/(\d+)>\n(.*?)(?=\n\n|\Z)',re.M|re.S)
LITERAL=re.compile(r'("(?:[^"\\]|\\.)*")(@[\w-]+)?')
NS={'t':'http://www.tei-c.org/ns/1.0'}
YEAR=re.compile(r'^-?\d{4}$')
def sha(b):return hashlib.sha256(b).hexdigest()
def encoded(x):return json.dumps(x,ensure_ascii=False,separators=(',',':')).encode()
def literal(s):
    s=re.sub(r'\\U([0-9a-fA-F]{8})',lambda m:chr(int(m[1],16)),s)
    return json.loads(s)
def names(line):
    out=[];end=0
    for m in LITERAL.finditer(line):
        if line[end:m.start()].strip() not in ('',','):raise ValueError('Unparsed literal')
        out.append([literal(m[1]),m[2][1:] if m[2] else None]);end=m.end()
    if line[end:].strip() or not out:raise ValueError('Incomplete names')
    return out
def parse_people(text):
    rows=collections.defaultdict(list);ids=set();qids=set();sources=set();unnamed=0
    for hd,n,body in PERSON_RE.findall(text):
        key=(hd,int(n));assert key not in ids;ids.add(key)
        name=re.search(r'^\s*foaf:name\s+(.*?)\s*;\s*$',body,re.M)
        if not name:raise ValueError('Missing name '+str(key))
        ns=[x for x in names(name[1]) if any(c.isalpha() for c in x[0])];assert all(len(x[0])<1000 for x in ns)
        if not ns:unnamed+=1;continue
        gender=re.search(r'gndo:gender\s+"([^"]+)"',body)
        status=re.findall(r'foaf:member\s+<https://edh-www\.adw\.uni-heidelberg\.de/edh/social_status/([^>]+)>',body)
        links=sorted(set(re.findall(r'skos:sameAs\s+<([^>]+)>',body)))
        # Preserve published ID links separately, never infer identity equality.
        q=sorted(set(re.findall(r'https?://www\.wikidata\.org/wiki/(Q[1-9]\d*)', '\n'.join(links))))
        r=sorted(set(re.findall(r'https?://romans1by1\.com/rpeople/(\d+)', '\n'.join(links))))
        pir=re.findall(r'dct:identifier\s+("(?:[^"\\]|\\.)*")',body)
        # Check that the named entity points to the expected primary record.
        expected=f'https://edh-www.adw.uni-heidelberg.de/edh/inschrift/{hd}/{n}#ref'
        if f'lawd:hasAttestation <{expected}>' not in body:raise ValueError('Unexpected attestation '+str(key))
        rows[hd].append([int(n),ns,gender[1] if gender else None,status or [],q,r,[literal(x) for x in pir]])
        qids.update(q);sources.update(r)
    if len(ids)!=text.count('a lawd:Person ;'):raise ValueError('Person subject count mismatch')
    return rows,{'sourcePersonReferences':len(ids),'excludedUnnamedReferences':unnamed,'nameAttestations':len(ids)-unnamed,'inscriptions':len(rows),'linkedWikidataIds':len(qids),'linkedRomans1by1Ids':len(sources)}
def clean(t):return ' '.join(''.join(t.itertext()).split()) if t is not None else ''
def attrdate(s):return int(s) if s and YEAR.fullmatch(s) and int(s)!=0 else None
def xml_meta(p,hd):
    b=p.read_bytes()
    if b'<!DOCTYPE' in b:raise ValueError('Unexpected XML doctype')
    root=ET.fromstring(b)
    if not any(clean(t)==hd for t in root.findall('.//t:publicationStmt/t:idno',NS) if t.get('type')=='localID'):raise ValueError('Metadata source id mismatch '+hd)
    license=root.find('.//t:publicationStmt/t:availability/t:licence',NS)
    lic=license.get('target','') if license is not None else ''
    if not any(x in lic for x in ('creativecommons.org/licenses/by-sa/4.0','creativecommons.org/licenses/by-sa/3.0')):raise ValueError('Source license mismatch '+hd+' '+lic)
    origin=root.find('.//t:history/t:origin',NS)
    dt=origin.find('t:origDate',NS) if origin is not None else None
    d=clean(dt);a=attrdate(dt.get('notBefore-custom')) if dt is not None else None;b=attrdate(dt.get('notAfter-custom')) if dt is not None else None
    # Original metadata uses signed BC years, not astronomical year zero.
    # A single explicit exact year may omit the upper attribute.
    if a is not None and b is None and d==f'{abs(a)} '+('BC' if a<0 else 'AD'):b=a
    if a is not None and b is not None and a>b: a=b=None
    pl=origin.findall('t:origPlace/t:placeName',NS) if origin is not None else []
    orig=[[clean(t),t.get('type'),t.get('ref')] for t in pl if clean(t)]
    found=[]
    for prov in root.findall('.//t:history/t:provenance',NS):
        if prov.get('type')=='found':
            found.extend([[clean(t),t.get('type'),t.get('ref')] for t in prov.findall('t:placeName',NS) if clean(t)])
    types=[clean(t) for t in root.findall('.//t:textClass/t:keywords/t:term',NS) if clean(t)]
    return [a,b,d or None,orig,found,types,lic]
def main():
    ap=argparse.ArgumentParser();ap.add_argument('ttl',type=pathlib.Path);ap.add_argument('edh_checkout',type=pathlib.Path);ap.add_argument('output',type=pathlib.Path)
    ap.add_argument('--people-source-revision',required=True);args=ap.parse_args()
    raw=args.ttl.read_bytes();people,stats=parse_people(raw.decode('utf8'))
    actual=subprocess.check_output(['git','-C',str(args.edh_checkout),'rev-parse','HEAD'],text=True).strip()
    paths={p.stem:p for p in (args.edh_checkout/'inscriptions').rglob('HD*.xml')}
    if len(paths)<70000:raise ValueError('Incomplete EDH checkout')
    args.output.mkdir(parents=True,exist_ok=True)
    shards=[];total=collections.Counter();regions=collections.Counter();types=collections.Counter();unavailable={}
    groups=collections.defaultdict(list)
    for hd,row in sorted(people.items()):
        meta=None
        if hd in paths:
            try:meta=xml_meta(paths[hd],hd)
            except (ET.ParseError,OSError,ValueError) as e:
                unavailable[hd]='unusable-or-unlicensed-xml';total['unusableXmlRecords']+=1
        else:unavailable[hd]='no-matching-xml';total['unavailableXmlRecords']+=1
        # Group by inscription ID so date/place data is stored once for all
        # people appearing in an object. Missing metadata remains visible.
        total['matchedInscriptionRecords' if meta else 'missingInscriptionRecords']+=1
        if meta:
            total['matchedPersonAttestations']+=len(row)
            total['xmlLicense3Inscriptions' if 'by-sa/3.0' in meta[6] else 'xmlLicense4Inscriptions']+=1
            if meta[0] is not None and meta[1] is not None:total['datedPersonAttestations']+=len(row)
            if meta[3] or meta[4]:total['locatedPersonAttestations']+=len(row)
            if meta[0] is not None and meta[1] is not None and (meta[3] or meta[4]):total['datedAndLocatedPersonAttestations']+=len(row)
            if meta[0]==meta[1] and meta[0] is not None:total['exactYearObjectAttestations']+=len(row)
            for x in meta[5]:types[x]+=len(row)
            for x in meta[4]:
                if x[1]=='modernCountry':regions[x[0]]+=len(row)
        else:total['missingPersonAttestations']+=len(row)
        groups[(int(hd[2:])-1)//5000].append([hd,meta,sorted(row)])
    for g,items in sorted(groups.items()):
        name=f'edh-{g:02d}.json.gz';content=encoded(items);compressed=gzip.compress(content,compresslevel=9,mtime=0);(args.output/name).write_bytes(compressed)
        shards.append({'file':name,'inscriptions':len(items),'attestations':sum(len(i[2]) for i in items),'sha256':sha(compressed),'bytes':len(compressed)})
    manifest={'schema':'hy-edh-name-attestations/1','license':'CC-BY-SA-4.0','source':'Epigraphic Database Heidelberg (Heidelberg Academy of Sciences and Humanities)','sourceMetadata':{'url':'https://github.com/epigraphic-database-heidelberg/data','revision':actual,'xmlRecords':len(paths)},'sourcePeople':{'url':'https://github.com/DigiClass/LOD-People/blob/main/sample-data/EDH/edh_people.ttl','revision':args.people_source_revision,'sha256':sha(raw),'license':'CC-BY-SA-4.0'},'stats':{**stats,**total},'unavailableMetadata':unavailable,'shards':shards,'typeCounts':dict(types),'findspotModernCountryCounts':dict(regions),'meaning':'Each row is a named attestation in a particular inscription, not a unique living person, date of presence, or measured population impact. Associated object provenance is not necessarily personal origin. SameAs links are source claims.'}
    (args.output/'manifest.json').write_bytes(json.dumps(manifest,ensure_ascii=False,indent=2).encode()+b'\n')
    print(json.dumps({'stats':manifest['stats'],'shards':len(shards),'bytes':sum(x['bytes'] for x in shards)},ensure_ascii=False))
if __name__=='__main__':main()

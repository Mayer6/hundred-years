import zipfile,xml.etree.ElementTree as E,csv,json,hashlib,sys
from pathlib import Path
from decimal import Decimal,ROUND_FLOOR,ROUND_HALF_UP
if len(sys.argv)!=3: raise SystemExit('usage: prepare-world-population.py INPUT_DIR OUTPUT_JSON')
input_dir=Path(sys.argv[1]); output=Path(sys.argv[2])
z=zipfile.ZipFile(input_dir/'HYDE_country_codes.xlsx');ns={'x':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
strings=[''.join(t.itertext()) for t in E.fromstring(z.read('xl/sharedStrings.xml')).findall('x:si',ns)]
root=E.fromstring(z.read('xl/worksheets/sheet1.xml'));codes={}
for row in root.findall('x:sheetData/x:row',ns)[1:]:
 vals={}
 for c in row.findall('x:c',ns):
  v=c.find('x:v',ns);a=v.text if v is not None else '';vals[''.join(ch for ch in c.get('r') if ch.isalpha())]=strings[int(a)].strip() if a and c.get('t')=='s' else a
 if vals.get('A','').isdigit() and vals.get('B'):codes.setdefault(int(vals['A']),vals['B'])
rename={x['Country'].strip():x['Our World In Data Name'].strip() for x in csv.DictReader(open(input_dir/'country_mapping.csv'))}
continent={x['Entity']:x['Continent'] for x in csv.DictReader(open(input_dir/'continents-according-to-our-world-in-data.csv'))}
lines=[l.split() for l in open(input_dir/'popc_c.txt') if l.strip()];years=list(map(int,lines[0][1:]));total=lines[-1]
keys=['Asia','Europe','Africa','North America','South America','Oceania']
rows=[]
for year in [-2000,-1000,0,*range(100,1600,100)]:
 i=years.index(year)+1;groups={k:Decimal() for k in keys};missing=Decimal()
 for line in lines[1:-1]:
  x=Decimal(line[i]);name=codes.get(int(line[0]),'Unknown');name=rename.get(name,name);cont=continent.get(name,'Unmapped')
  if cont in groups:groups[cont]+=x
  else:missing+=x
 assert missing==0,(year,missing)
 assert abs(sum(groups.values())-Decimal(total[i]))<Decimal('1'),(year,sum(groups.values()),total[i])
 target=int(Decimal(total[i]).to_integral_value(rounding=ROUND_HALF_UP))
 values={k:int(v.to_integral_value(rounding=ROUND_FLOOR)) for k,v in groups.items()}
 for k in sorted(keys,key=lambda k:groups[k]-values[k],reverse=True)[:target-sum(values.values())]:values[k]+=1
 assert sum(values.values())==target
 rows.append({'year':1 if year==0 else year,'sourceYear':year,'total':target,'regions':values})
files=['popc_c.txt','HYDE_country_codes.xlsx','country_mapping.csv','continents-according-to-our-world-in-data.csv']
result={'source':'HYDE 3.2 historical estimates (CC0 DANS DOI 10.17026/dans-25g-gez3); archived OWID population importer inputs; adapted to six broad geographic continents. OWID processed mapping credited; source-year 0 interpreted as 1 CE consistent with HYDE publication. Not historical borders or exact census.',
 'doi':'https://doi.org/10.17026/dans-25g-gez3','paper':'https://doi.org/10.5194/essd-9-927-2017','license':'https://creativecommons.org/publicdomain/zero/1.0/','processor':'https://github.com/owid/importers/tree/8c9f2ac0dd88291b2b92682cfaf16416cc7881a2/population/input','fileHashes':{f:hashlib.sha256((input_dir/f).read_bytes()).hexdigest() for f in files},
 'method':'Country numeric code -> named entity -> OWID continent. No positive population unmapped at selected anchors. Sum all source rows matches published Total within one person; largest-remainder integer conservation. World data are estimates, not exact population, regional modern geographic groupings not historical territories. Only selected historical dates, no raw files redistributed.','rows':rows}
output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')

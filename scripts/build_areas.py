import csv,io,zipfile,gzip,json,base64,re
def rows(file):
 z=zipfile.ZipFile(file+'.zip')
 return csv.reader(io.StringIO(z.read(z.namelist()[0]).decode('latin1')),delimiter='\t')
def coords(r):return [round(float(n),3) for n in r[-2:]]
ziprows=rows('zctas');next(ziprows)
z={r[0]:coords(r) for r in ziprows}
allplaces=rows('places');next(allplaces)
cities={}
for r in allplaces:
 label=re.sub(r' (city|town|village|CDP|borough|municipality|unified government|urban county|metropolitan government|metro government|consolidated government|city and borough)( .*)?$','',r[3])+', '+r[0]
 if not label.isascii() and any(ord(c)<32 for c in label):continue
 cities[label]=coords(r)
cities["Nashville, TN"]=cities["Nashville-Davidson, TN"]
cities['Honolulu, HI']=cities['Urban Honolulu, HI']
print(len(z),len(cities),[s for s in cities if s.startswith(('Nashville,','Indianapolis,','Louisville,','New York,'))])
# Numeric labels always use exactly five digits. Round location points to about 0.1 km.
data=json.dumps(dict(cities,**z),separators=(',',':')).encode()
packed=base64.b64encode(gzip.compress(data,compresslevel=9,mtime=0)).decode()
print(len(packed))
with open('public/areas.js','w') as f:
 f.write("""// 2024 U.S. Census Gazetteer, place and ZIP Code Tabulation Area internal points.
// Public domain. ZIP areas approximate postal codes. See GEOGRAPHY.md.
const compressed = '"""+packed+"""'
const bytes = Uint8Array.from(atob(compressed), c=>c.charCodeAt(0))
const decoded = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
export const areas = await new Response(decoded).json()
""")

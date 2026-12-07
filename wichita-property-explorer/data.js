const common = ['OBJECTID','Control','Address','NotesPublic','Acreage','Zoning','YrBuilt','OpportunityZone','RedevArea'];
export const fields = {city:[...common,'Legal','Landuse','SquareFootage','SquareFeet','BedRooms','Bedrooms','City','ZipCode'],hud:[...common,'Active','UnitID','City','ZipCode','BedRooms','SquareFeet','AssessedValue','Basement','Stories','PropListType']};
export const key = f => `${f.type}:${f.attributes.OBJECTID}`;
export const positive = x => Number.isFinite(Number(x)) && Number(x)>0 ? Number(x) : null;
export function normalize(feature,type) {
  const a = Object.fromEntries(Object.entries(feature.attributes).flatMap(([k,v])=>{const canonical=fields[type].find(name=>name.toLowerCase()===k.toLowerCase());return canonical?[[canonical,v]]:[];}));
  const notes = String(a.NotesPublic || '');
  // Extract asking prices only from explicit listing language, never assessed values.
  const priceMatch = notes.match(/(?:list(?:ing)?\s*price\s*:?|listed\s*(?:for|at))\s*\$([\d,]+(?:\.\d{2})?)/i);
  return {type,attributes:a,geometry:feature.geometry,id:`${type}:${a.OBJECTID}`,address:a.Address || 'Address unavailable',
    price:priceMatch ? Number(priceMatch[1].replaceAll(',','')) : null,
    contract:/under\s+contract|\bpending\b/i.test(notes),beds:positive(a.BedRooms ?? a.Bedrooms),sqft:positive(a.SquareFeet)||positive(a.SquareFootage),acres:positive(a.Acreage),notes};
}
export function validLocation(f) {const {x,y}=f.geometry||{};return Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x)<=180&&Math.abs(y)<=90;}
export function cityLink(f,base,origin=globalThis.location?.href||'http://localhost/') {
  const u = new URL(base,origin);
  u.search = new URLSearchParams({type:f.type,property:key(f),...(f.attributes.Control?{pin:String(f.attributes.Control)}:{}),...(f.attributes.Address?{address:f.attributes.Address}:{}),...(validLocation(f)?{lat:f.geometry.y.toFixed(6),lng:f.geometry.x.toFixed(6),z:'17'}:{})}).toString();
  return u.href;
}
export function streetViewLink(f,apiKey) {
  if(!apiKey || !validLocation(f))return null;
  return 'https://maps.googleapis.com/maps/api/streetview?'+new URLSearchParams({size:'640x400',location:`${f.geometry.y},${f.geometry.x}`,fov:'90',pitch:'0',source:'outdoor',return_error_code:'true',key:apiKey});
}
export function filterProperties(features,options) {
  const q=(options.query||'').trim().toLowerCase();
  return features.filter(f=>options[f.type]&&(!q||[f.address,f.attributes.Control,f.attributes.ZipCode].some(v=>String(v||'').toLowerCase().includes(q)))&&
    (!options.beds || (f.beds!==null && f.beds>=options.beds))&&(!options.hideContract||!f.contract)&&
    (options.price==='all'||(options.price==='unknown'?f.price===null:f.price!==null&&f.price<=Number(options.price)))&&
    (!options.inExtent||options.inExtent(f))).sort((a,b)=>{
      if(options.sort==='price-asc'||options.sort==='price-desc') {if(a.price===null)return b.price===null?0:1;if(b.price===null)return -1;return (a.price-b.price)*(options.sort==='price-desc'?-1:1);}
      if(options.sort==='area')return (b.sqft||0)-(a.sqft||0);
      return a.address.localeCompare(b.address,undefined,{numeric:true});
    });
}
export async function getJSON(url,fetcher=fetch) {
  const res=await fetcher(url,{signal:AbortSignal.timeout(25000),cache:'no-store'});
  if(!res.ok)throw Error(`Service returned HTTP ${res.status}`);
  const data=await res.json();if(data.error)throw Error(data.error.message||'ArcGIS service error');return data;
}
export async function fetchLayer(service,type,fetcher=fetch) {
  const url=`${service}/${type==='city'?0:1}/query`;
  let outFields=fields[type];
  if(type==='city'){
    const metadata=await getJSON(`${service}/0?f=json`,fetcher);
    if(!Array.isArray(metadata.fields))throw Error('Invalid City property schema');
    outFields=metadata.fields.filter(f=>fields.city.some(name=>name.toLowerCase()===f.name.toLowerCase())).map(f=>f.name);
    if(!outFields.some(name=>name.toLowerCase()==='objectid'))throw Error('City property ID field unavailable');
  }
  const where=type==='hud'?"Active = 'Yes'":'1=1';
  const idData=await getJSON(url+'?'+new URLSearchParams({f:'json',where,returnIdsOnly:'true'}),fetcher);
  if(!Array.isArray(idData.objectIds))throw Error('Invalid property ID response');
  const ids=[...new Set(idData.objectIds)].sort((a,b)=>a-b),all=[];
  for(let start=0;start<ids.length;start+=200){
    const batch=ids.slice(start,start+200);
    const data=await getJSON(url+'?'+new URLSearchParams({f:'json',objectIds:batch.join(','),outFields:outFields.join(','),outSR:'4326',returnGeometry:'true'}),fetcher);
    if(!Array.isArray(data.features)||data.exceededTransferLimit||data.features.length!==batch.length)throw Error('Incomplete property response; please retry');
    all.push(...data.features.map(f=>normalize(f,type)));
  }
  return all;
}

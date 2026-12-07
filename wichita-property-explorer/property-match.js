const clean=v=>String(v??'').trim();
const addressKey=v=>clean(v).replace(/\s+/g,' ').toLowerCase();
function validPoint(point){return Number.isFinite(point?.x)&&Number.isFinite(point?.y)&&Math.abs(point.x)<=180&&Math.abs(point.y)<=90;}
function nearMatch(candidates,point){
  if(!validPoint(point))return null;
  const ranked=candidates.filter(f=>validPoint(f.geometry)).map(f=>({f,d:Math.hypot((f.geometry.x-point.x)*111320*Math.cos(point.y*Math.PI/180),(f.geometry.y-point.y)*111320)})).sort((a,b)=>a.d-b.d);
  return ranked[0]?.d<=25&&(!ranked[1]||ranked[1].d-ranked[0].d>=1)?ranked[0].f:null;
}
export function propertyIdentity(f){return {type:f.type,control:f.attributes?.Control,address:f.attributes?.Address,point:f.geometry};}
export function propertyLinkHint(params){return {type:params.get('type'),control:params.get('pin'),address:params.get('address'),legacyId:params.get('property'),point:params.has('lat')&&params.has('lng')?{x:Number(params.get('lng')),y:Number(params.get('lat'))}:null};}
export function resolveProperty(features,hint){
  const pool=features.filter(f=>!hint.type||f.type===hint.type);
  const control=clean(hint.control),address=addressKey(hint.address);
  if(control&&!['99999999','Not Available'].includes(control)){
    const matches=pool.filter(f=>clean(f.attributes?.Control)===control);
    if(matches.length===1)return matches[0];
    const narrowed=address?matches.filter(f=>addressKey(f.attributes?.Address)===address):matches;
    return narrowed.length===1?narrowed[0]:nearMatch(narrowed,hint.point);
  }
  if(address){const matches=pool.filter(f=>addressKey(f.attributes?.Address)===address);return matches.length===1?matches[0]:nearMatch(matches,hint.point);}
  // Old shared links already contain coordinates. Prefer those over a record
  // number, because OBJECTIDs can change when the published service is rebuilt.
  if(validPoint(hint.point))return nearMatch(pool,hint.point);
  return hint.legacyId?pool.find(f=>f.type+':'+f.attributes.OBJECTID===hint.legacyId)||null:null;
}

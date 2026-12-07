import {getJSON,validLocation} from './data.js';
export function validZip(value){return /^\d{5}(?:-\d{4})?$/.test(String(value??'').trim());}
// Use the municipal polygon service to resolve missing ZIP codes only. Do not
// replace supplied ZIP codes or choose arbitrarily at a shared boundary.
export async function populateZipCodes(features,layerUrl,{fetcher=fetch,cache=new Map(),now=Date.now()}={}){
  const output=features.map(f=>({...f,attributes:{...f.attributes}}));
  const queue=output.filter(f=>!validZip(f.attributes.ZipCode)&&validLocation(f));
  let cursor=0,failed=0;
  async function worker(){
    while(cursor<queue.length&&!failed){
      const f=queue[cursor++],{x,y}=f.geometry,key=`${x},${y}`;
      let entry=cache.get(key);
      if(!entry||entry.expires<=now){
        try{
          const params=new URLSearchParams({f:'json',geometry:JSON.stringify({x,y,spatialReference:{wkid:4326}}),geometryType:'esriGeometryPoint',inSR:'4326',spatialRel:'esriSpatialRelIntersects',outFields:'ZIPCODE',returnGeometry:'false'});
          const data=await getJSON(layerUrl+'/query?'+params,(url,options)=>fetcher(url,{...options,signal:AbortSignal.timeout(8000)}));
          if(!Array.isArray(data.features)||data.exceededTransferLimit)throw Error('Incomplete ZIP response');
          const matches=[...new Set(data.features.map(item=>String(item.attributes?.ZIPCODE??'').trim()).filter(validZip))];
          entry={zip:matches.length===1?matches[0]:null,expires:now+300000};cache.set(key,entry);
        }catch{failed++;continue;}
      }
      if(entry.zip){f.attributes.ZipCode=entry.zip;f.zipSource='Wichita ZIP-code boundary layer';}
    }
  }
  await Promise.all(Array.from({length:Math.min(4,queue.length)},worker));
  return {features:output,failed};
}

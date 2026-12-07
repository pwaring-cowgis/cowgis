import {propertyLinkHint,resolveProperty} from './property-match.js';
const params=new URLSearchParams(location.search),hint=propertyLinkHint(params);
const frame=document.getElementById('cityMap'),status=document.getElementById('status');
if(hint.address)document.getElementById('propertyTitle').textContent=hint.address;
const base=new URL(window.PROPERTY_CONFIG.cityAppUrl,location.href);
// Never send an unstable record number to the unpatched map application.
const viewport=new URLSearchParams();
for(const name of ['type','lat','lng','z'])if(params.has(name))viewport.set(name,params.get(name));
base.search=viewport.toString();
if(base.origin!==location.origin){
  frame.hidden=true;status.textContent='Verified parcel selection requires the listing and map apps on the same host. Open City Real Estate and locate the parcel by PIN or address.';
  const a=document.createElement('a');a.href=base.href;a.textContent=' Open City Real Estate';a.target='_blank';a.rel='noopener';status.append(a);
}else{
  frame.onload=async()=>{
    const win=frame.contentWindow,deadline=Date.now()+45000;
    while(Date.now()<deadline){
      try{
        const doc=win.document,refresh=doc.getElementById('refresh');
        if(typeof win.selectProperty==='function'&&refresh&&!refresh.disabled&&doc.querySelector('#propertySelect option[value]:not([value=""])')){
          const options=[...doc.querySelectorAll('#propertySelect option')].filter(o=>o.value&&(!hint.type||o.value.startsWith(hint.type+':')));
          const addressMatches=options.filter(o=>!hint.address||o.textContent.split(' · ')[0].trim().replace(/\s+/g,' ').toLowerCase()===hint.address.trim().replace(/\s+/g,' ').toLowerCase());
          const records=[];
          for(const option of addressMatches){
            if(doc.querySelector('.property.selected')?.dataset.key!==option.value)win.selectProperty(option.value);
            const pinRow=[...doc.querySelectorAll('#details .fields>div')].find(row=>row.querySelector('dt')?.textContent.trim()==='PIN');
            const coordinates=doc.getElementById('details')?.textContent.match(/Coordinates:\s*(-?[\d.]+),\s*(-?[\d.]+)/);
            records.push({type:option.value.split(':')[0],attributes:{OBJECTID:Number(option.value.split(':')[1]),Address:option.textContent.split(' · ')[0].trim(),Control:pinRow?.querySelector('dd')?.textContent.trim()},geometry:coordinates?{x:Number(coordinates[2]),y:Number(coordinates[1])}:null});
          }
          const matched=resolveProperty(records,hint);
          if(matched){
            const id=matched.type+':'+matched.attributes.OBJECTID;
            if(doc.querySelector('.property.selected')?.dataset.key!==id)win.selectProperty(id);
            status.textContent='Matched parcel: '+matched.attributes.Address+(matched.attributes.Control&&matched.attributes.Control!=='Not Available'?' · PIN '+matched.attributes.Control:'');return;
          }
          win.clearPropertySelection?.();
          status.textContent='No unique matching parcel is available in the map inventory. No substitute parcel was selected.';return;
        }
      }catch(error){if(error.name==='SecurityError'){status.textContent='The map must share this app’s host for verified parcel matching.';return;}}
      await new Promise(resolve=>setTimeout(resolve,250));
    }
    status.textContent='The map inventory could not finish loading. No substitute parcel was selected.';
  };
  frame.src=base.href;
}

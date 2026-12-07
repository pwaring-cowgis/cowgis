import {cityLink} from './data.js';
import {fitReportsToOnePage} from './report-layout.js';
const $=id=>document.getElementById(id);
const property=new URLSearchParams(location.search).get('property')||'';
const address=new URLSearchParams(location.search).get('address')||'';
const pin=new URLSearchParams(location.search).get('pin')||'';
const match=/^(city|hud):(\d+)$/.exec(property);
let cityWindow=null,running=false;
function fallback(message){$('reportStatus').textContent='Automatic report preview unavailable.';$('fallbackMessage').textContent=message;$('fallback').hidden=false;}
async function createReport(){
  if(running||!cityWindow)return;running=true;$('reopen').disabled=true;
  $('reportStatus').textContent='Preparing the report in City Real Estate…';
  const deadline=Date.now()+45000;
  while(Date.now()<deadline){
    try{
      if(typeof cityWindow.previewReports==='function'){
        // Reuse the existing application's report generator, fields, styling,
        // map imagery, Street View, and print/PDF controls without copying them.
        let reportId=property;
        if(address){
          const options=[...cityWindow.document.querySelectorAll('#propertySelect option')];
          const candidates=options.filter(option=>option.value.startsWith(match[1]+':')&&option.textContent.split(' · ')[0].trim().toLowerCase()===address.trim().toLowerCase());
          reportId=null;
          for(const option of candidates){
            const selectedCard=cityWindow.document.querySelector('.property.selected');
            if(selectedCard?.dataset.key!==option.value)cityWindow.selectProperty(option.value);
            const pinRow=[...cityWindow.document.querySelectorAll('#details .fields > div')].find(row=>row.querySelector('dt')?.textContent.trim()==='PIN');
            const actualPin=pinRow?.querySelector('dd')?.textContent.trim();
            if(!pin||actualPin===pin){reportId=option.value;break;}
          }
          if(!reportId)throw Error('Matching address and PIN are not available yet');
        }
        await cityWindow.previewReports([reportId]);
        const printButton=cityWindow.document.getElementById('print');
        if(printButton)printButton.disabled=true;
        const lightLogo=cityWindow.document.querySelector('.city-brand .light-logo')?.src||'https://www.wichita.gov/ImageRepository/Document?documentID=31438';
        await Promise.all([...cityWindow.document.querySelectorAll('.reportHeading img')].map(img=>new Promise(resolve=>{
          const done=()=>{clearTimeout(timer);resolve();};
          const timer=setTimeout(done,8000);img.onload=done;img.onerror=done;
          img.src=lightLogo;img.style.width='142px';img.style.height='62px';img.style.objectFit='contain';
          if(img.complete)done();
        })));
        await cityWindow.document.fonts?.ready;
        fitReportsToOnePage(cityWindow);
        if(printButton)printButton.disabled=false;
        $('reportStatus').textContent='Single-page report ready. Use Print in the preview to print or save as PDF.';
        $('fallback').hidden=true;$('reopen').disabled=false;running=false;return;
      }
    }catch(error){
      if(error.name==='SecurityError'){fallback('The City Real Estate app must be on the same host for automatic report preview.');running=false;return;}
      // Initial saved data or the live refresh may still be loading.
    }
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  fallback('The existing City Real Estate report could not load. Check its connection and that this property is available in the map app.');
  $('reopen').disabled=false;running=false;
}
if(!match){$('reportStatus').textContent='Invalid property report link.';$('openCityApp').hidden=true;}
else{
  const type=match[1],label=type==='hud'?'HUD':'City Real Estate';
  document.title=`${label} report | City of Wichita`;$('reportTitle').textContent=`${label} property report`;
  const src=cityLink({type,attributes:{OBJECTID:Number(match[2]),Control:pin,Address:address}},window.PROPERTY_CONFIG.cityAppUrl);
  $('openCityApp').href=new URL('map.html'+location.search,location.href).href;
  if(new URL(src).origin!==location.origin)fallback('Automatic report preview requires this listing app and City Real Estate to share the same host.');
  else{
    const frame=$('cityReport');frame.hidden=false;
    frame.onload=()=>{cityWindow=frame.contentWindow;createReport();};
    frame.src=src;
    $('reopen').onclick=createReport;
  }
}

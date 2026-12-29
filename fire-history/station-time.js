(function(root){
 'use strict';
 const snapshotYears=[1886,1920,1940,1960,1970,1980,1990,2000,2010,2020,2026];
 function yearForPeriod(period,asOfYear=2026){return Math.min(Number(period.split('-').pop()),asOfYear);}
 function sitesInYear(sites,year){
  const field='X'+year;
  return sites.filter(site=>{
   const a=site.attributes;
   if(a.SITE_STAT==='CONSTRUCTION')return false;
   // Explicit archive/review snapshots take precedence over year-range inference.
   if(snapshotYears.includes(year)&&Object.hasOwn(a,field))return a[field]==='Y';
   if(!Number.isFinite(a.START_YR)||a.START_YR>year)return false;
   if(Number.isFinite(a.END_YR))return a.END_YR>=year;
   return a.SITE_STAT==='CURRENT_SITE'&&year<=2026;
  });
 }
 const api={snapshotYears,yearForPeriod,sitesInYear};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.StationTime=api;
})(globalThis);

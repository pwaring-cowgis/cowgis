(function(root) {
  'use strict';
  const distance=[['feet','Feet','ft',0],['miles','Miles','mi',2],['meters','Meters','m',1],['kilometers','Kilometers','km',2]];
  const area=[['acres','Acres','acres',2],['square-feet','Square feet','sq ft',0],['square-miles','Square miles','sq mi',2],['square-meters','Square meters','sq m',1]];
  function format(geometry,kind,unit,engine) {
    const choices=kind==='distance'?distance:area;
    const choice=choices.find(option=>option[0]===unit) || choices[0];
    const sr=geometry.spatialReference;
    const geodesic=!sr || sr.isWebMercator || sr.wkid===4326 || sr.latestWkid===4326 || [3857,102100,102113].includes(sr.wkid);
    const method=kind==='distance'?(geodesic?'geodesicLength':'planarLength'):(geodesic?'geodesicArea':'planarArea');
    const value=Math.abs(engine[method](geometry,choice[0]));
    if(!Number.isFinite(value))throw new Error('Measurement unavailable');
    return value.toLocaleString(undefined,{maximumFractionDigits:choice[3],minimumFractionDigits:choice[3]})+' '+choice[2];
  }
  const api={distance,area,format};
  if(typeof module==='object' && module.exports)module.exports=api;
  else root.MobileViewMeasurementOptions=api;
})(typeof window==='undefined'?globalThis:window);

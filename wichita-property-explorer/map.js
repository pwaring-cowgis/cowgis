import {validLocation} from './data.js';
export async function createMap(config,onSelect,onMove) {
  const start=Date.now();
  while(!globalThis.$arcgis){if(Date.now()-start>25000)throw Error('ArcGIS SDK could not load. Check access to js.arcgis.com.');await new Promise(r=>setTimeout(r,100));}
  const [Map,MapView,Basemap,TileLayer,FeatureLayer,GraphicsLayer,Graphic,Point,reactiveUtils]=await Promise.all([
    'Map','views/MapView','Basemap','layers/TileLayer','layers/FeatureLayer','layers/GraphicsLayer','Graphic','geometry/Point','core/reactiveUtils'
  ].map(name=>$arcgis.import(`@arcgis/core/${name}.js`)));
  const markers=new GraphicsLayer({title:'Available properties'}),selected=new GraphicsLayer({title:'Selected property'});
  const parcels=new FeatureLayer({url:config.parcelUrl,visible:false,minScale:15000,popupEnabled:false,
    renderer:{type:'simple',symbol:{type:'simple-fill',color:[0,0,0,0],outline:{color:'#7b6b50',width:0.8}}}});
  const view=new MapView({container:'map',map:new Map({basemap:new Basemap({baseLayers:[new TileLayer({url:config.basemapUrl,copyright:'City of Wichita GIS'})]}),layers:[parcels,markers,selected]}),center:[-97.3301,37.6872],zoom:12,popupEnabled:false,ui:{components:[]}});
  await view.when();
  const zoom=document.createElement('div');zoom.className='zoom';
  for(const [text,label,delta] of [['+','Zoom in',1],['−','Zoom out',-1]]){const button=document.createElement('button');button.type='button';button.textContent=text;button.setAttribute('aria-label',label);button.onclick=()=>view.goTo({zoom:view.zoom+delta}).catch(()=>{});zoom.append(button);}
  document.querySelector('.map-pane').append(zoom);
  view.on('click',async event=>{const hit=await view.hitTest(event,{include:[markers]});const id=hit.results.find(r=>r.graphic?.attributes?.id)?.graphic.attributes.id;if(id)onSelect(id);});
  reactiveUtils.watch(()=>view.stationary,stationary=>{if(stationary)onMove();});
  const point=f=>new Point({longitude:f.geometry.x,latitude:f.geometry.y});
  const go=target=>view.goTo(target).catch(e=>{if(e.name!=='AbortError')console.warn('Map navigation:',e.message);});
  return {
    setFeatures(features,selection){markers.removeAll();selected.removeAll();markers.addMany(features.filter(validLocation).map(f=>new Graphic({geometry:point(f),attributes:{id:f.id},symbol:{type:'simple-marker',size:f.id===selection?15:10,color:f.type==='hud'?'#bd496a':'#176f82',outline:{color:'#ffffff',width:2}}})));const active=features.find(f=>f.id===selection);if(active&&validLocation(active))selected.add(new Graphic({geometry:point(active),symbol:{type:'simple-marker',size:23,color:[255,255,255,0],outline:{color:'#172e39',width:2}}}));},
    async select(f){selected.removeAll();if(!f||!validLocation(f))return;selected.add(new Graphic({geometry:point(f),symbol:{type:'simple-marker',size:23,color:[255,255,255,0],outline:{color:'#172e39',width:2}}}));await go({center:point(f),scale:2500});},
    clear(){selected.removeAll();},
    fit(features){const pts=features.filter(validLocation).map(point);if(pts.length===1)return go({center:pts[0],scale:5000});if(pts.length)return go(pts);},
    contains(f){return validLocation(f)&&!!view.extent?.contains(point(f));},
    showParcels(value){parcels.visible=value;},
    destroy(){view.destroy();}
  };
}

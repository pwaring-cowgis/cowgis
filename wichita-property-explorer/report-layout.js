// Letter paper with 0.35-inch margins. Leave a little extra room to avoid a
// rounding-only second page in browser print/PDF output.
export function printScale(height){return Math.min(1,(10.3*96-12)/Math.max(1,height));}
export function fitReportsToOnePage(win){
  const doc=win.document;
  if(!doc.getElementById('listing-report-print-style')){
    const style=doc.createElement('style');style.id='listing-report-print-style';
    const compact=`
      .reportPage{width:7.75in!important;max-width:none!important;margin:0!important;padding:0!important;box-sizing:border-box!important;color:#20354a!important;background:white!important;font:10px/1.3 Segoe UI,Arial,sans-serif!important}
      .reportHeading{gap:12px!important;padding-bottom:8px!important;border-bottom:2px solid #005277!important}.reportHeading img{width:110px!important;height:48px!important;object-fit:contain!important}.reportHeading h2{font-size:15px!important;margin:0!important;color:#005277!important}
      .reportPage h3{font-size:13px!important;line-height:1.2!important;margin:10px 0 6px!important}.reportVisuals{display:grid!important;grid-template-columns:1fr 1fr!important;gap:10px!important;margin:10px 0 6px!important}.reportVisuals .reportMap,.reportStreetView{height:140px!important;margin:0!important}.reportVisuals img{width:100%!important;height:100%!important;object-fit:cover!important}.reportStreetView small{font-size:8px!important}
      .reportColumns{display:grid!important;grid-template-columns:1fr 1fr!important;gap:18px!important}.reportPage .fields{margin:0!important}.reportPage .fields>div{display:flex!important;gap:9px!important;padding:4px 0!important;font-size:10px!important;line-height:1.25!important;break-inside:avoid!important}.reportPage .fields dt,.reportPage .fields dd{flex:1!important;margin:0!important}.reportPage .note{font-size:10px!important;line-height:1.35!important;margin:6px 0!important;white-space:pre-wrap!important}.reportFoot{font-size:9px!important;line-height:1.3!important;padding-top:8px!important;margin-top:10px!important}.reportPage a{color:inherit!important;text-decoration:none!important}
    `;
    // The measuring clone uses precisely the same compact rules as print.
    const measure=compact.replaceAll(/(^|\})\s*([^@{}][^{}]*)\{/g,(_,prefix,selectors)=>prefix+' '+selectors.split(',').map(s=>'.report-layout-measure '+s.trim()).join(',')+'{');
    style.textContent=measure+`
      .report-layout-measure{display:block!important;position:fixed!important;left:-100000px!important;top:0!important;width:7.75in!important;height:auto!important;visibility:hidden!important;overflow:visible!important}
      @media print{
        @page{size:letter;margin:0.35in}
        ${compact}
        #reportDialog,#reportPages{width:100%!important;max-width:none!important;max-height:none!important;overflow:visible!important;border:0!important;padding:0!important;margin:0!important}
        .reportToolbar{display:none!important}
        .reportPage{zoom:var(--one-page-zoom,1)!important;break-inside:avoid!important;break-after:page!important}
        .reportPage:last-child{break-after:auto!important}
      }
    `;
    doc.head.append(style);
    win.addEventListener('beforeprint',()=>fitReportsToOnePage(win));
  }
  const pages=[...doc.querySelectorAll('#reportPages > .reportPage')];
  return pages.map(page=>{
    const holder=doc.createElement('div');holder.className='report-layout-measure';
    const clone=page.cloneNode(true);clone.style.setProperty('zoom','1','important');holder.append(clone);doc.getElementById('reportDialog').append(holder);
    const height=Math.ceil(clone.getBoundingClientRect().height),scale=printScale(height);
    holder.remove();page.style.setProperty('--one-page-zoom',scale.toFixed(4));
    page.dataset.printHeight=String(height);page.dataset.printScale=String(scale);
    return {height,scale,printedHeight:height*scale,availableHeight:10.3*96};
  });
}

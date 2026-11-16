/* Isolated CTBA export. Reads the existing report; never writes report storage. */
(function () {
  'use strict';
  const base = new URL('.', document.currentScript.src);
  const $ = id => document.getElementById(id);
  let archived = null, pendingArchive = Promise.resolve(), archiveTicket = 0, busy = false, templatePromise, pdfPromise;
  function useForm() {archiveTicket++;archived=null;pendingArchive=Promise.resolve();}
  const text = v => v == null ? '' : String(v);
  function dateHR(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(value));
    if (!m) return '';
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? `${m[3]}.${m[2]}.${m[1]}.` : '';
  }
  function count(value) { return /^\d+$/.test(text(value)) ? Number(value) : null; }
  function model(draft, finalLines) {
    const workers = count(draft.workers), foremen = count(draft.foremen);
    const total = workers !== null && foremen !== null ? workers + foremen : '';
    const activities = [];
    if (finalLines) {
      // Edited archive text is authoritative. Never guess where its headings end.
      finalLines.forEach(l => activities.push({text:text(l.text),bold:l.kind === 'module'}));
    } else {
      (draft.modules || []).forEach(m => {
        const label = [m.name, m.code].filter(v => text(v).trim()).join(' / ');
        if (label) activities.push({text:label,bold:true});
        (m.works || []).forEach(w => activities.push({text:text(w),bold:false}));
      });
    }
    return {date:text(draft.date), fields:{A3:'Ime projekta: ' + text(draft.location),C4:'CTBA Construction d.o.o.',C5:text(draft.location),F5:dateHR(draft.date),H6:'STEFAN JONIĆ',C6:text(total),C10:foremen === null ? '' : text(foremen),C11:workers === null ? '' : text(workers),C12:text(total),F10:text(draft.start),F11:text(draft.end)},activities,notes:text(draft.note)};
  }
  function draftFromForm() {
    const value = id => $(id)?.value || '';
    return {location:value('report-location'),date:value('report-date'),workers:value('report-workers'),foremen:value('report-foremen'),start:value('report-start'),end:value('report-end'),note:value('report-note'),modules:[...document.querySelectorAll('[data-report-module]')].map(card => ({name:card.querySelector('[data-report-module-name]')?.value || '',code:card.querySelector('[data-report-module-code]')?.value || '',works:(card.querySelector('[data-report-works]')?.value || '').split('\n')}))};
  }
  function readArchive(id) {
    return new Promise((resolve,reject) => {
      const request = indexedDB.open('tasker-daily-report-archive',1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db=request.result;
        if (!db.objectStoreNames.contains('reports')) {db.close();resolve(null);return;}
        const tx=db.transaction('reports','readonly'),r=tx.objectStore('reports').get(id);
        r.onsuccess=()=>resolve(r.result || null);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close();
      };
    });
  }
  function loadTemplate() {
    if (!templatePromise) templatePromise=fetch(new URL('ctba-template-v1130.json',base)).then(r=>{if(!r.ok)throw Error('CTBA obrazac nije učitan.');return r.json();}).then(async t=>{
      const logo=new Image();logo.src=t.logo;await logo.decode();return {...t,logo};
    }).catch(e=>{templatePromise=null;throw e;});
    return templatePromise;
  }
  function loadPdf() {
    if(window.jspdf?.jsPDF)return Promise.resolve(window.jspdf.jsPDF);
    if(!pdfPromise)pdfPromise=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
      s.onload=()=>resolve(window.jspdf.jsPDF);s.onerror=()=>{pdfPromise=null;s.remove();reject(Error('PDF dodatak nije učitan. Proverite internet i pokušajte ponovo.'));};document.head.append(s);
    });return pdfPromise;
  }
  function font(ctx,size=14.67,bold=false,italic=false,family='Tahoma') {ctx.font=`${italic?'italic ':''}${bold?'bold ':''}${size}px "${family}", Arial, sans-serif`;}
  function wrap(ctx,value,width) {
    // Preserve all characters and explicit line breaks, including long unbroken tokens.
    const lines=[];
    for(const paragraph of text(value).replace(/\r\n?/g,'\n').split('\n')) {
      let line='';
      for(const ch of Array.from(paragraph)) {
        if(line && ctx.measureText(line+ch).width>width) {
          const split=line.lastIndexOf(' ');
          if(split>0 && split>line.length/2){lines.push(line.slice(0,split+1));line=line.slice(split+1);}
          else {lines.push(line);line='';}
        }
        line+=ch;
      }
      lines.push(line);
    }
    return lines;
  }
  function drawText(ctx,c,value,override={}) {
    const size=override.size || c.size;
    font(ctx,size,c.bold,c.italic,c.font==='Cr'?'Tahoma':c.font);
    const lines=wrap(ctx,value,c.w-8),lineHeight=size*1.12;
    // Values that don't fit are carried in full to the activities area, never clipped.
    if(lines.length*lineHeight>c.h+1)return false;
    const align=override.align || c.align;
    ctx.fillStyle='#000';ctx.textAlign=align==='center'?'center':align==='right'?'right':'left';ctx.textBaseline='middle';
    const px=align==='center'?c.x+c.w/2:align==='right'?c.x+c.w-4:c.x+4;
    lines.forEach((l,i)=>ctx.fillText(l,px,c.y+c.h/2+(i-(lines.length-1)/2)*lineHeight));return true;
  }
  function linesFor(ctx,entries,width) {
    return entries.flatMap(e=>{font(ctx,14.67,e.bold);return wrap(ctx,e.text,width).map(line=>({text:line,bold:e.bold}));});
  }
  async function render(report,consume) {
    const t=await loadTemplate(),canvas=document.createElement('canvas');
    canvas.width=1680;canvas.height=2376;
    // Match the original Excel A4 print footprint (6.35 mm left, 19.05 mm top).
    const ctx=canvas.getContext('2d'),scaleX=184.9*8/t.width,scaleY=256.8*8/t.height;
    const left=6.35*8,top=19.05*8;
    const overflow=[];
    for(const [key,value] of Object.entries(report.fields)) {
      const c=t.cells.find(c=>c.cell===key);if(!c)continue;
      font(ctx,c.size,c.bold,c.italic,c.font);if(wrap(ctx,value,c.w-8).length*c.size*1.12>c.h+1&&value)overflow.push({text:({A3:'',C4:'Izvođač: ',C5:'Lokacija: ',H6:'Poslovođa: '}[key]||key+': ')+value,bold:false,key});
    }
    const activity=linesFor(ctx,[...overflow,...report.activities],t.width-12),notes=linesFor(ctx,report.notes?[{text:report.notes,bold:false}]:[],t.width-12);
    const pages=Math.max(1,Math.ceil(activity.length/28),Math.ceil(notes.length/7));
    for(let page=0;page<pages;page++) {
      ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.setTransform(scaleX,0,0,scaleY,left,top);
      for(const c of t.cells) {
        for(const [side,style] of Object.entries(c.edges)) {
          ctx.strokeStyle='#000';ctx.lineWidth=style==='medium'?1.8:style==='hair'?.4:.7;ctx.setLineDash(style==='dotted'?[.7,2]:[]);
          ctx.beginPath();const x=c.x,y=c.y,w=c.w,h=c.h;
          if(side==='left'){ctx.moveTo(x,y);ctx.lineTo(x,y+h);}else if(side==='right'){ctx.moveTo(x+w,y);ctx.lineTo(x+w,y+h);}else if(side==='top'){ctx.moveTo(x,y);ctx.lineTo(x+w,y);}else{ctx.moveTo(x,y+h);ctx.lineTo(x+w,y+h);}ctx.stroke();
        }
        let v=Object.hasOwn(report.fields,c.cell)?report.fields[c.cell]:c.text;
        if(overflow.some(o=>o.key===c.cell))v='(Aktivnost)';
        if(c.cell==='A51')v=String(page+1);
        if(c.cell==='A13'&&page>0)v='Aktivnost: (nastavak)';
        if(c.cell==='A42'&&page>0&&notes.length>7)v='Bilješka: (nastavak)';
        if(v&&!drawText(ctx,c,v)) {
          // Only fixed template footer has a leading blank line in the source.
          if(!drawText(ctx,c,text(v).trim(),{size:c.size}))throw Error('Tekst obrasca ne staje u polje '+c.cell);
        }
      }
      ctx.setLineDash([]);ctx.drawImage(t.logo,...t.logoBox);
      // Keep the original CTBA artwork and add the requested construction wordmark.
      font(ctx,25,true,false,'Arial');ctx.fillStyle='#000';ctx.textAlign='right';ctx.textBaseline='top';
      ctx.fillText('CONSTRUCTION',t.logoBox[0]+t.logoBox[2],t.logoBox[1]+t.logoBox[3]+10,t.logoBox[2]);
      for(const [list,start,count] of [[activity,13,28],[notes,42,7]]) {
        list.slice(page*count,(page+1)*count).forEach((line,i)=>{
          font(ctx,14.67,line.bold);ctx.fillStyle='#000';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(line.text,6,(t.rows[start+i]+t.rows[start+i+1])/2);
        });
      }
      await consume(canvas,page,pages);
    }
    return {pages,activity,notes};
  }
  async function makePdf(report) {
    const PDF=await loadPdf(),pdf=new PDF({unit:'mm',format:'a4',compress:true});
    await render(report,(canvas,page)=>{if(page)pdf.addPage();pdf.addImage(canvas.toDataURL('image/png'),'PNG',0,0,210,297,undefined,'FAST');});
    return pdf.output('blob');
  }
  function install() {
    const original=$('reports-generate');if(!original||$('reports-ctba'))return;
    const button=document.createElement('button');button.id='reports-ctba';button.type='button';button.className='reports-generate';button.textContent='GENERIRAJ CTBA FORMU';
    button.style.cssText='background:linear-gradient(135deg,#123d63,#195781);color:#eef8ff;border-color:#4f9ccc;box-shadow:0 0 18px #16486b33;margin-top:12px';
    original.after(button);
    button.addEventListener('click',async()=>{
      if(busy)return;busy=true;button.disabled=true;button.textContent='PRIPREMAM CTBA FORMU…';
      try {
        await pendingArchive;
        const draft=archived?.draft || draftFromForm();
        const editor=$('ra-editor');
        const finalLines=editor&&!editor.hidden?editor.value.split('\n').map(text=>({text,kind:'info'})):(archived?.lines || null);
        const report=model(draft,finalLines);
        const blob=await makePdf(report),url=URL.createObjectURL(blob),a=document.createElement('a');
        a.href=url;a.download=`CTBA-Izvjestaj-${report.date||'bez-datuma'}-${text(draft.location).replace(/[^\p{L}\p{N}-]+/gu,'-').slice(0,70)}.pdf`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
      }catch(e){alert('CTBA PDF nije napravljen: '+e.message);}finally{busy=false;button.disabled=false;button.textContent='GENERIRAJ CTBA FORMU';}
    });
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest('[data-ra-open],[data-ra-edit]');
    if(a){const ticket=++archiveTicket;archived=null;pendingArchive=readArchive(a.dataset.raOpen||a.dataset.raEdit).then(r=>{if(ticket===archiveTicket)archived=r;});pendingArchive.catch(()=>{});}
    if(e.target.closest('#ra-new,#open-reports-project,[data-ra-delete]'))useForm();
  });
  document.addEventListener('input',e=>{if(e.target.closest('#reports-project-content')&&e.target.id!=='ra-editor')useForm();});
  document.addEventListener('tasker-report-generated',useForm);
  document.addEventListener('tasker-report-load',useForm);
  new MutationObserver(install).observe($('app')||document.body,{childList:true,subtree:true});install();
  window.TaskerCTBA=Object.freeze({model,dateHR,render,makePdf});
})();

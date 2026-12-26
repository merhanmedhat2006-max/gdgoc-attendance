(function(){
  'use strict';
  const SUPA_URL = 'https://gpazetxhwmmkrxhyuoij.supabase.co';
  const SUPA_KEY = 'sb_publishable_LVHdcQJCTkGnDZwJ0ivozg_Hgt_fp2O';
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const gate = document.getElementById('gate');
  const app = document.getElementById('app');
  const gateErr = document.getElementById('gateErr');
  const keyInput = document.getElementById('key');
  const tbody = document.getElementById('rows');
  const empty = document.getElementById('empty');
  const countEl = document.getElementById('count');
  const toastEl = document.getElementById('toast');
  const reportsEl = document.getElementById('reports');
  const tabsEl = document.getElementById('sessionTabs');
  let adminKey = '';
  let rows = [];
  let assets = null;
  let timer = null;
  let activeSession = new URLSearchParams(location.search).get('session')==='career'?'career':'vibe';
  let manualChoices = {vibe:{},career:{}};
  let reportState = {};

  function toast(msg){
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    setTimeout(function(){ toastEl.classList.remove('show'); }, 2200);
  }
  function hashKey(){
    const h = location.hash.replace(/^#/, '');
    return new URLSearchParams(h).get('k') || '';
  }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function when(iso){
    try{return new Date(iso).toLocaleString('ar-EG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});}
    catch(e){return '';}
  }
  async function rpc(fn, body){
    const r = await fetch(SUPA_URL + '/rest/v1/rpc/' + fn, {
      method:'POST',
      headers:{apikey:SUPA_KEY,Authorization:'Bearer '+SUPA_KEY,'Content-Type':'application/json'},
      body:JSON.stringify(body)
    });
    if(!r.ok) throw new Error('rpc ' + fn + ' ' + r.status);
    return r.json();
  }
  function renderRows(){
    countEl.textContent = rows.length;
    document.getElementById('registrationSummary').textContent='كل التسجيلات ('+rows.length+')';
    if(!rows.length){tbody.innerHTML='';empty.hidden=false;return;}
    empty.hidden=true;
    tbody.innerHTML=rows.map(function(r,i){
      return '<tr><td class="muted">'+(i+1)+'</td><td><b>'+esc(r.full_name)+'</b></td><td class="ltr">'+esc(r.university_id)+'</td><td>'+esc(r.faculty)+'</td><td>'+esc(r.university)+'</td><td><span class="pill">'+esc(r.sessions_attended)+'</span></td><td>'+(r.alt_account?esc(r.alt_account):'<span class="muted">—</span>')+'</td><td class="muted">'+esc(when(r.created_at))+'</td><td><button class="del" data-id="'+esc(r.id)+'" type="button">حذف</button></td></tr>';
    }).join('');
  }
  function normalizeName(value){
    let s=String(value||'').toLowerCase();
    if(s.normalize) s=s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    s=s.replace(/&/g,' and ').replace(/abd[\s-]*al/g,'abdel').replace(/abd[\s-]*el/g,'abdel').replace(/abdul/g,'abdel');
    s=s.replace(/\b(mohammed|mohamad|muhammad|mohammad)\b/g,'mohamed')
      .replace(/\bahmad\b/g,'ahmed')
      .replace(/\b(yousef|yusuf)\b/g,'youssef')
      .replace(/\b(elsayed|el-sayed|el sayed)\b/g,'elsayed');
    return s.replace(/[^a-z0-9]+/g,' ').trim().split(/\s+/).filter(Boolean);
  }
  function editSimilarity(a,b){
    if(a===b) return 1;
    if(!a.length||!b.length) return 0;
    let prev=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      const cur=[i];
      for(let j=1;j<=b.length;j++) cur[j]=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
      prev=cur;
    }
    return 1-prev[b.length]/Math.max(a.length,b.length);
  }
  function nameScore(a,b){
    const ta=normalizeName(a), tb=normalizeName(b);
    if(!ta.length||!tb.length) return {score:0,exact:false};
    const sa=ta.join(' '), sb=tb.join(' ');
    if(sa===sb) return {score:1,exact:true};
    const pairs=[];
    ta.forEach(function(x,i){tb.forEach(function(y,j){const sim=editSimilarity(x,y);if(sim>=0.72)pairs.push({i,j,sim});});});
    pairs.sort((x,y)=>y.sim-x.sim);
    const usedA=new Set(),usedB=new Set();
    let matched=0, totalSim=0;
    for(const p of pairs){if(!usedA.has(p.i)&&!usedB.has(p.j)){usedA.add(p.i);usedB.add(p.j);matched++;totalSim+=p.sim;}}
    const dice=2*matched/(ta.length+tb.length);
    const tokenQuality=matched?totalSim/matched:0;
    const char=editSimilarity(ta.join(''),tb.join(''));
    const score=Math.max(0,Math.min(1,0.62*dice*tokenQuality+0.38*char));
    return {score:score,exact:false,matched:matched,tokenCoverage:matched/Math.max(ta.length,tb.length)};
  }
  function sessionsFor(r){
    return String(r.sessions_attended||'').split(/[،,]/).map(x=>x.trim()).filter(Boolean);
  }
  function makeAssignments(asset){
    const sessionRows=rows.filter(function(r){return sessionsFor(r).includes(asset.title)&&String(r.university_id||'').trim();});
    const bestById=new Map();
    const edges=[];
    asset.roster.forEach(function(name,index){
      sessionRows.forEach(function(reg){
        const score=nameScore(name,reg.full_name).score;
        edges.push({index,name:name,reg:reg,score:score});
      });
    });
    edges.sort(function(a,b){return b.score-a.score||a.index-b.index;});
    const usedRoster=new Set(),usedIds=new Set(),automatic={};
    edges.forEach(function(edge){
      const id=String(edge.reg.university_id).trim();
      if(edge.score<0.24||usedRoster.has(edge.index)||usedIds.has(id)) return;
      usedRoster.add(edge.index);usedIds.add(id);
      automatic[edge.index]={reg:edge.reg,score:edge.score,exact:nameScore(edge.name,edge.reg.full_name).exact};
    });
    const final={};
    asset.roster.forEach(function(name,index){
      let match=automatic[index]||null;
      const choice=manualChoices[asset.session_id]&&manualChoices[asset.session_id][index];
      if(choice==='__none__') match=null;
      else if(choice&&choice!=='__auto__'){
        const reg=sessionRows.find(r=>String(r.university_id).trim()===choice);
        if(reg) match={reg:reg,score:nameScore(name,reg.full_name).score,exact:false,manual:true};
      }
      if(match){
        const id=String(match.reg.university_id).trim();
        const exact=!!match.exact;
        const strong=!!match.manual||exact;
        final[index]={reg:match.reg,score:match.score,exact:exact,manual:!!match.manual,strong:strong,id:id};
      }else final[index]=null;
    });
    return {asset:asset,sessionRows:sessionRows,automatic:automatic,assignments:final};
  }
  function statusFor(match){
    if(!match) return ['status-none','بدون مرشح'];
    if(match.manual) return ['status-manual','اختيار يدوي'];
    if(match.strong) return ['status-strong','مطابقة قوية'];
    return ['status-uncertain','اقتراح يحتاج مراجعة'];
  }
  function renderReports(){
    if(!assets){tabsEl.innerHTML='';reportsEl.innerHTML='';return;}
    const items=[assets.vibe,assets.career];
    reportState={};
    items.forEach(function(asset){reportState[asset.session_id]=makeAssignments(asset);});
    if(!reportState[activeSession]) activeSession=items[0].session_id;
    tabsEl.innerHTML=items.map(function(asset){
      const selected=asset.session_id===activeSession;
      return '<button type="button" class="session-tab" role="tab" aria-controls="reports" aria-selected="'+selected+'" data-session="'+esc(asset.session_id)+'">'+esc(asset.title)+'</button>';
    }).join('');
    const asset=items.find(function(item){return item.session_id===activeSession;});
    const state=reportState[activeSession];
    let matched=0,uncertain=0;
    Object.values(state.assignments).forEach(function(m){if(m){matched++;if(!m.strong&&!m.manual)uncertain++;}});
    const reportBtn=asset.session_id==='vibe'?'تقرير الفايب كودينج':'تقرير How to Get a Job at Google';
    const answersBtn=asset.session_id==='vibe'?'تنزيل إجابات الفايب كودينج':'تنزيل إجابات سيشن جوجل';
    const body=asset.roster.map(function(name,index){
      const match=state.assignments[index];
      const status=statusFor(match);
      const id=match?match.id:'';
      const candidateOptions=state.sessionRows.slice().sort(function(a,b){return nameScore(name,b.full_name).score-nameScore(name,a.full_name).score;}).map(function(reg){
        const rid=String(reg.university_id).trim();
        const sc=Math.round(nameScore(name,reg.full_name).score*100);
        return '<option value="'+esc(rid)+'">'+esc(reg.full_name)+' — '+esc(rid)+' ('+sc+'%)</option>';
      }).join('');
      const selection=manualChoices[asset.session_id]&&manualChoices[asset.session_id][index];
      const selected=selection===undefined?'__auto__':selection;
      const autoLabel=state.automatic[index]?'تلقائي: '+state.automatic[index].reg.full_name+' — '+state.automatic[index].reg.university_id:'تلقائي: بدون ترشيح';
      const options='<option value="__auto__" '+(selected==='__auto__'?'selected':'')+'>'+esc(autoLabel)+'</option><option value="__none__" '+(selected==='__none__'?'selected':'')+'>بدون ID</option>'+candidateOptions;
      return '<tr><td>'+String(index+1)+'</td><td>'+esc(name)+'</td><td class="ltr '+status[0]+'">'+esc(id||'—')+'</td><td class="'+status[0]+'">'+esc(status[1])+(match&&!match.manual?' · '+Math.round(match.score*100)+'%':'')+'</td><td><select class="match-select" data-session="'+esc(asset.session_id)+'" data-index="'+index+'" aria-label="تصحيح مطابقة '+esc(name)+'">'+options+'</select></td></tr>';
    }).join('');
    reportsEl.innerHTML='<section class="report-card"><div class="report-head"><div><h2>'+esc(asset.title)+'</h2><div class="muted">'+esc(asset.event_date)+' · '+asset.roster.length+' اسم</div></div><div class="report-actions"><button type="button" class="primary download-report" data-session="'+esc(asset.session_id)+'">'+esc(reportBtn)+'</button><button type="button" class="download-answers" data-session="'+esc(asset.session_id)+'">'+esc(answersBtn)+'</button></div></div><div class="report-summary"><span>لهم ID: '+matched+'</span><span>بدون ID: '+(asset.roster.length-matched)+'</span><span>اقتراحات غير مؤكدة: '+uncertain+'</span></div><div class="report-table-wrap"><table class="report-table"><thead><tr><th>#</th><th>الاسم في التقرير</th><th>ID المقترح</th><th>الحالة</th><th>تصحيح يدوي</th></tr></thead><tbody>'+body+'</tbody></table></div></section>';
  }
  function render(){renderRows();renderReports();}
  async function load(){
    rows=await rpc('attendance_admin_list',{k:adminKey});
    render();
    document.getElementById('stamp').textContent='آخر تحديث: '+new Date().toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'});
  }
  async function open(k){
    gateErr.hidden=true;
    try{
      const ok=await rpc('attendance_admin_ok',{k:k});
      if(ok!==true){gateErr.textContent='المفتاح مش صح.';gateErr.hidden=false;return;}
      rows=await rpc('attendance_admin_list',{k:k});
      assets=await rpc('attendance_admin_assets',{k:k});
      if(!assets||!Array.isArray(assets.vibe.roster)||!Array.isArray(assets.career.roster)) throw new Error('report assets unavailable');
      adminKey=k;gate.hidden=true;app.hidden=false;activeSession=new URLSearchParams(location.search).get('session')==='career'?'career':'vibe';render();
      clearInterval(timer);timer=setInterval(function(){load().catch(function(){});},60000);
      if(location.hash.indexOf('k=')===-1) history.replaceState(null,'',location.pathname+location.search+'#k='+encodeURIComponent(k));
    }catch(e){gateErr.textContent='تعذر فتح اللوحة. جرّب تحديث الصفحة.';gateErr.hidden=false;}
  }
  function base64ToBytes(s){
    const bin=atob(String(s||'').replace(/\s/g,''));
    const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    return bytes;
  }
  function setCellText(cell,text,width,color,bold){
    let tcPr=Array.from(cell.children).find(n=>n.namespaceURI===W&&n.localName==='tcPr');
    if(!tcPr){tcPr=cell.ownerDocument.createElementNS(W,'w:tcPr');cell.insertBefore(tcPr,cell.firstChild);}
    let tcW=Array.from(tcPr.children).find(n=>n.namespaceURI===W&&n.localName==='tcW');
    if(!tcW){tcW=cell.ownerDocument.createElementNS(W,'w:tcW');tcPr.insertBefore(tcW,tcPr.firstChild);}
    tcW.setAttributeNS(W,'w:w',String(width));tcW.setAttributeNS(W,'w:type','dxa');
    let p=Array.from(cell.children).find(n=>n.namespaceURI===W&&n.localName==='p');
    if(!p){p=cell.ownerDocument.createElementNS(W,'w:p');cell.appendChild(p);}
    const pPr=Array.from(p.children).find(n=>n.namespaceURI===W&&n.localName==='pPr');
    while(p.firstChild) p.removeChild(p.firstChild);
    if(pPr) p.appendChild(pPr);
    const run=cell.ownerDocument.createElementNS(W,'w:r');
    if(color||bold){
      const rPr=cell.ownerDocument.createElementNS(W,'w:rPr');
      if(color){const c=cell.ownerDocument.createElementNS(W,'w:color');c.setAttributeNS(W,'w:val',color);rPr.appendChild(c);}
      if(bold) rPr.appendChild(cell.ownerDocument.createElementNS(W,'w:b'));
      run.appendChild(rPr);
    }
    if(String(text||'')){
      const t=cell.ownerDocument.createElementNS(W,'w:t');
      t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
      t.textContent=String(text);run.appendChild(t);
    }
    p.appendChild(run);
    for(const child of Array.from(cell.children)) if(child!==tcPr&&child!==p) cell.removeChild(child);
    return cell;
  }
  function insertReportTable(xml,asset,state,relationshipId){
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    if(doc.getElementsByTagName('parsererror').length) throw new Error('تعذر قراءة قالب التقرير');
    const tables=Array.from(doc.getElementsByTagNameNS(W,'tbl'));
    if(tables.length<4) throw new Error('جدول الحضور غير موجود في القالب');
    const table=tables[3];
    const grid=Array.from(table.children).find(n=>n.namespaceURI===W&&n.localName==='tblGrid');
    if(!grid) throw new Error('أعمدة الجدول غير موجودة');
    while(grid.firstChild) grid.removeChild(grid.firstChild);
    [800,8020].forEach(function(width){const col=doc.createElementNS(W,'w:gridCol');col.setAttributeNS(W,'w:w',String(width));grid.appendChild(col);});
    const trs=Array.from(table.getElementsByTagNameNS(W,'tr'));
    if(trs.length!==asset.roster.length+1) throw new Error('عدد صفوف التقرير لا يطابق القائمة');
    trs.forEach(function(tr,rowIndex){
      const cells=Array.from(tr.children).filter(n=>n.namespaceURI===W&&n.localName==='tc');
      if(cells.length<2) throw new Error('صف في التقرير ناقص');
      setCellText(cells[0],rowIndex===0?'م':String(rowIndex),800,null,rowIndex===0);
      setCellText(cells[1],rowIndex===0?'الاسم':asset.roster[rowIndex-1],8020,null,rowIndex===0);
    });
    const rNs='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    function createParagraph(isRtl,align){
      const paragraph=doc.createElementNS(W,'w:p');
      const pPr=doc.createElementNS(W,'w:pPr');
      if(isRtl) pPr.appendChild(doc.createElementNS(W,'w:bidi'));
      const spacing=doc.createElementNS(W,'w:spacing');spacing.setAttributeNS(W,'w:before','0');spacing.setAttributeNS(W,'w:after','0');pPr.appendChild(spacing);
      const jc=doc.createElementNS(W,'w:jc');jc.setAttributeNS(W,'w:val',align);pPr.appendChild(jc);
      paragraph.appendChild(pPr);
      return paragraph;
    }
    function createRun(text,options){
      const run=doc.createElementNS(W,'w:r');
      const rPr=doc.createElementNS(W,'w:rPr');
      if(options.bold) rPr.appendChild(doc.createElementNS(W,'w:b'));
      if(options.hyperlink){
        const color=doc.createElementNS(W,'w:color');color.setAttributeNS(W,'w:val','0563C1');rPr.appendChild(color);
        const underline=doc.createElementNS(W,'w:u');underline.setAttributeNS(W,'w:val','single');rPr.appendChild(underline);
      }
      if(options.fontSize){const size=doc.createElementNS(W,'w:sz');size.setAttributeNS(W,'w:val',String(options.fontSize));rPr.appendChild(size);}
      if(options.ltr){const rtl=doc.createElementNS(W,'w:rtl');rtl.setAttributeNS(W,'w:val','0');rPr.appendChild(rtl);}
      run.appendChild(rPr);
      const textNode=doc.createElementNS(W,'w:t');
      textNode.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
      textNode.textContent=text;
      run.appendChild(textNode);
      return run;
    }
    const callout=createParagraph(true,'right');
    callout.appendChild(createRun('إجابات الحضور: ',{bold:true}));
    const calloutLink=doc.createElementNS(W,'w:hyperlink');
    calloutLink.setAttributeNS(rNs,'r:id',relationshipId);
    calloutLink.setAttributeNS(W,'w:history','1');
    calloutLink.appendChild(createRun('اضغط هنا لفتح ملف الإجابات على درايف',{bold:true,hyperlink:true}));
    callout.appendChild(calloutLink);
    const printedUrl=createParagraph(false,'left');
    const urlLink=doc.createElementNS(W,'w:hyperlink');
    urlLink.setAttributeNS(rNs,'r:id',relationshipId);
    urlLink.setAttributeNS(W,'w:history','1');
    urlLink.appendChild(createRun((SESSION_ANSWER_DRIVE_URLS[state.asset.session_id]||'').split('?')[0],{hyperlink:true,fontSize:20,ltr:true}));
    printedUrl.appendChild(urlLink);
    table.parentNode.insertBefore(callout,table);
    table.parentNode.insertBefore(printedUrl,table);
    return new XMLSerializer().serializeToString(doc);
  }
  function addHyperlinkRelationship(relsXml,target){
    const relNs='http://schemas.openxmlformats.org/package/2006/relationships';
    const doc=new DOMParser().parseFromString(relsXml,'application/xml');
    if(doc.getElementsByTagName('parsererror').length||!doc.documentElement) throw new Error('تعذر قراءة روابط قالب التقرير');
    const ids=Array.from(doc.getElementsByTagNameNS(relNs,'Relationship')).map(function(rel){return Number((rel.getAttribute('Id').match(/^rId(\d+)$/)||[])[1]||0);});
    const id='rId'+(Math.max(0,...ids)+1);
    const rel=doc.createElementNS(relNs,'Relationship');
    rel.setAttribute('Id',id);
    rel.setAttribute('Type','http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink');
    rel.setAttribute('Target',target);
    rel.setAttribute('TargetMode','External');
    doc.documentElement.appendChild(rel);
    return {id:id,xml:new XMLSerializer().serializeToString(doc)};
  }
  const SESSION_ANSWER_DRIVE_URLS={
    vibe:'https://drive.google.com/file/d/1NiJgY_fipsPZkUb95lYi6mWGAAcND54a/view?usp=drivesdk&authuser=merihanmedhat123%40gmail.com',
    career:'https://drive.google.com/file/d/1Mhpqr96-KZzqugCYEGl2_uHdDCv_9J17/view?usp=drivesdk&authuser=merihanmedhat123%40gmail.com'
  };
  function sessionAnswersDriveUrl(session){
    const url=SESSION_ANSWER_DRIVE_URLS[session];
    if(!url) throw new Error('رابط إجابات السيشن غير متاح');
    return url;
  }
  async function downloadReport(session){
    const state=reportState[session];
    if(!assets||!state) throw new Error('التقرير لسه بيجهز');
    if(!window.JSZip) throw new Error('مكتبة ملفات Word غير متاحة');
    const zip=await JSZip.loadAsync(base64ToBytes(state.asset.template_base64));
    const file=zip.file('word/document.xml');
    const relsFile=zip.file('word/_rels/document.xml.rels');
    if(!file||!relsFile) throw new Error('قالب التقرير ناقص');
    const answerUrl=sessionAnswersDriveUrl(session);
    const rels=addHyperlinkRelationship(await relsFile.async('string'),answerUrl);
    const xml=await file.async('string');
    zip.file('word/document.xml',insertReportTable(xml,state.asset,state,rels.id));
    zip.file('word/_rels/document.xml.rels',rels.xml);
    const blob=await zip.generateAsync({type:'blob',mimeType:DOCX_MIME,compression:'DEFLATE',compressionOptions:{level:6}});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    const base=session==='vibe'?'Vibe Coding':'How to Get a Job at Google';
    a.download=base+' - '+state.asset.event_date+'.docx';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
  }
  function downloadAnswers(session){
    const state=reportState[session];
    if(!state) throw new Error('إجابات السيشن لسه بتجهز');
    const sessionRows=rows.filter(function(r){return sessionsFor(r).includes(state.asset.title);});
    const headers=['الاسم','ID','الكلية','الجامعة','أكونت مختلف','وقت التسجيل'];
    function csvCell(value){
      let s=String(value==null?'':value);
      if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s)) s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"';
    }
    const lines=[headers.map(csvCell).join(',')];
    sessionRows.forEach(function(r){
      const values=[r.full_name,r.university_id,r.faculty,r.university,r.alt_account||'',new Date(r.created_at).toLocaleString('ar-EG')];
      lines.push(values.map(csvCell).join(','));
    });
    const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    const base=session==='vibe'?'Vibe Coding registrations':'Career at Google registrations';
    a.download=base+' - '+state.asset.event_date+'.csv';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
  }

  document.getElementById('open').addEventListener('click',function(){const k=keyInput.value.trim();if(k)open(k);});
  keyInput.addEventListener('keydown',function(e){if(e.key==='Enter')document.getElementById('open').click();});
  document.getElementById('refresh').addEventListener('click',function(){load().then(()=>toast('اتحدّثت البيانات')).catch(()=>toast('مش عارفين نحدّث'));});
  document.getElementById('csv').addEventListener('click',function(){
    if(!rows.length){toast('مفيش بيانات');return;}
    const head=['الاسم','ID','الكلية','الجامعة','السيشنات اللي حضرها','أكونت مختلف','وقت التسجيل'];
    const lines=[head.join(',')];
    rows.forEach(function(r){const cells=[r.full_name,r.university_id,r.faculty,r.university,r.sessions_attended,r.alt_account||'',new Date(r.created_at).toLocaleString('ar-EG')];lines.push(cells.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(','));});
    const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='attendance-gdgoc-'+new Date().toISOString().slice(0,10)+'.csv';a.click();URL.revokeObjectURL(a.href);
  });
  document.getElementById('copy').addEventListener('click',async function(){const text=rows.map(r=>r.university_id).join('\n');try{await navigator.clipboard.writeText(text);toast('اتنسخ');}catch(e){prompt('انسخ من هنا:',text);}});
  tbody.addEventListener('click',async function(e){
    const btn=e.target.closest('.del');if(!btn)return;const id=btn.getAttribute('data-id');
    if(btn.getAttribute('data-armed')!=='1'){btn.setAttribute('data-armed','1');btn.textContent='تأكيد الحذف؟';setTimeout(function(){if(btn.getAttribute('data-armed')==='1'){btn.removeAttribute('data-armed');btn.textContent='حذف';}},4000);return;}
    btn.disabled=true;
    try{await rpc('attendance_admin_delete',{k:adminKey,rid:Number(id)});rows=rows.filter(r=>String(r.id)!==String(id));render();toast('اتحذف');}
    catch(err){btn.disabled=false;toast('مش عارفين نحذف');}
  });
  tabsEl.addEventListener('click',function(e){
    const tab=e.target.closest('.session-tab');if(!tab)return;
    activeSession=tab.getAttribute('data-session');renderReports();
  });
  reportsEl.addEventListener('change',function(e){
    const select=e.target.closest('.match-select');if(!select)return;
    const s=select.getAttribute('data-session'),i=Number(select.getAttribute('data-index'));
    if(!manualChoices[s])manualChoices[s]={};manualChoices[s][i]=select.value;renderReports();
  });
  reportsEl.addEventListener('click',async function(e){
    const reportBtn=e.target.closest('.download-report');
    const answersBtn=e.target.closest('.download-answers');
    const btn=reportBtn||answersBtn;if(!btn)return;
    const s=btn.getAttribute('data-session');btn.disabled=true;
    try{
      if(answersBtn){downloadAnswers(s);toast('تم تنزيل إجابات السيشن');}
      else{await downloadReport(s);toast('تم تنزيل التقرير');}
    }catch(err){toast(err&&err.message?err.message:'تعذر تنزيل الملف');}
    finally{btn.disabled=false;}
  });
  const k0=hashKey();if(k0)open(k0);
})();

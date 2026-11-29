import {upload} from '@vercel/blob/client';
const $=id=>document.getElementById(id);
const board=$('board'), surface=$('surface');
const entries=new Map(), overrides=new Map();
let password='', topLayer=1;
const say=text=>{$('status').textContent=text};
const db=new Promise((resolve,reject)=>{
  const req=indexedDB.open('form-vault-free-board',1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('files',{keyPath:'id'});req.result.createObjectStore('layout',{keyPath:'id'})};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
});
async function storage(store,method,value){
  const tx=(await db).transaction(store,method==='getAll'?'readonly':'readwrite');
  const request=tx.objectStore(store)[method](...(value===undefined?[]:[value]));
  return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error)});
}
async function api(body){
  const response=await fetch('/api/gallery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,password})});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Shared board unavailable.');
  return data;
}
const el=tag=>document.createElement(tag);
const rel=(x,y)=>({x:x/innerWidth,y:y/innerHeight});
const camera={x:0,y:0,zoom:1};
const world=(x,y)=>({x:(x-camera.x)/camera.zoom,y:(y-camera.y)/camera.zoom});
function paintCamera(){
  board.style.transform='translate('+camera.x+'px,'+camera.y+'px) scale('+camera.zoom+')';
  surface.style.backgroundPosition=camera.x+'px '+camera.y+'px';
  const spacing=18*camera.zoom;
  surface.style.backgroundSize=spacing+'px '+spacing+'px';
}
surface.addEventListener('wheel',event=>{
  event.preventDefault();
  const anchor=world(event.clientX,event.clientY);
  const unit=event.deltaMode===1?16:event.deltaMode===2?innerHeight:1;
  camera.zoom=Math.max(.15,Math.min(6,camera.zoom*Math.exp(-event.deltaY*unit*.0015)));
  camera.x=event.clientX-anchor.x*camera.zoom;
  camera.y=event.clientY-anchor.y*camera.zoom;
  paintCamera();
},{passive:false});
let pan;
surface.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||e.target.closest('.tile'))return;
  pan={x:e.clientX-camera.x,y:e.clientY-camera.y};
  surface.setPointerCapture(e.pointerId);surface.classList.add('panning');
};
surface.onpointermove=e=>{
  if(!pan||!e.isPrimary)return;
  camera.x=e.clientX-pan.x;camera.y=e.clientY-pan.y;paintCamera();
};
surface.onlostpointercapture=e=>{if(e.target===surface){pan=null;surface.classList.remove('panning')}};

function displayed(entry){return {...entry,...(!password||entry.local?overrides.get(entry.id):{})}}
function viewer(entry){
  const media=el(entry.kind==='model'?'model-viewer':'img');media.src=entry.url;media.alt=entry.title;
  if(entry.kind==='model'){media.setAttribute('camera-controls','');media.setAttribute('shadow-intensity','0.6')}
  $('title').textContent=entry.title;$('hint').textContent=entry.kind==='model'?'Drag to orbit · Pinch or scroll to zoom':'';
  $('stage').replaceChildren(media);$('viewer').showModal();
}
async function edit(entry,patch){
  try{
    if(password&&!entry.local){
      const action=patch.position?'moveBox':patch.hidden?(entry.single?'delete':'hideBox'):'renameBox';
      await api({action,id:entry.row,box:entry.kind,...patch});Object.assign(entry,patch);
    }else{
      const update={...overrides.get(entry.id),...patch,id:entry.id};
      if(entry.local&&patch.hidden){await storage('files','delete',entry.id);entries.delete(entry.id);URL.revokeObjectURL(entry.url);await storage('layout','delete',entry.id)}
      else{await storage('layout','put',update);overrides.set(entry.id,update)}
    }
    draw(entry);say(password&&!entry.local?'Shared board saved.':'Saved in this browser.');
  }catch(error){draw(entry);say(error.message)}
}
function place(tile,p){
  tile.style.left=p.x*innerWidth+'px';tile.style.top=p.y*innerHeight+'px';
}
function draw(entry){
  entry.tile?.remove();
  const item=displayed(entry);
  if(item.hidden||!entries.has(entry.id))return;
  const tile=el('article');entry.tile=tile;tile.className='tile';place(tile,item.position);
  const button=el('button');button.className='asset';button.setAttribute('aria-label',item.title+' · Drag to move or click to open');
  const art=el('div');art.className='art';
  if(item.poster||item.kind==='image'){const img=el('img');img.src=item.poster||item.url;img.alt='';img.draggable=false;art.append(img)}
  else{const model=el('model-viewer');model.src=item.url;model.alt=item.title;model.tabIndex=-1;model.setAttribute('interaction-prompt','none');art.append(model)}
  const cap=el('span');cap.className='caption';const name=el('span'), kind=el('small');
  name.textContent=item.title;kind.textContent=item.kind==='model'?'3D model':'Image';cap.append(name,kind);button.append(art,cap);
  let start=null,dragged=false;
  const next=e=>rel(item.position.x*innerWidth+(e.clientX-start.x)/camera.zoom,item.position.y*innerHeight+(e.clientY-start.y)/camera.zoom);
  button.onpointerdown=e=>{if(e.button!==0||!e.isPrimary)return;dragged=false;start={x:e.clientX,y:e.clientY};tile.style.zIndex=++topLayer;button.setPointerCapture(e.pointerId)};
  button.onpointermove=e=>{if(!start||!e.isPrimary)return;if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)dragged=true;if(dragged)place(tile,next(e))};
  button.onpointercancel=()=>{start=null;place(tile,item.position)};
  button.onpointerup=e=>{if(start&&e.isPrimary&&dragged)edit(entry,{position:next(e)});start=null};
  button.onclick=e=>{if(!dragged||e.detail===0)viewer(item)};
  button.onkeydown=e=>{const d={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];if(d){e.preventDefault();edit(entry,{position:rel(item.position.x*innerWidth+d[0],item.position.y*innerHeight+d[1])}).then(()=>entry.tile.querySelector('button').focus())}};
  const tools=el('div');tools.className='tools';
  for(const [symbol,label,action] of [['✎','Rename',()=>{const title=prompt('Name',item.title)?.trim();if(title)edit(entry,{title:title.slice(0,80)})}],['×','Remove',()=>{if(confirm('Remove '+item.title+' from '+(password&&!item.local?'the shared':'your')+' board?'))edit(entry,{hidden:true})}]]){
    const b=el('button');b.textContent=symbol;b.title=label;b.setAttribute('aria-label',label+' '+item.title);b.onclick=action;tools.append(b)
  }
  tile.append(button,tools);board.append(tile);
}
function add(entry){entries.set(entry.id,entry);draw(entry)}
function shared(row,index){
  for(const kind of ['image','model']){
    if(!row[kind]||row.hidden?.[kind])continue;
    const right=(kind==='model')!==Boolean(row.swapped);
    add({id:row.id+'/'+kind,row:row.id,single:!!row.kind,kind,url:row[kind],poster:kind==='model'?row.poster:null,title:row.names?.[kind]||row.title,position:row.positions?.[kind]||{x:right?.53:.07,y:row.position?.y??(.19+index*.62)}})
  }
}
const sample={id:'sample',title:'Fractured Hollow Mask',image:'/assets/concept.png',poster:'/assets/render.png',model:'/assets/mask.glb'};
async function init(){
  try{for(const item of await storage('layout','getAll'))overrides.set(item.id,item);
    for(const file of await storage('files','getAll'))add({...file,local:true,url:URL.createObjectURL(file.blob)});
  }catch{say('Browser storage unavailable. Local drops cannot be saved.')}
  try{const r=await fetch('/api/gallery');if(!r.ok)throw Error();(await r.json()).forEach(shared)}
  catch{shared(sample,0);say('Shared gallery unavailable. You can still drop files here.')}
}
async function ingest(files,x,y){
  const failures=[];let added=0;
  for(const [i,file] of Array.from(files).entries()){
    try{
      const kind=/\.glb$/i.test(file.name)?'model':'image';
      if(kind==='image'&&!file.type.startsWith('image/'))throw Error('Choose an image or GLB.');
      if(kind==='model'&&new TextDecoder().decode(await file.slice(0,4).arrayBuffer())!=='glTF')throw Error('Invalid GLB.');
      const title=file.name.replace(/\.[^.]+$/,'').slice(0,80)||'Untitled';
      const position=rel(x+i%3*36,y+Math.floor(i/3)*110+i%3*42);
      const id=crypto.randomUUID();
      if(password){
        const ext=kind==='model'?'glb':({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[file.type];
        if(!ext)throw Error('Use PNG, JPEG or WebP for shared images.');
        say('Publishing '+file.name+'…');
        const result=await upload('media/'+id+'/'+kind+'.'+ext,file,{access:'public',handleUploadUrl:'/api/gallery',clientPayload:password,contentType:kind==='model'?'model/gltf-binary':file.type,multipart:file.size>8*1024*1024});
        shared(await api({kind,title,path:result.pathname,position}),0);
      }else{
        const item={id,kind,title,position,blob:file};await storage('files','put',item);
        add({...item,local:true,url:URL.createObjectURL(file)});
      }
      added++;
    }catch(error){failures.push(file.name+' — '+error.message)}
  }
  say([added?'Added '+added+' to '+(password?'the shared board.':'this browser.'):'',...failures].filter(Boolean).join(' '));
}
window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();document.body.classList.add('drop')}});
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drop')});
window.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drop');if(e.dataTransfer.files.length){const p=world(e.clientX,e.clientY);ingest(e.dataTransfer.files,p.x,p.y)}});
$('add').onclick=()=>$('files').click();
$('files').onchange=e=>{const p=world(innerWidth*.16,innerHeight*.22);ingest([...e.target.files],p.x,p.y);e.target.value=''};
$('manage').onclick=()=>{if(!password){$('owner').showModal();return}password='';$('manage').textContent='Manage';entries.forEach(draw);say('Personal board · Files stay in this browser.')};
$('owner').querySelector('form').onsubmit=async e=>{e.preventDefault();try{const value=$('password').value;const response=await fetch('/api/gallery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'login',password:value})});const result=await response.json();if(!response.ok)throw Error(result.error);password=value;$('password').value='';$('error').textContent='';$('owner').close();$('manage').textContent='Lock';entries.forEach(draw);say('Shared editing · Dropped files will be public.')}catch(error){$('error').textContent=error.message}};
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('viewer').onclose=()=>$('stage').replaceChildren();
window.addEventListener('resize',()=>entries.forEach(entry=>{if(entry.tile)place(entry.tile,displayed(entry).position)}));
import('@google/model-viewer').catch(()=>say('The 3D viewer could not load. Refresh to try again.'));
init();

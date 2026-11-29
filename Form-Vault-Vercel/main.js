import {upload} from '@vercel/blob/client';
const $=id=>document.getElementById(id);
const sample={id:'sample',title:'Fractured Hollow Mask',image:'/assets/concept.png',poster:'/assets/render.png',model:'/assets/mask.glb'};
const items=[sample];
let password='',board=false;
const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b};
async function request(body){
  const res=await fetch('/api/gallery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!res.headers.get('content-type')?.includes('json'))throw Error('Owner tools require the Vercel deployment with Blob storage connected.');
  const result=await res.json();
  if(!res.ok)throw Error(result.error||'Request failed.');
  return result;
}
async function change(item,action,data={}){
  try{
    await request({id:item.id,password,action,...data});
    if(action==='delete')items.splice(items.indexOf(item),1);
    else Object.assign(item,data);
    $('status').textContent=action==='delete'?'Pair deleted.':'Changes saved.';
  }catch(error){$('status').textContent=error.message}
  render();
}
$('manage').onclick=()=>{
  if(password){password='';$('manage').textContent='Manage';render()}
  else $('login').showModal();
};
$('unlock').onsubmit=async e=>{
  e.preventDefault();
  const value=new FormData(e.target).get('password');
  try{await request({action:'login',password:value});password=value;e.target.reset();$('authStatus').textContent='';$('login').close();$('manage').textContent='Lock gallery';render()}
  catch(error){$('authStatus').textContent=error.message}
};
$('layout').onclick=()=>{board=!board;$('layout').textContent=board?'List view':'Free board';render()};
function movable(tile,item,position){
  const handle=button('✥ Move',()=>{});
  handle.className='move';
  handle.title='Drag to place, or use the arrow keys';
  let start;
  const positionAt=(x,y)=>({x:Math.max(0,Math.min(1,x)),y:Math.max(0,Math.min(1,y))});
  handle.onpointerdown=e=>{
    if(e.button!==0)return;
    start={x:e.clientX,y:e.clientY};handle.setPointerCapture(e.pointerId);
  };
  const target=e=>positionAt(position.x+(e.clientX-start.x)/Math.max(1,tile.parentNode.clientWidth-tile.offsetWidth),position.y+(e.clientY-start.y)/Math.max(1,tile.parentNode.clientHeight-tile.offsetHeight));
  handle.onpointermove=e=>{if(start)place(tile,target(e))};
  handle.onpointercancel=()=>{start=null;place(tile,position)};
  handle.onpointerup=e=>{if(start){const next=target(e);start=null;change(item,'move',{position:next})}};
  handle.onkeydown=e=>{
    const delta={ArrowLeft:[-.05,0],ArrowRight:[.05,0],ArrowUp:[0,-.05],ArrowDown:[0,.05]}[e.key];
    if(delta){e.preventDefault();change(item,'move',{position:positionAt(position.x+delta[0],position.y+delta[1])})}
  };
  return handle;
}
function place(tile,p){
  tile.style.left=p.x*100+'%';tile.style.top=p.y*100+'%';
  tile.style.transform='translate('+(-p.x*100)+'%,'+(-p.y*100)+'%)';
}
const element=(tag,cls,txt)=>{const el=document.createElement(tag);el.className=cls;if(txt)el.textContent=txt;return el};
function openAsset(item,isModel){
  const viewer=$('viewer'), stage=$('stage');
  $('viewTitle').textContent=item.title;
  stage.replaceChildren();
  $('hint').textContent=isModel?'Drag to orbit · Right-drag or use two fingers to pan · Scroll or pinch to zoom':'Reference image';
  if(isModel){
    const el=document.createElement('model-viewer');
    el.setAttribute('camera-controls','');el.setAttribute('shadow-intensity','0.7');
    el.alt=item.title;el.poster=item.poster;el.src=item.model;
    el.addEventListener('error',()=>{$('hint').textContent='The model could not be displayed. Try a browser with WebGL enabled.'});
    stage.append(el,button('Reset view',()=>{el.cameraOrbit='auto auto auto';el.cameraTarget='auto auto auto';el.fieldOfView='auto';el.jumpCameraToGoal?.()}));
    import('@google/model-viewer').catch(()=>{$('hint').textContent='Viewer failed to load. Refresh and try again.'});
  }else{const img=new Image();img.src=item.image;img.alt=item.title;stage.append(img)}
  viewer.showModal();
}
function render(){
  const entries=$('entries');entries.replaceChildren();
  const matches=items.filter(x=>x.title.toLowerCase().includes($('search').value.trim().toLowerCase()));
  $('count').textContent=matches.length+' '+(matches.length===1?'pair':'pairs');
  if(!matches.length)entries.append(element('p','','No matching pairs.'));
  entries.classList.toggle('board',board);
  entries.style.height=board?Math.max(580,items.length*280)+'px':'';
  for(const item of matches){
    const tile=element('article','tile');
    entries.append(tile);
    const position=item.position||{x:0.05,y:items.length===1?.12:items.indexOf(item)/(items.length-1)};
    if(board)place(tile,position);
    const heading=element('div','pairhead');heading.append(element('h2','',item.title));tile.append(heading);
    if(password){
      const actions=element('div','actions');
      if(board)actions.append(movable(tile,item,position));
      actions.append(button('Rename',()=>{const title=prompt('Pair name',item.title)?.trim();if(title)change(item,'rename',{title})}),button('Swap sides',()=>change(item,'swap',{swapped:!item.swapped})),button('Delete',()=>{if(confirm('Delete “'+item.title+'” from your gallery?'))change(item,'delete')}));
      tile.append(actions);
    }
    const grid=element('div','grid');tile.append(grid);
    for(const isModel of (item.swapped?[true,false]:[false,true])){
      const card=element('button','card'),art=element('div','art'+(isModel?' model':'')),img=new Image();
      img.src=isModel?item.poster:item.image;img.alt=item.title;img.loading='lazy';art.append(img);
      if(isModel)art.append(element('span','badge','◇  Open in 3D'));
      const cap=element('div','caption');cap.append(element('span','',isModel?'3D model':'Reference image'),element('small','',isModel?'GLB':'IMAGE'));
      card.append(art,cap);card.onclick=()=>openAsset(item,isModel);grid.append(card);
    }
  }
}
$('search').oninput=render;
$('add').onclick=()=>$('upload').showModal();
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('viewer').onclose=()=>$('stage').replaceChildren();
render();
fetch('/api/gallery').then(r=>{if(!r.ok)throw Error();return r.json()}).then(rows=>{items.splice(0,items.length,...rows);render()}).catch(()=>{$('status').textContent='Saved uploads could not be loaded. Refresh to try again.'});
$('form').onsubmit=async event=>{
  event.preventDefault();
  const form=event.target,btn=form.querySelector('button'),data=new FormData(form),folder='media/'+crypto.randomUUID()+'/';
  btn.disabled=true;
  try{
    const paths={};
    for(const key of ['image','model','poster']){
      const file=data.get(key);
      if(!file.size && key==='poster'){paths.poster=paths.image;continue}
      const ext=key==='model'?'glb':({'image/webp':'webp','image/png':'png','image/jpeg':'jpg'})[file.type];
      if(!ext)throw Error('Choose a PNG, JPEG or WebP image.');
      if(key==='model'&&new TextDecoder().decode(await file.slice(0,4).arrayBuffer())!=='glTF') throw Error('Choose a binary glTF (.glb) model.');
      $('progress').textContent='Uploading '+key+'…';
      const uploaded=await upload(folder+key+'.'+ext,file,{access:'public',handleUploadUrl:'/api/gallery',clientPayload:data.get('password'),contentType:key==='model'?'model/gltf-binary':file.type,multipart:file.size>8*1024*1024});
      paths[key]=uploaded.pathname;
    }
    const res=await fetch('/api/gallery',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...paths,title:data.get('title'),password:data.get('password')})});
    const row=await res.json();if(!res.ok)throw Error(row.error);
    items.unshift(row);$('search').value='';render();form.reset();$('upload').close();$('progress').textContent='';$('status').textContent='Pair uploaded.';
  }catch(error){$('progress').textContent=error.message}finally{btn.disabled=false}
};

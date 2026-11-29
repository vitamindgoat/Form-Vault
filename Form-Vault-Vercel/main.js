import {upload} from '@vercel/blob/client';
const $=id=>document.getElementById(id);
const sample={title:'Fractured Hollow Mask',image:'/assets/concept.png',poster:'/assets/render.png',model:'/assets/mask.glb'};
const items=[sample];
const element=(tag,cls,txt)=>{const el=document.createElement(tag);el.className=cls;if(txt)el.textContent=txt;return el};
function openAsset(item,isModel){
  const viewer=$('viewer'), stage=$('stage');
  $('viewTitle').textContent=item.title;
  stage.replaceChildren();
  $('hint').textContent=isModel?'Drag to rotate · Scroll or pinch to zoom':'Reference image';
  if(isModel){
    const el=document.createElement('model-viewer');
    el.setAttribute('camera-controls','');el.setAttribute('shadow-intensity','0.7');
    el.alt=item.title;el.poster=item.poster;el.src=item.model;
    el.addEventListener('error',()=>{$('hint').textContent='The model could not be displayed. Try a browser with WebGL enabled.'});
    stage.append(el);
    import('@google/model-viewer').catch(()=>{$('hint').textContent='Viewer failed to load. Refresh and try again.'});
  }else{const img=new Image();img.src=item.image;img.alt=item.title;stage.append(img)}
  viewer.showModal();
}
function render(){
  const entries=$('entries');entries.replaceChildren();
  const matches=items.filter(x=>x.title.toLowerCase().includes($('search').value.trim().toLowerCase()));
  $('count').textContent=matches.length+' '+(matches.length===1?'pair':'pairs');
  if(!matches.length)entries.append(element('p','','No matching pairs.'));
  for(const item of matches){
    const heading=element('div','pairhead');heading.append(element('h2','',item.title));entries.append(heading);
    const grid=element('div','grid');entries.append(grid);
    for(const isModel of [false,true]){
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
if(import.meta.env.PROD)fetch('/api/gallery').then(r=>{if(!r.ok)throw Error();return r.json()}).then(rows=>{items.unshift(...rows);render()}).catch(()=>{$('status').textContent='Saved uploads could not be loaded. Refresh to try again.'});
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

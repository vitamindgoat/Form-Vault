import { list, put, head, del } from '@vercel/blob';
import { handleUpload } from '@vercel/blob/client';
import { timingSafeEqual, createHash, randomUUID } from 'node:crypto';
const digest = value => createHash('sha256').update(value).digest();
function authorize(password) {
  if (!process.env.GALLERY_PASSWORD || typeof password !== 'string' ||
      !timingSafeEqual(digest(password), digest(process.env.GALLERY_PASSWORD))) throw Error('Incorrect owner password.');
}
const pathPattern = /^media\/[a-f0-9-]{36}\/(image|poster|model)\.(png|jpg|webp|glb)$/;
const sample={id:'sample',title:'Fractured Hollow Mask',image:'/assets/concept.png',poster:'/assets/render.png',model:'/assets/mask.glb'};
async function records(prefix) {
  const blobs=[];
  let cursor;
  do {
    const page=await list({prefix,cursor});
    blobs.push(...page.blobs);
    cursor=page.cursor;
  } while(cursor);
  return Promise.all(blobs.sort((a,b)=>a.pathname.localeCompare(b.pathname)).map(async blob=>{
    const response=await fetch(blob.url);
    if(!response.ok) throw Error('Gallery unavailable.');
    return {...await response.json(),path:blob.pathname,date:Number(blob.uploadedAt)};
  }));
}
async function collection() {
  const [entries,changes]=await Promise.all([records('entries/'),records('changes/')]);
  const rows=new Map(entries.sort((a,b)=>b.date-a.date).map(({path,date,...row})=>[path,{...row,id:path}]));
  rows.set(sample.id,{...sample});
  for(const change of changes){
    const row=rows.get(change.id);
    if(!row)continue;
    if(change.action==='delete')rows.delete(row.id);
    if(change.action==='rename')row.title=change.title;
    if(change.action==='move')row.position=change.position;
    if(change.action==='renameBox')row.names={...row.names,[change.box]:change.title};
    if(change.action==='hideBox')row.hidden={...row.hidden,[change.box]:true};
    if(change.action==='moveBox')row.positions={...row.positions,[change.box]:change.position};
    if(change.action==='swap')row.swapped=change.swapped;
  }
  return [...rows.values()];
}
export default async function handler(req,res) {
  try {
    if(req.method === 'GET'){
      res.setHeader('Cache-Control','no-store');
      return res.json(process.env.BLOB_READ_WRITE_TOKEN ? await collection() : [sample]);
    }
    if(req.method!=='POST')return res.status(405).end();
    if(!process.env.BLOB_READ_WRITE_TOKEN || !process.env.GALLERY_PASSWORD) return res.status(503).json({error:'Connect Vercel Blob and set GALLERY_PASSWORD to enable uploads.'});
    if(req.body.type){
      const result=await handleUpload({request:req,body:req.body,onBeforeGenerateToken:async(path,payload)=>{
        authorize(payload);
        if(!pathPattern.test(path)) throw Error('Invalid file path.');
        return {allowedContentTypes:[path.endsWith('.glb')?'model/gltf-binary':('image/'+(path.endsWith('.jpg')?'jpeg':path.split('.').pop()))],maximumSizeInBytes:path.endsWith('.glb')?200*1024*1024:20*1024*1024};
      }});
      return res.json(result);
    }
    authorize(req.body.password);
    const {action,id}=req.body;
    if(action==='login')return res.json({ok:true});
    if(action){
      const rows=await collection();
      const row=rows.find(item=>item.id===id);
      if(!row)return res.status(404).json({error:'Pair no longer exists.'});
      const change={action,id};
      if(['renameBox','hideBox'].includes(action)){
        if(!['image','model'].includes(req.body.box))throw Error('Invalid box.');
        change.box=req.body.box;
      }
      if(action==='rename'||action==='renameBox'){
        const title=req.body.title;
        if(typeof title!=='string'||!title.trim()||title.length>80)throw Error('Use a name of 1 to 80 characters.');
        change.title=title.trim();
      }else if(action==='move'||action==='moveBox'){
        if(action==='moveBox'){
          if(!['image','model'].includes(req.body.box))throw Error('Invalid box.');
          change.box=req.body.box;
        }
        const pos=req.body.position;
        if(!pos||![pos.x,pos.y].every(n=>Number.isFinite(n)&&Math.abs(n)<=100000))throw Error('Invalid position.');
        change.position={x:pos.x,y:pos.y};
      }else if(action==='swap')change.swapped=Boolean(req.body.swapped);
      else if(!['delete','hideBox'].includes(action))throw Error('Unknown action.');
      await put('changes/'+Date.now()+'-'+randomUUID()+'.json',JSON.stringify(change),{access:'public'});
      if(action==='delete'&&id!=='sample'){
        const unused=[...new Set([row.model,row.poster,row.image].filter(Boolean))].filter(url=>!rows.some(other=>other.id!==id&&[other.model,other.poster,other.image].includes(url)));
        if(unused.length)await del(unused);
        await del(id);
      }
      return res.json(change);
    }
    const {title,image,poster,model}=req.body;
    if(typeof title!=='string'||!title.trim()||title.length>80) throw Error('Enter a model name.');
    const urls={};
    const kind=req.body.kind;
    if(kind && !['image','model'].includes(kind))throw Error('Invalid asset kind.');
    const assets=kind ? {[kind]:req.body.path} : {image,poster,model};
    for(const [key,path] of Object.entries(assets)){
      if(typeof path!=='string'||!pathPattern.test(path)|| (key==='model')!==path.endsWith('.glb')) throw Error('Invalid asset.');
      urls[key]=(await head(path)).url;
    }
    const entry={title:title.trim(),...urls};
    if(kind){
      entry.kind=kind;
      const p=req.body.position;
      if(!p||![p.x,p.y].every(n=>Number.isFinite(n)&&Math.abs(n)<=100000))throw Error('Invalid position.');
      entry.positions={[kind]:p};
    }
    const path='entries/'+randomUUID()+'.json';
    await put(path,JSON.stringify(entry),{access:'public',contentType:'application/json'});
    return res.status(201).json({...entry,id:path});
  }catch(error){return res.status(req.method==='GET'?503:400).json({error:error.message});}
}

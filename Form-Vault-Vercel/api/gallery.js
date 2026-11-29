import { list, put, head } from '@vercel/blob';
import { handleUpload } from '@vercel/blob/client';
import { timingSafeEqual, createHash, randomUUID } from 'node:crypto';
const digest = value => createHash('sha256').update(value).digest();
function authorize(password) {
  if (!process.env.GALLERY_PASSWORD || typeof password !== 'string' ||
      !timingSafeEqual(digest(password), digest(process.env.GALLERY_PASSWORD))) throw Error('Incorrect owner password.');
}
const pathPattern = /^media\/[a-f0-9-]{36}\/(image|poster|model)\.(png|jpg|webp|glb)$/;
export default async function handler(req,res) {
  try {
    if(req.method === 'GET'){
      if(!process.env.BLOB_READ_WRITE_TOKEN) return res.json([]);
      let cursor, blobs=[];
      do {
        const page=await list({prefix:'entries/',cursor});
        blobs.push(...page.blobs);
        cursor=page.cursor;
      } while(cursor);
      const rows=await Promise.all(blobs.sort((a,b)=>b.uploadedAt-a.uploadedAt).map(async b=>{
        const response=await fetch(b.url);
        if(!response.ok) throw Error('Gallery unavailable.');
        return response.json();
      }));
      return res.json(rows);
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
    const {title,image,poster,model}=req.body;
    if(typeof title!=='string'||!title.trim()||title.length>80) throw Error('Enter a model name.');
    const urls={};
    for(const [key,path] of Object.entries({image,poster,model})){
      if(typeof path!=='string'||!pathPattern.test(path)|| (key==='model')!==path.endsWith('.glb')) throw Error('Invalid asset.');
      urls[key]=(await head(path)).url;
    }
    const entry={title:title.trim(),...urls};
    await put('entries/'+randomUUID()+'.json',JSON.stringify(entry),{access:'public',contentType:'application/json'});
    return res.status(201).json(entry);
  }catch(error){return res.status(req.method==='GET'?503:400).json({error:error.message});}
}

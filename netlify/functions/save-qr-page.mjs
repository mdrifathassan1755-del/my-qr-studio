import { createClient } from "@supabase/supabase-js";
const json=(body,status=200)=>Response.json(body,{status});
const normUrl=(value)=>{try{const u=new URL(String(value||''));return ['http:','https:'].includes(u.protocol)?u.href:null}catch{return null}};
const blockedTerms=/(\b(porn|pornography|xxx|sex|sexual|sexy|adult|18\+|sex toy|adult toy|vibrator|dildo|erotic|sex shop|nude|nudes|hentai|onlyfans|adultstore|adult-shop|bdsm|fetish|camgirl)\b|যৌন|অশ্লীল|পর্ন|নগ্ন|যৌনপণ্য)/i;
const blockedHosts=['porn','xxx','adult','sexshop','sex-toy','hentai','onlyfans'];
async function moderate(apiKey, inputs){
  if(!apiKey) throw new Error('Content Security চালু করতে Netlify Environment Variables-এ OPENAI_MODERATION_API_KEY যোগ করতে হবে।');
  const res=await fetch('https://api.openai.com/v1/moderations',{method:'POST',headers:{'Authorization':`Bearer ${apiKey}`,'Content-Type':'application/json'},body:JSON.stringify({model:'omni-moderation-latest',input:inputs})});
  const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error('Content moderation service পাওয়া যাচ্ছে না।');
  if((data.results||[]).some(x=>x.flagged || (x.categories||{}).sexual || (x.categories||{})['sexual/minors']))throw new Error('নিরাপত্তার কারণে এই লেখা, লিংক বা ছবি দিয়ে QR তৈরি করা যাচ্ছে না।');
}
export default async (req)=>{
 if(req.method!=='POST')return json({error:'Method not allowed.'},405);
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,modKey=process.env.OPENAI_MODERATION_API_KEY;
 if(!url||!key)return json({error:'Server is not configured.'},500);
 const token=(req.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');if(!token)return json({error:'Login required.'},401);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authErr}=await db.auth.getUser(token);if(authErr||!auth.user)return json({error:'Invalid session.'},401);
 const uid=auth.user.id;const {data:profile,error:pe}=await db.from('profiles').select('role,status,access_until').eq('id',uid).single();
 if(pe||!profile||profile.status!=='approved'||(profile.role!=='admin'&&profile.access_until&&new Date(profile.access_until).getTime()<=Date.now()))return json({error:'Trial/Access শেষ অথবা অ্যাকাউন্ট Suspended। Admin-এর সঙ্গে যোগাযোগ করো।'},403);
 let fd;try{fd=await req.formData()}catch{return json({error:'Invalid form data.'},400)}
 let payload;try{payload=JSON.parse(fd.get('data')||'{}')}catch{return json({error:'Invalid QR data.'},400)}
 const form=payload.form||{},type=['page','image_only','website'].includes(form.qr_type)?form.qr_type:'page';
 const pageLayout=['classic','elegant','gallery','minimal','poster'].includes(form.page_layout)?form.page_layout:'classic';
 const title=String(form.title||'').slice(0,70),body=String(form.body||'').slice(0,1200),rawLinks=Array.isArray(form.links)?form.links.slice(0,10):[];
 const links=[];for(const item of rawLinks){if(!item||typeof item!=='object')continue;const clean=normUrl(item.url);if(!clean)return json({error:'সোশ্যাল লিংকের URL সঠিক নয়।'},400);const host=new URL(clean).hostname.toLowerCase();if(blockedHosts.some(x=>host.includes(x)))return json({error:'এই ধরনের Website link নিরাপত্তার কারণে অনুমোদিত নয়।'},400);links.push({label:String(item.label||'Website').slice(0,40),url:clean,type:['whatsapp','facebook','telegram','youtube','tiktok','website'].includes(item.type)?item.type:'website'});}
 let destination=null;if(type==='website'){destination=normUrl(form.destination_url);if(!destination)return json({error:'সঠিক Website URL দাও।'},400);const host=new URL(destination).hostname.toLowerCase();if(blockedHosts.some(x=>host.includes(x)))return json({error:'এই ধরনের Website link নিরাপত্তার কারণে অনুমোদিত নয়।'},400);}
 if(type==='image_only'&&(title||body||links.length))return json({error:'Image Only QR-এ শুধু ছবি ব্যবহার করা যাবে।'},400);
 if(type==='page'&&!title&&!body)return json({error:'শিরোনাম বা লেখা যোগ করো।'},400);
 const moderationText=[title,body,destination||'',...links.flatMap(x=>[String(x.label||''),String(x.url||'')])].join('\n');
 if(blockedTerms.test(moderationText))return json({error:'এই ধরনের পণ্য/লিংক নিরাপত্তার কারণে অনুমোদিত নয়।'},400);
 const files=fd.getAll('images').filter(x=>x&&typeof x.arrayBuffer==='function'&&x.size>0);
 if(type==='website'&&files.length)return json({error:'Website QR-এর জন্য ছবি আপলোডের প্রয়োজন নেই।'},400);
 if(type==='image_only'&&!files.length&&!payload.id)return json({error:'Image Only QR-এর জন্য একটি ছবি আপলোড করো।'},400);
 if(files.length>20)return json({error:'একসঙ্গে সর্বোচ্চ ২০টি ছবি যোগ করা যাবে।'},400);
 if(type==='image_only'&&files.length>1)return json({error:'Image Only QR-এর জন্য একটি ছবিই আপলোড করো।'},400);
 const inputs=[{type:'text',text:moderationText||'QR image content'}];
 for(const f of files){if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>5*1024*1024)return json({error:'শুধু JPG/PNG/WEBP ছবি, প্রতিটি সর্বোচ্চ ৫ MB।'},400);const b=Buffer.from(await f.arrayBuffer());inputs.push({type:'image_url',image_url:{url:`data:${f.type};base64,${b.toString('base64')}`}});}
 let moderationEnabled=true;
 const {data:moderationSetting,error:moderationSettingError}=await db.from('app_settings').select('moderation_enabled').eq('id','global').single();
 if(moderationSettingError||!moderationSetting)return json({error:'Moderation settings পাওয়া যাচ্ছে না। Admin-কে migration চালাতে বলো; নিরাপত্তার জন্য Save বন্ধ রাখা হয়েছে।'},503);
 moderationEnabled=moderationSetting.moderation_enabled===true;
 if(moderationEnabled){
  try{await moderate(modKey,inputs)}catch(e){return json({error:e.message||'Content moderation failed.'},503)}
 }
 let existing=null;if(payload.id){const {data,error}=await db.from('qr_pages').select('*').eq('id',payload.id).eq('owner_id',uid).single();if(error||!data)return json({error:'QR page পাওয়া যায়নি।'},404);existing=data;}
 if(type==='image_only'&&!files.length&&(existing?.image_paths||[]).length!==1)return json({error:'Image Only QR-এর জন্য একটি নতুন ছবি আপলোড করো।'},400);
 let row=existing;
 const record={title:type==='image_only'?'':title,body:type==='image_only'?'':body,theme:String(form.theme||'violet'),page_layout:pageLayout,qr_color:String(form.qr_color||'#050505'),links:type==='page'?links:[],is_published:true,qr_type:type,destination_url:destination};
 if(!row){const {data,error}=await db.from('qr_pages').insert({...record,owner_id:uid}).select().single();if(error)return json({error:error.message},500);row=data;}
 const oldPaths=Array.isArray(row.image_paths)?row.image_paths:[];let nextPaths=(type==='image_only'&&files.length)||type==='website'?[]:[...oldPaths];const uploaded=[];
 try{
  for(const f of files){const b=Buffer.from(await f.arrayBuffer());const safe=String(f.name||'image').replace(/[^a-zA-Z0-9._-]/g,'_').slice(-80);const path=`${uid}/${row.slug}/${Date.now()}-${Math.random().toString(36).slice(2,8)}-${safe}`;const {error}=await db.storage.from('qr-images').upload(path,b,{upsert:false,contentType:f.type});if(error)throw error;uploaded.push(path);nextPaths.push({path,name:f.name||safe});}
  const {data:updated,error:updateErr}=await db.from('qr_pages').update({...record,image_paths:nextPaths,updated_at:new Date().toISOString()}).eq('id',row.id).eq('owner_id',uid).select().single();if(updateErr)throw updateErr;
  if((type==='image_only'&&files.length)||type==='website'){const remove=oldPaths.map(x=>typeof x==='string'?x:x?.path).filter(Boolean);if(remove.length)await db.storage.from('qr-images').remove(remove);}
  const signed=[];for(const item of nextPaths){const path=typeof item==='string'?item:item?.path;if(!path)continue;const {data}=await db.storage.from('qr-images').createSignedUrl(path,3600);signed.push({...((typeof item==='object'&&item)||{}),path,url:data?.signedUrl||''});}
  return json({ok:true,page:{...updated,image_paths:signed}});
 }catch(e){if(uploaded.length)await db.storage.from('qr-images').remove(uploaded);if(!existing)await db.from('qr_pages').delete().eq('id',row.id);return json({error:e.message||'QR save failed.'},500)}
};

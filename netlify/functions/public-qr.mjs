import { createClient } from "@supabase/supabase-js";
export default async (req)=>{
 if(req.method!=='GET')return Response.json({error:'Method not allowed.'},{status:405});
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)return Response.json({error:'Server unavailable.'},{status:500});
 const slug=new URL(req.url).searchParams.get('slug')||'';if(!/^[a-f0-9-]{8,80}$/i.test(slug))return Response.json({error:'Invalid QR.'},{status:400});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:page,error}=await db.from('qr_pages').select('id,owner_id,slug,title,body,theme,page_layout,links,image_paths,is_published,qr_type,destination_url').eq('slug',slug).eq('is_published',true).maybeSingle();
 if(error||!page)return Response.json({page:null},{status:404,headers:{'Cache-Control':'no-store, max-age=0'}});
 const {data:owner}=await db.from('profiles').select('role,status,access_until').eq('id',page.owner_id).maybeSingle();
 const expired=!owner||owner.status!=='approved'||(owner.role!=='admin'&&owner.access_until&&new Date(owner.access_until).getTime()<=Date.now());
 if(expired)return Response.json({expired:true,message:'Free Trial Expired — এই QR পেজটি বর্তমানে বন্ধ রয়েছে। পুনরায় চালু করতে Admin-এর সঙ্গে যোগাযোগ করুন।'},{headers:{'Cache-Control':'no-store, max-age=0'}});
 const images=[];for(const item of (Array.isArray(page.image_paths)?page.image_paths:[])){const path=typeof item==='string'?item:item?.path;if(!path)continue;const {data}=await db.storage.from('qr-images').createSignedUrl(path,600);if(data?.signedUrl)images.push({path,url:data.signedUrl,name:item?.name||''});}
 return Response.json({page:{...page,image_paths:images}},{headers:{'Cache-Control':'no-store, max-age=0'}});
};

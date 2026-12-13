import { createClient } from "@supabase/supabase-js";
const html=(message,status=200)=>new Response(`<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QR Access</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0d1020;color:#fff;font-family:system-ui;padding:20px"><main style="max-width:480px;text-align:center;background:#151a2d;padding:28px;border-radius:18px"><h2>Free Trial / Access বন্ধ</h2><p>${message}</p><a style="color:#bdb4ff" href="https://wa.me/${String(process.env.ADMIN_WHATSAPP||'8801788688667').replace(/\D/g,'')}">Admin-এর সঙ্গে যোগাযোগ</a></main></body></html>`,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
export default async (req)=>{
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)return html('সার্ভার সাময়িকভাবে পাওয়া যাচ্ছে না।',503);
 const slug=new URL(req.url).searchParams.get('slug')||'';const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:p}=await db.from('qr_pages').select('owner_id,slug,destination_url,qr_type,is_published').eq('slug',slug).maybeSingle();if(!p||!p.is_published)return html('এই QR পাওয়া যায়নি।',404);
 const {data:o}=await db.from('profiles').select('role,status,access_until').eq('id',p.owner_id).maybeSingle();const active=o&&o.status==='approved'&&(o.role==='admin'||!o.access_until||new Date(o.access_until).getTime()>Date.now());
 if(!active)return html('Free Trial Expired — এই QR লিংকটি বর্তমানে বন্ধ রয়েছে। পুনরায় চালু করতে Admin-এর সঙ্গে যোগাযোগ করুন।');
 if(p.qr_type!=='website')return new Response(null,{status:302,headers:{'Location':new URL(p.qr_type==='image_only'?`/?image=${encodeURIComponent(p.slug)}`:`/?p=${encodeURIComponent(p.slug)}`,req.url).href,'Cache-Control':'no-store, max-age=0'}});
 if(!p.destination_url)return html('এই Website QR পাওয়া যায়নি।',404);
 try{const target=new URL(p.destination_url);if(!['http:','https:'].includes(target.protocol))return html('Invalid destination.',400);return new Response(null,{status:302,headers:{'Location':target.href,'Cache-Control':'no-store, max-age=0'}})}catch{return html('Invalid destination.',400)}
};

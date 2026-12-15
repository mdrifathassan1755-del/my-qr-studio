import { createClient } from "@supabase/supabase-js";
const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export default async (req)=>{
 if(req.method!=="GET")return json({error:"Method not allowed."},405);
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return json({error:"Server is not configured."},500);
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token)return json({error:"Login required."},401);
 const id=new URL(req.url).searchParams.get("id");if(!id)return json({error:"QR ID required."},400);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await db.auth.getUser(token);
 if(authError||!auth?.user)return json({error:"Invalid session."},401);
 const {data:profile,error:profileError}=await db.from("profiles").select("role,status,access_until").eq("id",auth.user.id).single();
 if(profileError||!profile||profile.status!=="approved")return json({error:"Account is not approved."},403);
 if(profile.role!=="admin"&&profile.access_until&&new Date(profile.access_until).getTime()<=Date.now())return json({error:"Access expired."},403);
 const {data:page,error}=await db.from("qr_pages").select("*").eq("id",id).eq("owner_id",auth.user.id).single();
 if(error||!page)return json({error:"QR page not found."},404);
 const images=[];
 for(const item of (Array.isArray(page.image_paths)?page.image_paths:[])){
  const path=typeof item==="string"?item:item?.path;if(!path)continue;
  const {data}=await db.storage.from("qr-images").createSignedUrl(path,3600);
  images.push({...((typeof item==="object"&&item)||{}),path,url:data?.signedUrl||""});
 }
 return json({page:{...page,image_paths:images}});
};

import { createClient } from "@supabase/supabase-js";
const json=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export default async (req)=>{
 if(req.method!=="GET")return json({error:"Method not allowed."},405);
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return json({error:"Server is not configured."},500);
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 if(!token)return json({error:"Login required."},401);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await db.auth.getUser(token);
 if(authError||!auth?.user)return json({error:"Invalid session."},401);
 const {data:profile,error:profileError}=await db.from("profiles").select("role,status").eq("id",auth.user.id).single();
 if(profileError||!profile||profile.status==="suspended")return json({error:"Account is unavailable."},403);
 const {data:pages,error}=await db.from("qr_pages").select("id,slug,title,qr_type,updated_at,created_at,is_published").eq("owner_id",auth.user.id).order("updated_at",{ascending:false});
 if(error)return json({error:error.message},500);
 return json({pages:pages||[]});
};

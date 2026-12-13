import { createClient } from "@supabase/supabase-js";
export default async (req) => {
  if (req.method !== "POST") return Response.json({error:"Method not allowed"},{status:405});
  const url=process.env.SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key) return Response.json({error:"Server is not configured."},{status:500});
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token) return Response.json({error:"Sign-in required."},{status:401});
  const supabase=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:u,error:ue}=await supabase.auth.getUser(token);
  if(ue||!u?.user) return Response.json({error:"Invalid session."},{status:401});
  const {data:actor}=await supabase.from("profiles").select("role,status").eq("id",u.user.id).single();
  if(actor?.role!=="admin"||actor?.status!=="approved") return Response.json({error:"Admin permission required."},{status:403});
  let body;try{body=await req.json()}catch{return Response.json({error:"Invalid JSON."},{status:400})}
  const action=String(body.action||""), id=String(body.user_id||"");
  if(!id||id===u.user.id) return Response.json({error:"Invalid target user."},{status:400});
  const {data:target,error:te}=await supabase.from("profiles").select("id,role,status,trial_started_at,access_until").eq("id",id).single();
  if(te||!target||target.role!=="user") return Response.json({error:"Only existing User accounts can be managed."},{status:404});
  let patch=null;
  if(action==="approve"){
    const now=new Date();
    patch={status:"approved",trial_started_at:now.toISOString(),access_until:new Date(now.getTime()+7*86400000).toISOString()};
  } else if(action==="grant_days"){
    if(target.access_until===null && target.status==="approved") return Response.json({error:"এই User-এর Unlimited Access চালু আছে। মেয়াদ বাড়ানোর প্রয়োজন নেই।"},{status:400});
    const days=Number(body.days);
    if(!Number.isInteger(days)||days<1||days>3650) return Response.json({error:"Days must be between 1 and 3650."},{status:400});
    const now=Date.now(), old=target.access_until?new Date(target.access_until).getTime():now;
    const base=Math.max(now,Number.isFinite(old)?old:now);
    patch={status:"approved",access_until:new Date(base+days*86400000).toISOString()};
    if(!target.trial_started_at) patch.trial_started_at=new Date(now).toISOString();
  } else if(action==="unlimited"){
    patch={status:"approved",access_until:null};
    if(!target.trial_started_at) patch.trial_started_at=new Date().toISOString();
  } else if(action==="reactivate"){
    patch={status:"approved"};
    if(target.access_until && new Date(target.access_until).getTime()<=Date.now()){
      patch.access_until=new Date(Date.now()+7*86400000).toISOString();
    }
  } else if(action==="suspend"){
    patch={status:"suspended"};
  } else if(action==="delete"){
    const {data:pages,error:pageError}=await supabase.from("qr_pages").select("image_paths").eq("owner_id",id);
    if(pageError)return Response.json({error:"Could not inspect user's QR images."},{status:500});
    const paths=(pages||[]).flatMap(p=>Array.isArray(p.image_paths)?p.image_paths:[]).map(x=>typeof x==="string"?x:(x&&typeof x.path==="string"?x.path:null)).filter(Boolean);
    if(paths.length){const {error:storageError}=await supabase.storage.from("qr-images").remove(paths);if(storageError)return Response.json({error:"Could not remove user's uploaded images: "+storageError.message},{status:500});}
    const {error}=await supabase.auth.admin.deleteUser(id);
    if(error)return Response.json({error:error.message},{status:500});
    return Response.json({ok:true});
  } else return Response.json({error:"Unsupported action."},{status:400});
  const {error}=await supabase.from("profiles").update(patch).eq("id",id);
  if(error)return Response.json({error:error.message},{status:500});
  return Response.json({ok:true});
};

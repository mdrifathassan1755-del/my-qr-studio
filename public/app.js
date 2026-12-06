/* My QR Studio application integration. Public key only; service role stays in Netlify env. */
(()=>{
'use strict';
const cfg=window.MY_QR_CONFIG||{};
const $=id=>document.getElementById(id);
const toast=(m)=>{const t=$('toast');if(t){t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3200)}};
if(!window.supabase||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY){toast('Supabase config পাওয়া যায়নি।');return;}
const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
let session=null, profile=null, editing=null, savedImages=[], qrAccent='#8b7cff', recoveryMode=false, recoveryEventSeen=false, recoveryWaitResolve=null;
const themeColors={violet:['#7568ef','#c2b6ff'],ocean:['#087eae','#73dce8'],rose:['#c54b91','#ffb4ce'],amber:['#b8752c','#ffe09b']};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const setMsg=m=>{if($('authMessage'))$('authMessage').textContent=m};
const show=(id,on)=>$(id)?.classList.toggle('hidden',!on);
function hideCreator(){show('myQrPanel',false);show('adminPanel',false);show('pendingPanel',false);document.querySelector('.hero')?.classList.add('hidden');document.querySelector('.workspace')?.classList.add('hidden');}
function showCreator(){document.querySelector('.hero')?.classList.remove('hidden');document.querySelector('.workspace')?.classList.remove('hidden');}
function normalizeLink(v,kind){v=String(v||'').trim();if(!v)return '';if(kind==='whatsapp'&&!/^https?:\/\//i.test(v)){const n=v.replace(/\D/g,'');return n?'https://wa.me/'+n:'';}if(!/^https?:\/\//i.test(v))v='https://'+v;try{const u=new URL(v);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}}
function readLinks(){const a=[];[['whatsapp','WhatsApp','whatsapp'],['facebook','Facebook','facebook'],['telegram','Telegram','telegram'],['otherUrl',$('otherLabel').value.trim()||'Website','website']].forEach(([id,label,type])=>{const url=normalizeLink($(id).value,type);if(url)a.push({label,url,type})});return a;}
function currentForm(){return {title:$('title').value.trim()||'আমার পেজ',body:$('body').value.trim(),theme:$('theme').value||'violet',qr_color:qrAccent,links:readLinks(),is_published:true};}
function renderQr(url){if(typeof QRCode==='undefined'){toast('QR library load হয়নি। ইন্টারনেট চালু করে আবার চেষ্টা করো।');return;}$('qr').innerHTML='';new QRCode($('qr'),{text:url,width:240,height:240,colorDark:'#050505',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.H});$('qr').style.setProperty('--qr-accent',qrAccent);$('download').disabled=false;$('qrStatus').textContent='QR তৈরি হয়েছে ✓';}
async function uploadImages(slug){const files=Array.from($('imageInput').files||[]);if(!files.length)return savedImages;const out=[...savedImages];for(const f of files){if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>5*1024*1024)throw new Error('প্রতিটি ছবি JPG/PNG/WEBP এবং ৫ MB-এর মধ্যে হতে হবে।');const safe=f.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-80);const path=`${session.user.id}/${slug}/${Date.now()}-${Math.random().toString(36).slice(2,8)}-${safe}`;const {error}=await db.storage.from('qr-images').upload(path,f,{upsert:false,contentType:f.type});if(error)throw error;const {data}=db.storage.from('qr-images').getPublicUrl(path);out.push({path,url:data.publicUrl,name:f.name});}return out;}
async function savePage(){if(!session||!profile||profile.status!=='approved'){toast('QR সংরক্ষণ করতে Approved Account প্রয়োজন।');return;}const wasEditing=!!editing;const form=currentForm();if(!form.title&&!form.body){toast('আগে শিরোনাম বা লেখা যোগ করো।');return;}const btn=$('make');btn.disabled=true;const old=btn.innerHTML;btn.textContent='Saving...';try{let row;if(editing){const {data,error}=await db.from('qr_pages').update({...form,updated_at:new Date().toISOString()}).eq('id',editing.id).eq('owner_id',session.user.id).select().single();if(error)throw error;row=data;}else{const {data,error}=await db.from('qr_pages').insert({...form,owner_id:session.user.id}).select().single();if(error)throw error;row=data;}const images=await uploadImages(row.slug);const {error:imgErr}=await db.from('qr_pages').update({image_paths:images}).eq('id',row.id).eq('owner_id',session.user.id);if(imgErr)throw imgErr;savedImages=images;editing=row;const url=`${location.origin}/?p=${encodeURIComponent(row.slug)}`;renderQr(url);$('qrStatus').textContent='Saved · '+row.slug;toast(wasEditing?'QR পেজ আপডেট হয়েছে!':'QR পেজ তৈরি হয়েছে!');$('imageInput').value='';await loadMyQr();}catch(e){console.error(e);toast(e.message||'Save করা যায়নি। Supabase SQL/Storage সেটআপ দেখো।');}finally{btn.disabled=false;btn.innerHTML=old;}}
async function loadMyQr(){if(!session)return;const {data,error}=await db.from('qr_pages').select('id,slug,title,updated_at,created_at,is_published').eq('owner_id',session.user.id).order('updated_at',{ascending:false});if(error){$('myQrList').innerHTML=`<p class="account-note">${esc(error.message)}</p>`;return;}if(!data?.length){$('myQrList').innerHTML='<p class="account-note">এখনো কোনো QR পেজ তৈরি করোনি। উপরের ফর্ম থেকে তৈরি করো।</p>';return;}$('myQrList').innerHTML=data.map(x=>`<article class="qr-card"><strong>${esc(x.title||'Untitled')}</strong><small>/${esc(x.slug)} · ${new Date(x.updated_at||x.created_at).toLocaleDateString()}</small><button data-open="${esc(x.slug)}">Open</button><button data-edit="${esc(x.id)}">Edit</button><button class="danger" data-delete="${esc(x.id)}">Delete</button></article>`).join('');}
async function editPage(id){const {data,error}=await db.from('qr_pages').select('*').eq('id',id).eq('owner_id',session.user.id).single();if(error){toast(error.message);return;}editing=data;savedImages=Array.isArray(data.image_paths)?data.image_paths:[];$('title').value=data.title||'';$('body').value=data.body||'';$('theme').value=data.theme||'violet';qrAccent=data.qr_color||'#8b7cff';const links=data.links||[];for(const [id,type] of [['whatsapp','whatsapp'],['facebook','facebook'],['telegram','telegram']])$(id).value=links.find(x=>x.type===type)?.url||'';const other=links.find(x=>x.type==='website');$('otherLabel').value=other?.label||'';$('otherUrl').value=other?.url||'';$('photoGallery').innerHTML='';savedImages.forEach(x=>{const im=document.createElement('img');im.src=x.url;im.alt=x.name||'';$('photoGallery').appendChild(im)});$('photoCount').textContent=savedImages.length+'টি সংরক্ষিত ছবি';$('uploadTitle').textContent='নতুন ছবি যোগ করতে এখানে চাপ দাও';$('qrStatus').textContent='Editing · '+data.slug;updatePreviewSafe();showCreator();window.scrollTo({top:0,behavior:'smooth'});toast('Edit mode চালু হয়েছে। Save করলে আগের পেজ আপডেট হবে।');}
function updatePreviewSafe(){['title','body','theme'].forEach(id=>$(id)?.dispatchEvent(new Event('input')));['whatsapp','facebook','telegram','otherLabel','otherUrl'].forEach(id=>$(id)?.dispatchEvent(new Event('input')));}
async function deletePage(id){if(!confirm('এই QR পেজটি মুছে ফেলবে?'))return;const {data:page}=await db.from('qr_pages').select('image_paths').eq('id',id).eq('owner_id',session.user.id).maybeSingle();const paths=(page?.image_paths||[]).map(x=>x?.path).filter(Boolean);if(paths.length){const {error:storageError}=await db.storage.from('qr-images').remove(paths);if(storageError)console.warn('Image cleanup:',storageError.message);}const {error}=await db.from('qr_pages').delete().eq('id',id).eq('owner_id',session.user.id);if(error){toast(error.message);return;}if(editing?.id===id){editing=null;savedImages=[];}toast('QR পেজ মুছে ফেলা হয়েছে।');loadMyQr();}
async function loadAdmin(){const {data:{session:s}}=await db.auth.getSession();const r=await fetch('/.netlify/functions/admin-list-users',{headers:{'Authorization':'Bearer '+s.access_token}});const j=await r.json().catch(()=>({}));if(!r.ok){$('adminUsers').textContent=j.error||'Admin list load হয়নি।';return;}const data=j.users||[];const {data:pages}=await db.from('qr_pages').select('owner_id');const counts={};(pages||[]).forEach(p=>counts[p.owner_id]=(counts[p.owner_id]||0)+1);$('adminUsers').innerHTML=data.map(u=>`<div class="admin-user"><div><strong>${esc(u.display_name||'Unnamed User')}</strong><small>${esc(u.email||u.id)} · ${esc(u.role)} · ${esc(u.status)} · ${counts[u.id]||0} QR page(s)</small></div><div class="admin-user-actions">${u.role==='user'&&u.status!=='approved'?`<button data-user-action="approve" data-user-id="${esc(u.id)}">Approve</button>`:''}${u.role==='user'&&u.status!=='suspended'?`<button data-user-action="suspend" data-user-id="${esc(u.id)}">Suspend</button>`:''}${u.role==='user'?`<button class="danger" data-user-action="delete" data-user-id="${esc(u.id)}">Remove</button>`:''}</div></div>`).join('')||'<p class="account-note">কোনো User নেই।</p>';}
async function adminAction(action,id){if(!confirm(action==='delete'?'এই User-এর অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলবে?':`User-কে ${action==='approve'?'Approve':'Suspend'} করবে?`))return;const {data}=await db.auth.getSession();const token=data.session?.access_token;const r=await fetch('/.netlify/functions/admin-user-action',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({action,user_id:id})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Admin action failed');toast('Admin action সম্পন্ন হয়েছে।');await loadAdmin();}
async function createUser(e){e.preventDefault();const btn=e.submitter;btn.disabled=true;try{const {data}=await db.auth.getSession();const r=await fetch('/.netlify/functions/admin-create-user',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+data.session.access_token},body:JSON.stringify({display_name:$('newUserName').value,email:$('newUserEmail').value,password:$('newUserPassword').value})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'User create failed');toast('Approved User account তৈরি হয়েছে।');$('createUserForm').reset();await loadAdmin();}catch(e){toast(e.message)}finally{btn.disabled=false;}}
function showPublicPage(d){document.querySelector('.hero')?.classList.add('hidden');document.querySelector('.workspace')?.classList.add('hidden');$('accountPanel')?.classList.add('hidden');$('pendingPanel')?.classList.add('hidden');$('myQrPanel')?.classList.add('hidden');$('adminPanel')?.classList.add('hidden');const shell=document.querySelector('.shell');const old=$('publicPage');if(old)old.remove();const colors=themeColors[d.theme]||themeColors.violet;const box=document.createElement('section');box.id='publicPage';box.className='public-page';const imgs=(Array.isArray(d.image_paths)?d.image_paths:[]).map(x=>typeof x==='string'?x:x?.url).filter(Boolean);const links=(Array.isArray(d.links)?d.links:[]).filter(x=>x&&/^https?:\/\//i.test(x.url||''));box.innerHTML=`<div class="page-cover" style="background:linear-gradient(115deg,${colors[0]},${colors[1]})"><div class="cover-title"><div class="page-kicker">A MESSAGE FOR YOU</div><h1>${esc(d.title||'আমার পেজ')}</h1></div></div><div class="public-content"><p>${esc(d.body||'')}</p><div class="public-images">${imgs.map(src=>`<img loading="lazy" src="${esc(src)}" alt="QR page image">`).join('')}</div><div class="public-links">${links.map(x=>`<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.label||'Website')} ↗</a>`).join('')}</div></div>`;shell.insertBefore(box,document.querySelector('footer'));}
async function loadPublic(){const slug=new URLSearchParams(location.search).get('p');if(!slug)return false;hideCreator();const {data,error}=await db.from('qr_pages').select('title,body,theme,links,image_paths,is_published').eq('slug',slug).eq('is_published',true).maybeSingle();if(error||!data){const box=document.createElement('section');box.className='data-panel';box.textContent='এই QR পেজটি পাওয়া যায়নি অথবা প্রকাশিত নয়।';document.querySelector('.shell').insertBefore(box,document.querySelector('footer'));return true;}showPublicPage(data);return true;}
function showPasswordReset(message=''){
 recoveryMode=true;
 show('authSignedOut',false);show('authSignedIn',false);show('passwordResetPanel',true);
 show('pendingPanel',false);show('myQrPanel',false);show('adminPanel',false);
 document.querySelector('.hero')?.classList.add('hidden');document.querySelector('.workspace')?.classList.add('hidden');
 if($('passwordResetMessage'))$('passwordResetMessage').textContent=message;
}
function leavePasswordReset(message){
 recoveryMode=false;show('passwordResetPanel',false);show('authSignedOut',true);show('authSignedIn',false);
 const cleanUrl=location.origin+location.pathname;history.replaceState({},document.title,cleanUrl);
 setMsg(message);
}
async function saveNewPassword(){
 const password=$('newPassword').value,confirmPassword=$('confirmNewPassword').value;
 if(password.length<8){$('passwordResetMessage').textContent='পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।';return;}
 if(password!==confirmPassword){$('passwordResetMessage').textContent='দুটি পাসওয়ার্ড মিলছে না।';return;}
 const btn=$('saveNewPasswordBtn');btn.disabled=true;btn.textContent='Updating...';
 try{
  const {data:{session:activeSession},error:sessionError}=await db.auth.getSession();
  if(sessionError)throw sessionError;
  if(!activeSession)throw new Error('Recovery session পাওয়া যায়নি। লিংকের মেয়াদ শেষ হতে পারে। Forgot Password দিয়ে নতুন লিংক নাও।');
  const {error}=await db.auth.updateUser({password});if(error)throw error;
  await db.auth.signOut();
  $('newPassword').value='';$('confirmNewPassword').value='';
  leavePasswordReset('পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে Login করো।');
 }catch(e){$('passwordResetMessage').textContent=e.message||'পাসওয়ার্ড পরিবর্তন করা যায়নি।';}
 finally{btn.disabled=false;btn.textContent='Update Password';}
}
async function refresh(){if(recoveryMode)return;const {data:{session:s}}=await db.auth.getSession();session=s;if(!session){profile=null;show('authSignedOut',true);show('authSignedIn',false);hideCreator();show('accountPanel',true);return;}const {data:p,error}=await db.from('profiles').select('*').eq('id',session.user.id).maybeSingle();if(error||!p){setMsg('Profile load হয়নি। Supabase-এর MIGRATE-AND-RUN.sql চালানো আছে কি না দেখো.');return;}profile=p;show('authSignedOut',false);show('authSignedIn',true);$('accountName').textContent=p.display_name||session.user.email;$('accountEmail').textContent=session.user.email;$('accountStatus').textContent=p.role==='admin'?'MASTER ADMIN':p.status.toUpperCase();show('accountPanel',true);if(p.status!=='approved'){hideCreator();show('pendingPanel',true);return;}showCreator();show('pendingPanel',false);show('myQrPanel',true);await loadMyQr();if(p.role==='admin'){show('adminPanel',true);await loadAdmin();}else show('adminPanel',false);}
function setup(){
 document.querySelectorAll('.swatch').forEach(b=>b.addEventListener('click',()=>{const palette={violet:'#8b7cff',ocean:'#35c8e6',rose:'#f078b5',amber:'#f0b34f'};qrAccent=palette[b.dataset.color]||'#8b7cff';}));
 $('showRegisterBtn').addEventListener('click',()=>{const is=$('registerNameWrap').classList.contains('hidden');show('registerNameWrap',is);$('signInBtn').textContent=is?'Create account':'Login';$('showRegisterBtn').textContent=is?'Back to Login':'নতুন অ্যাকাউন্ট খুলুন';$('authPassword').autocomplete=is?'new-password':'current-password';setMsg(is?'নতুন অ্যাকাউন্ট তৈরি করলে Admin অনুমোদনের পর ব্যবহার করতে পারবে।':'Login করো।');});
 $('signInBtn').addEventListener('click',async()=>{const email=$('authEmail').value.trim(),password=$('authPassword').value;try{if(!$('registerNameWrap').classList.contains('hidden')){const name=$('registerName').value.trim();if(!name)throw new Error('নাম লিখো।');const {error}=await db.auth.signUp({email,password,options:{data:{display_name:name}}});if(error)throw error;setMsg('Registration হয়েছে। ইমেইল Confirm করে Admin approval-এর অপেক্ষা করো।');}else{const {error}=await db.auth.signInWithPassword({email,password});if(error)throw error;await refresh();}}catch(e){setMsg(e.message||'Authentication failed');}});
 $('forgotBtn').addEventListener('click',async()=>{const email=$('authEmail').value.trim();if(!email){setMsg('আগে ইমেইল লিখো।');return;}const btn=$('forgotBtn');btn.disabled=true;try{const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/?reset=1'});setMsg(error?error.message:'Password reset email পাঠানো হয়েছে। ইমেইলের লিংক খুললে এখানেই নতুন পাসওয়ার্ড দেওয়ার ফর্ম আসবে।');}catch(e){setMsg(e.message||'Reset email পাঠানো যায়নি।');}finally{btn.disabled=false;}});
 $('saveNewPasswordBtn').addEventListener('click',saveNewPassword);
 $('signOutBtn').addEventListener('click',async()=>{await db.auth.signOut();session=null;profile=null;hideCreator();show('pendingPanel',false);setMsg('Logout হয়েছে।');});
 $('createUserForm').addEventListener('submit',createUser);
 $('adminUsers').addEventListener('click',async e=>{const b=e.target.closest('[data-user-action]');if(!b)return;try{await adminAction(b.dataset.userAction,b.dataset.userId)}catch(err){toast(err.message)}});
 $('myQrList').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.open){window.open('/?p='+encodeURIComponent(b.dataset.open),'_blank','noopener');}if(b.dataset.edit)editPage(b.dataset.edit);if(b.dataset.delete)deletePage(b.dataset.delete);});
 $('make').addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();savePage();},true);
 // Replace old download listener so PNG download works consistently on mobile browsers.
 const old=$('download'),fresh=old.cloneNode(true);old.replaceWith(fresh);fresh.addEventListener('click',()=>{const c=$('qr').querySelector('canvas');const im=$('qr').querySelector('img');if(!c&&!im){toast('আগে QR তৈরি করো।');return;}fresh.disabled=true;const oldText=fresh.textContent;fresh.textContent='Preparing...';const done=()=>{fresh.disabled=false;fresh.textContent=oldText;};try{const source=c?c.toDataURL('image/png'):im.src;if(source.startsWith('data:')){const a=document.createElement('a');a.href=source;a.download='my-qr-studio.png';document.body.appendChild(a);a.click();a.remove();setTimeout(done,700);}else{fetch(source).then(r=>r.blob()).then(blob=>{const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='my-qr-studio.png';a.click();setTimeout(()=>{URL.revokeObjectURL(u);done()},700)}).catch(()=>{done();toast('Download ব্যর্থ হয়েছে। আবার চেষ্টা করো।')});}}catch(e){done();toast('Download ব্যর্থ হয়েছে।')}});
 $('clear').addEventListener('click',()=>{editing=null;savedImages=[];$('photoGallery').innerHTML='';$('photoCount').textContent='';$('qrStatus').textContent='এখনো তৈরি হয়নি';},true);
}
(async()=>{
 if(await loadPublic())return;
 setup();
 // Listen before getSession so the Supabase PASSWORD_RECOVERY event is not missed.
 db.auth.onAuthStateChange((event)=>{
  if(event==='PASSWORD_RECOVERY'){
   recoveryEventSeen=true;
   if(recoveryWaitResolve){recoveryWaitResolve();recoveryWaitResolve=null;}
   setTimeout(()=>showPasswordReset('Recovery link যাচাই হয়েছে। নতুন পাসওয়ার্ড সেট করো।'),0);
   return;
  }
  if(['SIGNED_IN','SIGNED_OUT','INITIAL_SESSION','USER_UPDATED'].includes(event))setTimeout(()=>{if(!recoveryMode)refresh();},0);
 });
 const params=new URLSearchParams(location.search);
 const hashParams=new URLSearchParams(location.hash.startsWith('#')?location.hash.slice(1):location.hash);
 const isResetRoute=params.get('reset')==='1'||hashParams.get('type')==='recovery'||hashParams.has('access_token')||params.has('code');
 if(isResetRoute){
  setMsg('পাসওয়ার্ড রিসেট লিংক যাচাই হচ্ছে… একটু অপেক্ষা করো।');
  let initialSession=null;
  try{
   const result=await db.auth.getSession();
   if(result.error)throw result.error;
   initialSession=result.data?.session||null;
  }catch(e){console.warn('Recovery session check:',e);}
  if(!initialSession&&!recoveryEventSeen){
   await Promise.race([
    new Promise(resolve=>{recoveryWaitResolve=resolve;}),
    new Promise(resolve=>setTimeout(resolve,12000))
   ]);
   recoveryWaitResolve=null;
   try{
    const result=await db.auth.getSession();
    if(result.data?.session)initialSession=result.data.session;
   }catch(e){console.warn('Recovery session retry:',e);}
  }
  if(initialSession||recoveryEventSeen){
   showPasswordReset('Recovery link যাচাই হয়েছে। এখন নতুন পাসওয়ার্ড সেট করো।');
  }else{
   const errorText=params.get('error_description')||hashParams.get('error_description')||params.get('error')||hashParams.get('error');
   setMsg(errorText?'লিংক যাচাই করা যায়নি: '+errorText:'লিংক যাচাই করা যায়নি বা মেয়াদ শেষ। Gmail থেকে সর্বশেষ Reset Password ইমেইলটি খুলে আবার চেষ্টা করো।');
  }
  return;
 }
 await refresh();
})();
})();

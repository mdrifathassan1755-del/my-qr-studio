/* My QR Studio application integration. Public key only; service role stays in Netlify env. */
(()=>{
'use strict';
const cfg=window.MY_QR_CONFIG||{};
const $=id=>document.getElementById(id);
const toast=(m)=>{const t=$('toast');if(t){t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3200)}};
if(!window.supabase||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY){toast('Supabase config পাওয়া যায়নি।');return;}
const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{storage:window.sessionStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let session=null, profile=null, editing=null, savedImages=[], qrAccent='#8b7cff', recoveryMode=false, recoveryEmail='';
const trialExpired=()=>!!(profile&&profile.role==='user'&&profile.status==='approved'&&profile.access_until&&new Date(profile.access_until).getTime()<=Date.now());
const canUseStudio=()=>!!(profile&&profile.status==='approved'&&!trialExpired());
function renderAdminContact(){const n=String(cfg.ADMIN_WHATSAPP||'').replace(/\D/g,'');const els=[$('adminContactLink'),$('expiredContactLink'),$('pendingContactLink')].filter(Boolean);els.forEach(el=>{if(n.length>=10){el.href='https://wa.me/'+n;el.textContent='WhatsApp-এ Admin-এর সঙ্গে যোগাযোগ করো';el.classList.remove('disabled');}else{el.href='#';el.textContent='Admin WhatsApp নম্বর সেট করা হয়নি';el.classList.add('disabled');}});}
const themeColors={violet:['#7568ef','#c2b6ff'],ocean:['#087eae','#73dce8'],rose:['#c54b91','#ffb4ce'],amber:['#b8752c','#ffe09b'],forest:['#176b52','#a8d5a2'],sunset:['#d65b3f','#ffc078'],midnight:['#182848','#4b6cb7'],peach:['#ed9b83','#f7d6b8'],mint:['#3a9d8f','#b8e0d2'],lavender:['#8e7dbe','#e0c3fc']};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const setMsg=m=>{if($('authMessage'))$('authMessage').textContent=m};
const show=(id,on)=>$(id)?.classList.toggle('hidden',!on);
function hideCreator(){show('myQrPanel',false);show('adminPanel',false);show('pendingPanel',false);show('expiredPanel',false);document.querySelector('.hero')?.classList.add('hidden');document.querySelector('.workspace')?.classList.add('hidden');}
function showCreator(){document.querySelector('.hero')?.classList.remove('hidden');document.querySelector('.workspace')?.classList.remove('hidden');}
function normalizeLink(v,kind){v=String(v||'').trim();if(!v)return '';if(kind==='whatsapp'&&!/^https?:\/\//i.test(v)){const n=v.replace(/\D/g,'');return n?'https://wa.me/'+n:'';}if(!/^https?:\/\//i.test(v))v='https://'+v;try{const u=new URL(v);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}}
function readLinks(){const a=[];[['whatsapp','WhatsApp','whatsapp'],['facebook','Facebook','facebook'],['telegram','Telegram','telegram'],['youtube','YouTube','youtube'],['tiktok','TikTok','tiktok'],['otherUrl',$('otherLabel').value.trim()||'Website','website']].forEach(([id,label,type])=>{const url=normalizeLink($(id).value,type);if(url)a.push({label,url,type})});return a;}
function currentForm(){return {title:$('title').value.trim()||'আমার পেজ',body:$('body').value.trim(),theme:$('theme').value||'violet',page_layout:$('pageLayout')?.value||'classic',qr_color:qrAccent,links:readLinks(),is_published:true};}
function renderQr(url){if(typeof QRCode==='undefined'){toast('QR library load হয়নি। ইন্টারনেট চালু করে আবার চেষ্টা করো।');return;}$('qr').innerHTML='';new QRCode($('qr'),{text:url,width:240,height:240,colorDark:'#050505',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.H});$('qr').style.setProperty('--qr-accent',qrAccent);$('download').disabled=false;$('qrStatus').textContent='QR তৈরি হয়েছে ✓';}
async function savePage(){
 if(!session||!canUseStudio()){toast('Trial/Access শেষ। Admin-এর সঙ্গে যোগাযোগ করো।');return;}
 const type=$('qrType')?.value||'page';
 const form=currentForm();form.qr_type=type;
 if(type==='website'){
  form.title='';form.body='';form.links=[];
  form.destination_url=normalizeLink($('directWebsiteUrl')?.value,'website');
  if(!form.destination_url){toast('সঠিক Website URL দাও।');return;}
 } else if(type==='image_only') {
  if($('imageInput').files.length>1){toast('Image Only QR-এর জন্য একটি ছবিই নির্বাচন করো।');return;}
  if(!$('imageInput').files.length&&!((editing?.image_paths||[]).length)){toast('একটি ছবি আপলোড করো।');return;}
  form.title='';form.body='';form.links=[];
 } else if(!form.title&&!form.body){toast('আগে শিরোনাম বা লেখা যোগ করো।');return;}
 const btn=$('make');btn.disabled=true;const old=btn.innerHTML;btn.textContent='নিরাপত্তা যাচাই ও Save হচ্ছে...';
 try{
  const fd=new FormData();fd.append('data',JSON.stringify({id:editing?.id||null,form}));
  Array.from($('imageInput').files||[]).forEach(f=>fd.append('images',f,f.name));
  const {data:auth}=await db.auth.getSession();
  const r=await fetch('/.netlify/functions/save-qr-page',{method:'POST',headers:{'Authorization':'Bearer '+auth.session.access_token},body:fd});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'QR save failed');
  editing=j.page;savedImages=j.page.image_paths||[];
  let url;
  if(type==='website')url=`${location.origin}/.netlify/functions/qr-redirect?slug=${encodeURIComponent(j.page.slug)}`;
  else if(type==='image_only')url=`${location.origin}/?image=${encodeURIComponent(j.page.slug)}`;
  else url=`${location.origin}/?p=${encodeURIComponent(j.page.slug)}`;
  renderQr(url);$('qrStatus').textContent='Saved · '+j.page.slug;toast(type==='website'?'Website QR তৈরি হয়েছে!':type==='image_only'?'Image Only QR তৈরি হয়েছে!':'QR পেজ তৈরি/আপডেট হয়েছে!');$('imageInput').value='';await loadMyQr();
 }catch(e){console.error(e);toast(e.message||'Save করা যায়নি।');}finally{btn.disabled=false;btn.innerHTML=old;}
}
async function loadMyQr(){
 if(!session)return;
 try{
  const {data:auth}=await db.auth.getSession();
  const r=await fetch('/.netlify/functions/my-qr-pages',{headers:{'Authorization':'Bearer '+auth.session.access_token,'Cache-Control':'no-store'}});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error||'QR list load হয়নি।');
  const data=j.pages||[];
  if(!data.length){$('myQrList').innerHTML='<p class="account-note">এখনো কোনো QR পেজ তৈরি করোনি। উপরের ফর্ম থেকে তৈরি করো।</p>';return;}
  $('myQrList').innerHTML=data.map(x=>{const openUrl=x.qr_type==='website'?`/.netlify/functions/qr-redirect?slug=${encodeURIComponent(x.slug)}`:x.qr_type==='image_only'?`/?image=${encodeURIComponent(x.slug)}`:`/?p=${encodeURIComponent(x.slug)}`;return `<article class="qr-card"><strong>${esc(x.title||({image_only:'Image Only QR',website:'Website QR'}[x.qr_type]||'Untitled'))}</strong><small>${esc(({page:'Page QR',image_only:'Image Only QR',website:'Website QR'})[x.qr_type]||'Page QR')} · /${esc(x.slug)} · ${new Date(x.updated_at||x.created_at).toLocaleDateString()}</small>${canUseStudio()?`<button type="button" data-open-url="${esc(openUrl)}">Open</button><button type="button" data-edit="${esc(x.id)}">Edit</button><button type="button" class="danger" data-delete="${esc(x.id)}">Delete</button>`:'<small class="account-note">Access শেষ — QR বন্ধ রয়েছে</small>'}</article>`}).join('');
 }catch(e){$('myQrList').innerHTML=`<p class="account-note">${esc(e.message)}</p>`;}
}
async function editPage(id){if(!canUseStudio()){toast('Access শেষ।');return;}let data;try{const {data:auth}=await db.auth.getSession();const r=await fetch('/.netlify/functions/get-qr-page?id='+encodeURIComponent(id),{headers:{'Authorization':'Bearer '+auth.session.access_token}});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'QR page load হয়নি।');data=j.page;}catch(e){toast(e.message);return;}editing=data;savedImages=Array.isArray(data.image_paths)?data.image_paths:[];$('qrType').value=data.qr_type||'page';$('imageInput').value='';applyQrType();$('title').value=data.title||'';$('body').value=data.body||'';$('theme').value=data.theme||'violet';if($('pageLayout'))$('pageLayout').value=data.page_layout||'classic';document.querySelectorAll('[data-layout-choice]').forEach(x=>x.classList.toggle('active',x.dataset.layoutChoice===($('pageLayout')?.value||'classic')));document.querySelectorAll('[data-theme-choice]').forEach(x=>x.classList.toggle('active',x.dataset.themeChoice===$('theme').value));qrAccent=data.qr_color||'#8b7cff';if($('directWebsiteUrl'))$('directWebsiteUrl').value=data.destination_url||'';const links=data.links||[];for(const [id,type] of [['whatsapp','whatsapp'],['facebook','facebook'],['telegram','telegram'],['youtube','youtube'],['tiktok','tiktok']])$(id).value=links.find(x=>x.type===type)?.url||'';const other=links.find(x=>x.type==='website');$('otherLabel').value=other?.label||'';$('otherUrl').value=other?.url||'';$('photoGallery').innerHTML='';for(const x of savedImages){const path=typeof x==='string'?x:x?.path;if(path){const {data:signed}=await db.storage.from('qr-images').createSignedUrl(path,3600);if(signed?.signedUrl){const im=document.createElement('img');im.src=signed.signedUrl;im.alt=x?.name||'';$('photoGallery').appendChild(im)}}}$('photoCount').textContent=savedImages.length+'টি সংরক্ষিত ছবি';$('uploadTitle').textContent='নতুন ছবি যোগ করতে এখানে চাপ দাও';$('qrStatus').textContent='Editing · '+data.slug;updatePreviewSafe();showCreator();window.scrollTo({top:0,behavior:'smooth'});toast('Edit mode চালু হয়েছে। Save করলে আগের পেজ আপডেট হবে।');}
function updatePreviewSafe(){['title','body','theme','pageLayout'].forEach(id=>$(id)?.dispatchEvent(new Event('input')));['whatsapp','facebook','telegram','youtube','tiktok','otherLabel','otherUrl'].forEach(id=>$(id)?.dispatchEvent(new Event('input')));}
async function deletePage(id){if(!canUseStudio()){toast('Access শেষ।');return;}if(!confirm('এই QR পেজটি মুছে ফেলবে?'))return;try{const {data}=await db.auth.getSession();const r=await fetch('/.netlify/functions/delete-qr-page',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+data.session.access_token},body:JSON.stringify({id})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Delete failed');if(editing?.id===id){editing=null;savedImages=[];}toast('QR পেজ মুছে ফেলা হয়েছে।');await loadMyQr();}catch(e){toast(e.message)}}
async function loadModerationSetting(){
 const status=$('moderationSettingStatus'),btn=$('moderationToggleBtn');
 if(!status||!btn)return;
 btn.disabled=true;status.textContent='Moderation setting লোড হচ্ছে...';
 try{
  const {data}=await db.auth.getSession();const token=data.session?.access_token;
  const r=await fetch('/.netlify/functions/admin-moderation-setting',{headers:{'Authorization':'Bearer '+token}});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'সেটিং লোড হয়নি।');
  btn.dataset.enabled=j.enabled?'true':'false';btn.textContent=j.enabled?'Moderation: ON · বন্ধ করতে চাপ দাও':'Moderation: OFF · চালু করতে চাপ দাও';
  status.textContent=j.enabled?'চালু আছে। লেখা, লিংক ও নতুন আপলোড করা ছবি API দিয়ে যাচাই হবে।':'বন্ধ আছে। OpenAI API কল হবে না; শুধু আলাদা basic checks চলবে।';btn.disabled=false;
 }catch(e){status.textContent=e.message+' নিরাপত্তার জন্য Save বন্ধ থাকবে যতক্ষণ সেটিং ঠিক না হয়।';btn.disabled=true;}
}
async function toggleModerationSetting(){
 const btn=$('moderationToggleBtn');if(!btn||btn.disabled)return;
 const enabled=btn.dataset.enabled!=='true';
 if(!confirm(enabled?'OpenAI Moderation চালু করবে?':'OpenAI Moderation বন্ধ করবে?'))return;
 btn.disabled=true;
 try{
  const {data}=await db.auth.getSession();const token=data.session?.access_token;
  const r=await fetch('/.netlify/functions/admin-moderation-setting',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({enabled})});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'সেটিং পরিবর্তন হয়নি।');
  toast(enabled?'OpenAI Moderation চালু হয়েছে।':'OpenAI Moderation বন্ধ হয়েছে।');await loadModerationSetting();
 }catch(e){toast(e.message);btn.disabled=false;}
}
async function loadAdmin(){
 const {data:{session:s}}=await db.auth.getSession();
 const r=await fetch('/.netlify/functions/admin-list-users',{headers:{'Authorization':'Bearer '+s.access_token,'Cache-Control':'no-store'}});
 const j=await r.json().catch(()=>({}));
 if(!r.ok){$('adminUsers').textContent=j.error||'Admin list load হয়নি।';return;}
 const data=j.users||[];
 $('adminUsers').innerHTML=data.map(u=>{
  const expiry=u.access_until?new Date(u.access_until):null;
  const expired=expiry&&expiry.getTime()<=Date.now();
  const access=u.status==='suspended'?'Suspended':u.role==='admin'?'Admin':!expiry?'Unlimited':expired?'Expired':'Active until '+expiry.toLocaleString();
  return `<div class="admin-user"><div><strong>${esc(u.display_name||'Unnamed User')}</strong><small>${esc(u.email||'No email')} · ${esc(u.status)} · ${Number(u.qr_count)||0} QR page(s)</small><small>User ID: ${esc(u.id)}</small><small>Access: ${esc(access)}</small></div><div class="admin-user-actions">${u.role==='user'?`<button data-user-action="approve" data-user-id="${esc(u.id)}">7-day Trial</button><button data-user-action="grant_days" data-user-id="${esc(u.id)}">Extend Days</button><button data-user-action="unlimited" data-user-id="${esc(u.id)}">Unlimited</button><button data-user-action="reactivate" data-user-id="${esc(u.id)}">Reactivate</button>${u.status!=='suspended'?`<button data-user-action="suspend" data-user-id="${esc(u.id)}">Suspend</button>`:''}<button class="danger" data-user-action="delete" data-user-id="${esc(u.id)}">Remove</button>`:''}</div></div>`;
 }).join('')||'<p class="account-note">কোনো User নেই।</p>';
}
async function adminAction(action,id){
 let days=null;
 if(action==='grant_days'){
  const raw=prompt('কত দিনের Access বাড়াবে? (১–৩৬৫০ দিন)');
  if(raw===null)return;days=Number(raw);
  if(!Number.isInteger(days)||days<1||days>3650){toast('১ থেকে ৩৬৫০ দিনের মধ্যে সংখ্যা দাও।');return;}
 }
 const labels={approve:'User-কে নতুন ৭ দিনের Trial দেবে?',grant_days:`User-এর Access ${days} দিন বাড়াবে?`,unlimited:'User-কে Unlimited Access দেবে?',reactivate:'User-এর Access আবার চালু করবে?',suspend:'User-কে Suspend করবে?',delete:'এই User ও তার QR/ছবি স্থায়ীভাবে মুছে ফেলবে?'};
 if(!confirm(labels[action]||'এই পরিবর্তন করবে?'))return;
 const {data}=await db.auth.getSession();const token=data.session?.access_token;
 const r=await fetch('/.netlify/functions/admin-user-action',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({action,user_id:id,...(days?{days}:{})})});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Admin action failed');
 toast('Admin action সম্পন্ন হয়েছে।');await loadAdmin();
}
async function createUser(e){e.preventDefault();const btn=e.submitter;btn.disabled=true;try{const {data}=await db.auth.getSession();const r=await fetch('/.netlify/functions/admin-create-user',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+data.session.access_token},body:JSON.stringify({display_name:$('newUserName').value,email:$('newUserEmail').value,password:$('newUserPassword').value})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'User create failed');toast('Approved User account তৈরি হয়েছে।');$('createUserForm').reset();await loadAdmin();}catch(e){toast(e.message)}finally{btn.disabled=false;}}
function showExpiryNotice(message='Free Trial Expired — এই QR পেজটি বর্তমানে বন্ধ রয়েছে। পুনরায় চালু করতে Admin-এর সঙ্গে যোগাযোগ করুন।'){
 document.body.classList.add('qr-expired-view');const box=document.createElement('section');box.className='qr-expired-notice';box.innerHTML=`<h1>Free Trial Expired</h1><p>${esc(message)}</p><a href="https://wa.me/${String(cfg.ADMIN_WHATSAPP||'').replace(/\D/g,'')}" target="_blank" rel="noopener">Admin-এর সঙ্গে যোগাযোগ</a>`;document.body.appendChild(box);
}
function showImageOnly(url){document.body.classList.add('image-only-view');document.querySelector('.shell')?.classList.add('hidden');const img=document.createElement('img');img.id='imageOnlyContent';img.src=url;img.alt='';document.body.appendChild(img);}
function showPublicPage(d){document.querySelector('.hero')?.classList.add('hidden');document.querySelector('.workspace')?.classList.add('hidden');$('accountPanel')?.classList.add('hidden');$('pendingPanel')?.classList.add('hidden');$('myQrPanel')?.classList.add('hidden');$('adminPanel')?.classList.add('hidden');const shell=document.querySelector('.shell');const old=$('publicPage');if(old)old.remove();const colors=themeColors[d.theme]||themeColors.violet;const box=document.createElement('section');box.id='publicPage';box.className='public-page layout-'+(d.page_layout||'classic');const imgs=(Array.isArray(d.image_paths)?d.image_paths:[]).map(x=>typeof x==='string'?x:x?.url).filter(Boolean);const links=(Array.isArray(d.links)?d.links:[]).filter(x=>x&&/^https?:\/\//i.test(x.url||''));box.innerHTML=`<div class="page-cover" style="background:linear-gradient(115deg,${colors[0]},${colors[1]})"><div class="cover-title"><div class="page-kicker">A MESSAGE FOR YOU</div><h1>${esc(d.title||'আমার পেজ')}</h1></div></div><div class="public-content"><p>${esc(d.body||'')}</p><div class="public-images">${imgs.map(src=>`<img loading="lazy" src="${esc(src)}" alt="QR page image">`).join('')}</div><div class="public-links">${links.map(x=>`<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${typeof linkIcon==='function'?linkIcon(x.type,x.label):''}${esc(x.label||'Website')} ↗</a>`).join('')}</div></div>`;shell.insertBefore(box,document.querySelector('footer'));}
async function loadPublic(){
 const params=new URLSearchParams(location.search),slug=params.get('p')||params.get('image');if(!slug)return false;hideCreator();
 try{const r=await fetch('/.netlify/functions/public-qr?slug='+encodeURIComponent(slug));const j=await r.json().catch(()=>({}));if(!r.ok||j.expired){showExpiryNotice(j.message);return true;}if(!j.page){showExpiryNotice('এই QR পেজটি পাওয়া যায়নি অথবা প্রকাশিত নয়।');return true;}if(j.page.qr_type==='website'){location.replace('/.netlify/functions/qr-redirect?slug='+encodeURIComponent(j.page.slug));return true;}if(j.page.qr_type==='image_only'){const first=j.page.image_paths?.[0]?.url;if(!first){showExpiryNotice('ছবিটি পাওয়া যাচ্ছে না। Admin-এর সঙ্গে যোগাযোগ করো।');return true;}showImageOnly(first);return true;}showPublicPage(j.page);return true;}catch(e){showExpiryNotice('এই মুহূর্তে QR পেজটি খোলা যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করো।');return true;}
}
function showPasswordReset(message=''){
 recoveryMode=true;
 show('authSignedOut',false);show('authSignedIn',false);show('passwordResetPanel',true);
 show('pendingPanel',false);show('myQrPanel',false);show('adminPanel',false);
 document.querySelector('.hero')?.classList.add('hidden');document.querySelector('.workspace')?.classList.add('hidden');
 if($('passwordResetMessage'))$('passwordResetMessage').textContent=message;
}
function leavePasswordReset(message){
 recoveryMode=false;recoveryEmail='';show('passwordResetPanel',false);show('authSignedOut',true);show('authSignedIn',false);
 $('recoveryOtp').value='';$('newPassword').value='';$('confirmNewPassword').value='';
 const cleanUrl=location.origin+location.pathname;history.replaceState({},document.title,cleanUrl);
 setMsg(message);
}
async function sendRecoveryOtp(){
 const email=$('authEmail').value.trim();
 if(!email){setMsg('আগে ইমেইল লিখো।');return;}
 const btn=$('forgotBtn');btn.disabled=true;const old=btn.textContent;btn.textContent='পাঠানো হচ্ছে...';
 try{
  const {error}=await db.auth.resetPasswordForEmail(email);
  if(error)throw error;
  recoveryEmail=email;
  showPasswordReset(`৮ সংখ্যার OTP ${email} ঠিকানায় পাঠানো হয়েছে। ইমেইল থেকে কোডটি লিখে নতুন পাসওয়ার্ড সেট করো।`);
 }catch(e){setMsg(e.message||'OTP পাঠানো যায়নি।');}
 finally{btn.disabled=false;btn.textContent=old;}
}
async function saveNewPassword(){
 const token=$('recoveryOtp').value.trim().replace(/\s+/g,'');
 const password=$('newPassword').value,confirmPassword=$('confirmNewPassword').value;
 if(!recoveryEmail){$('passwordResetMessage').textContent='প্রথমে Forgot Password দিয়ে OTP নাও।';return;}
 if(!/^\d{8}$/.test(token)){$('passwordResetMessage').textContent='ইমেইলে পাওয়া ৮ সংখ্যার OTP লিখো।';return;}
 if(password.length<8){$('passwordResetMessage').textContent='পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।';return;}
 if(password!==confirmPassword){$('passwordResetMessage').textContent='দুটি পাসওয়ার্ড মিলছে না।';return;}
 const btn=$('saveNewPasswordBtn');btn.disabled=true;btn.textContent='যাচাই হচ্ছে...';
 try{
  const {error:verifyError}=await db.auth.verifyOtp({email:recoveryEmail,token,type:'recovery'});
  if(verifyError)throw verifyError;
  btn.textContent='পাসওয়ার্ড সেভ হচ্ছে...';
  const {error:updateError}=await db.auth.updateUser({password});if(updateError)throw updateError;
  await db.auth.signOut();
  leavePasswordReset('পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে Login করো।');
 }catch(e){$('passwordResetMessage').textContent=e.message||'OTP যাচাই বা পাসওয়ার্ড পরিবর্তন করা যায়নি।';}
 finally{btn.disabled=false;btn.textContent='Verify OTP & Update Password';}
}
async function refresh(){
 if(recoveryMode)return;
 const {data:{session:s}}=await db.auth.getSession();session=s;
 if(!session){profile=null;show('authSignedOut',true);show('authSignedIn',false);hideCreator();show('accountPanel',true);show('expiredPanel',false);return;}
 const {data:p,error}=await db.from('profiles').select('*').eq('id',session.user.id).maybeSingle();
 if(error||!p){setMsg('Profile load হয়নি। Supabase migration চালানো আছে কি না দেখো।');return;}
 profile=p;show('authSignedOut',false);show('authSignedIn',true);
 $('accountName').textContent=p.display_name||session.user.email;$('accountEmail').textContent=session.user.email;
 $('accountStatus').textContent=p.role==='admin'?'MASTER ADMIN':p.status.toUpperCase();
 show('accountPanel',true);renderAdminContact();show('adminContactCard',p.role==='user');
 if(p.status==='suspended'){hideCreator();show('pendingPanel',true);$('pendingPanel').querySelector('h2').textContent='অ্যাকাউন্ট Suspend করা হয়েছে';$('pendingPanel').querySelector('p').textContent='এই অ্যাকাউন্ট ব্যবহার করতে Admin-এর সঙ্গে যোগাযোগ করো।';return;}
 if(p.role==='user'&&p.status==='approved'&&trialExpired()){
  hideCreator();show('pendingPanel',false);show('myQrPanel',true);show('expiredPanel',true);
  $('accessExpiryText').textContent='তোমার Free Trial / Access-এর মেয়াদ শেষ হয়েছে। আগের QR পেজ ও ছবি সংরক্ষিত আছে, তবে নতুন QR তৈরি, Edit বা Delete করা যাবে না। পুনরায় চালু করতে Admin-এর অনুমতি প্রয়োজন।';
  await loadMyQr();return;
 }
 show('expiredPanel',false);
 if(p.status!=='approved'){hideCreator();show('pendingPanel',true);$('pendingPanel').querySelector('h2').textContent='অ্যাকাউন্ট সক্রিয় হয়নি';$('pendingPanel').querySelector('p').textContent='নতুন Registration-এ Admin Approval লাগে না। Trial চালু না হলে Supabase-এর AUTO-TRIAL-REGISTRATION-MIGRATION.sql migration সম্পন্ন হয়েছে কি না Admin-কে জানাও।';return;}
 showCreator();show('pendingPanel',false);show('myQrPanel',true);await loadMyQr();
 if(p.role==='admin'){show('adminPanel',true);await loadAdmin();await loadModerationSetting();}else show('adminPanel',false);
}
function applyQrType(){const t=$('qrType')?.value||'page';document.body.classList.toggle('image-only-builder',t==='image_only');['pageFields','imageOnlyHelp','websiteFields'].forEach(id=>show(id,false));show('imageUploadField',t!=='website');show('pageDesignFields',t==='page');if(t==='page')show('pageFields',true);else if(t==='image_only')show('imageOnlyHelp',true);else show('websiteFields',true);}
function setup(){
 $('moderationToggleBtn')?.addEventListener('click',toggleModerationSetting);
 document.querySelectorAll('.swatch').forEach(b=>b.addEventListener('click',()=>{const palette={violet:'#8b7cff',ocean:'#35c8e6',rose:'#f078b5',amber:'#f0b34f'};qrAccent=palette[b.dataset.color]||'#8b7cff';}));
 $('qrType')?.addEventListener('change',applyQrType);applyQrType();
 document.querySelectorAll('[data-layout-choice]').forEach(b=>b.addEventListener('click',()=>{if(!canUseStudio())return;$('pageLayout').value=b.dataset.layoutChoice;document.querySelectorAll('[data-layout-choice]').forEach(x=>x.classList.toggle('active',x===b));$('pageLayout').dispatchEvent(new Event('input'));}));
 document.querySelectorAll('[data-theme-choice]').forEach(b=>b.addEventListener('click',()=>{if(!canUseStudio())return;$('theme').value=b.dataset.themeChoice;document.querySelectorAll('[data-theme-choice]').forEach(x=>x.classList.toggle('active',x===b));$('theme').dispatchEvent(new Event('input'));}));
 $('showRegisterBtn').addEventListener('click',()=>{const is=$('registerNameWrap').classList.contains('hidden');show('registerNameWrap',is);$('signInBtn').textContent=is?'Create account':'Login';$('showRegisterBtn').textContent=is?'Back to Login':'নতুন অ্যাকাউন্ট খুলুন';$('authPassword').autocomplete=is?'new-password':'current-password';setMsg(is?'নতুন অ্যাকাউন্ট খুললেই ৭ দিনের Free Trial শুরু হবে। Admin Approval লাগবে না।':'তোমার Gmail ও Password দিয়ে Login করো।');});
 $('signInBtn').addEventListener('click',async()=>{const email=$('authEmail').value.trim(),password=$('authPassword').value;try{if(!$('registerNameWrap').classList.contains('hidden')){const name=$('registerName').value.trim();if(!name)throw new Error('নাম লিখো।');const {data:signupData,error}=await db.auth.signUp({email,password,options:{data:{display_name:name}}});if(error)throw error;if(signupData?.session){setMsg('অ্যাকাউন্ট তৈরি হয়েছে। তোমার ৭ দিনের Free Trial শুরু হয়েছে।');await refresh();}else{setMsg('অ্যাকাউন্ট তৈরি হয়েছে। ইমেইল Confirm করতে হলে Gmail-এর লিংকে চাপ দিয়ে তারপর Login করো। ৭ দিনের Free Trial Registration-এর সময় থেকেই শুরু হয়েছে; Admin Approval লাগবে না।');}}else{const {error}=await db.auth.signInWithPassword({email,password});if(error)throw error;await refresh();}}catch(e){setMsg(e.message||'Authentication failed');}});
 $('forgotBtn').addEventListener('click',sendRecoveryOtp);
 $('saveNewPasswordBtn').addEventListener('click',saveNewPassword);
 $('signOutBtn').addEventListener('click',async()=>{await db.auth.signOut();session=null;profile=null;hideCreator();show('pendingPanel',false);setMsg('Logout হয়েছে।');});
 $('createUserForm').addEventListener('submit',createUser);
 $('userManagementToggle').addEventListener('click',()=>{const box=$('userManagementContent');const opened=!box.classList.contains('hidden');show('userManagementContent',!opened);$('userManagementToggle').textContent=opened?'👥 User Management দেখুন':'👥 User Management বন্ধ করুন';});
 renderAdminContact();
 $('adminUsers').addEventListener('click',async e=>{const b=e.target.closest('[data-user-action]');if(!b)return;try{await adminAction(b.dataset.userAction,b.dataset.userId)}catch(err){toast(err.message)}});
 $('myQrList').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.openUrl){window.open(b.dataset.openUrl,'_blank','noopener');}if(b.dataset.edit)editPage(b.dataset.edit);if(b.dataset.delete)deletePage(b.dataset.delete);});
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
  if(['SIGNED_IN','SIGNED_OUT','INITIAL_SESSION','USER_UPDATED'].includes(event))setTimeout(()=>{if(!recoveryMode)refresh();},0);
 });
 await refresh();
})();
})();

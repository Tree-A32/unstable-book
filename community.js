const Comm=(()=>{
const C=window.CFG||{},on=!!(C.SUPABASE_URL&&C.SUPABASE_KEY&&window.supabase),g=id=>document.getElementById(id);
const SKEY=(()=>{try{return 'sb-'+new URL(C.SUPABASE_URL).hostname.split('.')[0]+'-auth-token'}catch(e){return ''}})();
// auth-js deletes the stored session when a token refresh is rate-limited
// (429/408/409), even though those statuses say "try again later" and never
// evaluated the refresh token. Phones and desktops sharing an IP can empty
// that bucket, which makes the whole login vanish. Give the PKCE exchange a
// few retries, and turn a rate-limited refresh into a transient network error
// so auth-js keeps the session instead of signing the user out.
let refreshBlockedUntil=0;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const sbFetch=on?async(input,init)=>{const url=typeof input==='string'?input:(input&&input.url)||''
 ,token=/\/auth\/v1\/token\b/.test(url),refresh=token&&/[?&]grant_type=refresh_token\b/.test(url),pkce=token&&/[?&]grant_type=pkce\b/.test(url);
 if(refresh&&Date.now()<refreshBlockedUntil)throw new TypeError('Auth refresh is cooling down after a rate limit');
 for(let attempt=0;;attempt++){const res=await fetch(input,init);
  if(!token||(res.status!==408&&res.status!==409&&res.status!==429))return res;
  if(pkce&&attempt<2){await sleep(2000*(attempt+1));continue}
  if(refresh)refreshBlockedUntil=Date.now()+30000;
  throw new TypeError('Auth token request temporarily rate limited ('+res.status+')')}
}:null;
// auth-js trusts expires_at, but the signed JWT's exp is authoritative. If the
// stored expiry drifted (clock skew or a partial session write), align it with
// the JWT so a still-valid token is used instead of triggering a refresh loop.
function syncExpiry(){try{const raw=localStorage.getItem(SKEY);if(!raw)return;
 const v=JSON.parse(raw),s=v&&(v.currentSession||v);if(!s||!s.access_token)return;
 const b=s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
 const p=JSON.parse(atob(b+'='.repeat((4-b.length%4)%4)));
 const now=Math.floor(Date.now()/1000);
 if(p&&p.exp&&p.exp>now+60&&(!s.expires_at||s.expires_at<p.exp-60)){s.expires_at=p.exp;localStorage.setItem(SKEY,JSON.stringify(v))}
}catch(e){}}
syncExpiry();
const sb=on?supabase.createClient(C.SUPABASE_URL,C.SUPABASE_KEY,{auth:{flowType:'pkce'},global:sbFetch?{fetch:sbFetch}:undefined}):null;
let me=null,admin=false,authTick=0,adminFor=null,adminToken=null,lastAuthError=null;
// A rate-limited refresh keeps the session in localStorage. Use it to keep the
// user visibly logged in until the background refresh succeeds again.
function storedUser(){if(!SKEY)return null;try{const v=JSON.parse(localStorage.getItem(SKEY)||'null');return (v&&(v.user||(v.currentSession||{}).user))||null}catch(e){return null}}
let prof=null,profFor=null,banned=null,decisions=0,profReady=false;
const isDiscord=u=>((u.app_metadata||{}).providers||[]).includes('discord');
const nm=u=>((prof&&me&&u&&u.id===me.id&&prof.username)||(isDiscord(u)&&((u.user_metadata||{}).full_name||(u.user_metadata||{}).name))||'Player').slice(0,60);
const unnamed=()=>me&&profReady&&!prof&&!isDiscord(me)?(askName(nameOf(me)),true):false;
async function loadProf(id){if(profFor===id)return;profFor=id;try{const r=await sb.from('profiles').select('*').eq('user_id',id).maybeSingle();const bb=await sb.from('bans').select('reason').eq('user_id',id).maybeSingle();if(me&&me.id===id){prof=r.data||null;banned=bb.data||null;profReady=true;paintAuth();loadUnread()}}catch(e){profFor=null}}
async function names(rows){const ids=[...new Set(rows.map(r=>r.user_id).filter(Boolean))];if(!ids.length)return{};const d=E(await sb.from('profiles').select('user_id,username').in('user_id',ids));return Object.fromEntries(d.map(x=>[x.user_id,x.username]))}
const showProfile=u0=>safe(async uid=>{const r=await sb.from('profiles').select('*').eq('user_id',uid).maybeSingle();E(r);const x=r.data,other=me&&uid!==me.id;
 let bn=null,bk=null;if(admin){bn=(await sb.from('bans').select('reason').eq('user_id',uid).maybeSingle()).data}
 if(other){bk=(await sb.from('blocks').select('blocked_id').eq('blocker_id',me.id).eq('blocked_id',uid).maybeSingle()).data}
 const foot=(other?`<button class="sm" id="pm">Message</button><button class="sm" id="pr">Report</button><button class="sm" id="pk2">${bk?'Unblock':'Block'}</button>`:'')+(admin&&other?`<button class="sm" id="bn">${bn?'Unban':'Ban'}</button>`:'');
 P((x?`<b>${esc(x.username)}</b>${x.bio?`<div class="po">${fmt(x.bio)}</div>`:''}`+((x.links||[]).map(l=>/^https:\/\//i.test(l.url)?`<div class="po"><a class="lk" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(l.label)}</a><br><small>${esc(l.url.replace(/^https:\/\//i,'').slice(0,40))}</small></div>`:'').join('')||'<small>No links yet.</small>'):'<b>Player</b><small>This player has not made a profile yet.</small>')+(bn?`<div class="po"><b>BANNED</b><br><small>${esc(bn.reason||'')}</small></div>`:''),foot);
 if(other){g('pm').onclick=()=>convo(uid);g('pr').onclick=()=>reportUser(uid,'profile',null);
  g('pk2').onclick=safe(async()=>{if(bk)E(await sb.from('blocks').delete().eq('blocker_id',me.id).eq('blocked_id',uid));else E(await sb.from('blocks').insert({blocked_id:uid}));showProfile(uid)})}
 if(admin&&other)g('bn').onclick=safe(async()=>{if(bn){E(await sb.from('bans').delete().eq('user_id',uid))}
  else{const why=prompt('Ban reason (the user will see it):');if(why===null)return;E(await sb.from('bans').insert({user_id:uid,reason:why.slice(0,200),banned_by:me.id}))}showProfile(uid)})})(u0);
const E=r=>{if(r.error)throw r.error;return r.data},tp=n=>pathOf(n).slice(1);
const fmt=t=>toks(t||'',1).map(x=>x.h).join('');
const when=t=>{try{return new Date(t).toLocaleString([],{dateStyle:'medium',timeStyle:'short'})}catch(e){return ''}};
const TIPS='<small>Tips: select text, then click a color or B / I / U / S (bold, italic, underline, strike) to wrap it. ? scrambles, R resets. The grey &amp; codes are only markers: delete one to remove its effect. [[Topic]] or [[Topic|shown text]] links to a topic or alias.</small>';
// ---- rich editor: transparent textarea over a styled mirror, so & codes show their effect ----
function hl(t){let c='0',f=[],o='';
 for(const m of t.matchAll(/&([0-9a-fk-or])|§([0-9a-fk-or])|\[\[[^\]\n]*\]\]|\[img:[^\]\n]*\]|\[page\]|[^&§\[]+|[\s\S]/gi)){const s=m[0],k=(m[1]||m[2]||'').toLowerCase();
  if(k){o+=`<span class="cd">${esc(s)}</span>`;if(k==='r'){c='0';f=[]}else if(/[0-9a-f]/.test(k)){c=k;f=[]}else f.push({l:'b',o:'i',n:'u',m:'s',k:'k'}[k])}
  else if(s.startsWith('[['))o+=`<span class="lk2">${esc(s)}</span>`;
  else if(s==='[page]'||s.startsWith('[img:'))o+=`<span class="cd">${esc(s)}</span>`;
  else o+=`<span class="c${c} ${f.join(' ')}">${esc(s)}</span>`}
 return o+'\u200b'}
const rich=(id,ph,h,noPg,max)=>`<div class="tb">${noPg?TB.replace(/<button data-i="\[page\]".*?<\/button>/,''):TB}<button data-i="img" title="Attach an image or GIF (max 2 MB)" style="padding:0 4px">Img</button></div><div class="ed" style="height:${h}px"><div class="edin"><div class="mir"></div><textarea id="${id}" placeholder="${ph}" spellcheck="false"${max?` maxlength="${max}"`:''}></textarea></div></div>${max?`<small id="${id}c" style="text-align:right"></small>`:''}`;
function ins(ta,c){const a=ta.selectionStart,b=ta.selectionEnd,s=ta.value.slice(a,b);
 ta.setRangeText(c[0]==='&'&&s?c+s+'&r':c==='[page]'?'\n[page]\n':c,a,b,'end');ta.focus();ta._up()}
function upload(ta,btn){if(!me)return need();if(blocked())return;
 const f=document.createElement('input');f.type='file';f.accept='image/png,image/jpeg,image/gif,image/webp';
 f.onchange=async()=>{const file=f.files[0];if(!file)return;
  const ext={'image/png':'png','image/jpeg':'jpg','image/gif':'gif','image/webp':'webp'}[file.type];
  if(!ext)return alert('Please use a PNG, JPG, GIF or WebP image.');if(file.size>2097152)return alert('Images can be 2 MB at most.');
  const old=btn.textContent;btn.textContent='...';
  try{const path=`${me.id}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${ext}`;
   E(await sb.storage.from('images').upload(path,file,{contentType:file.type,cacheControl:'31536000'}));
   ta.setSelectionRange(ta.selectionEnd,ta.selectionEnd);ins(ta,`\n[img:${sb.storage.from('images').getPublicUrl(path).data.publicUrl}]\n`)}
  catch(e){alert('Upload failed: '+(e.message||e))}btn.textContent=old};
 f.click()}
function bindRich(id){const ta=g(id),ed=ta.closest('.ed'),mir=ed.querySelector('.mir');
 ta._up=()=>{mir.innerHTML=hl(ta.value);const cn=g(id+'c');if(cn)cn.textContent=ta.value.length+' / '+ta.maxLength;ta.style.height='0';ta.style.height=Math.max(ta.scrollHeight,ed.clientHeight)+'px'};
 ta.addEventListener('input',ta._up);
 ed.previousElementSibling.querySelectorAll('button').forEach(b=>b.onclick=()=>{const c=b.dataset.i;if(c==='img')return upload(ta,b);if(c!=='[[')return ins(ta,c);
  const s=ta.value.slice(ta.selectionStart,ta.selectionEnd);openTree(n=>ins(ta,`[[${n.title}${s&&s!==n.title?'|'+s:''}]]`),'Link to which topic?')});
 ta._up()}
function P(h,ft=''){edit=false;g('text').hidden=true;g('editor').hidden=true;document.querySelectorAll('.turn').forEach(b=>b.hidden=true);g('count').textContent='Community';
 const p=g('panel');p.hidden=false;p.innerHTML=h+'<div class="row foot">'+ft+'<button class="sm" id="bk">Back to book</button></div>';g('bk').onclick=()=>render();return p}
const safe=f=>async(...a)=>{try{await f(...a)}catch(e){const m=String(e.message||e);P('<b>Something went wrong</b><small>'+esc(/row-level/.test(m)?'Too many posts in the last hour, or you are not allowed to do that (a ban also causes this).':m)+'</small>')}};
const login=()=>sb.auth.signInWithOAuth({provider:'discord',options:{redirectTo:location.origin+location.pathname}});
const need=()=>loginPanel();
function paintAuth(){g('bUser').title=me?nm(me)+' (account)':'Log in with Discord';g('bRev').hidden=!admin;g('bSave').hidden=!admin}
async function refresh(session){const tick=++authTick;
 if(session===undefined){try{const r=await sb.auth.getSession();session=r.data.session;
   if(!session&&r.error){const u=storedUser();session=u?{user:u}:null}
  }catch(e){const u=storedUser();session=u?{user:u}:null}}
 if(tick!==authTick)return;
 const id=session&&session.user?session.user.id:null;
 me=session?session.user:null;
 if(!id){admin=false;adminFor=null;adminToken=null}else if(id!==adminFor){admin=false;adminToken=null}
 paintAuth();
 if(me)loadProf(me.id);else{prof=null;profFor=null;banned=null;profReady=false}
 // Re-check whenever the access token changes, so a check that ran while the
 // token was expired/rate-limited is not cached for the rest of the page.
 if(!me||(adminFor===me.id&&adminToken===session.access_token))return;
 if(!session.access_token){console.warn('[auth] admin check skipped: session has no access token (expired or rate-limited); log in again');return}
 try{// The security-definer RPC bypasses admins RLS; keep the direct query as a
  // fallback for projects where is_admin() has not been installed yet.
  const r=await sb.rpc('is_admin');
  if(tick!==authTick)return;
  if(r.error){console.warn('[auth] is_admin() RPC failed, falling back to admins table',r.error);
   const q=await sb.from('admins').select('user_id').eq('user_id',me.id);if(tick!==authTick)return;
   admin=!!(q.data&&q.data.length)}
  else admin=r.data===true;
  adminFor=me.id;adminToken=session.access_token;paintAuth();
  if(admin){const c=await sb.from('suggestions').select('id',{count:'exact',head:true}).eq('status','pending');if(tick===authTick)g('bRev').textContent='\u{1F6E1}'+(c.count||'')}
 }catch(e){/* an admin lookup failure must never log the user out */}}
const okName=v=>/^[\p{L}\p{N} _.\-]{3,24}$/u.test(v),nameOf=u=>(u.user_metadata||{}).full_name||(u.user_metadata||{}).name||'';
function askName(pre){P(`<b>Pick a username</b><small>It is shown next to your posts and edits (3-24 letters, numbers, spaces, _ - .). Names are unique.</small><input id="an2" maxlength="24" placeholder="Username" value="${esc(pre||'')}">`,`<button class="sm" id="as2">Save</button>`);
 g('as2').onclick=()=>saveProfile(g('an2').value,'','',()=>render())}
async function saveProfile(name,bio,links,after){name=name.trim();if(!okName(name))return alert('Username: 3-24 letters, numbers, spaces, _ - or .');
 const L=[];for(const ln of links.split('\n')){const t=ln.trim();if(!t)continue;const i=t.indexOf('|'),label=(i<0?'':t.slice(0,i)).trim().slice(0,30),url=(i<0?t:t.slice(i+1)).trim();
  if(!/^https:\/\/\S+$/i.test(url))return alert('Links must look like: Label | https://...  (one per line, https only).');
  L.push({label:label||(()=>{try{return new URL(url).hostname}catch(e){return 'link'}})(),url:url.slice(0,300)})}
 if(L.length>6)return alert('At most 6 links.');
 const b=bio.trim().slice(0,300)||null,r=await sb.from('profiles').upsert({user_id:me.id,username:name,bio:b,links:L,updated_at:new Date().toISOString(),...(g('nt')?{notify_discord:g('nt').checked}:{})});
 if(r.error)return alert(r.error.code==='23505'?'That username is already taken by another account (maybe your other login, for example Discord vs. email). Please pick a different name.':r.error.message);
 prof={...(prof||{}),user_id:me.id,username:name,bio:b,links:L,...(g('nt')?{notify_discord:g('nt').checked}:{})};profFor=me.id;paintAuth();(after||account)()}
function loginPanel(){P(`<b>Log in</b><small>Use Discord, or get a one-time code by email.</small><div class="row"><button class="sm" id="li">Log in with Discord</button></div><input id="le" type="email" autocomplete="email" placeholder="Email address"><input id="lu" maxlength="24" placeholder="Username (only for new accounts)"><div class="row"><button class="sm" id="lc">Email me a code</button></div><div id="lcode" hidden><small>Check your inbox (and spam) and type the code here.</small><input id="lk" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="Code"><div class="row"><button class="sm" id="lv">Log in</button></div></div>`);
 g('li').onclick=login;
 g('lc').onclick=async()=>{const email=g('le').value.trim().toLowerCase(),name=g('lu').value.trim();
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return alert('Please enter a valid email address.');
  if(name&&!okName(name))return alert('Usernames: 3-24 letters, numbers, spaces, _ - or .');
  g('lc').disabled=true;const r=await sb.auth.signInWithOtp({email,options:{data:name?{full_name:name}:{}}});g('lc').disabled=false;
  if(r.error)return alert(r.error.message);g('lcode').hidden=false;g('lk').focus()};
 g('lv').onclick=async()=>{const email=g('le').value.trim().toLowerCase(),token=g('lk').value.replace(/\s/g,'');if(!token)return;
  const r=await sb.auth.verifyOtp({email,token,type:'email'});if(r.error)return alert(r.error.message);
  const u=r.data.user;if(u){me=u;const look=()=>sb.from('profiles').select('user_id').eq('user_id',u.id).maybeSingle();let pr=await look();if(pr.error){await new Promise(z=>setTimeout(z,800));pr=await look()}if(!pr.error&&!pr.data)return askName(nameOf(u))}render()}}
function tokenInfo(){try{const v=JSON.parse(localStorage.getItem(SKEY)||'null'),s=v&&(v.currentSession||v);
 if(!s||!s.access_token)return{has:false};
 const b=s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
 const p=JSON.parse(atob(b+'='.repeat((4-b.length%4)%4)));
 return{has:true,exp:p.exp||0,now:Math.floor(Date.now()/1000)}}catch(e){return{has:false}}}
function account(){if(!me)return need();const t=tokenInfo(),bad=!t.has||t.exp<=t.now,
 st=!t.has?'<b>no session token</b>':t.exp>t.now?'valid for '+Math.max(1,Math.round((t.exp-t.now)/60))+' min':'<b>expired '+Math.max(1,Math.round((t.now-t.exp)/60))+' min ago</b>';
 P(`<b>${esc(nm(me))}</b><small>Logged in${me.app_metadata&&me.app_metadata.provider==='email'?' by email':' with Discord'}.<br>Your user id:<br>${esc(me.id)}</small><small>Session token: ${st}${lastAuthError?'<br>Last login error: '+esc(lastAuthError):''}</small><input id="an" maxlength="24" placeholder="Username" value="${esc(nm(me))}"><textarea id="ab" style="height:56px" maxlength="300" placeholder="About you (optional)">${esc((prof&&prof.bio)||'')}</textarea><textarea id="al" style="height:56px" placeholder="Links, one per line: Label | https://...">${esc(((prof&&prof.links)||[]).map(l=>l.label+' | '+l.url).join('\n'))}</textarea>${(me.app_metadata&&(me.app_metadata.providers||[]).includes('discord'))?`<label><input type="checkbox" id="nt" ${!prof||prof.notify_discord!==false?'checked':''}> Discord DM when my suggestions are decided</label>`:''}<div class="row"><button class="sm" id="ans">Save profile</button></div><div class="row"><button class="sm" id="mys">My suggestions</button></div><div class="row"><button class="sm" id="ex">Download my data</button><button class="sm" id="dl">Delete account</button></div><div class="row"><button class="sm" id="lo">Log out</button></div>${bad?'<div class="row"><button class="sm" id="li2">Log in again</button></div>':''}`);
 g('ans').onclick=()=>saveProfile(g('an').value,g('ab').value,g('al').value);g('mys').onclick=mine;g('ex').onclick=exportData;g('dl').onclick=deleteAccount;
 g('lo').onclick=async()=>{await sb.auth.signOut();await refresh();render()};
 const li=bad&&g('li2');if(li)li.onclick=()=>{lastAuthError=null;sb.auth.signOut().finally(login)}}
function suggest(){if(!me)return need();if(blocked())return;const n=cur,top=!parent.get(n);let dest=null;const cnt=x=>x.children.reduce((a,k)=>a+1+cnt(k),0);
 const p=P(`<b>Suggest a change</b><div class="row"><label><input type="radio" name="k" value="edit" checked> Edit</label><label><input type="radio" name="k" value="new"> New subtopic</label>${top?'':'<label><input type="radio" name="k" value="move"> Move</label><label><input type="radio" name="k" value="delete"> Delete</label>'}</div><div id="ef"><input id="st" placeholder="Title"><input id="sa" placeholder="Aliases (comma separated)">${rich('sx','Text...',130,0,32000)}${TIPS}<small>Pg starts a new page. Img attaches a picture or GIF (own line: [img:link|caption]).</small></div><div id="df" hidden><small>Remove "${esc(n.title)}" and everything inside it (${cnt(n)} subtopic${cnt(n)===1?'':'s'}). A reviewer has to approve this.</small></div><div id="mf" hidden><small>Move "${esc(n.title)}" with everything inside it into another topic.</small><div class="row"><button class="sm" id="pk">Choose new parent...</button></div><small id="dst">Nothing chosen yet.</small></div><input id="sn" placeholder="Source / why? (optional)"><details><summary>Read the rules</summary>${rulesHtml()}</details><label><input type="checkbox" id="rk"> I read the rules and follow them</label>`,`<button class="sm" id="ss">${admin?'Publish':'Send for review'}</button>`);
 bindRich('sx');
 const kind=()=>p.querySelector('[name=k]:checked').value;
 const fill=()=>{const k=kind(),e=k==='edit';g('ef').hidden=k==='move'||k==='delete';g('mf').hidden=k!=='move';g('df').hidden=k!=='delete';g('st').value=e?n.title:'';g('sa').value=e?n.aliases.join(', '):'';g('sx').value=e?n.text||'':'';g('sx')._up()};
 p.querySelectorAll('[name=k]').forEach(r=>r.onchange=fill);fill();
 g('pk').onclick=()=>openTree(t=>{if(inside(t,n))return alert('A topic cannot go inside itself.');dest=t;g('dst').textContent='New place: '+tp(t)+' ('+t.title+')'},'Move "'+n.title+'" into which topic?');
 g('ss').onclick=safe(async()=>{const k=kind(),t=g('st').value.trim(),x=g('sx').value,a=g('sa').value;
  if(!admin&&!g('rk').checked)return alert('Please confirm that you read the rules and follow them.');
  if(k==='delete'){if(!confirm('Really delete "'+n.title+'" and everything inside it?'))return}
  else if(k==='move'){if(!dest)return alert('Choose the new parent first.');if(parent.get(n)===dest)return alert('It is already in that topic.');
   if(dest.children.some(c=>c!==n&&slug(c.title)===slug(n.title)))return alert('That topic already has a subtopic with this name.')}
  else{if(!t)return alert('Please give a title.');if(k==='edit'&&t===n.title&&x===(n.text||'')&&a===n.aliases.join(', '))return alert('Nothing changed yet.')}
  const row=k==='delete'?{kind:'delete',title:n.title,text:null,aliases:null}:k==='move'?{kind:'move',dest_path:tp(dest),title:n.title,text:null,aliases:null}:{kind:k,title:t,text:x,aliases:a.split(',').map(s=>s.trim()).filter(Boolean)};
  const r=E(await sb.from('suggestions').insert({author:nm(me),topic_path:tp(n),note:g('sn').value.trim()||null,...row}).select().single());
  if(admin){E(await sb.from('suggestions').update({status:'accepted',reviewed_at:new Date().toISOString()}).eq('id',r.id));try{localStorage.setItem(seenKey(),new Date().toISOString())}catch(e){}if(!applySug(r))alert('Saved, but it could not be applied (missing topic or name clash).');const par=parent.get(n);walk(ROOT);save();go(k==='delete'?(par||ROOT):cur)}
  else P('<b>Thank you!</b><small>Your suggestion was sent. The owner will review it.</small>')})}
const forum=safe(async all=>{let q=sb.from('threads').select('id,title,author,user_id,created_at').order('created_at',{ascending:false}).limit(40);if(!all)q=q.eq('topic_path',tp(cur));const d=E(await q),nmap=await names(d);
 const el=P(`<b>Theories${all?'':' - '+esc(cur.title)}</b><div class="row"><button class="sm" id="fn">+ New thread</button><button class="sm" id="fa">${all?'This topic':'All topics'}</button></div>`+(d.length?d.map(t=>`<div class="th" data-id="${t.id}">${fmt(t.title)}<br><small>by ${esc(nmap[t.user_id]||t.author)} &middot; ${when(t.created_at)}</small></div>`).join(''):'<small>No threads yet.</small>'));
 el.querySelectorAll('.th').forEach(x=>x.onclick=()=>thread(+x.dataset.id));g('fa').onclick=()=>forum(!all);g('fn').onclick=()=>newThread(all)});
function newThread(all){if(!me)return need();if(blocked())return;P(`<b>New thread</b><input id="tt" maxlength="120" placeholder="Title (&amp; codes work)">${rich('tb','Your theory or question',130,1,1500)}${TIPS}`,'<button class="sm" id="ts">Post</button>');bindRich('tb');
 g('ts').onclick=safe(async()=>{const t=g('tt').value.trim(),b=g('tb').value.trim();if(!t||!b)return alert('Title and text needed.');
  thread(E(await sb.from('threads').insert({author:nm(me),title:t,body:b,topic_path:all?'':tp(cur)}).select().single()).id)})}
const thread=safe(async id=>{const t=E(await sb.from('threads').select('*').eq('id',id).single()),ps=E(await sb.from('posts').select('*').eq('thread_id',id).order('created_at'));
 const nmap=await names([t,...ps]);const can=x=>me&&(admin||x.user_id===me.id),po=(x,d)=>`<div class="po"><small>${x.user_id?`<a class="lk au" data-u="${x.user_id}">${esc(nmap[x.user_id]||x.author)}</a>`:esc(x.author)} &middot; ${when(x.created_at)}</small><br>${fmt(x.body)}${can(x)?` <button class="sm" data-d="${d}">Del</button>`:''}${me&&x.user_id&&x.user_id!==me.id?` <button class="sm" data-r="${d}" data-u="${x.user_id}">Report</button>`:''}</div>`;
 const el=P(`<b>${fmt(t.title)}</b>`+po(t,'t')+ps.map(x=>po(x,x.id)).join('')+`${rich('rb','Reply... (&amp; codes work)',80,1,1500)}`,'<button class="sm" id="rs">Reply</button><button class="sm" id="rf">Forum</button>');
 bindRich('rb');g('rf').onclick=()=>forum();
 g('rs').onclick=safe(async()=>{if(!me)return need();if(blocked())return;const b=g('rb').value.trim();if(!b)return;E(await sb.from('posts').insert({thread_id:id,author:nm(me),body:b}));thread(id)});
 el.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>reportUser(b.dataset.u,b.dataset.r==='t'?'thread':'post',b.dataset.r==='t'?id:+b.dataset.r));
 el.querySelectorAll('[data-d]').forEach(b=>b.onclick=safe(async()=>{if(!confirm('Delete this?'))return;const th=b.dataset.d==='t';
  E(await sb.from(th?'threads':'posts').delete().eq('id',th?id:+b.dataset.d));th?forum():thread(id)}))});
const review=safe(async()=>{if(!admin)return;const d=E(await sb.from('suggestions').select('*').eq('status','pending').order('created_at'));
 const el=P(`<b>Pending: ${d.length}</b>`+d.map(s=>{const o=(s.kind==='edit'||s.kind==='delete')&&nodeAt(s.topic_path);
  return `<div class="sg"><b>${esc(s.author)}</b> <small>${s.kind} ${esc(s.topic_path)}${s.kind==='move'?' &rarr; '+esc(s.dest_path||''):''}</small><br>${esc(s.title||'')}${s.note?`<br><small>${esc(s.note)}</small>`:''}${o?`<br><small>current:</small><div class="pv">${fmt(o.text)}</div>`:''}${s.kind==='move'||s.kind==='delete'?'':`<small>proposed:</small><div class="pv">${fmt(s.text)}</div>`}<div class="row"><button class="sm" data-a="accepted" data-i="${s.id}">Accept</button><button class="sm" data-a="rejected" data-i="${s.id}">Reject</button></div></div>`}).join('')
  +`<div class="row"><button class="sm" id="ar">Archive accepted</button><button class="sm" id="bl">Banned users</button><button class="sm" id="rp">Reports</button></div><small>Archive only after saving content.js with the disk button.</small>`);
 el.querySelectorAll('[data-a]').forEach(b=>b.onclick=safe(async()=>{const s=d.find(x=>x.id==b.dataset.i);
  let rr=null;if(b.dataset.a==='rejected'){rr=prompt('Why is it rejected? Short reason, shown to the author (optional):');if(rr===null)return}
  E(await sb.from('suggestions').update({status:b.dataset.a,reviewed_at:new Date().toISOString(),reject_reason:rr?rr.trim().slice(0,300):null}).eq('id',s.id));
  if(b.dataset.a==='rejected'||b.dataset.a==='accepted')sb.functions.invoke('notify-discord',{body:{id:s.id}});
  if(b.dataset.a==='accepted'){if(!applySug(s))alert('Accepted, but the topic path no longer exists.');walk(ROOT);save()}await refresh();review()}));
 g('bl').onclick=bansPanel;g('rp').onclick=reportsPanel;g('ar').onclick=safe(async()=>{E(await sb.from('suggestions').update({status:'merged'}).eq('status','accepted'));review()})});
const contributors=safe(async()=>{const d=E(await sb.rpc('contributors'));
 const ttl=n=>n>=50?'Eggchan-approved':n>=25?'Lorekeeper':n>=10?'Archivist':n>=5?'Scholar':n>=2?'Apprentice scribe':'Fresh ink';
 P('<b>Contributors</b><small>Accepted edits to the book.</small>'+(d.length?d.map((x,i)=>`<div class="po">${['\u{1F947}','\u{1F948}','\u{1F949}'][i]||(i+1)+'.'} ${x.user_id?`<a class="lk au" data-u="${x.user_id}"><b>${esc(x.author)}</b></a>`:`<b>${esc(x.author)}</b>`} &middot; ${x.edits} edit${+x.edits===1?'':'s'}<br><small>${ttl(+x.edits)}</small></div>`).join(''):'<small>Nobody yet. Be the first to get an edit accepted!</small>'))});
const RULES=[
 ['Stay neutral.','Write facts, not personal opinions. If an opinion is needed to explain something, say beforehand that it is not a fact (for example: "Opinion, not a fact: ...").'],
 ['Only true and existing facts.','If it is not clear whether something is true, say so beforehand (for example: "Unconfirmed: ..."). Theories belong in the forum or must be clearly marked as theories.'],
 ['Prove it.','Back facts up with the exact place they appear, in this format: (Linked video - Linked video author - hh:mm:ss:ms). Link the video with [[https://...|Video title]].'],
 ['Respect people.','No harassment, hate, spam, advertising or private information about real people. Keep everything safe for all ages.'],
 ['Only share what you may.','Upload only images you are allowed to share, and no pictures of other people without their permission.'],
 ['Keep it tidy.','Check whether a topic exists before creating one (use aliases for other names). One subject per topic, no duplicates.'],
 ['Reviews and bans.','Every edit is reviewed before being published and can be rejected when it breaks the rules. Forum posts are not reviewed beforehand but can be removed. Repeated or serious violations can lead to a ban.'],
 ['Private messages.','Messages are private between you and the other person, but they are not end-to-end encrypted. If someone reports a conversation, the reviewers see its last messages. Harassment or spam in messages leads to a ban. Do not abuse the report button.'],
 ['Your data.','Your username, edits and forum posts are public. You can download or delete your data in your account panel.']];
const rulesHtml=()=>RULES.map((r,i)=>`<div class="po"><b>${i+1}. ${esc(r[0])}</b><br><small>${esc(r[1])}</small></div>`).join('');
function rules(){P('<b>Rules of the Book</b>'+rulesHtml()+'<small>Every edit is reviewed before being published and can be rejected when breaking the rules.</small>')}
const blocked=()=>banned?(P('<b>Your account is banned</b><small>'+esc(banned.reason||'No reason given.')+'</small>'),true):unnamed();
const bansPanel=safe(async()=>{const d=E(await sb.from('bans').select('*').order('banned_at',{ascending:false})),nm2=await names(d);
 P(`<b>Banned users: ${d.length}</b>`+(d.map(b=>`<div class="po"><a class="lk au" data-u="${b.user_id}">${esc(nm2[b.user_id]||b.user_id.slice(0,8))}</a> &middot; <small>${when(b.banned_at)}</small><br><small>${esc(b.reason||'')}</small></div>`).join('')||'<small>Nobody is banned.</small>'))});
async function loadUnread(){if(!me)return;loadDecisions();try{const n=await sb.from('messages').select('id',{count:'exact',head:true}).eq('recipient_id',me.id).is('read_at',null);g('bDm').textContent='\u2709'+(n.count||'')}catch(e){}}
async function reportUser(target,kind,refId){if(!me)return need();
 const why=prompt('Why are you reporting this? (3-500 characters)\n\nA reviewer will see the reported content'+(kind==='dm'?' and the last messages of this conversation.':'.'));if(why===null)return;
 if(why.trim().length<3)return alert('Please describe the problem.');
 try{E(await sb.rpc('report_user',{target,ref_kind:kind,ref_id:refId,why:why.trim()}));alert('Thank you. Your report was sent to the reviewers.')}catch(e){alert('Could not send the report: '+(e.message||e))}}
const inbox=safe(async()=>{if(!me)return need();
 const d=E(await sb.from('messages').select('id,sender_id,recipient_id,body,created_at,read_at').order('created_at',{ascending:false}).limit(200)),cv=new Map();
 for(const m of d){const o=m.sender_id===me.id?m.recipient_id:m.sender_id;let k=cv.get(o);if(!k){k={o,last:m,un:0};cv.set(o,k)}if(m.recipient_id===me.id&&!m.read_at)k.un++}
 const L=[...cv.values()],nmap=await names(L.map(k=>({user_id:k.o})));
 const el=P(`<b>Messages</b><small>Private between you and the other person. Not end-to-end encrypted; reviewers only see a conversation if someone reports it.</small><div class="row"><input id="dn" maxlength="24" placeholder="Send to username..."><button class="sm" id="dg">Go</button></div>`+(L.map(k=>`<div class="th" data-o="${k.o}">${esc(nmap[k.o]||'Unknown player')}${k.un?` <b>(${k.un} new)</b>`:''}<br><small>${esc(k.last.body.slice(0,60))} &middot; ${when(k.last.created_at)}</small></div>`).join('')||"<small>No messages yet. Open a player's profile and press Message.</small>"));
 el.querySelectorAll('.th[data-o]').forEach(x=>x.onclick=()=>convo(x.dataset.o));
 g('dg').onclick=safe(async()=>{const q=g('dn').value.trim();if(!q)return;const r=E(await sb.from('profiles').select('user_id,username').ilike('username',q.replace(/[%_\\]/g,'\\$&')).limit(1));
  if(!r.length)return alert('No player with that username.');if(r[0].user_id===me.id)return alert('That is you.');convo(r[0].user_id)})});
const convo=safe(async o=>{if(!me)return need();
 const d=E(await sb.from('messages').select('*').or(`and(sender_id.eq.${me.id},recipient_id.eq.${o}),and(sender_id.eq.${o},recipient_id.eq.${me.id})`).order('created_at',{ascending:false}).limit(50)).reverse(),
  who=(await names([{user_id:o}]))[o]||'Player';
 const el=P(`<b>${esc(who)}</b>`+(d.map(m=>`<div class="po"><small>${m.sender_id===me.id?'You':esc(who)} &middot; ${when(m.created_at)}</small><br>${esc(m.body).replace(/\n/g,'<br>')}</div>`).join('')||'<small>No messages yet. Say hello!</small>')+`<textarea id="dm" maxlength="1500" placeholder="Write a private message..."></textarea>`,
  `<button class="sm" id="dsend">Send</button><button class="sm" id="drep">Report</button><button class="sm" id="dbox">Inbox</button>`);
 el.scrollTop=el.scrollHeight;g('dbox').onclick=()=>inbox();g('drep').onclick=()=>reportUser(o,'dm',null);
 g('dsend').onclick=safe(async()=>{if(blocked())return;const b=g('dm').value.trim();if(!b)return;E(await sb.from('messages').insert({recipient_id:o,body:b}));convo(o)});
 if(d.some(m=>m.recipient_id===me.id&&!m.read_at)){await sb.rpc('mark_read',{other:o});loadUnread()}});
const reportsPanel=safe(async()=>{if(!admin)return;const d=E(await sb.from('reports').select('*').eq('status','open').order('created_at')),nmap=await names(d.flatMap(r=>[{user_id:r.reporter_id},{user_id:r.reported_id}]));
 const el=P(`<b>Open reports: ${d.length}</b>`+d.map(r=>`<div class="sg"><b>${esc(nmap[r.reported_id]||'?')}</b> <small>reported by ${esc(nmap[r.reporter_id]||'?')} &middot; ${r.kind} &middot; ${when(r.created_at)}</small><br><small>${esc(r.reason)}</small>`+(Array.isArray(r.evidence)?r.evidence:[r.evidence||{}]).map(m=>`<div class="pv"><small>${m.from?esc(nmap[m.from]||'?'):''} ${m.at?when(m.at):''}</small><br>${esc(m.text||(m.username?m.username+' - '+(m.bio||''):''))}</div>`).join('')+`<div class="row"><button class="sm" data-a="resolved" data-i="${r.id}">Resolve</button><button class="sm" data-a="dismissed" data-i="${r.id}">Dismiss</button>${r.reported_id?`<button class="sm" data-b="${r.reported_id}" data-i="${r.id}">Ban + resolve</button>`:''}</div></div>`).join(''));
 const done=(id,st)=>sb.from('reports').update({status:st,handled_at:new Date().toISOString()}).eq('id',id);
 el.querySelectorAll('[data-a]').forEach(b=>b.onclick=safe(async()=>{E(await done(b.dataset.i,b.dataset.a));reportsPanel()}));
 el.querySelectorAll('[data-b]').forEach(b=>b.onclick=safe(async()=>{const why=prompt('Ban reason (the user will see it):');if(why===null)return;
  await sb.from('bans').delete().eq('user_id',b.dataset.b);E(await sb.from('bans').insert({user_id:b.dataset.b,reason:why.slice(0,200),banned_by:me.id}));E(await done(b.dataset.i,'resolved'));reportsPanel()}))});
const seenKey=()=>'unstable-seen-'+(me?me.id:'');
async function loadDecisions(){if(!me)return;try{const since=localStorage.getItem(seenKey())||'1970-01-01T00:00:00Z';
 const n=await sb.from('suggestions').select('id',{count:'exact',head:true}).eq('user_id',me.id).neq('status','pending').gt('reviewed_at',since);
 decisions=n.count||0;g('bUser').textContent='\u{1F464}'+(decisions||'')}catch(e){}}
const mine=safe(async()=>{if(!me)return need();
 const d=E(await sb.from('suggestions').select('id,created_at,kind,topic_path,title,status,reject_reason').eq('user_id',me.id).order('created_at',{ascending:false}).limit(50));
 try{localStorage.setItem(seenKey(),new Date().toISOString())}catch(e){}decisions=0;g('bUser').textContent='\u{1F464}';
 const ic={pending:'\u23F3',accepted:'\u2705',merged:'\u2705',rejected:'\u274C'},lb={pending:'Waiting for review',accepted:'Accepted',merged:'Accepted',rejected:'Rejected'};
 const el=P(`<b>My suggestions</b><small>${d.length?'Newest first.':'You have not sent any suggestions yet.'}</small>`+d.map(s=>`<div class="sg">${ic[s.status]||''} <b>${esc(lb[s.status]||s.status)}</b> <small>&middot; ${s.kind} &middot; ${when(s.created_at)}</small><br>${esc(s.title||'')} <small>${esc(s.topic_path)}</small>${s.status==='rejected'?`<div class="pv"><small>${esc(s.reject_reason||'No reason given.')}</small></div>`:''}${s.status==='pending'?`<div class="row"><button class="sm" data-w="${s.id}">Withdraw</button></div>`:''}</div>`).join(''),`<button class="sm" id="acc">Account</button>`);
 g('acc').onclick=()=>account();
 el.querySelectorAll('[data-w]').forEach(b=>b.onclick=safe(async()=>{if(!confirm('Withdraw this suggestion?'))return;E(await sb.from('suggestions').delete().eq('id',b.dataset.w).eq('status','pending'));mine()}))});
async function exportData(){try{const d=E(await sb.rpc('export_my_data')),a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));a.download='unstable-book-my-data.json';a.click()}catch(e){alert('Export failed: '+(e.message||e))}}
async function deleteAccount(){if(!me)return;
 if(prompt('This permanently deletes your account, profile, forum posts and pending suggestions.\nEdits that were already accepted stay in the book, anonymously.\n\nType DELETE to confirm:')!=='DELETE')return;
 try{try{const keep=E(await sb.from('suggestions').select('text').eq('user_id',me.id).in('status',['accepted','merged'])).map(r=>r.text||'').join('\n'),
   files=E(await sb.storage.from('images').list(me.id,{limit:1000})),del=files.filter(f=>!keep.includes(me.id+'/'+f.name)).map(f=>me.id+'/'+f.name);
   if(del.length)await sb.storage.from('images').remove(del)}catch(e){}
  E(await sb.rpc('delete_my_account'));try{await sb.auth.signOut({scope:'local'})}catch(e){}
  alert('Your account was deleted.');location.href=location.pathname}catch(e){alert('Could not delete the account: '+(e.message||e))}}
async function accepted(){return E(await sb.from('suggestions').select('*').eq('status','accepted').order('reviewed_at'))}
function init(){g('bUser').onclick=()=>decisions?mine():account();g('bEdit').onclick=suggest;g('bForum').onclick=()=>forum();g('bRev').onclick=review;g('bContrib').onclick=contributors;g('bRules').onclick=rules;g('bDm').onclick=()=>inbox();setInterval(()=>{if(me)loadUnread()},60000);g('panel').addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('.au');if(a)showProfile(a.dataset.u)});
 // Use the session from the event instead of calling getSession() again: each
 // extra getSession() can trigger another refresh and race the one in flight.
 sb.auth.onAuthStateChange((event,session)=>setTimeout(()=>refresh(session),0));
 // getSession() waits for the startup token refresh, and while a refresh is
 // being retried (e.g. during the rate-limit backoff) that can take seconds.
 // Paint the stored account right away so a logged-in user never sees the
 // logged-out button while the session is being verified in the background.
 const su=storedUser();if(su)refresh({user:su});
 (async()=>{let s=null;try{const r=await sb.auth.getSession();s=r.data.session;
   if(!s&&r.error){const u=storedUser();s=u?{user:u}:null}
  }catch(e){const u=storedUser();s=u?{user:u}:null}
  if(!s||!s.access_token){const u=new URL(location.href),code=u.searchParams.get('code');
   if(code){try{const r=await sb.auth.exchangeCodeForSession(code);
     if(r.data.session)s=r.data.session;
     else if(r.error){lastAuthError=(r.error.status||'')+' '+(r.error.message||r.error);console.warn('[auth] Discord login exchange failed',r.error)}
    }catch(e){lastAuthError=String(e.message||e);console.warn('[auth] Discord login exchange failed',e)}
    // A PKCE code is single use; never retry a stale one on the next reload.
    u.searchParams.delete('code');u.searchParams.delete('state');history.replaceState(null,'',u.pathname+u.search+u.hash)}}
  refresh(s)})()}
return{on,init,accepted,debug:()=>{const t=tokenInfo();return{me:me?{id:me.id,name:nm(me)}:null,admin,adminFor,adminToken:!!adminToken,stored:!!storedUser(),tokenLeft:t.has?t.exp-t.now:null,lastAuthError}}}})();

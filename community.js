const Comm=(()=>{
const C=window.CFG||{},on=!!(C.SUPABASE_URL&&C.SUPABASE_KEY&&window.supabase),g=id=>document.getElementById(id);
const sb=on?supabase.createClient(C.SUPABASE_URL,C.SUPABASE_KEY,{auth:{flowType:'pkce'}}):null;
let me=null,admin=false;
const nm=u=>((u.user_metadata||{}).full_name||(u.user_metadata||{}).name||'Player').slice(0,60);
const E=r=>{if(r.error)throw r.error;return r.data},tp=n=>pathOf(n).slice(1);
const br=t=>esc(t).replace(/\n/g,'<br>');
function P(h){edit=false;g('text').hidden=true;g('editor').hidden=true;document.querySelectorAll('.turn').forEach(b=>b.hidden=true);g('count').textContent='Community';
 const p=g('panel');p.hidden=false;p.innerHTML=h+'<div class="row"><button class="sm" id="bk">Back to book</button></div>';g('bk').onclick=()=>render();return p}
const safe=f=>async(...a)=>{try{await f(...a)}catch(e){const m=String(e.message||e);P('<b>Something went wrong</b><small>'+esc(/row-level/.test(m)?'Too many posts in the last hour, or you are not allowed to do that.':m)+'</small>')}};
const login=()=>sb.auth.signInWithOAuth({provider:'discord',options:{redirectTo:location.origin+location.pathname}});
const need=()=>P('<b>Log in first</b><small>Use your Discord account so we know who is writing.</small><div class="row"><button class="sm" id="li">Log in with Discord</button></div>')&&(g('li').onclick=login);
async function refresh(){const s=(await sb.auth.getSession()).data.session;me=s?s.user:null;admin=false;
 if(me){const r=await sb.from('admins').select('user_id').eq('user_id',me.id);admin=!!(r.data&&r.data.length)}
 g('bUser').title=me?nm(me)+' (account)':'Log in with Discord';g('bRev').hidden=!admin;g('bSave').hidden=!admin;
 if(admin){const c=await sb.from('suggestions').select('id',{count:'exact',head:true}).eq('status','pending');g('bRev').textContent='\u{1F6E1}'+(c.count||'')}}
function account(){if(!me)return need();P(`<b>${esc(nm(me))}</b><small>Logged in with Discord.<br>Your user id:<br>${esc(me.id)}</small><div class="row"><button class="sm" id="lo">Log out</button></div>`);
 g('lo').onclick=async()=>{await sb.auth.signOut();await refresh();render()}}
function suggest(){if(!me)return need();const n=cur,p=P(`<b>Suggest a change</b><div class="row"><label><input type="radio" name="k" value="edit" checked> Edit this topic</label></div><div class="row"><label><input type="radio" name="k" value="new"> New subtopic here</label></div><input id="st" placeholder="Title"><input id="sa" placeholder="Aliases (comma separated)"><textarea id="sx" placeholder="Text (&amp; codes and [[links]] work)"></textarea><input id="sn" placeholder="Source / why? (optional)"><div class="row"><button class="sm" id="ss">Send to the owner</button></div>`);
 const fill=()=>{const e=p.querySelector('[name=k]:checked').value==='edit';g('st').value=e?n.title:'';g('sa').value=e?n.aliases.join(', '):'';g('sx').value=e?n.text||'':''};
 p.querySelectorAll('[name=k]').forEach(r=>r.onchange=fill);fill();
 g('ss').onclick=safe(async()=>{const k=p.querySelector('[name=k]:checked').value,t=g('st').value.trim(),x=g('sx').value,a=g('sa').value;
  if(!t)return alert('Please give a title.');if(k==='edit'&&t===n.title&&x===(n.text||'')&&a===n.aliases.join(', '))return alert('Nothing changed yet.');
  const r=E(await sb.from('suggestions').insert({author:nm(me),topic_path:tp(n),kind:k,title:t,text:x,aliases:a.split(',').map(s=>s.trim()).filter(Boolean),note:g('sn').value.trim()||null}).select().single());
  if(admin){E(await sb.from('suggestions').update({status:'accepted',reviewed_at:new Date().toISOString()}).eq('id',r.id));applySug(r);walk(ROOT);save();go(cur)}
  else P('<b>Thank you!</b><small>Your suggestion was sent. The owner will review it.</small>')})}
const forum=safe(async all=>{let q=sb.from('threads').select('id,title,author').order('created_at',{ascending:false}).limit(40);if(!all)q=q.eq('topic_path',tp(cur));const d=E(await q);
 const el=P(`<b>Theories${all?'':' - '+esc(cur.title)}</b><div class="row"><button class="sm" id="fn">+ New thread</button><button class="sm" id="fa">${all?'This topic':'All topics'}</button></div>`+(d.length?d.map(t=>`<div class="th" data-id="${t.id}">${esc(t.title)}<br><small>by ${esc(t.author)}</small></div>`).join(''):'<small>No threads yet.</small>'));
 el.querySelectorAll('.th').forEach(x=>x.onclick=()=>thread(+x.dataset.id));g('fa').onclick=()=>forum(!all);g('fn').onclick=()=>newThread(all)});
function newThread(all){if(!me)return need();P(`<b>New thread</b><input id="tt" placeholder="Title"><textarea id="tb" placeholder="Your theory or question"></textarea><div class="row"><button class="sm" id="ts">Post</button></div>`);
 g('ts').onclick=safe(async()=>{const t=g('tt').value.trim(),b=g('tb').value.trim();if(!t||!b)return alert('Title and text needed.');
  thread(E(await sb.from('threads').insert({author:nm(me),title:t,body:b,topic_path:all?'':tp(cur)}).select().single()).id)})}
const thread=safe(async id=>{const t=E(await sb.from('threads').select('*').eq('id',id).single()),ps=E(await sb.from('posts').select('*').eq('thread_id',id).order('created_at'));
 const can=x=>me&&(admin||x.user_id===me.id),po=(x,d)=>`<div class="po"><small>${esc(x.author)}</small><br>${br(x.body)}${can(x)?` <button class="sm" data-d="${d}">Del</button>`:''}</div>`;
 const el=P(`<b>${esc(t.title)}</b>`+po(t,'t')+ps.map(x=>po(x,x.id)).join('')+`<textarea id="rb" placeholder="Reply..."></textarea><div class="row"><button class="sm" id="rs">Reply</button><button class="sm" id="rf">Forum</button></div>`);
 g('rf').onclick=()=>forum();
 g('rs').onclick=safe(async()=>{if(!me)return need();const b=g('rb').value.trim();if(!b)return;E(await sb.from('posts').insert({thread_id:id,author:nm(me),body:b}));thread(id)});
 el.querySelectorAll('[data-d]').forEach(b=>b.onclick=safe(async()=>{if(!confirm('Delete this?'))return;const th=b.dataset.d==='t';
  E(await sb.from(th?'threads':'posts').delete().eq('id',th?id:+b.dataset.d));th?forum():thread(id)}))});
const review=safe(async()=>{if(!admin)return;const d=E(await sb.from('suggestions').select('*').eq('status','pending').order('created_at'));
 const el=P(`<b>Pending: ${d.length}</b>`+d.map(s=>{const o=s.kind==='edit'&&nodeAt(s.topic_path);
  return `<div class="sg"><b>${esc(s.author)}</b> <small>${s.kind} ${esc(s.topic_path)}</small><br>${esc(s.title||'')}${s.note?`<br><small>${esc(s.note)}</small>`:''}${o?`<br><small>current:</small><pre>${esc(o.text||'')}</pre>`:''}<small>proposed:</small><pre>${esc(s.text||'')}</pre><div class="row"><button class="sm" data-a="accepted" data-i="${s.id}">Accept</button><button class="sm" data-a="rejected" data-i="${s.id}">Reject</button></div></div>`}).join('')
  +`<div class="row"><button class="sm" id="ar">Archive accepted</button></div><small>Archive only after saving content.js with the disk button.</small>`);
 el.querySelectorAll('[data-a]').forEach(b=>b.onclick=safe(async()=>{const s=d.find(x=>x.id==b.dataset.i);
  E(await sb.from('suggestions').update({status:b.dataset.a,reviewed_at:new Date().toISOString()}).eq('id',s.id));
  if(b.dataset.a==='accepted'){if(!applySug(s))alert('Accepted, but the topic path no longer exists.');walk(ROOT);save()}await refresh();review()}));
 g('ar').onclick=safe(async()=>{E(await sb.from('suggestions').update({status:'merged'}).eq('status','accepted'));review()})});
async function accepted(){return E(await sb.from('suggestions').select('*').eq('status','accepted').order('reviewed_at'))}
function init(){g('bUser').onclick=account;g('bEdit').onclick=suggest;g('bForum').onclick=()=>forum();g('bRev').onclick=review;
 sb.auth.onAuthStateChange(()=>setTimeout(refresh,0));refresh()}
return{on,init,accepted}})();

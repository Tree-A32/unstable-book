const $=s=>document.querySelector(s),KEY='unstable-book-v2',BASE=JSON.stringify(window.BOOK);
const ROOT=structuredClone(window.BOOK),parent=new WeakMap();
let cur=ROOT,pg=0,pages=[],edit=false,pick=null,M={};
const slug=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'x';
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const COL='000000,0000aa,00aa00,00aaaa,aa0000,aa00aa,ffaa00,aaaaaa,555555,5555ff,55ff55,55ffff,ff5555,ff55ff,ffff55,ffffff'.split(',');
document.head.insertAdjacentHTML('beforeend','<style>'+COL.map((c,i)=>`.c${i.toString(16)}{color:#${c}}`).join('')+'</style>');
function walk(n,f,p=null){parent.set(n,p);n.children=n.children||[];n.aliases=n.aliases||[];f&&f(n);n.children.forEach(c=>walk(c,f,n))}
const all=()=>{const a=[];walk(ROOT,n=>a.push(n));return a};
const pathOf=n=>{const s=[];for(;parent.get(n);n=parent.get(n))s.unshift(slug(n.title));return '#/'+s.join('/')};
const res=t=>M[t.trim().toLowerCase()]||M[slug(t)];
function reindex(){M={};const A=all();A.forEach(n=>M['@'+pathOf(n).slice(1)]=n);
 A.forEach(n=>{for(const k of[n.title.toLowerCase(),slug(n.title)])M[k]=M[k]||n});
 A.forEach(n=>n.aliases.forEach(a=>{const k=a.trim().toLowerCase();if(k)M[k]=M[k]||n}))}
const save=()=>reindex();
const strip=t=>(t||'').replace(/[&§][0-9a-fk-or]|\[\[(?:[^\]|]*\|)?([^\]]*)\]\]|\[page\]/gi,'$1').replace(/\s+/g,' ').slice(0,90);
function fromHash(){let n=ROOT;for(const s of location.hash.replace('#/','').split('/').filter(Boolean)){n=n.children.find(c=>slug(c.title)===s);if(!n)return ROOT}return n}
const okImg = u => {
  const b = (window.CFG || {}).SUPABASE_URL || '';

  return (
    (b && u.startsWith(b + '/storage/v1/object/public/images/')) ||
    /^assets\/[\w\-./]+$/.test(u) ||
    /^https:\/\/img\.youtube\.com\/vi\/[\w-]+\/(?:maxresdefault|hqdefault|mqdefault|sddefault)\.jpg$/.test(u)
  );
};
function toks(text,fx){const T=[];let c='0',f=new Set();text=text.replace(/§/g,'&');
 const push=(w,l)=>{const k=`c${c} ${[...f].join(' ')}`;
  if(!l)return T.push({h:`<span class="${k}"${f.has('k')?` data-k="${esc(w)}"`:''}>${esc(w)}</span>`});
  if(l.x){
    const safeTitle = esc(l.t);
    return T.push({h:`<a class="${k} lk ext" href="${safeTitle}" target="_blank" rel="noopener noreferrer" title="${safeTitle}">${esc(w)}</a>`});
  }
  const ok=l.n;
  T.push({h:`<a class="${k} lk${ok?'':' miss'}" data-t="${esc(l.t)}" title="${esc(ok?ok.title+': '+strip(ok.text):'Missing topic - click to create it')}">${esc(w)}</a>`})};
 text.split('\n').forEach((line,li)=>{if(li&&!(T.length&&T[T.length-1].img))T.push({h:'<br>',br:1});if(line.trim()==='[page]')return T.push({h:'',pb:1});
  const im=line.trim().match(/^\[img:([^\]|]+)(?:\|([^\]]*))?\]$/);
  if(im&&okImg(im[1].trim())){const u=esc(im[1].trim()),cp=im[2]||'';return T.push({img:1,h:`<span class="imgbox" data-src="${u}"><img src="${u}" alt="${esc(cp)}" loading="lazy">${cp?`<span class="cap">${esc(cp)}</span>`:''}</span>`})}
  let w='',i=0;const fl=()=>{if(w)push(w);w=''};
  while(i<line.length){const ch=line[i];
   if(ch==='&'&&/[0-9a-fk-or]/i.test(line[i+1]||'')){fl();const k=line[i+1].toLowerCase();
    if(k==='r'){c='0';f.clear()}else if(/[0-9a-f]/.test(k)){c=k;f.clear()}else f.add({l:'b',o:'i',n:'u',m:'s',k:'k'}[k]);i+=2}
   else if(line.startsWith('[[',i)&&line.indexOf(']]',i)>0){fl();const e=line.indexOf(']]',i),inner=line.slice(i+2,e),b=inner.indexOf('|'),t=(b<0?inner:inner.slice(0,b)).trim(),lab=b<0?t:inner.slice(b+1),x=/^https?:\/\//i.test(t);
    if(x&&fx){w+='[['+inner+']]';i=e+2;continue}const l={t,x,n:x?null:res(t)};push(lab,l);i=e+2}
   else if(/\s/.test(ch)){fl();T.push({h:' '});i++}else{w+=ch;i++}}
  fl()});return T}
function paginate(T){const el=$('#text'),P=[];let i=0;
 while(i<T.length){while(i<T.length&&(T[i].h===' '||T[i].pb||T[i].br&&P.length))i++;const s=i;if(s>=T.length)break;
  while(i<T.length&&!T[i].pb){el.innerHTML=T.slice(s,i+1).map(t=>t.h).join('');if(el.scrollHeight>el.clientHeight+1)break;i++}
  if(i===s)i++;P.push(T.slice(s,i).map(t=>t.h).join(''))}
 return P.length?P:['']}
const link=n=>`[[@${pathOf(n).slice(1)}|${n.title}]]`;
function build(n){let t=`${n.color||'&0'}&l${n.title}&r\n\n${n.text||''}`;const k=n.children.filter(c=>!c.hide);
 if(k.length)t+=`\n\n&nContents&r\n`+k.map(c=>'> '+link(c)).join('\n');
 const bl=all().filter(x=>x!==n&&[...(x.text||'').matchAll(/\[\[([^\]|]+)/g)].some(m=>res(m[1])===n));
 if(bl.length)t+=`\n\n&nLinked from&r\n`+bl.map(c=>'> '+link(c)).join('\n');return t}
function go(n,p=0){cur=n;pg=p;const h=pathOf(n);if(location.hash!==h&&!(h==='#/'&&!location.hash))history.pushState(null,'',h==='#/'?location.pathname:h);render()}
function crumbs(){const c=$('#crumbs'),a=[];c.innerHTML='';for(let n=cur;n;n=parent.get(n))a.unshift(n);
 a.forEach((n,j)=>{if(j)c.append(' > ');const s=document.createElement(n===cur?'span':'a');s.textContent=n.title;if(n!==cur){s.className='lk';s.onclick=()=>go(n)}c.append(s)})}
const TB=[...'0123456789abcdef'].map((k,i)=>`<button data-i="&${k}" title="&${k}" style="background:#${COL[i]}"></button>`).join('')+[['&l','B'],['&o','I'],['&n','U'],['&m','S'],['&k','?'],['&r','R'],['[page]','Pg'],['[[','Link']].map(([c,l])=>`<button data-i="${c}" title="${c}" style="padding:0 4px">${l}</button>`).join('');
function ins(c){const t=$('#ex'),a=t.selectionStart,b=t.selectionEnd,s=t.value.slice(a,b);
 t.setRangeText(c[0]==='&'&&s?c+s+'&r':c==='[page]'?'\n[page]\n':c,a,b,'end');t.focus();cur.text=t.value;save()}
const inside=(n,a)=>{for(;n;n=parent.get(n))if(n===a)return true;return false};
function render(){
 $('#panel').hidden=true;$('#text').hidden=edit;$('#editor').hidden=!edit;$('#bEdit').classList.toggle('on',edit);crumbs();
 document.querySelectorAll('.turn').forEach(b=>b.hidden=edit);
 if(edit){$('#count').textContent='Edit mode';
  $('#editor').innerHTML=`<input id="et" placeholder="Title"><div class="row"><input id="ea" placeholder="Aliases: protagonist, spoke"><input id="ec" placeholder="&6" title="Title color code"></div><div class="tb">${TB}</div><textarea id="ex"></textarea><div class="row"><button class="sm" id="eAdd">+ Sub</button><button class="sm" id="eMv">Move</button><button class="sm" id="eUp">Up</button><button class="sm" id="eDn">Down</button><button class="sm" id="eHide" title="Hide from parent's Contents list">${cur.hide?'Show':'Hide'}</button><button class="sm" id="eDel">Del</button></div>`;
  $('#et').value=cur.title;$('#ea').value=cur.aliases.join(', ');$('#ec').value=cur.color||'';$('#ex').value=cur.text||'';
  $('#et').oninput=e=>{cur.title=e.target.value||'Untitled';save()};
  $('#ea').oninput=e=>{cur.aliases=e.target.value.split(',').map(x=>x.trim()).filter(Boolean);save()};
  $('#ec').oninput=e=>{cur.color=e.target.value;save()};$('#ex').oninput=e=>{cur.text=e.target.value;save()};
  document.querySelectorAll('.tb button').forEach(b=>b.onclick=()=>{const c=b.dataset.i;if(c!=='[[')return ins(c);
   const t=$('#ex'),s=t.value.slice(t.selectionStart,t.selectionEnd);openTree(n=>ins(`[[${n.title}${s&&s!==n.title?'|'+s:''}]]`),'Link to which topic?')});
  $('#eAdd').onclick=()=>{const t=prompt('Name of new subtopic?');if(t){const c={title:t,text:'',children:[],aliases:[]};cur.children.push(c);save();go(c)}};
  $('#eMv').onclick=()=>parent.get(cur)&&openTree(n=>{if(inside(n,cur))return alert('A topic cannot go inside itself.');const p=parent.get(cur);p.children.splice(p.children.indexOf(cur),1);n.children.push(cur);save();go(cur)},`Move "${cur.title}" into...`);
  const mv=d=>{const p=parent.get(cur);if(!p)return;const a=p.children,i=a.indexOf(cur);if(a[i+d]){[a[i],a[i+d]]=[a[i+d],a[i]];save();render()}};
  $('#eUp').onclick=()=>mv(-1);$('#eDn').onclick=()=>mv(1);$('#eHide').onclick=()=>{cur.hide=!cur.hide;save();render()};
  $('#eDel').onclick=()=>{const p=parent.get(cur);if(p&&confirm('Delete "'+cur.title+'" and everything inside it?')){p.children.splice(p.children.indexOf(cur),1);save();go(p)}};
  return}
 pages=paginate(toks(build(cur)));pg=Math.min(pg,pages.length-1);
 $('#text').innerHTML=pages[pg];$('#count').textContent=`Page ${pg+1} of ${pages.length}`;
 $('#prev').disabled=pg===0;$('#next').disabled=pg>=pages.length-1}
$('#prev').onclick=()=>{pg--;render()};$('#next').onclick=()=>{pg++;render()};
$('#panel').onclick=$('#text').onclick=e=>{const ib=e.target.closest&&e.target.closest('.imgbox');
 if(ib){let o=document.getElementById('lb');if(!o){o=document.createElement('div');o.id='lb';o.onclick=()=>o.hidden=true;document.body.append(o)}o.innerHTML='<img src="'+esc(ib.dataset.src)+'">';o.hidden=false;return}
 const t=e.target.dataset&&e.target.dataset.t;if(!t)return;
 if(/^https?:\/\//i.test(t))return window.open(t,'_blank','noopener');
 const n=res(t);if(n)return go(n);
 if(confirm(`"${t}" does not exist yet. Create it inside "${cur.title}"?`)){const c={title:t,text:'',children:[],aliases:[]};cur.children.push(c);save();edit=true;go(c)}};
$('#bHome').onclick=()=>{edit=false;go(ROOT)};
$('#done').onclick=()=>{const b=document.getElementById('ss');if(!$('#panel').hidden&&b)b.click();else{edit=false;go(ROOT)}};
$('#bUp').onclick=()=>parent.get(cur)&&go(parent.get(cur));
$('#bEdit').onclick=()=>{edit=!edit;render()};
$('#bSave').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['window.BOOK = '+JSON.stringify(ROOT,null,2)+';\n']));a.download='content.js';a.click()};
function tree(){const q=$('#q').value.toLowerCase(),L=$('#list');L.innerHTML='';
 all().filter(n=>!q||(n.title+' '+n.aliases.join(' ')+' '+n.text).toLowerCase().includes(q)).forEach(n=>{let d=0;for(let p=parent.get(n);p;p=parent.get(p))d++;
  const a=document.createElement('div');a.className='lk';a.style.paddingLeft=(q?0:d*16)+'px';
  a.innerHTML=esc(n.title)+(n.aliases.length?` <small>(${esc(n.aliases.join(', '))})</small>`:'');
  a.onclick=()=>{$('#tree').hidden=true;const f=pick;pick=null;f?f(n):go(n)};L.append(a)})}
function openTree(f,h){pick=f||null;$('#hint').textContent=h||'';$('#tree').hidden=false;$('#q').value='';tree();$('#q').focus()}
$('#bTree').onclick=()=>openTree();$('#q').oninput=tree;
$('#tree').onclick=e=>{if(e.target.id==='tree'){e.target.hidden=true;pick=null}};
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='ArrowRight'&&!$('#next').disabled)$('#next').click();if(e.key==='ArrowLeft'&&!$('#prev').disabled)$('#prev').click();if(e.key==='Escape'){$('#tree').hidden=true;pick=null}});
setInterval(()=>document.querySelectorAll('.k').forEach(e=>{const w=e.dataset.k;if(w)e.textContent=[...w].sort(()=>Math.random()-.5).join('')}),80);
const fit=()=>{document.documentElement.style.setProperty('--z',Math.max(.6,Math.min(2,innerWidth/460,innerHeight/600)));
 // A phone keyboard resizes the viewport. Re-rendering here would close an open
 // community panel / editor, so only refresh the book page when no overlay is open.
 if(!edit&&$('#panel').hidden&&$('#tree').hidden)render()};
addEventListener('resize',fit);addEventListener('popstate',()=>{cur=fromHash();pg=0;render()});
function nodeAt(p){let n=ROOT;for(const s of p.split('/').filter(Boolean)){n=n.children.find(c=>slug(c.title)===s);if(!n)return null}return n}
function applySug(s){const n=nodeAt(s.topic_path);if(!n)return false;
 if(s.kind==='delete'){walk(ROOT);const p=parent.get(n);if(!p||p.children.indexOf(n)<0)return false;p.children.splice(p.children.indexOf(n),1);return true}
 if(s.kind==='move'){walk(ROOT);const d=s.dest_path?nodeAt(s.dest_path):null,p=parent.get(n);
  if(!d||!p||inside(d,n)||p.children.indexOf(n)<0||d.children.some(c=>c!==n&&slug(c.title)===slug(n.title)))return false;
  p.children.splice(p.children.indexOf(n),1);d.children.push(n);return true}
 if(s.kind==='edit'){if(s.title)n.title=s.title;if(s.text!=null)n.text=s.text;if(s.aliases)n.aliases=s.aliases}
 else if(s.title&&!n.children.some(c=>c.title.toLowerCase()===s.title.toLowerCase()))n.children.push({title:s.title,text:s.text||'',aliases:s.aliases||[],children:[]});
 return true}
(async()=>{walk(ROOT);
 if(Comm.on){Comm.init();try{(await Promise.race([Comm.accepted(),new Promise(r=>setTimeout(()=>r([]),3000))])).forEach(applySug)}catch(e){}}
 else{document.querySelectorAll('.comm').forEach(b=>b.hidden=true);$('#bSave').hidden=false}
 walk(ROOT);reindex();cur=fromHash();if(document.fonts)await document.fonts.ready;fit()})();

const FS=[['Normal',16],['Large',20],['Extra large',24]];let fi=0;try{fi=Math.min(2,Math.max(0,+localStorage.getItem('unstable-fs')||0))}catch(e){}
const setFs=()=>{document.documentElement.style.setProperty('--fs',FS[fi][1]+'px');const b=$('#bFont');b.title='Text size: '+FS[fi][0]+' (click to change)';b.style.fontSize=[12,15,18][fi]+'px'};
setFs();$('#bFont').onclick=()=>{fi=(fi+1)%3;try{localStorage.setItem('unstable-fs',fi)}catch(e){}setFs();if($('#panel').hidden)render()};

const abs=u=>/^https?:/i.test(u)?u:new URL(u,location.href).href;
function mdLine(line){const f=new Set();let out='',run='';
 const flush=()=>{if(!run)return;const m=run.match(/^(\s*)([\s\S]*?)(\s*)$/);let x=m[2];if(x){if(f.has('m'))x='~~'+x+'~~';if(f.has('n'))x='<u>'+x+'</u>';if(f.has('o'))x='*'+x+'*';if(f.has('l'))x='**'+x+'**'}out+=m[1]+x+m[3];run=''};
 for(let i=0;i<line.length;){const ch=line[i];
  if(ch==='&'&&/[0-9a-fk-or]/i.test(line[i+1]||'')){flush();const k=line[i+1].toLowerCase();if(k==='r'||/[0-9a-f]/.test(k))f.clear();if('lonm'.includes(k))f.add(k);i+=2;continue}
  if(line.startsWith('[[',i)){const e=line.indexOf(']]',i);if(e>0){const inner=line.slice(i+2,e),p=inner.indexOf('|'),t=(p<0?inner:inner.slice(0,p)).trim(),lab=p<0?t:inner.slice(p+1);flush();
   const n=/^https?:\/\//i.test(t)?null:res(t);out+=/^https?:\/\//i.test(t)?`[${lab}](${t})`:n?`[${lab}](${location.href.split('#')[0]}${pathOf(n)})`:lab;i=e+2;continue}}
  run+=ch;i++}
 flush();return out}
const mdBody=t=>(t||'').replace(/§/g,'&').split('\n').map(l=>{const q=l.trim();if(q==='[page]')return '\n---\n';
 const im=q.match(/^\[img:([^\]|]+)(?:\|([^\]]*))?\]$/);return im?`![${im[2]||''}](${abs(im[1].trim())})`:mdLine(l)}).join('\n');
const mdNode=(n,d,all)=>`${'#'.repeat(Math.min(6,d))} ${n.title}\n\n`+(n.aliases&&n.aliases.length?`*Also called: ${n.aliases.join(', ')}*\n\n`:'')+mdBody(n.text)+'\n\n'+(all?n.children.map(c=>mdNode(c,d+1,all)).join(''):'');
$('#bMd').onclick=()=>{const all=cur.children.length>0&&confirm('Include all subtopics in the file?\n\nOK = include them\nCancel = only this page');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([mdNode(cur,1,all)],{type:'text/markdown;charset=utf-8'}));a.download=slug(cur.title)+'.md';a.click()};

const socket = io();
const $ = (s) => document.querySelector(s);
const TOKEN_KEY = 'darkgram_token';
const BROADCAST = '__broadcast';
const AVA_COLORS = ['#8b5cf6','#ec4899','#06b6d4','#f59e0b','#10b981','#ef4444','#6366f1','#14b8a6'];

let token = localStorage.getItem(TOKEN_KEY) || null;
let me = null, chats = [], active = null, adminUsers = [], adminMode = false, adminTab = 'chats';
const store = {};
let replyTo = null;
let canRevokeRoot = false;

/* ---------- Красивые диалоги вместо alert/prompt/confirm ---------- */
(function(){
  const css = `
  .dg-overlay{position:fixed;inset:0;background:rgba(10,8,18,.7);display:flex;align-items:center;justify-content:center;z-index:100;animation:dgIn .15s ease}
  .dg-card{width:340px;background:var(--panel);border:1px solid var(--border);border-radius:16px;padding:20px;box-shadow:0 14px 40px rgba(0,0,0,.55);animation:dgPop .18s ease}
  .dg-title{font-size:15px;font-weight:700;margin-bottom:10px;display:flex;align-items:center;gap:10px}
  .dg-ico{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0;background:var(--accent);color:#fff}
  .dg-ico.warn{background:var(--danger)}
  .dg-msg{font-size:13.5px;color:var(--text);line-height:1.5;white-space:pre-wrap}
  .dg-input{width:100%;background:var(--panel2);border:1px solid var(--border);border-radius:10px;padding:10px 12px;color:var(--text);font-size:14px;outline:none;margin-top:12px}
  .dg-input:focus{border-color:var(--accent)}
  .dg-err{color:var(--danger);font-size:12px;min-height:15px;margin-top:6px}
  .dg-btns{display:flex;gap:10px;margin-top:14px}
  .dg-btn{flex:1;border-radius:10px;padding:10px;font-size:14px;font-weight:600}
  .dg-ok{background:var(--accent);color:#fff}
  .dg-ok:hover{background:var(--accent-2)}
  .dg-ok.danger{background:var(--danger)}
  .dg-ok.danger:hover{background:#fca5a5;color:#7f1d1d}
  .dg-cancel{background:var(--panel2);color:var(--text)}
  .dg-cancel:hover{background:var(--border)}
  @keyframes dgIn{from{opacity:0}to{opacity:1}}
  @keyframes dgPop{from{transform:scale(.94);opacity:0}to{transform:scale(1);opacity:1}}
  .bubble{line-height:1.5}
  .ci-last{line-height:1.45}
  .reply-quote{line-height:1.45}
  .search-h{font-size:11px;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:.06em;padding:10px 12px 4px}
  .ci-last.typing-inlist{color:var(--accent);font-weight:600}
  .search-snip mark{background:rgba(139,92,246,.4);color:#fff;border-radius:3px;padding:0 1px}
  /* Карточка профиля по клику на ник/аву */
  .up-card{width:340px;max-width:92vw;background:var(--panel);border:1px solid var(--border);
    border-radius:18px;overflow:visible;box-shadow:0 18px 50px rgba(0,0,0,.6);animation:dgPop .18s ease;
    position:relative;display:flex;flex-direction:column;max-height:88vh}
  .up-banner{height:120px;width:100%;background:linear-gradient(135deg,#5b21b6,#a2389a);
    background-size:cover;background-position:center;position:relative;flex-shrink:0;
    border-radius:18px 18px 0 0;overflow:hidden}
  .up-banner img{width:100%;height:100%;object-fit:cover;display:block}
  .up-close{position:absolute;top:10px;right:10px;width:28px;height:28px;border-radius:50%;
    display:flex;align-items:center;justify-content:center;color:#fff;background:rgba(0,0,0,.35);z-index:3}
  .up-close:hover{background:rgba(0,0,0,.55)}
  .up-body{padding:6px 18px 18px;position:relative;z-index:2;overflow-y:auto;
    border-radius:0 0 18px 18px}
  .up-ava-row{padding:0 18px;margin-top:-42px;position:relative;z-index:4;
    display:flex;flex-shrink:0;pointer-events:none}
  .up-ava-row .up-ava{pointer-events:auto}
  .up-ava{width:78px;height:78px;border-radius:50%;border:3px solid var(--panel);
    box-shadow:0 6px 18px rgba(0,0,0,.45);position:relative;font-size:28px;overflow:hidden;z-index:5}
  .up-ava.has-frame{overflow:visible}
  .up-ava.has-frame::after{content:"";position:absolute;inset:-22%;border-radius:50%;
    background:var(--frame-src) center/contain no-repeat;pointer-events:none;
    filter:drop-shadow(0 2px 6px rgba(0,0,0,.45));z-index:2}
  .up-ava.has-frame img{border-radius:50%;overflow:hidden;position:relative;z-index:1}
  .up-ava-on{position:absolute;right:2px;bottom:2px;width:15px;height:15px;border-radius:50%;
    background:#22c55e;border:3px solid var(--panel)}
  .up-name{font-size:18px;font-weight:800;margin-top:10px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
  .up-login{font-size:12.5px;color:var(--muted);margin-top:2px}
  .up-bio{font-size:13px;color:var(--text);line-height:1.5;margin-top:10px;white-space:pre-wrap;
    word-break:break-word}
  .up-meta{font-size:11.5px;color:var(--muted);margin-top:8px;display:flex;gap:12px;flex-wrap:wrap}
  .up-actions{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
  .up-btn{flex:1;min-width:110px;padding:10px;border-radius:10px;font-size:13.5px;font-weight:600;
    display:flex;align-items:center;justify-content:center;gap:7px;background:var(--panel2);color:var(--text)}
  .up-btn:hover{background:var(--border)}
  .up-btn.primary{background:var(--accent);color:#fff}
  .up-btn.primary:hover{background:var(--accent-2)}
  .up-btn.danger{color:var(--danger)}
  .up-btn.danger:hover{background:rgba(239,68,68,.12)}
  .up-frames{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
  .up-fr{width:44px;height:44px;border-radius:50%;border:2px solid var(--border);overflow:hidden;
    display:flex;align-items:center;justify-content:center;font-size:16px;color:var(--muted);background:var(--panel2)}
  .up-fr.sel{border-color:var(--accent);box-shadow:0 0 0 2px rgba(139,92,246,.35)}
  .up-fr img{width:100%;height:100%;object-fit:cover}
  .up-section{margin-top:14px;padding-top:12px;border-top:1px solid var(--border)}
  .up-label{font-size:11.5px;font-weight:700;color:var(--muted);text-transform:uppercase;
    letter-spacing:.05em;margin-bottom:8px}
  .up-banner-btn{display:flex;align-items:center;justify-content:center;gap:7px;width:100%;
    padding:10px;border-radius:10px;font-size:13px;color:var(--muted);background:var(--panel2);
    border:1px dashed var(--border)}
  .up-banner-btn:hover{color:var(--text);border-color:var(--accent)}
  .up-empty{font-size:12.5px;color:var(--muted);padding:10px 4px;text-align:center}
  .clickable-name{cursor:pointer}
  .clickable-name:hover{text-decoration:underline;text-underline-offset:2px}
  /* Свой ник-стиль в панели профиля */
  .my-ns{display:flex;flex-direction:column;gap:10px;margin-top:6px}
  .my-ns-prev{padding:12px;border-radius:12px;background:var(--panel2);text-align:center;
    font-size:16px;font-weight:700;border:1px solid var(--border)}
  .my-ns-colors{display:flex;flex-wrap:wrap;gap:8px}
  .my-ns-sw{width:26px;height:26px;border-radius:50%;border:2px solid transparent;
    position:relative;flex-shrink:0}
  .my-ns-sw.none{background:var(--panel2);border-color:var(--border)}
  .my-ns-sw.none::after{content:"∅";position:absolute;inset:0;display:flex;align-items:center;
    justify-content:center;font-size:13px;color:var(--muted)}
  .my-ns-sw.sel{border-color:#fff;box-shadow:0 0 0 2px var(--accent)}
  .my-ns-crown{display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:10px;
    background:var(--panel2);cursor:pointer;font-size:13px}
  .my-ns-crown input{accent-color:var(--accent);width:16px;height:16px}
  /* Баннер в панели профиля */
  .banner-edit{display:flex;flex-direction:column;gap:8px}
  .banner-prev{height:84px;border-radius:12px;overflow:hidden;background:var(--panel2);
    border:1px solid var(--border);display:flex;align-items:center;justify-content:center;
    color:var(--muted);font-size:12px}
  .banner-prev img{width:100%;height:100%;object-fit:cover;display:block}
  .banner-btn{padding:9px 10px;border-radius:10px;font-size:12.5px;font-weight:600;
    background:var(--panel2);color:var(--text);border:1px dashed var(--border)}
  .banner-btn:hover{border-color:var(--accent);color:var(--accent-2)}
  /* Аватарка собеседника в сообщении */
  .msg-ava{width:30px;height:30px;margin-right:8px;flex-shrink:0;align-self:flex-end}
  .msg-ava .avatar{width:30px;height:30px;font-size:12px}
  `;
  document.head.appendChild(Object.assign(document.createElement('style'),{textContent:css}));
})();

function dgDialog(opts){
  return new Promise((resolve)=>{
    const o=document.createElement('div'); o.className='dg-overlay';
    const c=document.createElement('div'); c.className='dg-card';
    let html='';
    if(opts.title){
      html+='<div class="dg-title">';
      if(opts.icon)html+='<div class="dg-ico'+(opts.danger?' warn':'')+'"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+opts.icon+'</svg></div>';
      html+='<span>'+esc(opts.title)+'</span></div>';
    }
    if(opts.message)html+='<div class="dg-msg">'+esc(opts.message)+'</div>';
    if(opts.input)html+='<input class="dg-input" type="'+(opts.password?'password':'text')+'" placeholder="'+esc(opts.placeholder||'')+'" value="'+esc(opts.value||'')+'"><div class="dg-err"></div>';
    html+='<div class="dg-btns">';
    if(!opts.alertOnly)html+='<button class="dg-btn dg-cancel">'+esc(opts.cancelText||'Отмена')+'</button>';
    html+='<button class="dg-btn dg-ok'+(opts.danger?' danger':'')+'">'+esc(opts.okText||'ОК')+'</button></div>';
    c.innerHTML=html; o.appendChild(c); document.body.appendChild(o);
    const inp=c.querySelector('.dg-input'), err=c.querySelector('.dg-err');
    const okBtn=c.querySelector('.dg-ok'), cancelBtn=c.querySelector('.dg-cancel');
    let done=false;
    function finish(v){ if(done)return; done=true; o.remove(); resolve(v); }
    function ok(){
      if(inp&&opts.validate){
        const e=opts.validate(inp.value);
        if(e){ err.textContent=e; inp.focus(); return; }
      }
      finish(inp?inp.value:true);
    }
    okBtn.onclick=ok;
    if(cancelBtn)cancelBtn.onclick=()=>finish(opts.input?null:false);
    o.addEventListener('mousedown',(e)=>{ if(e.target===o)finish(opts.input?null:false); });
    c.addEventListener('keydown',(e)=>{
      if(e.key==='Enter'){ e.preventDefault(); ok(); }
      if(e.key==='Escape'){ e.preventDefault(); finish(opts.input?null:false); }
    });
    setTimeout(()=>{ if(inp){ inp.focus(); if(inp.value)inp.select(); } else okBtn.focus(); },30);
  });
}
function dgAlert(message,title){
  return dgDialog({title:title||'Darkgram',message,alertOnly:true,okText:'Понятно',
    icon:'<circle cx="12" cy="12" r="9"/><path d="M12 8h.01"/><path d="M12 12v4"/>'});
}
function dgConfirm(message,opts){
  opts=opts||{};
  return dgDialog(Object.assign({message},opts)).then(v=>v===true);
}
function dgPrompt(message,opts){
  opts=opts||{};
  return dgDialog(Object.assign({message,input:true},opts));
}


function avaColor(u){ let h=0; for(const ch of String(u)) h=(h*31+ch.charCodeAt(0))>>>0; return AVA_COLORS[h%AVA_COLORS.length]; }
function initial(n){ return (n||'?').trim().charAt(0).toUpperCase(); }
function fmtTime(v){ if(!v) return ''; const d=new Date(v); if(isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}); }
function esc(s){ const d=document.createElement('div'); d.textContent=String(s==null?'':s); return d.innerHTML; }
/* Спецэффекты ника: базовый VIP (weinky) + выданные админом цвет/корона */
const VIP_USER='weinky';
function isVip(u){ return String((u&&u.username)||u||'')===VIP_USER; }
/* Есть ли у пользователя хоть какой-то спецник */
function hasStyledName(u){
  return isVip(u) || !!(u && (u.nickColor || u.crown || u.rainbow));
}
/* Подсказки ADMIN / Верифицирован — fixed-портал поверх всего,
   поэтому их не обрезает ни баннер, ни прокручиваемое тело карточки. */
let dgTipEl=null;
function hideDgTip(){ if(dgTipEl){ dgTipEl.remove(); dgTipEl=null; } }
function showDgTip(anchor,text,cls){
  hideDgTip();
  if(!anchor || !anchor.getBoundingClientRect) return;
  const r=anchor.getBoundingClientRect();
  if(!r.width && !r.height) return;
  const t=document.createElement('div');
  t.className='dg-tip'+(cls?' '+cls:'');
  t.textContent=text;
  t.style.left=Math.round(r.left+r.width/2)+'px';
  t.style.top=Math.round(r.top-6)+'px';
  document.body.appendChild(t);
  dgTipEl=t;
}
function tipForWrap(w){
  if(!w) return;
  if(w.classList.contains('vip-crown-wrap')) showDgTip(w,'ADMIN');
  else if(w.classList.contains('verified-wrap')) showDgTip(w,'Верифицирован','verified');
}
/* Подсказка появляется ТОЛЬКО при наведении на корону/галочку (стикер).
   Клик/тап подсказку не «залипает» — убираем при уходе курсора. */
document.addEventListener('pointerover',(e)=>{
  const w=e.target.closest&&e.target.closest('.vip-crown-wrap,.verified-wrap');
  if(w) tipForWrap(w);
},{passive:true});
document.addEventListener('pointerout',(e)=>{
  const w=e.target.closest&&e.target.closest('.vip-crown-wrap,.verified-wrap');
  /* pointerout срабатывает и при переходе на дочерний узел — проверяем relatedTarget */
  if(w && !(e.relatedTarget && w.contains(e.relatedTarget))) hideDgTip();
},{passive:true});
document.addEventListener('click',()=>hideDgTip(),{passive:true});
document.addEventListener('scroll',()=>hideDgTip(),{passive:true,capture:true});
window.addEventListener('resize',()=>hideDgTip());
function vipCrownSvg(){
  return '<svg class="vip-crown" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8l4 3 6-7 6 7 4-3-2 12H4z"/><path d="M4 20h16"/></svg>';
}
/* Корона-метка: подсказка ADMIN показывается только при наведении (dg-tip) */
function crownBadge(){
  return '<span class="vip-crown-wrap" tabindex="0" aria-label="ADMIN">'+vipCrownSvg()+'</span>';
}
/* Обёртка ника: жирный + (радужное) + корона/цвет */
function vipName(html,txt,opts){
  if(!txt) return html;
  const o=opts||{};
  const cls='vip-name'+(o.rainbow?' rainbow':'');
  let style='';
  if(o.color) style=' style="--nick-color:'+esc(o.color)+'"';
  return '<span class="'+cls+'"'+style+'>'+html+(o.crown?crownBadge():'')+'</span>';
}
/* Ник: обычный или оформленный. u — пользователь/чат, name — готовый текст */
function nameHtml(u,name){
  const n=name==null?((u&&(u.name||u.username))||''):name;
  const ver=(u&&u.verified)?verifiedSvg(14):'';
  if(!hasStyledName(u)) return esc(n)+ver;
  return vipName(esc(n),n,{
    rainbow:isVip(u)||!!(u&&u.rainbow),
    color:(u&&u.nickColor)||'',
    crown:(isVip(u)||!!(u&&u.crown)),
  })+ver;
}
/* Свой ник в сайдбаре */
function renderMeName(){
  const el=$('#meName'); if(!el||!me) return;
  el.innerHTML=nameHtml(me,me.name);
}
function setAvatar(el,u){
  if(!el)return;
  el.innerHTML='';
  /* Рамка на аватарку (если задана у пользователя) */
  const fr=u&&u.frame;
  el.classList.toggle('has-frame',!!fr);
  if(fr){ el.style.setProperty('--frame-src','url("'+fr+'")'); }
  el.classList.toggle('vip-ava',isVip(u));
  /* рамка задаётся атрибутом (значение с кавычками безопаснее через style) */
  if(u&&u.avatar){
    const img=document.createElement('img');
    img.alt=u.name||u.username||'';
    img.loading='lazy';
    img.decoding='async';
    img.onerror=function(){
      /* битая/удалённая картинка — откатываемся на букву, а не на пустой круг */
      const parent=img.parentNode; if(!parent)return;
      parent.innerHTML='';
      parent.textContent=initial((u&&u.name)||(u&&u.username)||'?');
    };
    img.src=u.avatar;
    el.appendChild(img);
  } else el.textContent=initial((u&&(u.name||u.username))||'?');
}
/* Ищем чат по username, а если не нашли — по отображаемому имени.
   Карточка профиля и список иногда передают name (wecaewa) вместо
   username (asccax), и тогда open chat искал неверный chatId. */
function findChat(u){
  if(!u) return undefined;
  let c=chats.find(c=>c.username===u);
  if(c) return c;
  const low=String(u).toLowerCase();
  return chats.find(c=>(c.name||'').toLowerCase()===low || (c.username||'').toLowerCase()===low);
}
/* Открытие чата: если пришло отображаемое имя, приводим к username. */
function resolveChatUser(u){
  if(!u) return u;
  if(String(u).startsWith('group:') || u===BROADCAST) return u;
  const c=chats.find(c=>c.username===u);
  if(c) return c.username;
  const low=String(u).toLowerCase();
  const byName=chats.find(c=>(c.name||'').toLowerCase()===low);
  if(byName) return byName.username;
  return u;
}

/* ---------- Карточка профиля (клик по нику/аве) ---------- */
function openUserProfile(username){
  if(!username || username===BROADCAST || String(username).startsWith('group:')) return;
  if(me && username===me.username){ openMyProfile(); return; }
  socket.emit('user profile', username, (res)=>{
    if(!res||!res.ok){ dgAlert((res&&res.error)||'Не удалось открыть профиль'); return; }
    renderUserProfile(res.user);
  });
}
function renderUserProfile(u){
  const old=document.querySelector('.up-overlay'); if(old) old.remove();
  const o=document.createElement('div'); o.className='dg-overlay up-overlay';
  const c=document.createElement('div'); c.className='up-card';

  /* Баннер: картинка/гиф или градиент */
  const ban=document.createElement('div'); ban.className='up-banner';
  if(u.banner){ const im=document.createElement('img'); im.src=u.banner; im.alt=''; ban.appendChild(im); }
  const xb=document.createElement('button'); xb.className='up-close';
  xb.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  ban.appendChild(xb); c.appendChild(ban);

  /* Аватарка живёт вне прокручиваемого тела — рамка не обрезается никогда */
  const avaRow=document.createElement('div'); avaRow.className='up-ava-row';
  const ava=document.createElement('div'); ava.className='avatar up-ava';
  ava.style.background=avaColor(u.username); ava.style.color='#fff';
  setAvatar(ava,u);
  /* Показываем рамку аватарки как в списке чатов */
  if(u.frame){
    ava.classList.add('has-frame');
    ava.style.setProperty('--frame-src','url("'+u.frame+'")');
  }
  if(u.online){ const dot=document.createElement('span'); dot.className='up-ava-on'; ava.appendChild(dot); }
  avaRow.appendChild(ava);
  c.appendChild(avaRow);

  const body=document.createElement('div'); body.className='up-body';

  const nm=document.createElement('div'); nm.className='up-name';
  nm.innerHTML=nameHtml(u,u.name)+' '+badgesFor(u);
  body.appendChild(nm);
  const lg=document.createElement('div'); lg.className='up-login'; lg.textContent='@'+u.username;
  body.appendChild(lg);
  if(u.bio){ const bio=document.createElement('div'); bio.className='up-bio'; bio.textContent=u.bio; body.appendChild(bio); }
  const meta=document.createElement('div'); meta.className='up-meta';
  meta.textContent=(u.online?'в сети':(u.lastSeen?'был(а) недавно':'не в сети'))+
    (u.friends!=null?' · '+u.friends+' '+plural(u.friends,['друг','друга','друзей']):'');
  body.appendChild(meta);

  /* Действия: написать / добавить в друзья */
  const acts=document.createElement('div'); acts.className='up-actions';
  if(u.isFriend){
    const b=document.createElement('button'); b.className='up-btn primary';
    b.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3 8.7 8.7 0 0 1-3.9-.9L3 21l2.1-5.4a8.1 8.1 0 0 1-.9-3.7A8.4 8.4 0 0 1 12.5 3a8.4 8.4 0 0 1 8.5 8.5z"/></svg>Написать';
    b.onclick=()=>{ o.remove(); openChat(u.username); };
    acts.appendChild(b);
  } else {
    const b=document.createElement('button'); b.className='up-btn primary';
    b.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>В друзья';
    b.onclick=()=>{
      socket.emit('add friend',u.username,(r)=>{
        if(r&&r.ok){ o.remove(); dgAlert('@'+u.username+' добавлен(а) в друзья','Готово'); loadChats(); }
        else dgAlert((r&&r.error)||'Не удалось добавить');
      });
    };
    acts.appendChild(b);
  }
  body.appendChild(acts);
  c.appendChild(body);

  let done=false;
  function finish(){ if(done)return; done=true; o.remove(); }
  xb.onclick=finish;
  o.addEventListener('mousedown',(e)=>{ if(e.target===o)finish(); });
  document.addEventListener('keydown',function esc(e){ if(e.key==='Escape'){ finish(); document.removeEventListener('keydown',esc); } });
  o.appendChild(c); document.body.appendChild(o);
}

/* Открыть свой профиль на редактирование (из клика по себе) */
function openMyProfile(){
  if(typeof $('#profileBtn').onclick==='function') $('#profileBtn').onclick();
  else $('#profileModal').classList.add('active');
}
function verifiedSvg(size){ return '<span class="verified-wrap" tabindex="0" aria-label="Верифицирован"><svg class="verified" width="'+(size||14)+'" height="'+(size||14)+'" viewBox="0 0 24 24" fill="#38bdf8"><path d="M12 2 9.6 4.4 6.3 4l-.9 3.2L2.6 9l1.4 3-1.4 3 2.8 1.8.9 3.2 3.3-.4L12 22l2.4-2.4 3.3.4.9-3.2 2.8-1.8-1.4-3 1.4-3-2.8-1.8-.9-3.2-3.3.4z"/><path d="m9 12 2 2 4-4" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'; }
function rootBadge(){ return '<span class="root-badge">ROOT</span>'; }
function badgesFor(u){ let h=''; if(u.verified) h+=verifiedSvg(14); if(u.role==='root') h+=rootBadge(); return h; }
function isRoot(){ return me && me.role==='root'; }

/* ---------- Автовход ---------- */
socket.on('connect',()=>{
  if(token&&!me){
    socket.emit('auto login',{token},async(res)=>{
      if(res&&res.ok) enter(res);
      else if(res&&res.error){ await dgAlert(res.error); token=null; localStorage.removeItem(TOKEN_KEY); }
      else { token=null; localStorage.removeItem(TOKEN_KEY); }
    });
  }
});
socket.on('force logout',async(p)=>{
  token=null; localStorage.removeItem(TOKEN_KEY);
  resetToAuth();
  await dgAlert((p&&p.reason)||'Аккаунт заблокирован');
});
function resetToAuth(){
  me=null; chats=[]; adminUsers=[]; active=null; adminMode=false; replyTo=null; updateReplyBar();
  Object.keys(store).forEach(k=>delete store[k]);
  $('#profileModal').classList.remove('active');
  $('#chatWrap').classList.remove('active'); $('#empty').style.display='flex';
  $('#app').classList.remove('active'); $('#auth').style.display='flex';
  switchTab('loginForm','tabLogin');
}

/* ---------- Вкладки входа ---------- */
function switchTab(formId,tabId){
  $('#loginForm').classList.toggle('active',formId==='loginForm');
  $('#regForm').classList.toggle('active',formId==='regForm');
  $('#rootForm').classList.toggle('active',formId==='rootForm');
  $('#tabLogin').classList.toggle('active',tabId==='tabLogin');
  $('#tabReg').classList.toggle('active',tabId==='tabReg');
  $('#tabRoot').classList.toggle('active',tabId==='tabRoot');
  $('#tabRoot').classList.toggle('root-active',tabId==='tabRoot');
  $('#loginErr').textContent=''; $('#regErr').textContent=''; $('#rootErr').textContent='';
}
$('#tabLogin').onclick=()=>switchTab('loginForm','tabLogin');
$('#tabReg').onclick=()=>switchTab('regForm','tabReg');
$('#tabRoot').onclick=()=>switchTab('rootForm','tabRoot');

/* ---------- Вход: привязка к submit + клик по кнопке + Enter ---------- */
function bindAuth(formId,btnText,send){
  let last=0;
  const go=()=>{ const n=Date.now(); if(n-last<400)return; last=n; send(); };
  const f=$(formId);
  if(f){
    f.addEventListener('submit',(e)=>{e.preventDefault();go();});
    f.querySelectorAll('button').forEach((b)=>{
      if(b.dataset.authBound)return; b.dataset.authBound='1';
      b.addEventListener('click',(e)=>{ if(b.type!=='submit')e.preventDefault(); go(); });
    });
    f.addEventListener('keydown',(e)=>{ if(e.key==='Enter'){ e.preventDefault(); go(); } });
  }
  document.querySelectorAll('button').forEach((b)=>{
    const t=(b.textContent||'').trim().toLowerCase();
    if(t===btnText&&!b.dataset.authBound){
      b.dataset.authBound='1';
      b.addEventListener('click',(e)=>{ e.preventDefault(); go(); });
    }
  });
  if(!f)console.warn('[Darkgram] не найдена форма '+formId);
}
bindAuth('#loginForm','войти',()=>socket.emit('login',{username:$('#loginUser').value,password:$('#loginPass').value},async(res)=>{
  if(res&&res.ok){ enter(res); return; }
  if(res&&res.need2fa){
    const code=await dgPrompt('Введите 6-значный код из приложения-аутентификатора',{title:'Двухфакторная защита',input:true,okText:'Войти',validate:v=>/^\d{6}$/.test(v.trim())?'Введите 6 цифр':null});
    if(code===null){ $('#loginErr').textContent=''; return; }
    socket.emit('2fa login',{code:code.trim(),temp:res.temp},(r2)=>{
      if(r2&&r2.ok) enter(r2); else $('#loginErr').textContent=(r2&&r2.error)||'Неверный код';
    });
    return;
  }
  $('#loginErr').textContent=(res&&res.error)||'Ошибка входа';
}));
bindAuth('#rootForm','войти как root',()=>socket.emit('login',{username:$('#rootUser').value,password:$('#rootPass').value},async(res)=>{
  if(res&&res.ok){ enter(res); return; }
  if(res&&res.need2fa){
    const code=await dgPrompt('Введите 6-значный код из приложения-аутентификатора',{title:'Двухфакторная защита',input:true,okText:'Войти',validate:v=>/^\d{6}$/.test(v.trim())?'Введите 6 цифр':null});
    if(code===null){ $('#rootErr').textContent=''; return; }
    socket.emit('2fa login',{code:code.trim(),temp:res.temp},(r2)=>{
      if(r2&&r2.ok) enter(r2); else $('#rootErr').textContent=(r2&&r2.error)||'Неверный код';
    });
    return;
  }
  $('#rootErr').textContent=(res&&res.error)||'Ошибка входа';
}));
bindAuth('#regForm','зарегистрироваться',()=>socket.emit('register',{name:$('#regName').value,username:$('#regUser').value,password:$('#regPass').value},(res)=>{ if(res&&res.ok)enter(res); else $('#regErr').textContent=(res&&res.error)||'Ошибка регистрации'; }));
socket.on('connect',()=>console.log('[Darkgram] связь с сервером установлена'));

function enter(r){
  me=r.me;
  token=r.token; localStorage.setItem(TOKEN_KEY,token);
  /* Доступ для доп. модулей (E2EE и др.) */
  try{
    window.__dgStore=store;
    Object.defineProperty(window,'__dgActive',{get:()=>active,configurable:true});
    window.dgRenderMessages=renderMessages;
    window.dgFindChat=findChat;
    window.__dgMe=()=>me;
    document.dispatchEvent(new CustomEvent('darkgram:logged-in',{detail:{me:me}}));
  }catch(e){}
  $('#auth').style.display='none'; $('#app').classList.add('active');
  renderMeName();
  $('#meUser').textContent='@'+me.username;
  $('#meBadges').innerHTML=badgesFor(me);
  setAvatar($('#meAva'),me);
  $('#sideTabs').style.display=isRoot()?'flex':'none';
  setAdminMode(false);
  loadChats();
  if(isRoot()) loadAdminUsers();
}

function loadChats(cb){ socket.emit('load chats',(res)=>{ if(res&&res.ok){chats=res.chats;renderChats();if(cb)cb();} }); }

/* ---------- Обновления от сервера ---------- */
socket.on('presence',(p)=>{
  const c=findChat(p.username); if(c)c.online=p.online;
  const u=adminUsers.find(x=>x.username===p.username); if(u)u.online=p.online;
  renderChats(); renderAdminUsers(); if(active===p.username)renderHeader(); });
socket.on('profile updated',(u)=>{
  if(u.username===me.username){
    me=Object.assign({},me,u);
    renderMeName();
    $('#meBadges').innerHTML=badgesFor(me);
    setAvatar($('#meAva'),me);
    /* Если открыта модалка профиля — обновляем и большое превью */
    if($('#profileModal') && $('#profileModal').classList.contains('active')) paintAvatarEdit();
  }
  const c=findChat(u.username);
  if(c){ Object.assign(c,{name:u.name,avatar:u.avatar,bio:u.bio,verified:u.verified,role:u.role}); renderChats(); if(active===u.username)renderHeader(); }
  const a=adminUsers.find(x=>x.username===u.username);
  if(a){ Object.assign(a,{name:u.name,avatar:u.avatar,verified:u.verified,role:u.role,banned:u.banned}); renderAdminUsers(); }
});
socket.on('chats changed',()=>loadChats());
socket.on('admin users changed',({users})=>{ adminUsers=users||[]; renderAdminUsers(); });

/* ---------- Вкладки сайдбара ---------- */
$('#tabChats').onclick=()=>setAdminMode(false);
$('#tabUsers').onclick=()=>setAdminMode('users');
const _tabReportsEl = $('#tabReports');
if (_tabReportsEl) _tabReportsEl.onclick=()=>setAdminMode('reports');
function setAdminMode(v){
  // v: false/'chats' — чаты, 'users' — пользователи, 'reports' — жалобы
  const mode = (v===true||v==='users') ? 'users' : (v==='reports' ? 'reports' : 'chats');
  adminMode = mode !== 'chats';
  if (typeof adminTab !== 'undefined') adminTab = mode;
  $('#tabChats').classList.toggle('active',mode==='chats');
  $('#tabUsers').classList.toggle('active',mode==='users');
  if (_tabReportsEl) _tabReportsEl.classList.toggle('active',mode==='reports');
  $('#chatList').style.display=mode==='chats'?'block':'none';
  $('#userList').style.display=mode==='users'?'block':'none';
  const rl=$('#reportList'); if(rl) rl.style.display=mode==='reports'?'block':'none';
  const as=$('#adminStats');
  if(as){ const show = mode==='users'; as.style.display=show?'grid':'none'; if(!show)as.innerHTML=''; }
  $('#addBtn').style.display=mode==='chats'?'flex':'none';
  if(mode==='users') loadAdminUsers();
  if(mode==='reports') loadReports();
}
function loadAdminUsers(){ socket.emit('admin users',(res)=>{ if(res&&res.ok){adminUsers=res.users;canRevokeRoot=!!res.canRevokeRoot;renderAdminUsers();} }); }

/* ---------- Список чатов ---------- */
let searchMsgs=[],searchTimer=null;
function runSearch(){
  const q=($('#search').value||'').trim();
  if(!q){ searchMsgs=[]; renderChats(); return; }
  socket.emit('search messages',q,(res)=>{ if(res&&res.ok){ searchMsgs=res.messages||[]; renderChats(); } });
}
$('#search').addEventListener('input',()=>{
  renderChats(); renderAdminUsers();
  clearTimeout(searchTimer);
  searchTimer=setTimeout(runSearch,300);
});
function highlight(text,q){
  text=text||''; const i=text.toLowerCase().indexOf(q.toLowerCase());
  if(i<0)return esc(text.slice(0,60));
  const cut=i>0;
  const before=text.slice(Math.max(0,i-40),i), hit=text.slice(i,i+q.length), after=text.slice(i+q.length,i+q.length+80);
  return (cut?'…':'')+esc(before)+'<mark>'+esc(hit)+'</mark>'+esc(after);
}
/* ---------- Статистика для root ---------- */
function renderAdminStats(){
  const box=$('#adminStats');
  if(!box) return;
  socket.emit('admin stats',(r)=>{
    if(!r||!r.ok){ box.style.display='none'; return; }
    const s=r.stats||{};
    box.style.display='grid';
    box.className='admin-stats';
    const cells=[
      ['Пользователей',s.users],
      ['Сейчас в сети',s.onlineNow],
      ['Сообщений всего',s.msgTotal],
      ['Сообщений за сутки',s.msgDay],
      ['Групп',s.groups],
      ['С аватаркой',s.avatars],
    ];
    box.innerHTML=cells.map(([k,v])=>
      '<div class="as-cell"><div class="as-val">'+(v==null?'—':esc(String(v)))+'</div><div class="as-lab">'+esc(k)+'</div></div>'
    ).join('');
  });
}
function renderAdminUsers(){
  if(!adminMode)return;
  try{ renderAdminStats(); }catch(e){}
  const q=($('#search').value||'').trim().toLowerCase().replace(/^@/,'');
  const list=$('#userList'); list.innerHTML='';
  const shown=adminUsers.filter(u=>!q||u.name.toLowerCase().includes(q)||u.username.includes(q));
  for(const u of shown){
    const item=document.createElement('div'); item.className='user-item';
    const av=document.createElement('div'); av.className='avatar'; setAvatar(av,u);
    const body=document.createElement('div'); body.className='ci-body';
    const nm=document.createElement('div'); nm.className='ci-name';
    nm.innerHTML=nameHtml(u,u.name)+' '+badgesFor(u); nm.title=u.name;
    const un=document.createElement('div'); un.className='ci-last'; un.textContent='@'+u.username; un.title='@'+u.username;
    const st=document.createElement('div'); st.className='ci-last';
    st.textContent=u.banned?'заблокирован':(u.online?'в сети':(u.lastSeen?'был(а) недавно':'не в сети'));
    if(u.banned)st.style.color='var(--danger)'; else if(u.online)st.style.color='var(--green)';
    body.appendChild(nm); body.appendChild(un); body.appendChild(st);
    const acts=document.createElement('div'); acts.className='ui-actions';
    /* Выдать оформление ника: цвет + корона (доступно всем, включая root) */
    acts.appendChild(adminBtn('Ник: цвет и корона',''+(u.nickColor||u.crown?'on-root':''),
      '<path d="M2 8l4 3 6-7 6 7 4-3-2 12H4z"/><path d="M4 20h16"/>',async()=>{
      const res=await dgNickStyle(u);
      if(!res) return;
      socket.emit('admin action',{username:u.username,action:'set_style',nickColor:res.color,crown:res.crown},(r)=>{
        if(r&&!r.ok)dgAlert(r.error);
        else loadAdminUsers();
      });
    }));
    if(u.nickColor||u.crown){
      acts.appendChild(adminBtn('Снять ник-стиль','',
        '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',async()=>{
        socket.emit('admin action',{username:u.username,action:'reset_style'},(r)=>{
          if(r&&!r.ok)dgAlert(r.error); else loadAdminUsers();
        });
      }));
    }
    if(u.role!=='root'){
      acts.appendChild(adminBtn('Галочка',u.verified?'on-verify':'',
        '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 5-5"/>',async()=>{
        if(await dgConfirm((u.verified?'Снять':'Выдать')+' галочку у @'+u.username+'?',{title:'Верификация',icon:'<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 5-5"/>',okText:u.verified?'Снять':'Выдать'}))
          socket.emit('admin action',{username:u.username,action:u.verified?'unverify':'verify'},(r)=>{ if(r&&!r.ok)dgAlert(r.error); });
      }));
      acts.appendChild(adminBtn('Сменить пароль','',
        '<rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/><circle cx="16" cy="15.5" r="1"/>',async()=>{
        const p=await dgPrompt('Новый пароль для @'+u.username,{title:'Смена пароля',
          icon:'<rect x="4" y="11" width="16" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/><circle cx="16" cy="15.5" r="1"/>',
          placeholder:'минимум 4 символа',password:true,okText:'Сменить',
          validate:v=>v.trim().length<4?'Пароль должен быть минимум 4 символа':null});
        if(p===null)return;
        if(await dgConfirm('Сменить пароль для @'+u.username+'? Пользователь будет выкинут из аккаунта и должен войти заново.',{title:'Смена пароля',okText:'Сменить'}))
          socket.emit('admin action',{username:u.username,action:'set_password',password:p.trim()},(r)=>{
            if(r&&!r.ok)dgAlert(r.error);
            if(r&&r.ok)dgAlert('Пароль для @'+u.username+' изменён');
          });
}));
      acts.appendChild(adminBtn('Root-права','',
        '<path d="M3 8l4 4 5-7 5 7 4-4v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',async()=>{
        if(await dgConfirm('Выдать права root пользователю @'+u.username+'?',{title:'Root-права',icon:'<path d="M3 8l4 4 5-7 5 7 4-4v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',danger:true,okText:'Выдать'}))
          socket.emit('admin action',{username:u.username,action:'make_root'},(r)=>{ if(r&&!r.ok)dgAlert(r.error); });
      }));
      acts.appendChild(adminBtn(u.banned?'Разблокировать':'Заблокировать',u.banned?'':'on-ban',
        '<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',async()=>{
        const act=u.banned?'unban':'ban';
        if(await dgConfirm((u.banned?'Разблокировать':'Заблокировать')+' аккаунт @'+u.username+'?',{title:'Блокировка',icon:'<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',danger:!u.banned,okText:u.banned?'Разблокировать':'Заблокировать'}))
          socket.emit('admin action',{username:u.username,action:act},(r)=>{ if(r&&!r.ok)dgAlert(r.error); });
      }));
      acts.appendChild(adminBtn('Удалить аккаунт','on-ban',
        '<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/>',async()=>{
        const w=await dgPrompt('Удалить аккаунт @'+u.username+' НАВСЕГДА? Введите слово УДАЛИТЬ для подтверждения.',{title:'Удаление аккаунта',danger:true,okText:'Удалить',placeholder:'УДАЛИТЬ',
          validate:v=>v.trim()==='УДАЛИТЬ'?null:'Введите слово УДАЛИТЬ заглавными буквами'});
        if(w===null)return;
        socket.emit('admin action',{username:u.username,action:'delete_user'},(r)=>{
          if(r&&!r.ok)dgAlert(r.error);
          if(r&&r.ok)dgAlert('Аккаунт @'+u.username+' удалён вместе с перепиской');
        });
      }));
    } else {
      const tag=document.createElement('span'); tag.className='root-badge'; tag.textContent='ADMIN';
      acts.appendChild(tag);
      if(canRevokeRoot && u.username !== me.username){
        acts.appendChild(adminBtn('Снять root','',
          '<path d="M3 8l4 4 5-7 5 7 4-4v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',async()=>{
          if(await dgConfirm('Забрать права root у @'+u.username+'?',{title:'Снятие root',icon:'<path d="M3 8l4 4 5-7 5 7 4-4v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',danger:true,okText:'Забрать'}))
            socket.emit('admin action',{username:u.username,action:'revoke_root'},(r)=>{ if(r&&!r.ok)dgAlert(r.error); });
        }));
      }
    }
    item.appendChild(av); item.appendChild(body); item.appendChild(acts);
    list.appendChild(item);
  }
  if(!shown.length){
    const empty=document.createElement('div'); empty.className='ci-last'; empty.style.padding='16px';
    empty.textContent='Ничего не найдено';
    list.appendChild(empty);
  }
}
/* Выбор оформления ника: цвет + корона. Возвращает {color,crown} или null */
const NICK_PALETTE=['','#fbbf24','#f97316','#ef4444','#ec4899','#a855f7','#8b5cf6','#6366f1',
  '#3b82f6','#06b6d4','#10b981','#84cc16','#22c55e','#f43f5e','#eab308','#ffffff'];
function dgNickStyle(u){
  return new Promise((resolve)=>{
    let color=(u&&u.nickColor)||'';
    let crown=!!(u&&(u.crown||isVip(u)));
    const o=document.createElement('div'); o.className='dg-overlay';
    const c=document.createElement('div'); c.className='dg-card';
    let html='<div class="dg-title"><div class="dg-ico">'+
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8l4 3 6-7 6 7 4-3-2 12H4z"/><path d="M4 20h16"/></svg>'+
      '</div><span>Оформление ника</span></div>';
    html+='<div class="dg-msg">@'+esc(u.username)+'</div>';
    html+='<div class="ns-preview" id="nsPreview"></div>';
    html+='<div class="ns-label">Цвет ника</div><div class="ns-colors" id="nsColors">';
    for(const col of NICK_PALETTE){
      html+='<button type="button" class="ns-swatch'+(col===''?' ns-none':'')+(color===col?' sel':'')+'" data-col="'+col+'"'+
        (col?' style="background:'+col+'"':'')+' title="'+(col||'Без цвета')+'"></button>';
    }
    html+='</div>';
    html+='<label class="ns-check"><input type="checkbox" id="nsCrown"'+(crown?' checked':'')+'><span>Корона (ADMIN)</span></label>';
    html+='<div class="dg-btns"><button class="dg-btn dg-cancel">Отмена</button>'+
      '<button class="dg-btn dg-ok">Применить</button></div>';
    c.innerHTML=html; o.appendChild(c); document.body.appendChild(o);
    const prev=c.querySelector('#nsPreview');
    function paint(){
      const name=esc(u.name||u.username);
      prev.innerHTML=nameHtml({username:u.username,name:u.name,nickColor:color,crown:crown},name);
    }
    paint();
    c.querySelector('#nsColors').addEventListener('click',(e)=>{
      const b=e.target.closest('.ns-swatch'); if(!b) return;
      color=b.dataset.col||'';
      c.querySelectorAll('.ns-swatch').forEach(s=>s.classList.toggle('sel',(s.dataset.col||'')===color));
      paint();
    });
    c.querySelector('#nsCrown').addEventListener('change',(e)=>{ crown=e.target.checked; paint(); });
    let done=false;
    function finish(v){ if(done)return; done=true; o.remove(); resolve(v); }
    c.querySelector('.dg-ok').onclick=()=>finish({color,crown});
    c.querySelector('.dg-cancel').onclick=()=>finish(null);
    o.addEventListener('mousedown',(e)=>{ if(e.target===o)finish(null); });
    c.addEventListener('keydown',(e)=>{ if(e.key==='Escape'){ e.preventDefault(); finish(null); } });
  });
}
function adminBtn(title,cls,paths,onClick){
  const b=document.createElement('button'); b.title=title; if(cls)b.className=cls;
  b.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
  b.onclick=onClick; return b;
}

/* ---------- Жалобы (root) ---------- */
function loadReports(){
  const list=$('#reportList');
  if(!list) return;
  list.innerHTML='<div class="ci-last" style="padding:16px">Загрузка…</div>';
  socket.emit('reports list',(r)=>{
    list.innerHTML='';
    if(!r||!r.ok){
      const e=document.createElement('div'); e.className='ci-last'; e.style.padding='16px';
      e.textContent=(r&&r.error)||'Не удалось загрузить жалобы';
      list.appendChild(e); return;
    }
    const arr=r.reports||[];
    if(!arr.length){
      const e=document.createElement('div'); e.className='ci-last'; e.style.padding='16px';
      e.textContent='Открытых жалоб нет';
      list.appendChild(e); return;
    }
    for(const rep of arr){
      const card=document.createElement('div'); card.className='report-card';
      const head=document.createElement('div'); head.className='report-head';
      head.innerHTML='<b>@'+esc(rep.from||'—')+'</b> <span class="gm-sub">пожаловался @'+esc(rep.by||'—')+'</span>';
      const txt=document.createElement('div'); txt.className='report-text';
      txt.textContent=rep.text||(rep.img?'(картинка)':'(пусто)');
      const why=document.createElement('div'); why.className='gm-sub';
      why.textContent='Причина: '+(rep.reason||'без причины');
      const acts=document.createElement('div'); acts.className='report-acts';
      const mk=(label,cls,action)=>{
        const b=document.createElement('button'); b.className='gm-btn '+(cls||''); b.textContent=label;
        b.onclick=()=>{
          socket.emit('report resolve',{id:rep.id,action},(res)=>{
            if(res&&res.ok) loadReports();
            else dgAlert((res&&res.error)||'Не удалось');
          });
        };
        return b;
      };
      acts.appendChild(mk('Отклонить','', 'dismiss'));
      acts.appendChild(mk('Удалить сообщение','danger','delete'));
      acts.appendChild(mk('Забанить автора','danger','ban'));
      card.appendChild(head); card.appendChild(txt); card.appendChild(why); card.appendChild(acts);
      list.appendChild(card);
    }
  });
}

/* ---------- Выравнивание шапок и отступ сообщений ---------- */
function headerOf(aSel,bSel){
  const ea=document.querySelector(aSel); if(!ea)return null;
  let el=ea;
  while(el){
    if(el.querySelector&&el.querySelector(bSel)) return el;
    el=el.parentElement;
  }
  return null;
}
function alignHeaders(){
  const left=headerOf('#meName','#meAva'), right=headerOf('#chName','#chAva');
  if(!left||!right)return;
  for(const h of [left,right]){ h.style.paddingTop=''; h.style.paddingBottom=''; }
  const hl=left.getBoundingClientRect().height, hr=right.getBoundingClientRect().height;
  const diff=Math.round(hl-hr);
  if(Math.abs(diff)<2)return;
  const taller=diff>0?left:right, d=Math.abs(diff);
  const cs=getComputedStyle(taller);
  taller.style.paddingTop=Math.max(0,(parseFloat(cs.paddingTop)||0)-d/2)+'px';
  taller.style.paddingBottom=Math.max(0,(parseFloat(cs.paddingBottom)||0)-d/2)+'px';
}
function padMessages(){
  const box=document.querySelector('#messages'); if(!box)return;
  const head=headerOf('#chName','#chAva');
  if(!head){ box.style.paddingTop=''; return; }
  const hr=head.getBoundingClientRect(), br=box.getBoundingClientRect();
  box.style.paddingTop=Math.max(0,hr.bottom-br.top+12)+'px';
}
window.addEventListener('resize',()=>{ alignHeaders(); padMessages(); });

/* ---------- Открытие чата ---------- */
function closeChat(){
  active=null; replyTo=null; updateReplyBar();
  $('#chatWrap').classList.remove('active');
  $('#empty').style.display='flex';
  const app=$('#app'); if(app) app.classList.remove('mobile-chat-open');
  renderChats();
  try{ window.dispatchEvent(new Event('darkgram:chat-changed')); }catch(e){}
}
function openChat(username,scrollId){
  username=resolveChatUser(username);
  active=username; replyTo=null; updateReplyBar();
  try{ window.dispatchEvent(new Event('darkgram:chat-changed')); }catch(e){}
  $('#empty').style.display='none';
  $('#chatWrap').classList.add('active');
  /* На телефоне чат обязан открыться на весь экран — неважно,
     тапом по списку его открыли, из поиска или по уведомлению. */
  const appEl=document.getElementById('app');
  if(appEl && window.matchMedia && window.matchMedia('(max-width: 768px)').matches){
    appEl.classList.add('mobile-chat-open');
  }
  const c=findChat(username); if(c)c.unread=0;
  renderChats(); renderHeader(); updateComposer(); $('#typing').textContent='';
  /* Расшифровка уже загруженной истории (E2EE) */
  if(window.DG && typeof window.DG.decryptAll==='function'){
    try{ window.DG.decryptAll(); }catch(e){}
  }
  /* Если ответ не пришёл или пришла ошибка — это не «пустой чат», а сбой
     связи/сессии. Молча оставлять пустую ленту нельзя: пробуем тихо
     восстановить сессию и перезапросить историю один раз. */
  function openHistory(attempt){
    const done=(res)=>{
      if(res&&res.ok){ store[username]=res.messages||[]; if(active===username) renderMessages(scrollId); return; }
      if(attempt<1 && res&&/войд|сесси/i.test(String(res.error||''))){
        const tk=token||localStorage.getItem(TOKEN_KEY)||'';
        if(tk){
          socket.emit('auto login',{token:tk},(r)=>{
            if(r&&r.ok){ token=r.token||tk; localStorage.setItem(TOKEN_KEY,token); openHistory(attempt+1); }
          });
          return;
        }
      }
      /* Реальная ошибка или пустой ответ — показываем, а не оставляем
         пустую ленту без объяснения (раньше это выглядело как «пустой чат»). */
      if(res&&res.error){ dgAlert(res.error); return; }
      if(!res){ dgAlert('История не загрузилась — проверьте соединение'); }
    };
    if(username===BROADCAST) socket.emit('open broadcast',done);
    else socket.emit('open chat',username,done);
  }
  openHistory(0);
}
function actionBtn(title,paths,onClick){
  const b=document.createElement('button'); b.className='act-btn'; b.title=title;
  b.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
  /* Передаём кнопку и событие: некоторым обработчикам (реакции) нужен якорь */
  b.onclick=(e)=>{ e.stopPropagation(); onClick(e, b); };
  return b;
}
function jumpTo(id){
  const msgs=store[active]||[];
  const hit=msgs.some(m=>String(m._id)===String(id));
  if(!hit){
    /* Сообщения ещё нет в загруженной ленте — подтягиваем историю чата
       и пробуем перейти снова, когда она придёт. */
    const target=active;
    if(!target) return;
    if(target===BROADCAST){
      socket.emit('open broadcast',(res)=>{ if(res&&res.ok){ store[BROADCAST]=res.messages; renderMessages(id); } });
    } else {
      socket.emit('open chat',target,(res)=>{ if(res&&res.ok){ store[target]=res.messages; if(active===target) renderMessages(id); } });
    }
    return;
  }
  renderMessages(id);
}

/* ---------- Медиа чата ---------- */
function openMediaModal(){
  if(!active) return;
  const modal=$('#mediaModal'), grid=$('#mediaGrid'), sub=$('#mediaSub');
  if(!modal||!grid) return;
  grid.innerHTML='';
  sub.textContent='Загрузка…';
  const msgs=store[active]||[];
  const imgs=msgs.filter(m=>m&&m.img);
  sub.textContent=imgs.length?('Картинок: '+imgs.length):'В этом чате пока нет картинок';
  for(const m of imgs){
    const cell=document.createElement('div');
    cell.className='media-cell';
    const img=document.createElement('img');
    img.src=m.img; img.loading='lazy'; img.alt='';
    img.onclick=()=>window.open(m.img,'_blank');
    cell.appendChild(img);
    grid.appendChild(cell);
  }
  if(!imgs.length){
    const em=document.createElement('div');
    em.className='media-empty';
    em.textContent='Здесь появятся фото из переписки';
    em.style.gridColumn='1 / -1';
    grid.appendChild(em);
  }
  modal.classList.add('active');
}
(function(){
  const mb=$('#mediaBtn');
  if(mb) mb.onclick=()=>openMediaModal();
  const mc=$('#mediaClose');
  if(mc) mc.onclick=()=>{ const m=$('#mediaModal'); if(m)m.classList.remove('active'); };
})();

/* ---------- Экспорт переписки ---------- */
(function(){
  const btn=$('#exportChatBtn');
  if(!btn) return;
  btn.onclick=()=>{
    if(!active){ dgAlert('Откройте чат, который нужно сохранить'); return; }
    socket.emit('export chat',{chatId:active},(r)=>{
      if(!r||!r.ok){ dgAlert((r&&r.error)||'Не удалось экспортировать'); return; }
      try{
        const data=JSON.stringify({title:r.title,exportedAt:r.exportedAt,count:r.count,messages:r.messages},null,2);
        const blob=new Blob([data],{type:'application/json'});
        const url=URL.createObjectURL(blob);
        const a=document.createElement('a');
        a.href=url;
        a.download='darkgram-'+(r.title||'chat').replace(/[^\w\-]+/g,'_')+'-'+Date.now()+'.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),3000);
      }catch(e){ dgAlert('Не удалось сохранить файл'); }
    });
  };
})();

/* ---------- Реакции: выбор эмодзи ---------- */
const REACTIONS=['❤️','🔥','😂','👍','😮','😢','🎉'];
let reactPicker=null, reactBackdrop=null;
function closeReactPicker(){
  if(reactPicker){ try{reactPicker.remove();}catch(e){} reactPicker=null; }
  if(reactBackdrop){ try{reactBackdrop.remove();}catch(e){} reactBackdrop=null; }
}
function showReactPicker(m, anchor){
  closeReactPicker();
  reactBackdrop=document.createElement('div');
  reactBackdrop.className='sel-backdrop';
  reactBackdrop.style.zIndex='9001';
  reactBackdrop.addEventListener('click',closeReactPicker);
  document.body.appendChild(reactBackdrop);

  reactPicker=document.createElement('div');
  reactPicker.className='react-picker';
  for(const e of REACTIONS){
    const b=document.createElement('button');
    b.textContent=e;
    b.onclick=(ev)=>{ ev.stopPropagation(); closeReactPicker(); socket.emit('react message',{id:m._id,emoji:e},(r)=>{ if(r&&!r.ok)dgAlert(r.error); }); };
    reactPicker.appendChild(b);
  }
  document.body.appendChild(reactPicker);
  let r=null; try{ r=anchor.getBoundingClientRect(); }catch(e){}
  const pr=reactPicker.getBoundingClientRect();
  let left=(r?r.left:innerWidth/2)-pr.width/2;
  let top=(r?r.top:innerHeight/2)-pr.height-8;
  if(top<8) top=(r?r.bottom:innerHeight/2)+8;
  left=Math.max(8,Math.min(left,innerWidth-pr.width-8));
  top=Math.max(8,Math.min(top,innerHeight-pr.height-8));
  reactPicker.style.left=left+'px';
  reactPicker.style.top=top+'px';
}

/* ---------- Файлы в сообщении ---------- */
function fmtSize(n){
  n=Number(n)||0;
  if(n<1024) return n+' Б';
  if(n<1024*1024) return (n/1024).toFixed(1)+' КБ';
  return (n/1024/1024).toFixed(1)+' МБ';
}
function buildFileRow(m){
  const row=document.createElement('div');
  row.className='file-row';
  const fi=document.createElement('span');
  fi.className='fi';
  fi.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>';
  const nm=document.createElement('span');
  nm.className='fname';
  nm.textContent=m.fileName||String(m.file||'').split('/').pop();
  nm.title=nm.textContent;
  const sz=document.createElement('span');
  sz.className='fsize';
  sz.textContent=m.fileSize?fmtSize(m.fileSize):'';
  row.appendChild(fi); row.appendChild(nm);
  if(m.fileSize) row.appendChild(sz);
  row.onclick=(e)=>{ e.stopPropagation(); window.open(m.file,'_blank'); };
  return row;
}

/* ---------- Упоминания @username ---------- */
function decorateMentions(el){
  if(!el) return;
  const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,null);
  const nodes=[];
  while(walk.nextNode()){
    const n=walk.currentNode;
    if(n.parentNode&&n.parentNode.nodeType===1&&!n.parentNode.closest('.mention')) nodes.push(n);
  }
  for(const n of nodes){
    const t=n.nodeValue;
    if(!t||t.indexOf('@')<0) continue;
    const rx=/@([a-zA-Z0-9_]{3,20})/g;
    let m, last=0, had=false;
    const frag=document.createDocumentFragment();
    while((m=rx.exec(t))){
      had=true;
      if(m.index>last) frag.appendChild(document.createTextNode(t.slice(last,m.index)));
      const sp=document.createElement('span');
      sp.className='mention'+(me&&m[1].toLowerCase()===me.username?' mention-me':'');
      sp.textContent=m[0];
      frag.appendChild(sp);
      last=m.index+m[0].length;
    }
    if(!had) continue;
    if(last<t.length) frag.appendChild(document.createTextNode(t.slice(last)));
    n.parentNode.replaceChild(frag,n);
  }
}

/* ---------- Полоса ответа ---------- */
function updateReplyBar(){
  const bar=$('#replyBar');
  if(!replyTo){ bar.classList.remove('active'); return; }
  bar.classList.add('active');
  const who=replyTo.from===me.username?'Вы':(findChat(replyTo.from)||{}).name||replyTo.from;
  const snip=replyTo.img&&!replyTo.text?'🖼 Картинка':(replyTo.text||'');
  $('#replyText').innerHTML='Ответ <b>'+esc(who)+'</b>: '+esc(snip);
}
$('#replyCancel').onclick=()=>{ replyTo=null; updateReplyBar(); };

/* ---------- Отправка ---------- */
$('#sendBtn').onclick=sendMsg;
$('#msgInput').addEventListener('keydown',(e)=>{if(e.key==='Enter')sendMsg();});
function extractMentions(text){
  const out=[];
  const rx=/@([a-zA-Z0-9_]{3,20})/g;
  let m;
  while((m=rx.exec(String(text||'')))) out.push(m[1].toLowerCase());
  return Array.from(new Set(out)).slice(0,20);
}
/* Шифрование уводим в E2EE-слой (features/e2ee.js), если он есть */
async function sendPrivateMessage(payload, cb){
  const target = payload && payload.to;
  if(window.DG && typeof window.DG.encryptFor === 'function' && payload && payload.text && !payload.img && !payload.file && !payload.voice){
    const enc = await window.DG.encryptFor(target, payload.text).catch(()=>null);
    if(enc){
      socket.emit('private message', Object.assign({}, payload, {text:'', enc}), cb);
      return;
    }
  }
  socket.emit('private message', payload, cb);
}
function sendMsg(){
  const text=$('#msgInput').value.trim(); if(!text||!active)return;
  const isBc=active===BROADCAST;
  if(isBc){
    socket.emit('broadcast message',{text},(res)=>{ if(res&&!res.ok)dgAlert(res.error||'Ошибка отправки'); });
  } else {
    const mentions=extractMentions(text);
    sendPrivateMessage({to:active,text,mentions,replyId:replyTo?(replyTo._id||replyTo.id):null},(res)=>{
      if(res&&!res.ok)dgAlert(res.error||'Ошибка отправки'); });
  }
  $('#msgInput').value=''; replyTo=null; updateReplyBar(); stopTyping();
}
socket.on('private message',(msg)=>{
  let other;
  if(msg.chatId==='broadcast'){ other=BROADCAST; }
  else other=msg.from===me.username?msg.to:msg.from;
  if(!store[other])store[other]=[];
  if(store[other].some(x=>x._id===msg._id))return;
  store[other].push(msg);
  if(active===other){
    renderMessages();
    if(msg.chatId==='broadcast'&&msg.from!==me.username)socket.emit('open broadcast');
    else if(msg.from!==me.username)socket.emit('read chat',other);
  }
  loadChats();
});
socket.on('message edited',({id,text})=>{
  const m=(store[active]||[]).find(x=>x._id===id);
  if(m){ m.text=text; m.edited=true; renderMessages(); }
});
socket.on('message deleted',({id})=>{
  const msgs=store[active]||[];
  const i=msgs.findIndex(x=>x._id===id);
  if(i>=0){ msgs.splice(i,1); renderMessages(); }
});
/* Реакции: обновляем локальное сообщение без перерисовки всей ленты */
socket.on('message reaction',({id,reactions})=>{
  let touched=false;
  for(const k in store){
    const m=(store[k]||[]).find(x=>x._id===id);
    if(m){ m.reactions=Array.isArray(reactions)?reactions.slice():[]; touched=true; break; }
  }
  if(touched && (store[active]||[]).some(x=>x._id===id)) renderMessages();
});
/* Закрепы убраны — событие от сервера просто игнорируем */
socket.on('read chat',({by})=>{
  if(by===active&&store[active]){ let changed=false;
    for(const m of store[active]){ if(m.from===me.username&&!m.read){m.read=true;changed=true;} }
    if(changed)renderMessages(); }
  loadChats();
});

/* ---------- Печатает… ---------- */
let typingSent=false,typingTimer=null;
const typingMap={};
$('#msgInput').addEventListener('input',()=>{
  if(!active||active===BROADCAST)return;
  if(!typingSent){ socket.emit('typing',{to:active,typing:true}); typingSent=true; }
  clearTimeout(typingTimer);
  typingTimer=setTimeout(()=>{ socket.emit('typing',{to:active,typing:false}); typingSent=false; },2000);
});
function stopTyping(){
  if(typingSent&&active&&active!==BROADCAST){ socket.emit('typing',{to:active,typing:false}); typingSent=false; clearTimeout(typingTimer); }
}
socket.on('typing',({from,typing})=>{
  if(typing){ typingMap[from]=Date.now(); }
  else { delete typingMap[from]; }
  if(from===active){
    const c=findChat(from);
    $('#typing').textContent=typing?((c?c.name:from)+' печатает…'):'';
  }
  renderChats();
});
setInterval(()=>{
  const now=Date.now(); let changed=false;
  for(const k in typingMap){ if(now-typingMap[k]>4000){ delete typingMap[k]; if(k===active)$('#typing').textContent=''; changed=true; } }
  if(changed)renderChats();
},1000);

/* ---------- Картинки: сжатие перед загрузкой ---------- */
function compressImage(file){
  // Большие фото ужимаем в браузере — быстрее грузятся и меньше трафика.
  return new Promise((resolve)=>{
    try{
      if(!file || !/^image\//.test(file.type||'')) return resolve(file);
      if(file.type==='image/gif') return resolve(file); // анимацию не трогаем
      if(file.size < 300*1024) return resolve(file);    // мелкое сжимать незачем
      const img=new Image();
      const url=URL.createObjectURL(file);
      img.onload=()=>{
        URL.revokeObjectURL(url);
        const MAX=1600;
        let w=img.naturalWidth||img.width, h=img.naturalHeight||img.height;
        if(!w||!h) return resolve(file);
        if(w>MAX||h>MAX){
          if(w>=h){ h=Math.round(h*MAX/w); w=MAX; }
          else { w=Math.round(w*MAX/h); h=MAX; }
        }
        const cv=document.createElement('canvas');
        cv.width=w; cv.height=h;
        const ctx=cv.getContext('2d');
        ctx.drawImage(img,0,0,w,h);
        cv.toBlob((blob)=>{
          if(!blob || blob.size>=file.size) return resolve(file);
          try{
            const name=(file.name||'photo').replace(/\.[^.]+$/,'')+'.jpg';
            resolve(new File([blob],name,{type:'image/jpeg'}));
          }catch(e){ resolve(file); }
        },'image/jpeg',0.82);
      };
      img.onerror=()=>{ URL.revokeObjectURL(url); resolve(file); };
      img.src=url;
    }catch(e){ resolve(file); }
  });
}

/* ---------- Прикрепить: одно меню «скрепка» (картинка / файл) ---------- */
function closeAttachMenu(){
  const m=$('#attachMenu'), b=$('#attachBtn');
  if(m) m.classList.remove('open');
  if(b) b.setAttribute('aria-expanded','false');
}
function openAttachMenu(){
  const m=$('#attachMenu'), b=$('#attachBtn');
  if(!m||!b) return;
  const open=m.classList.toggle('open');
  b.setAttribute('aria-expanded',open?'true':'false');
}
(function initAttachMenu(){
  const b=$('#attachBtn'), m=$('#attachMenu');
  if(!b||!m) return;
  b.onclick=(e)=>{ e.stopPropagation(); openAttachMenu(); };
  m.addEventListener('click',(e)=>{
    const btn=e.target.closest('[data-attach]');
    if(!btn) return;
    e.stopPropagation();
    closeAttachMenu();
    if(btn.dataset.attach==='image') $('#fileInput').click();
    else $('#fileInputAny').click();
  });
  document.addEventListener('click',(e)=>{
    if(!e.target.closest('#attachMenu') && !e.target.closest('#attachBtn')) closeAttachMenu();
  }, true);
  document.addEventListener('keydown',(e)=>{ if(e.key==='Escape') closeAttachMenu(); });
})();

/* ---------- Картинки ---------- */
$('#fileInput').addEventListener('change',async()=>{
  const raw=$('#fileInput').files[0]; $('#fileInput').value='';
  if(!raw||!active)return;
  if(!/^image\//.test(raw.type||'')){ dgAlert('Выберите картинку (jpg, png, webp)'); return; }
  if(!token){ dgAlert('Сначала войдите'); return; }
  const btn=$('#attachBtn'); if(btn) btn.style.opacity='.5';
  const f=await compressImage(raw);
  const fd=new FormData(); fd.append('image',f); fd.append('token',token);
  try{ const r=await fetch('/upload',{method:'POST',body:fd}); const j=await r.json();
    if(j.ok){
      if(active===BROADCAST)socket.emit('broadcast message',{img:j.file});
      else socket.emit('private message',{to:active,img:j.file,replyId:replyTo?(replyTo._id||replyTo.id):null});
    } else dgAlert(j.error||'Не удалось отправить картинку');
    replyTo=null; updateReplyBar();
  }catch(e){ dgAlert('Не удалось отправить картинку'); }
  finally{ if(btn) btn.style.opacity=''; }
});

/* ---------- Файлы (любые) ---------- */
/* Кнопка #fileBtn заменена меню «скрепка» — прямой клик оставлен как запасной путь */
$('#fileInputAny').addEventListener('change',async()=>{
  const input=$('#fileInputAny');
  const f=input.files[0]; input.value='';
  if(!f||!active)return;
  if(f.size>25*1024*1024){ dgAlert('Файл больше 25 МБ — выберите поменьше'); return; }
  if(!token){ dgAlert('Сначала войдите'); return; }
  const fd=new FormData(); fd.append('file',f); fd.append('token',token);
  const btn=$('#attachBtn');
  if(btn) btn.style.opacity='.5';
  try{
    const r=await fetch('/upload-file',{method:'POST',body:fd});
    let j=null; try{ j=await r.json(); }catch(e){}
    if(r.ok&&j&&j.ok){
      const payload={file:j.file,fileName:j.name,fileSize:j.size};
      const replyId=replyTo?(replyTo._id||replyTo.id):null;
      if(active===BROADCAST) socket.emit('broadcast message',payload);
      else socket.emit('private message',Object.assign({to:active,replyId},payload));
      replyTo=null; updateReplyBar();
    } else {
      const err=(j&&j.error)||('Не удалось отправить файл (код '+r.status+')');
      dgAlert(err);
    }
  }catch(e){ dgAlert('Не удалось отправить файл — проверьте соединение'); }
  finally{ if(btn) btn.style.opacity=''; }
});

/* ---------- Новый чат ---------- */
$('#addBtn').onclick=()=>{ $('#addModal').classList.add('active'); $('#addInput').value='';
  $('#addErr').textContent=''; setTimeout(()=>$('#addInput').focus(),50); };
$('#addCancel').onclick=()=>$('#addModal').classList.remove('active');
$('#addOk').onclick=()=>{
  socket.emit('add friend',$('#addInput').value,(res)=>{
    if(res&&res.ok){ $('#addModal').classList.remove('active'); loadChats(); }
    else $('#addErr').textContent=(res&&res.error)||'Ошибка'; });};
$('#addInput').addEventListener('keydown',(e)=>{ if(e.key==='Enter')$('#addOk').click(); });

/* ---------- Удаление чата ---------- */
$('#delBtn').onclick=async()=>{
  if(!active||active===BROADCAST)return;
  const c=findChat(active);
  const label=c?c.name+' (@'+c.username+')':'';
  if(await dgConfirm('Удалить чат с '+label+'? Переписка останется у собеседника.',{title:'Удаление чата',icon:'<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/>',danger:true,okText:'Удалить'})){
    socket.emit('remove friend',active,()=>{
      active=null; replyTo=null; updateReplyBar();
      $('#chatWrap').classList.remove('active');
      $('#empty').style.display='flex';
      loadChats(); });}
};

/* ---------- Профиль ---------- */
function camSvg(){ return '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></svg>'; }
/* Панель настроек: навигация между разделами и карточка юзера в шапке */
function openSettingsPanel(){
  const panels=$('#profileModal .sc-panels');
  if(panels){ panels.classList.remove('open'); panels.querySelectorAll('.sc-panel').forEach(p=>p.classList.remove('active')); }
}
function showSettingsPanel(key){
  const panels=$('#profileModal .sc-panels');
  if(!panels) return;
  panels.querySelectorAll('.sc-panel').forEach(p=>p.classList.toggle('active',p.dataset.scPanel===key));
  panels.classList.add('open');
  panels.scrollTop=0;
}
function paintSettingsHeader(){
  if(!me) return;
  const nameEl=$('#scName'), lg=$('#scLogin'), box=$('#meAvaPanel');
  if(nameEl) nameEl.innerHTML=nameHtml(me,me.name);
  if(lg) lg.textContent='@'+me.username;
  if(box){ box.className='avatar sc-avatar'; setAvatar(box,me); }
  /* Баннер в шапке панели настроек: тот же, что в карточке профиля.
     Ставим CSS-фоном на сам .sc-head — так его не перекроет ни градиент,
     ни слой ::after, ни кэш картинки. */
  const head=$('#scHead');
  if(head){
    const b=(me.banner||'').trim();
    if(b){
      head.style.backgroundImage='linear-gradient(180deg,rgba(13,11,20,.10) 0%,rgba(13,11,20,.45) 68%,rgba(13,11,20,.78) 100%),url("'+b.replace(/"/g,'%22')+'")';
      head.style.backgroundSize='cover';
      head.style.backgroundPosition='center';
      head.classList.add('has-banner');
    } else {
      head.style.backgroundImage='';
      head.style.backgroundSize='';
      head.style.backgroundPosition='';
      head.classList.remove('has-banner');
    }
  }
  const on=$('#scOnline');
  if(on) on.style.display='';
}
/* Список друзей (личные чаты) в панели */
function paintSettingsFriends(){
  const box=$('#scFriends'); if(!box) return;
  box.innerHTML='';
  const list=(chats||[]).filter(c=>!c.isGroup && !c.group && c.username!==BROADCAST);
  if(!list.length){
    const e=document.createElement('div'); e.className='sc-empty';
    e.textContent='Пока нет друзей'; box.appendChild(e); return;
  }
  for(const c of list){
    const row=document.createElement('div'); row.className='sc-fr';
    const av=document.createElement('div'); av.className='avatar';
    av.style.width='32px'; av.style.height='32px'; av.style.fontSize='13px';
    setAvatar(av,c);
    const txt=document.createElement('div'); txt.style.minWidth='0'; txt.style.flex='1';
    const nm=document.createElement('div'); nm.className='sc-fr-name';
    nm.innerHTML=nameHtml(c,c.name);
    const sub=document.createElement('div'); sub.className='sc-fr-sub';
    sub.textContent=c.online?'в сети':'@'+c.username;
    txt.appendChild(nm); txt.appendChild(sub);
    row.appendChild(av); row.appendChild(txt);
    row.onclick=()=>{
      $('#profileModal').classList.remove('active');
      openSettingsPanel();
      openChat(c.username);
    };
    box.appendChild(row);
  }
}
(function wireSettingsPanel(){
  const nav=$('#scMenu');
  if(nav) nav.addEventListener('click',(e)=>{
    const row=e.target.closest('.sc-row'); if(!row) return;
    if(row.dataset.sc==='friends') paintSettingsFriends();
    if(row.dataset.sc==='custom'){
      try{ if(typeof paintMyNickStyle==='function') paintMyNickStyle(); }catch(e){}
      try{ paintBannerEdit(); }catch(e){}
    }
    showSettingsPanel(row.dataset.sc);
  });
  const modal=$('#profileModal');
  if(modal) modal.addEventListener('click',(e)=>{
    if(e.target.closest('[data-sc-back]')){ openSettingsPanel(); return; }
  });
})();
$('#profileBtn').onclick=()=>{
  if(!me)return;
  $('#profName').value=me.name; $('#profBio').value=me.bio||'';
  $('#profUser').value='@'+me.username; $('#profErr').textContent='';
  try{ paintFramePicker(); }catch(e){}
  paintAvatarEdit();
  refreshSecurityPanel();
  try{ paintSettingsHeader(); }catch(e){}
  /* Баннер и ник-стиль: подтягиваем текущие значения в панель */
  try{ paintBannerEdit(); }catch(e){}
  myNsColor=me.nickColor||''; myNsCrown=!!me.crown;
  myNsRainbow=!!me.rainbow; myNsVerified=!!me.verified;
  try{ paintMyNickStyle(); }catch(e){}
  openSettingsPanel();
  $('#profileModal').classList.add('active');
};

/* ---------- Безопасность: 2FA, сессии, звук ---------- */
function refreshSecurityPanel(){
  const st=$('#tfaState'), box=$('#tfaBox');
  if(st) st.textContent='…';
  socket.emit('2fa status',(r)=>{
    if(!st||!box) return;
    const on=!!(r&&r.ok&&r.enabled);
    st.textContent=on?'включена':'выключена';
    st.className='sec-state'+(on?' on':'');
    box.innerHTML=on?'':'';
    if(!on) return;
    const b=document.createElement('button');
    b.className='gm-btn danger';
    b.textContent='Отключить 2FA';
    b.onclick=()=>disable2fa();
    box.appendChild(b);
    if(on){
      const h=document.createElement('div');
      h.className='gm-sub';
      h.style.marginTop='6px';
      h.textContent='Код из приложения-аутентификатора требуется при каждом входе.';
      box.appendChild(h);
    }
  });
  loadSessions();
  const snd=$('#soundToggle');
  if(snd) snd.checked=localStorage.getItem('darkgram_sound')!=='off';
}
function setup2fa(){
  socket.emit('2fa setup',async(r)=>{
    if(!r||!r.ok){ dgAlert((r&&r.error)||'Не удалось начать настройку'); return; }
    const secret=r.secret||'';
    const code=await dgPrompt(
      'Добавьте аккаунт в приложение-аутентификатор (Google Authenticator, Authy) и введите 6-значный код.\n\nСекретный ключ:\n'+secret,
      {title:'Настройка 2FA',okText:'Включить',validate:v=>/^\d{6}$/.test(v.trim())?'Введите 6 цифр':null,value:''});
    if(code===null) return;
    socket.emit('2fa enable',{code:code.trim()},(res)=>{
      if(res&&res.ok){ dgAlert('Двухфакторка включена','Готово'); refreshSecurityPanel(); }
      else dgAlert((res&&res.error)||'Неверный код');
    });
  });
}
async function disable2fa(){
  if(!(await dgConfirm('Отключить двухфакторную защиту? Аккаунт станет менее защищённым.',{title:'Отключение 2FA',danger:true,okText:'Отключить'}))) return;
  const pw=await dgPrompt('Введите пароль для подтверждения:',{title:'Отключение 2FA',input:true,okText:'Отключить'});
  if(pw===null) return;
  socket.emit('2fa disable',{password:pw},(r)=>{
    if(r&&r.ok){ dgAlert('2FA отключена','Готово'); refreshSecurityPanel(); }
    else dgAlert((r&&r.error)||'Не удалось отключить');
  });
}
function loadSessions(){
  const list=$('#sessionsList');
  if(!list) return;
  socket.emit('sessions list',(r)=>{
    if(!r||!r.ok){ list.innerHTML='<div class="gm-sub">Не удалось загрузить</div>'; return; }
    const arr=r.sessions||[];
    list.innerHTML='';
    if(!arr.length){ list.innerHTML='<div class="gm-sub">Нет активных устройств</div>'; return; }
    for(const s of arr){
      const row=document.createElement('div');
      row.className='sess-row';
      const info=document.createElement('div');
      info.className='gm-body';
      info.innerHTML='<div class="gm-name">'+esc(s.label||'Устройство')+(s.current?' <span class="sess-cur">текущее</span>':'')+'</div>'
        +'<div class="gm-sub">'+esc(s.ip||'')+' · '+esc(fmtSessionDate(s.lastSeen))+'</div>';
      row.appendChild(info);
      if(!s.current){
        const b=document.createElement('button');
        b.className='gm-btn danger';
        b.textContent='Завершить';
        b.onclick=()=>socket.emit('sessions revoke',{id:s.id},(res)=>{
          if(res&&res.ok){ loadSessions(); } else dgAlert((res&&res.error)||'Не удалось');
        });
        row.appendChild(b);
      }
      list.appendChild(row);
    }
  });
}
function fmtSessionDate(v){
  if(!v) return 'давно';
  const d=new Date(v); if(isNaN(d.getTime())) return 'давно';
  const diff=Date.now()-d.getTime();
  if(diff<60*1000) return 'только что';
  if(diff<3600*1000) return Math.floor(diff/60000)+' мин назад';
  if(diff<24*3600*1000) return Math.floor(diff/3600000)+' ч назад';
  return d.toLocaleDateString('ru-RU');
}
/* ---------- Тема ---------- */
function applyTheme(light){
  document.documentElement.classList.toggle('light',!!light);
  try{ localStorage.setItem('darkgram_theme',light?'light':'dark'); }catch(e){}
  const meta=document.querySelector('meta[name="theme-color"]');
  if(meta) meta.setAttribute('content',light?'#f3f2f8':'#14121c');
}
try{ applyTheme(localStorage.getItem('darkgram_theme')==='light'); }catch(e){}

document.addEventListener('change',(e)=>{
  if(e.target&&e.target.id==='soundToggle'){
    localStorage.setItem('darkgram_sound',e.target.checked?'on':'off');
  }
  if(e.target&&e.target.id==='themeToggle'){
    applyTheme(e.target.checked);
  }
});
/* Отмечаем чекбокс темы, когда открывается профиль */
const _refreshSecOrig=refreshSecurityPanel;
refreshSecurityPanel=function(){
  _refreshSecOrig();
  const tt=$('#themeToggle');
  if(tt){ try{ tt.checked=document.documentElement.classList.contains('light'); }catch(e){} }
};
const tsb=$('#tfaSetupBtn');
if(tsb) tsb.onclick=()=>setup2fa();
const srb=$('#sessionsRevokeOthers');
if(srb) srb.onclick=async()=>{
  if(!(await dgConfirm('Завершить все остальные сессии? На других устройствах потребуется повторный вход.',{title:'Выйти везде',danger:true,okText:'Завершить'}))) return;
  socket.emit('sessions revoke others',(r)=>{
    if(r&&r.ok){ loadSessions(); dgAlert('Другие сессии завершены','Готово'); }
    else dgAlert((r&&r.error)||'Не удалось');
  });
};
function paintAvatarEdit(){
  const ae=$('#avatarEdit'); if(!ae) return;
  ae.innerHTML='';
  if(me.avatar){ const img=document.createElement('img'); img.src=me.avatar; ae.appendChild(img); }
  else ae.textContent=initial(me.name);
  const cam=document.createElement('div'); cam.className='cam'; cam.innerHTML=camSvg();
  ae.appendChild(cam);
  /* Рамка в превью профиля */
  ae.classList.toggle('has-frame',!!me.frame);
  if(me.frame) ae.style.setProperty('--frame-src','url("'+me.frame+'")');
}
/* Баннер профиля в панели: превью + выбор файла */
/* Один рендер баннера для обоих мест: «Мой профиль» и «Персонализация» */
function paintBannerEdit(){
  if(!me) return;
  paintBannerInto($('#bannerPrev'), 'Баннер не установлен');
  paintBannerInto($('#cpBannerPrev'), 'Баннер не установлен');
}
function paintBannerInto(prev,emptyText){
  if(!prev) return;
  prev.innerHTML='';
  if(me.banner){
    const im=document.createElement('img'); im.src=me.banner; im.alt=''; prev.appendChild(im);
  } else prev.textContent=emptyText;
}
/* Общая логика выбора файла баннера: обе кнопки открывают один input */
(function wireBannerPickers(){
  const inp=$('#bannerInput');
  if(!inp) return;
  const btns=[$('#bannerPickBtn'), $('#cpBannerBtn')].filter(Boolean);
  if(!btns.length) return;
  /* Надёжный выбор файла: сначала нативный click, при запрете — dispatchEvent */
  function openPicker(){
    try{ inp.click(); }
    catch(e){ inp.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})); }
  }
  btns.forEach(b=>{
    b.addEventListener('click',(e)=>{ e.preventDefault(); openPicker(); });
  });
  inp.addEventListener('change',async()=>{
    const f=inp.files[0]; inp.value='';
    if(!f) return;
    if(!/^image\//.test(f.type||'')){ dgAlert('Выберите картинку (GIF, PNG, JPG)'); return; }
    if(f.size>8*1024*1024){ dgAlert('Баннер больше 8 МБ — выберите файл поменьше'); return; }
    if(!token){ dgAlert('Сначала войдите'); return; }
    btns.forEach(b=>{ b.disabled=true; });
    const fd=new FormData(); fd.append('banner',f); fd.append('token',token);
    try{
      const r=await fetch('/banner',{method:'POST',body:fd});
      let j=null; try{ j=await r.json(); }catch(e){}
      if(r.ok&&j&&j.ok){
        me.banner=j.banner;
        paintBannerEdit();
        try{loadChats();}catch(e){}
      }
      else dgAlert((j&&j.error)||('Не удалось загрузить баннер (код '+r.status+')'));
    }catch(e){ dgAlert('Не удалось загрузить баннер — проверьте соединение'); }
    finally{ btns.forEach(b=>{ b.disabled=false; }); }
  });
})();
/* Свой ник-стиль (Персонализация): палитра + радуга + корона + верификация */
const MY_NICK_COLORS=NICK_PALETTE;
let myNsColor='', myNsCrown=false, myNsRainbow=false, myNsVerified=false;
/* Превью «как видят другие»: цвет/радуга/корона/галочка */
function myStyledPreviewUser(){
  return {username:me.username,name:me.name,nickColor:myNsColor,crown:myNsCrown,rainbow:myNsRainbow,verified:myNsVerified};
}
function paintMyNickStyle(){
  const prev=$('#myNsPrev'), box=$('#myNsColors');
  const rb=$('#myNsRainbow'), chk=$('#myNsCrown'), ver=$('#myNsVerified');
  if(!me) return;
  if(prev) prev.innerHTML=nameHtml(myStyledPreviewUser(),me.name);
  if(box && !box.dataset.built){
    box.dataset.built='1';
    for(const col of MY_NICK_COLORS){
      const b=document.createElement('button'); b.type='button';
      b.className='my-ns-sw'+(col===''?' none':'');
      if(col) b.style.background=col;
      b.dataset.col=col; b.title=col||'Без цвета';
      b.onclick=()=>{ myNsColor=col; if(col){ myNsRainbow=false; if(rb) rb.checked=false; } paintMyNickStyle(); };
      box.appendChild(b);
    }
  }
  if(box) box.querySelectorAll('.my-ns-sw').forEach(s=>
    s.classList.toggle('sel',(s.dataset.col||'')===myNsColor));
  if(rb) rb.checked=myNsRainbow;
  if(chk){ chk.checked=myNsCrown; }
  if(ver){ ver.checked=myNsVerified; }
}
(function wireMyNickStyle(){
  const rb=$('#myNsRainbow'), chk=$('#myNsCrown'), ver=$('#myNsVerified');
  if(rb) rb.addEventListener('change',()=>{
    myNsRainbow=rb.checked;
    if(myNsRainbow){ myNsColor=''; } /* радуга перекрывает цвет */
    paintMyNickStyle();
  });
  if(chk) chk.addEventListener('change',()=>{ myNsCrown=chk.checked; paintMyNickStyle(); });
  if(ver) ver.addEventListener('change',()=>{ myNsVerified=ver.checked; paintMyNickStyle(); });
  /* Кнопка «Сохранить» в «Персонализации» — применяет всё сразу */
  const saveBtn=$('#myNsSave');
  /* Сокет на телефоне после сворачивания приложения переподключается и теряет
     авторизацию — перед сохранением тихо восстанавливаем сессию по токену. */
  function ensureSocketAuth(cb){
    const tk=token||localStorage.getItem(TOKEN_KEY)||'';
    if(!tk) return cb(false);
    const send=()=>socket.emit('auto login',{token:tk},(r)=>{
      if(r&&r.ok){ if(r.me) me=Object.assign({},me,r.me); token=r.token||tk; localStorage.setItem(TOKEN_KEY,token); cb(true); }
      else cb(false);
    });
    if(socket.connected) send();
    else socket.once('connect',send);
  }
  if(saveBtn) saveBtn.onclick=()=>{
    const errEl=$('#myNsErr'); if(errEl) errEl.textContent='';
    saveBtn.disabled=true;
    const payload={name:me.name,bio:me.bio||'',nickColor:myNsColor,crown:myNsCrown,rainbow:myNsRainbow,verified:myNsVerified};
    let done=false;
    ensureSocketAuth((ok)=>{
      if(done) return; 
      if(!ok){
        saveBtn.disabled=false;
        if(errEl) errEl.textContent='Сессия истекла — войдите заново';
        return;
      }
      socket.timeout(12000).emit('profile update',payload,(err,res)=>{
        done=true;
        saveBtn.disabled=false;
        if(err||!res){
          if(errEl) errEl.textContent='Сервер не ответил — попробуйте ещё раз';
          return;
        }
        if(res.ok){
          me=Object.assign({},me,{nickColor:myNsColor,crown:myNsCrown,rainbow:myNsRainbow,verified:myNsVerified});
          renderMeName(); setAvatar($('#meAva'),me);
          try{ paintSettingsHeader(); }catch(e){}
          try{ paintMyNickStyle(); }catch(e){}
          try{ loadChats(); }catch(e){}
        } else if(errEl) errEl.textContent=(res&&res.error)||'Не удалось сохранить оформление';
      });
    });
  };
})();
/* Доступные рамки аватарки */
const FRAMES=[{id:'',name:'Без рамки',src:''},{id:'legend',name:'Legend',src:'/frames/frame_legend.png'}];
function paintFramePicker(){
  const box=$('#framePicker'); if(!box) return;
  box.innerHTML='';
  for(const f of FRAMES){
    const b=document.createElement('button');
    b.type='button';
    b.className='frame-opt'+( (me.frame||'')===f.src ? ' sel':'');
    if(f.src){
      const i=document.createElement('img'); i.src=f.src; i.alt=f.name; b.appendChild(i);
    } else { b.textContent='∅'; }
    b.title=f.name;
    b.onclick=()=>{
      socket.emit('profile update',{name:me.name,bio:me.bio||'',frame:f.src},(res)=>{
        if(res&&res.ok){ me.frame=f.src; setAvatar($('#meAva'),me); paintAvatarEdit(); paintFramePicker(); try{loadChats();}catch(e){} }
        else dgAlert((res&&res.error)||'Не удалось сохранить рамку');
      });
    };
    box.appendChild(b);
  }
}
$('#profileClose').onclick=()=>{ openSettingsPanel(); $('#profileModal').classList.remove('active'); };
$('#profileSave').onclick=()=>{
  socket.emit('profile update',{name:$('#profName').value,bio:$('#profBio').value,frame:me.frame||''},(res)=>{
    if(res&&res.ok){ $('#profileModal').classList.remove('active'); return; }
    const err=(res&&res.error)||'Ошибка';
    $('#profErr').textContent=err;
    if(/Сначала войдите/i.test(err)){
      token=null; localStorage.removeItem(TOKEN_KEY);
      $('#profileModal').classList.remove('active');
      resetToAuth();
      dgAlert('Сессия истекла — войдите заново','Сессия истекла');
    } });};
$('#avatarEdit').onclick=()=>$('#avatarInput').click();
$('#avatarInput').addEventListener('change',async()=>{
  const f=$('#avatarInput').files[0]; $('#avatarInput').value='';
  if(!f)return;
  /* Проверяем файл до отправки: не картинка или слишком большой — не грузим */
  if(!/^image\//.test(f.type||'')){ dgAlert('Выберите картинку (jpg, png, webp)'); return; }
  if(f.size>5*1024*1024){ dgAlert('Аватарка больше 5 МБ — выберите файл поменьше'); return; }
  if(!token){ dgAlert('Сначала войдите'); return; }
  const ae=$('#avatarEdit');
  if(ae) ae.style.opacity='.5';
  const fd=new FormData(); fd.append('avatar',f); fd.append('token',token);
  try{
    const r=await fetch('/avatar',{method:'POST',body:fd});
    let j=null; try{ j=await r.json(); }catch(e){}
    if(r.ok&&j&&j.ok){
      me.avatar=j.avatar;
      setAvatar($('#meAva'),me);
      paintAvatarEdit();
      /* Собеседники узнают о смене через 'profile updated' от сервера,
         но список чатов у себя обновим сразу — не ждём эха. */
      try{ loadChats(); }catch(e){}
      return;
    }
    const err=(j&&j.error)||('Не удалось загрузить аватарку (код '+r.status+')');
    if(/Сначала войдите/i.test(err)||r.status===401){
      token=null; localStorage.removeItem(TOKEN_KEY);
      $('#profileModal').classList.remove('active');
      resetToAuth();
      dgAlert('Сессия истекла — войдите заново','Сессия истекла');
    } else dgAlert(err);
  }catch(e){ dgAlert('Не удалось загрузить аватарку — проверьте соединение'); }
  finally{ if(ae) ae.style.opacity=''; }
});
$('#headerLogout').onclick=async(e)=>{
  e.stopPropagation();
  if(!(await dgConfirm('Выйти из аккаунта?',{title:'Выход',icon:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',okText:'Выйти'})))return;
  socket.emit('logout',()=>{
    token=null; localStorage.removeItem(TOKEN_KEY);
    resetToAuth();
  });
};
$('#logoutBtn').onclick=async()=>{
  if(!(await dgConfirm('Выйти из аккаунта?',{title:'Выход',icon:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',okText:'Выйти'})))return;
  socket.emit('logout',()=>{
    token=null; localStorage.removeItem(TOKEN_KEY);
    resetToAuth();
  });
};

function plural(n,forms){const m10=n%10,m100=n%100;if(m10===1&&m100!==11)return forms[0];if(m10>=2&&m10<=4&&(m100<10||m100>=20))return forms[1];return forms[2];}
/* Имя с короной для особых пользователей (текстовые места) */
function vipRank(u){ return (isVip(u)||(u&&u.crown))?' 👑':''; }
function whoIs(u){
  const self=me&&u===me.username;
  if(self)return 'Вы'+(isVip(me)||(me&&me.crown)?' 👑':'');
  const c=findChat(active);
  if(c&&c.group){const mm=(c.group.members||[]).find(x=>x.username===u);if(mm)return mm.name||u;}
  const cc=findChat(u);
  return (cc&&cc.name)||u;
}

/* ---------- Стили ---------- */
(function(){
  const st=document.createElement('style');st.textContent=`
  .msg-sender{font-size:12px;font-weight:600;color:var(--accent);margin:0 6px 3px;opacity:.95}
  .grp-av{background:linear-gradient(135deg,#7c3aed,#a855f7)}
  .gp-overlay{position:fixed;inset:0;background:rgba(10,8,18,.7);display:flex;align-items:center;justify-content:center;z-index:110;animation:dgIn .15s ease}
  .gp-card{width:370px;max-width:92vw;background:var(--panel);border:1px solid var(--border);border-radius:16px;padding:18px;box-shadow:0 14px 40px rgba(0,0,0,.55);max-height:82vh;overflow-y:auto;animation:dgPop .18s ease}
  .grp-list{max-height:300px;overflow-y:auto;margin-top:10px}
  .grp-check{display:flex;align-items:center;gap:10px;padding:8px 4px;cursor:pointer;border-bottom:1px solid var(--border)}
  .grp-check input{accent-color:var(--accent);width:16px;height:16px;flex-shrink:0}
  .gm-row{display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid var(--border)}
  .gm-ava{width:36px;height:36px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:15px;flex-shrink:0}
  .gm-ava img{width:100%;height:100%;object-fit:cover}
  .gm-body{flex:1;min-width:0}
  .gm-name{font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .gm-sub{font-size:11.5px;color:var(--muted,#8b8b9e)}
  .gm-badge{font-size:10px;font-weight:700;padding:2px 7px;border-radius:20px;flex-shrink:0}
  .gm-badge.owner{background:rgba(139,92,246,.25);color:#c4b5fd}
  .gm-badge.admin{background:rgba(6,182,212,.18);color:#67e8f9}
  .gm-btn{background:var(--panel2);border:1px solid var(--border);color:var(--text);border-radius:8px;padding:5px 9px;font-size:11.5px;font-weight:600;cursor:pointer;flex-shrink:0}
  .gm-btn:hover{background:var(--border)}
  .gm-btn.danger{color:var(--danger);border-color:var(--danger)}
  .gm-btn.danger:hover{background:rgba(239,68,68,.15)}
  .grp-perm{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--muted,#8b8b9e);cursor:pointer;flex-shrink:0}
  .grp-perm input{accent-color:var(--accent)}
  .grp-perm-title{font-size:12px;color:var(--muted,#8b8b9e);margin-top:6px}
  #grpBtnWrap{display:flex;gap:8px;width:100%;align-items:stretch}
  #grpBtnWrap>#addBtn,#grpBtnWrap>#grpBtn{flex:1 1 0 !important;min-width:0;width:auto !important;box-sizing:border-box}
  `;document.head.appendChild(st);
})();

/* ---------- Список чатов ---------- */
function renderChats(){
  if(adminMode)return;
  const q=($('#search').value||'').trim().toLowerCase().replace(/^@/,'');
  const list=$('#chatList');list.innerHTML='';
  const shown=chats.filter(c=>!q||c.name.toLowerCase().includes(q)||c.username.includes(q));
  for(const c of shown){
    const item=document.createElement('div');
    item.className='chat-item'+(active===c.username?' active':'');
    const av=document.createElement('div');av.className='avatar';
    if(c.broadcast){av.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';}
    else if(c.isGroup){av.classList.add('grp-av');av.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';}
    else { setAvatar(av,c); av.classList.add('clickable-name'); av.title='Открыть профиль';
      av.onclick=(e)=>{ e.stopPropagation(); openUserProfile(c.username); }; }
    const body=document.createElement('div');body.className='ci-body';
    const top=document.createElement('div');top.className='ci-top';
    const nm=document.createElement('span');nm.className='ci-name';
    nm.innerHTML=nameHtml(c,c.name)+' '+badgesFor(c);
    if(!c.broadcast && !c.isGroup){ nm.classList.add('clickable-name'); nm.title='Открыть профиль';
      nm.onclick=(e)=>{ e.stopPropagation(); openUserProfile(c.username); }; }
    const tm=document.createElement('span');tm.className='ci-time';
    tm.textContent=c.last?fmtTime(c.last.at):'';
    top.appendChild(nm);top.appendChild(tm);
    const bottom=document.createElement('div');bottom.className='ci-bottom';
    const lastEl=document.createElement('span');lastEl.className='ci-last';
    if(typingMap[c.username]&&c.username!==BROADCAST){
      lastEl.className='ci-last typing-inlist';
      lastEl.textContent='печатает…';
    } else if(c.last){
      let who='';
      if(c.last.from===me.username)who='<span class="who">Вы:</span> ';
      else if(c.isGroup){const nm2=(((c.group||{}).members||[]).find(x=>x.username===c.last.from)||{}).name||c.last.from;who='<span class="who">'+esc(nm2)+':</span> ';}
      let text=(c.last.img&&!c.last.text)?'🖼 Картинка':(c.last.text||'');
      lastEl.innerHTML=who+esc(text);
    } else lastEl.textContent=c.isGroup?'Группа':'@'+c.username;
    bottom.appendChild(lastEl);
    if(c.unread>0){const b=document.createElement('span');b.className='badge';b.textContent=c.unread;bottom.appendChild(b);}
    else if(c.online&&!c.broadcast){const d=document.createElement('span');d.className='dot';d.title='в сети';bottom.appendChild(d);}
    body.appendChild(top);body.appendChild(bottom);
    item.appendChild(av);item.appendChild(body);
    item.onclick=()=>openChat(c.username);
    list.appendChild(item);
  }
  const qRaw=($('#search').value||'').trim();
  if(qRaw){
    if(searchMsgs.length){
      const h=document.createElement('div');h.className='search-h';h.textContent='Сообщения';
      list.appendChild(h);
      for(const m of searchMsgs){
        const other=m.chatId==='broadcast'?BROADCAST:(String(m.chatId||'').startsWith(GP)?m.chatId:(m.from===me.username?m.to:m.from));
        const c=findChat(other)||{name:other,username:other};
        const item=document.createElement('div');
        item.className='chat-item'+(active===other?' active':'');
        const av=document.createElement('div');av.className='avatar';
        if(m.chatId==='broadcast'){av.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';}
        else if(c.isGroup){av.classList.add('grp-av');av.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';}
        else setAvatar(av,c);
        const body=document.createElement('div');body.className='ci-body';
        const top=document.createElement('div');top.className='ci-top';
        const nm=document.createElement('span');nm.className='ci-name';
        const isMine=m.from===me.username;
        const chatUser=findChat(other);
        const nameTxt=isMine?((me&&me.name)||me.username):((chatUser&&chatUser.name)||m.from);
        const nmUser=isMine?me:chatUser;
        nm.innerHTML=nameHtml(nmUser,nameTxt)+((chatUser)?' '+badgesFor(c):'');
        const tm=document.createElement('span');tm.className='ci-time';tm.textContent=fmtTime(m.at);
        top.appendChild(nm);top.appendChild(tm);
        const bottom=document.createElement('div');bottom.className='ci-bottom';
        const sn=document.createElement('span');sn.className='ci-last search-snip';
        sn.innerHTML=highlight(m.text||'',qRaw);
        bottom.appendChild(sn);
        body.appendChild(top);body.appendChild(bottom);
        item.appendChild(av);item.appendChild(body);
        item.onclick=()=>openChat(other,m._id);
        list.appendChild(item);
      }
    } else if(!shown.length){
      const e=document.createElement('div');e.className='search-h';e.textContent='Ничего не найдено';
      list.appendChild(e);
    }
  }
}

/* ---------- Шапка чата ---------- */
function renderHeader(){
  const c=findChat(active);if(!c)return;
  setAvatar($('#chAva'),c);
  $('#chName').innerHTML=nameHtml(c,c.name);
  $('#chBadges').innerHTML=badgesFor(c);
  const st=$('#chStatus');
  if(c.isGroup){
    st.textContent=c.group.members.length+' '+plural(c.group.members.length,['участник','участника','участников']);
    st.className='ch-status';st.style.cursor='pointer';
    st.onclick=openGroupPanel;
    $('#chName').style.cursor='pointer';
    $('#chName').onclick=(e)=>{ if(e) e.stopPropagation(); openGroupPanel(); };
    $('#chAva').onclick=null; $('#chAva').classList.remove('clickable-name');
    $('#delBtn').style.display=(c.group.owner===me.username||isRoot())?'block':'none';
  } else {
    st.textContent=c.broadcast?'Официальный канал Darkgram':(c.online?'в сети':(c.lastSeen?'был(а) недавно':'не в сети'));
    /* Зелёная точка статуса убрана полностью — только текст. */
    st.className='ch-status';
    st.style.cursor='';st.onclick=null;
    $('#chName').style.cursor='';$('#chName').onclick=null;
    $('#delBtn').style.display=c.broadcast?'none':'block';
    /* Личный чат: клик по нику/аве в шапке открывает профиль */
    const av=$('#chAva'), nm=$('#chName');
    if(c.broadcast){
      if(av){ av.onclick=null; av.classList.remove('clickable-name'); }
      if(nm){ nm.classList.remove('clickable-name'); }
    } else {
      if(av){ av.classList.add('clickable-name'); av.title='Открыть профиль';
        /* Делегируем клик на контейнер: <img> внутри авы не глотает событие */
        if(!av.dataset.profUser) av.dataset.profUser=c.username;
        av.addEventListener('click',(e)=>{ if(e) e.stopPropagation(); openUserProfile(av.dataset.profUser); }); }
      if(nm){ nm.classList.add('clickable-name'); nm.title='Открыть профиль';
        nm.onclick=(e)=>{ if(e) e.stopPropagation(); openUserProfile(c.username); }; }
    }
  }
  alignHeaders();
}
function updateComposer(){
  const c=findChat(active);
  const readOnly=c&&c.broadcast&&!isRoot();
  $('#msgInput').disabled=!!readOnly;
  $('#sendBtn').disabled=!!readOnly;
  $('#attachBtn').style.display=(c&&c.broadcast&&!isRoot())?'none':'flex';
  $('#msgInput').placeholder=readOnly?'Этот чат только для чтения':
    (c&&c.broadcast?'Объявление для всех пользователей…':'Сообщение…');
}

/* ---------- Сообщения: имена отправителей и права ---------- */
function renderMessages(scrollToId){
  const box=$('#messages');box.innerHTML='';
  padMessages();
  const msgs=store[active]||[];
  let prevFrom=null;
  const isGrp=String(active||'').startsWith(GP);
  const grpC=isGrp?findChat(active):null;
  let myRole='member',myPerms={};
  if(grpC&&grpC.group){
    const mm=(grpC.group.members||[]).find(x=>x.username===me.username)||{};
    myRole=mm.role||'member';myPerms=mm.perms||{};
  }
  for(const m of msgs){
    const mine=m.from===me.username;
    const row=document.createElement('div');row.className='row '+(mine?'mine':'other');row.dataset.id=m._id;
    const col=document.createElement('div');col.className='col';
    if(isGrp&&!mine&&prevFrom!==m.from){
      const mm=grpC&&grpC.group?(grpC.group.members||[]).find(x=>x.username===m.from):null;
      const sn=document.createElement('div');sn.className='msg-sender clickable-name';
      const fu=findChat(m.from);
      sn.innerHTML=nameHtml({username:m.from,nickColor:fu&&fu.nickColor,crown:fu&&fu.crown},(mm&&mm.name)||m.from);
      sn.title='Открыть профиль';
      sn.onclick=()=>openUserProfile(m.from);
      col.appendChild(sn);
    }
    /* Аватарка собеседника в личном чате — клик открывает профиль */
    if(!isGrp&&!mine&&prevFrom!==m.from){
      const wrap=document.createElement('div'); wrap.className='msg-ava clickable-name';
      const fu=findChat(active);
      const av=document.createElement('div'); av.className='avatar';
      setAvatar(av, fu||{username:m.from});
      wrap.title='Открыть профиль';
      av.addEventListener('click',(e)=>{ e.stopPropagation(); openUserProfile(m.from); });
      wrap.appendChild(av);
      col.appendChild(wrap);
    }
    prevFrom=m.from;
    const bub=document.createElement('div');bub.className='bubble';
    if(m.reply){
      const rq=document.createElement('div');rq.className='reply-quote';
      const who=m.reply.from===me.username?'Вы':whoIs(m.reply.from);
      const snip=m.reply.img&&!m.reply.text?'🖼 Картинка':(m.reply.text||'');
      rq.innerHTML='↩ '+esc(who)+': '+esc(snip);
      rq.onclick=()=>jumpTo(m.reply.id);
      bub.appendChild(rq);
    }
    /* Файл (документ) — ссылка на скачивание */
    if(m.file){const f=document.createElement('a');f.className='msg-file';f.href=m.file;f.target='_blank';
      f.textContent='📎 '+(m.fileName||'Файл');bub.appendChild(f);}
    if(m.img){const img=document.createElement('img');img.src=m.img;img.onclick=()=>window.open(m.img,'_blank');bub.appendChild(img);}
    /* Голосовое: пузырь может быть без текста. Ставим маркер — его
       подхватит voice.js и заменит на плеер (метка не видна). */
    if(m.voice){
      const span=document.createElement('span');span.className='dg-voice-hint';
      span.textContent='🎤';bub.appendChild(span);
    }
    if(m.text){const span=document.createElement('span');span.innerHTML=esc(m.text);
      if(m.img)bub.appendChild(document.createElement('br'));bub.appendChild(span);}
    col.appendChild(bub);
    const meta=document.createElement('div');meta.className='meta';
    const t=document.createElement('span');t.textContent=fmtTime(m.at);meta.appendChild(t);
    if(mine){
      const tick=document.createElementNS('http://www.w3.org/2000/svg','svg');
      tick.setAttribute('width','14');tick.setAttribute('height','10');tick.setAttribute('viewBox','0 0 16 12');
      tick.setAttribute('fill','none');tick.setAttribute('stroke','currentColor');tick.setAttribute('stroke-width','2');
      tick.setAttribute('stroke-linecap','round');tick.setAttribute('stroke-linejoin','round');
      const p1=document.createElementNS('http://www.w3.org/2000/svg','path');p1.setAttribute('d','M1 6l4 4L13 2');tick.appendChild(p1);
      if(m.read){const p2=document.createElementNS('http://www.w3.org/2000/svg','path');p2.setAttribute('d','M6 6l4 4L18 2');p2.setAttribute('transform','translate(-2 0)');tick.appendChild(p2);}
      meta.appendChild(tick);
    }
    if(m.edited){const em=document.createElement('span');em.className='edited-mark';em.textContent='изменено';meta.appendChild(em);}
    col.appendChild(meta);
    const acts=document.createElement('div');acts.className='msg-actions';
    const isBc=active===BROADCAST;
    if(!isBc){
      acts.appendChild(actionBtn('Ответить','<path d="M9 17l-6-6 6-6"/><path d="M3 11h11a6 6 0 0 1 6 6v3"/>',()=>{
        replyTo=m;updateReplyBar();$('#msgInput').focus();
      }));
    }
    const hasContent=!!(m.text||m.img);
    let canEdit=mine&&hasContent;
    let canDel=(mine||isRoot())&&hasContent;
    if(isGrp&&!mine&&hasContent)canEdit=canDel=(myRole==='owner'||isRoot()||(myRole==='admin'&&myPerms.delMsg));
    if(canEdit){
      acts.appendChild(actionBtn('Изменить','<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',async()=>{
        const cur=(store[active]||[]).find(x=>x._id===m._id);
        const t2=await dgPrompt('Изменить сообщение:',{title:'Редактирование',icon:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',value:cur?cur.text:'',okText:'Сохранить',validate:v=>v.trim()?'':null});
        if(t2!==null&&t2.trim())socket.emit('edit message',{id:m._id,text:t2.trim()},(r)=>{if(r&&!r.ok)dgAlert(r.error);});
      }));
    }
    if(canDel){
      acts.appendChild(actionBtn('Удалить','<path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/>',async()=>{
        if(await dgConfirm('Удалить сообщение у всех?',{title:'Удаление сообщения',danger:true,okText:'Удалить'}))socket.emit('delete message',{id:m._id},(r)=>{if(r&&!r.ok)dgAlert(r.error);});
      }));
    }
    acts.appendChild(actionBtn('Реакция','<path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3 8.7 8.7 0 0 1-3.9-.9L3 21l2.1-5.4a8.1 8.1 0 0 1-.9-3.7A8.4 8.4 0 0 1 12.5 3a8.4 8.4 0 0 1 8.5 8.5z"/><path d="M8.5 13a3.5 3.5 0 0 0 7 0"/><path d="M9 9h.01M15 9h.01"/>',(e,btn)=>{
      showReactPicker(m, (e&&e.currentTarget)||btn);
    }));
    if(!mine){
      acts.appendChild(actionBtn('Пожаловаться','<path d="M4 21v-7a4 4 0 0 1 4-4h9"/><path d="M17 3l4 4-4 4"/>',async()=>{
        if(!(await dgConfirm('Отправить жалобу администратору на это сообщение?',{title:'Пожаловаться',okText:'Отправить'}))) return;
        const reason=await dgPrompt('Причина (необязательно):',{title:'Пожаловаться',placeholder:'спам, оскорбления…',okText:'Отправить'});
        if(reason===null) return;
        socket.emit('report message',{id:m._id,reason:reason.trim()},(r)=>{
          if(r&&r.ok) dgAlert('Жалоба отправлена','Спасибо');
          else dgAlert((r&&r.error)||'Не удалось отправить жалобу');
        });
      }));
    }
    col.appendChild(acts);
    if(Array.isArray(m.reactions)&&m.reactions.length){
      const chips=document.createElement('div');chips.className='chips';
      for(const r of m.reactions){
        const n=(r.users||[]).length; if(!n)continue;
        const mineHas=(r.users||[]).indexOf(me.username)>=0;
        const ch=document.createElement('button');ch.className='chip'+(mineHas?' mine':'');
        ch.textContent=r.emoji+' '+n;
        ch.title=(r.users||[]).join(', ');
        ch.onclick=(e)=>{ e.stopPropagation(); socket.emit('react message',{id:m._id,emoji:r.emoji},()=>{}); };
        chips.appendChild(ch);
      }
      col.appendChild(chips);
    }
    if(m.file&&!m.img) bub.appendChild(buildFileRow(m));
    row.appendChild(col);box.appendChild(row);
  }
  if(scrollToId){
    const el=box.querySelector('.row[data-id="'+scrollToId+'"]');
    if(el){el.scrollIntoView({behavior:'smooth',block:'center'});
      el.classList.add('flash');setTimeout(()=>el.classList.remove('flash'),1200);return;}
  }
  box.scrollTop=box.scrollHeight;
}

/* ---------- Полоса ответа ---------- */
function updateReplyBar(){
  const bar=$('#replyBar');
  if(!replyTo){bar.classList.remove('active');return;}
  bar.classList.add('active');
  const who=replyTo.from===me.username?'Вы':whoIs(replyTo.from);
  const snip=replyTo.img&&!replyTo.text?'🖼 Картинка':(replyTo.text||'');
  $('#replyText').innerHTML='Ответ <b>'+esc(who)+'</b>: '+esc(snip);
}

/* ---------- Входящие сообщения: группы и лички ---------- */
socket.off('private message');
socket.on('private message',(msg)=>{
  let other;
  if(msg.chatId==='broadcast'){other=BROADCAST;}
  else if(String(msg.chatId||'').startsWith(GP)){other=msg.chatId;}
  else other=msg.from===me.username?msg.to:msg.from;
  if(!other)return;
  if(!store[other])store[other]=[];
  if(store[other].some(x=>x._id===msg._id))return;
  store[other].push(msg);
  /* E2EE: расшифровываем зашифрованные сообщения */
  if(msg.enc && window.DG && typeof window.DG.decryptMessage==='function'){
    window.DG.decryptMessage(msg).then(()=>{ if(active===other)renderMessages(); }).catch(()=>{});
  }
  if(active===other){
    renderMessages();
    if(msg.chatId==='broadcast'&&msg.from!==me.username)socket.emit('open broadcast');
    else if(msg.from!==me.username)socket.emit('read chat',other);
  }
  loadChats();
});

/* ---------- Прочтения в группах ---------- */
socket.off('read chat');
socket.on('read chat',(p)=>{
  const key=p.group?GP+p.group:p.by;
  if(key===active&&store[key]){
    let changed=false;
    for(const m of store[key]){if(m.from===me.username&&!m.read){m.read=true;changed=true;}}
    if(changed)renderMessages();
  }
  loadChats();
});

/* ---------- Печатает… в группах ---------- */
socket.off('typing');
socket.on('typing',(p)=>{
  if(!p)return;
  const key=p.group?GP+p.group:p.from;
  if(p.typing)typingMap[key]=Date.now();else delete typingMap[key];
  if(key===active){
    const c=findChat(key);
    const nm=whoIs(p.from);
    $('#typing').textContent=p.typing?nm+' печатает…':'';
  }
  renderChats();
});

/* ---------- Кнопка удаления чата/группы ---------- */
$('#delBtn').onclick=async()=>{
  if(!active||active===BROADCAST)return;
  const c=findChat(active);
  if(String(active).startsWith(GP)){
    if(!(await dgConfirm('Удалить группу «'+(c?c.name:'')+'» у всех участников?',{title:'Удаление группы',danger:true,okText:'Удалить'})))return;
    socket.emit('group delete',{id:active.slice(GP.length)},(r)=>{
      if(r&&r.ok){active=null;replyTo=null;updateReplyBar();$('#chatWrap').classList.remove('active');$('#empty').style.display='flex';loadChats();}
      else dgAlert((r&&r.error)||'Ошибка удаления');
    });
    return;
  }
  const label=c?c.name+' (@'+c.username+')':'';
  if(await dgConfirm('Удалить чат с '+label+'? Переписка останется у собеседника.',{title:'Удаление чата',danger:true,okText:'Удалить'})){
    socket.emit('remove friend',active,()=>{
      active=null;replyTo=null;updateReplyBar();
      $('#chatWrap').classList.remove('active');
      $('#empty').style.display='flex';
      loadChats();});
  }
};

/* ---------- Загрузка чатов + страховка активного ---------- */
function loadChats(cb){
  socket.emit('load chats',(res)=>{
    if(res&&res.ok){
      chats=res.chats;
      if(active&&!findChat(active)){
        active=null;replyTo=null;updateReplyBar();
        $('#chatWrap').classList.remove('active');
        $('#empty').style.display='flex';
      }
      renderChats();if(cb)cb();
    }
  });
}

/* ---------- Диалог создания группы ---------- */
function createGroupDialog(){
  socket.emit('group candidates',(res)=>{
    if(!res||!res.ok)return dgAlert((res&&res.error)||'Не удалось загрузить пользователей');
    const overlay=document.createElement('div');overlay.className='gp-overlay';
    const card=document.createElement('div');card.className='gp-card';
    card.innerHTML='<div class="dg-title" style="margin-bottom:8px"><div class="dg-ico"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg></div><span>Новая группа</span></div>'
      +'<input class="dg-input" id="grpNameInp" placeholder="Название группы" maxlength="50">'
      +'<div class="grp-list" id="grpCands"></div>'
      +'<div class="dg-btns"><button class="dg-btn dg-cancel" id="grpCancel">Отмена</button><button class="dg-btn dg-ok" id="grpCreate">Создать</button></div>'
      +'<div class="dg-err" id="grpErr"></div>';
    overlay.appendChild(card);document.body.appendChild(overlay);
    const cands=$('#grpCands'),err=$('#grpErr');
    for(const u of res.users){
      const lab=document.createElement('label');lab.className='grp-check';
      lab.innerHTML='<input type="checkbox" value="'+esc(u.username)+'">'
        +'<div class="gm-ava" style="background:'+avaColor(u.username)+'">'+esc(initial(u.name))+'</div>'
        +'<div class="gm-body"><div class="gm-name">'+esc(u.name)+'</div><div class="gm-sub">@'+esc(u.username)+'</div></div>';
      cands.appendChild(lab);
    }
    $('#grpCancel').onclick=()=>overlay.remove();
    overlay.addEventListener('mousedown',(e)=>{if(e.target===overlay)overlay.remove();});
    $('#grpNameInp').addEventListener('keydown',(e)=>{if(e.key==='Enter')$('#grpCreate').click();});
    $('#grpCreate').onclick=()=>{
      const name=$('#grpNameInp').value.trim();
      if(!name){err.textContent='Введите название группы';return;}
      const members=[...cands.querySelectorAll('input:checked')].map(i=>i.value);
      socket.emit('create group',{name,members},(r)=>{
        if(r&&r.ok){overlay.remove();loadChats(()=>openChat(GP+r.id));}
        else err.textContent=(r&&r.error)||'Ошибка';
      });
    };
    setTimeout(()=>$('#grpNameInp').focus(),50);
  });
}

/* ---------- Панель участников ---------- */
let gpanel=null,gpanelOv=null;
function closeGroupPanel(){if(gpanelOv){gpanelOv.remove();gpanelOv=null;}gpanel=null;}
function openGroupPanel(){
  const c=findChat(active);if(!c||!c.isGroup)return;
  socket.emit('group info',{id:c.username.slice(GP.length)},(res)=>{
    if(!res||!res.ok)return dgAlert((res&&res.error)||'Ошибка');
    gpanel=res.group;c.group=res.group;
    renderGroupPanel();
  });
}
function renderGroupPanel(){
  closeGroupPanel();
  const g=gpanel;if(!g)return;
  const amOwner=g.owner===me.username||isRoot();
  const myMm=(g.members.find(x=>x.username===me.username)||{role:'member',perms:{}});
  const canAdd=amOwner||(myMm.role==='admin'&&myMm.perms&&myMm.perms.add);
  const canDelUsers=amOwner||(myMm.role==='admin'&&myMm.perms&&myMm.perms.delUsers);
  const ov=document.createElement('div');ov.className='gp-overlay';gpanelOv=ov;
  const card=document.createElement('div');card.className='gp-card';
  card.innerHTML='<div class="dg-title"><div class="dg-ico"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div><span>'+esc(g.name)+'</span></div>'
    +'<div class="gm-sub">'+g.members.length+' '+plural(g.members.length,['участник','участника','участников'])+'</div>'
    +'<div class="grp-list" id="gmList"></div>'
    +'<div class="dg-btns">'
    +(canAdd?'<button class="dg-btn dg-cancel" id="gmAdd">+ Добавить участников</button>':'')
    +(myMm.role==='member'?'<button class="dg-btn dg-ok danger" id="gmLeave">Покинуть группу</button>':'')
    +'<button class="dg-btn dg-cancel" id="gmClose">Закрыть</button></div>';
  ov.appendChild(card);document.body.appendChild(ov);
  const listEl=$('#gmList');
  for(const m of g.members){
    const row=document.createElement('div');row.className='gm-row';
    const av=document.createElement('div');av.className='gm-ava';av.style.background=avaColor(m.username);
    if(m.avatar)av.innerHTML='<img src="'+esc(m.avatar)+'">';else av.textContent=initial(m.name);
    const body=document.createElement('div');body.className='gm-body';
    body.innerHTML='<div class="gm-name">'+esc(m.name)+' '+badgesFor(m)+'</div>'
      +'<div class="gm-sub">@'+esc(m.username)+'</div>';
    const bd=document.createElement('span');
    bd.className='gm-badge '+(m.role==='owner'?'owner':(m.role==='admin'?'admin':''));
    bd.textContent=m.role==='owner'?'Владелец':(m.role==='admin'?'Админ':'Участник');
    row.appendChild(av);row.appendChild(body);row.appendChild(bd);
    if(amOwner&&m.username!==me.username){
      const adm=document.createElement('button');adm.className='gm-btn';
      adm.textContent=m.role==='admin'?'Снять админа':'Сделать админом';
      adm.onclick=()=>{
        const isAdmin=m.role==='admin';
        socket.emit('group promote',{id:g.id,username:m.username,admin:!isAdmin,perms:isAdmin?null:{add:false,delMsg:false,delUsers:false}},(r)=>{
          if(r&&r.ok)refreshPanel();else dgAlert((r&&r.error)||'Ошибка');
        });
      };
      row.appendChild(adm);
    }
    if(amOwner&&m.role==='admin'){
      const perms=m.perms||{};
      const pc=document.createElement('div');
      pc.style.cssText='display:flex;flex-wrap:wrap;gap:6px 10px;padding:2px 0 6px 46px';
      const pt=document.createElement('div');pt.style.cssText='width:100%;font-size:11px;color:var(--muted,#8b8b9e)';pt.textContent='Права админа:';
      pc.appendChild(pt);
      for(const pair of [['add','приглашать'],['delMsg','уд. сообщений'],['delUsers','уд. участников']]){
        const lb=document.createElement('label');lb.className='grp-perm';
        lb.innerHTML='<input type="checkbox" '+(perms[pair[0]]?'checked':'')+'> '+pair[1];
        lb.querySelector('input').onchange=(e)=>{
          const np=Object.assign({},perms);np[pair[0]]=e.target.checked;
          socket.emit('group promote',{id:g.id,username:m.username,admin:true,perms:np},(r)=>{
            if(r&&r.ok)refreshPanel();else dgAlert((r&&r.error)||'Ошибка');
          });
        };
        pc.appendChild(lb);
      }
      listEl.appendChild(row);listEl.appendChild(pc);
      continue;
    }
    if(canDelUsers&&m.username!==me.username&&m.username!==g.owner){
      const rm=document.createElement('button');rm.className='gm-btn danger';rm.textContent='Исключить';
      rm.onclick=async()=>{
        if(await dgConfirm('Исключить '+m.name+' из группы?',{title:'Исключение',danger:true,okText:'Исключить'}))
          socket.emit('group remove',{id:g.id,username:m.username},(r)=>{if(r&&r.ok)refreshPanel();else dgAlert((r&&r.error)||'Ошибка');});
      };
      row.appendChild(rm);
    }
    listEl.appendChild(row);
  }
  $('#gmClose').onclick=closeGroupPanel;
  ov.addEventListener('mousedown',(e)=>{if(e.target===ov)closeGroupPanel();});
  const addBtnEl=$('#gmAdd');
  if(addBtnEl)addBtnEl.onclick=()=>{
    socket.emit('group candidates',(res)=>{
      if(!res||!res.ok)return dgAlert((res&&res.error)||'Ошибка');
      const existing=new Set(g.members.map(x=>x.username));
      const free=res.users.filter(u=>!existing.has(u.username));
      if(!free.length)return dgAlert('Все пользователи уже в группе');
      const ov2=document.createElement('div');ov2.className='gp-overlay';
      const card2=document.createElement('div');card2.className='gp-card';
      card2.innerHTML='<div class="dg-title"><div class="dg-ico"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg></div><span>Добавить участников</span></div>'
        +'<div class="grp-list" id="grpCands2"></div>'
        +'<div class="dg-btns"><button class="dg-btn dg-cancel">Отмена</button><button class="dg-btn dg-ok">Добавить</button></div>';
      ov2.appendChild(card2);document.body.appendChild(ov2);
      const box2=$('#grpCands2');
      for(const u of free){
        const lab=document.createElement('label');lab.className='grp-check';
        lab.innerHTML='<input type="checkbox" value="'+esc(u.username)+'">'
          +'<div class="gm-ava" style="background:'+avaColor(u.username)+'">'+esc(initial(u.name))+'</div>'
          +'<div class="gm-body"><div class="gm-name">'+esc(u.name)+'</div><div class="gm-sub">@'+esc(u.username)+'</div></div>';
        box2.appendChild(lab);
      }
      card2.querySelector('.dg-cancel').onclick=()=>ov2.remove();
      ov2.addEventListener('mousedown',(e)=>{if(e.target===ov2)ov2.remove();});
      card2.querySelector('.dg-ok').onclick=()=>{
        const picks=[...box2.querySelectorAll('input:checked')].map(i=>i.value);
        if(!picks.length){ov2.remove();return;}
        socket.emit('group add',{id:g.id,usernames:picks},(r)=>{
          ov2.remove();
          if(r&&r.ok)refreshPanel();else dgAlert((r&&r.error)||'Ошибка');
        });
      };
    });
  };
  const lv=$('#gmLeave');
  if(lv)lv.onclick=async()=>{
    if(await dgConfirm('Покинуть группу?',{title:'Выход из группы',danger:true,okText:'Покинуть'})){
      socket.emit('group leave',{id:g.id},(r)=>{
        closeGroupPanel();
        if(r&&r.ok){active=null;replyTo=null;updateReplyBar();$('#chatWrap').classList.remove('active');$('#empty').style.display='flex';loadChats();}
        else dgAlert((r&&r.error)||'Ошибка');
      });
    }
  };
}
function refreshPanel(){
  if(!gpanel)return;
  const c=findChat(GP+gpanel.id);
  socket.emit('group info',{id:gpanel.id},(res)=>{
    if(res&&res.ok){gpanel=res.group;if(c)c.group=res.group;renderGroupPanel();}
    else closeGroupPanel();
  });
}

/* ================== Кнопка «Групповой чат» — точно как «+ Новый чат» ================== */
(function addGroupBtn(){
  let tries=0;
  (function init(){
    const add=document.querySelector('#addBtn');
    if(!add){if(++tries<200)setTimeout(init,50);return;}

    /* 1. Зеркалим авторские CSS-правила: каждое правило для #addBtn копируем для #grpBtn
          (включая :hover и правила внутри @media) — кнопки гарантированно одинаковые */
    if(!document.querySelector('#grpBtnMirror')){
      const mirror=document.createElement('style');mirror.id='grpBtnMirror';
      let rules=[];
      const grab=(list)=>{for(const r of list){
        if(r.type===1){
          const sel=r.selectorText||'';
          if(sel.includes('#addBtn')){
            rules.push(sel.split(',').map(s=>s.trim().split('#addBtn').join('#grpBtn')).join(', ')+'{'+r.style.cssText+'}');
          }
        } else if(r.type===4){ grab(r.cssRules); }
      }};
      for(const sheet of document.styleSheets){
        let list;try{list=sheet.cssRules;}catch(e){continue;}
        if(list)grab(list);
      }
      mirror.textContent=rules.join('\n');
      document.head.appendChild(mirror);
    }

    /* 2. Снимаем чужие инлайн-стили с кнопки (если раньше вставлялись копии computed-стилей) */
    let g=document.querySelector('#grpBtn');
    if(!g){
      g=add.cloneNode(false);
      g.id='grpBtn';
      g.removeAttribute('onclick');
      g.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg><span>Групповой чат</span>';
    }
    g.style.cssText='';

    /* 3. Обе кнопки в один ряд, строго по 50% ширины */
    let wrap=document.querySelector('#grpBtnWrap');
    if(!wrap){
      wrap=document.createElement('div');wrap.id='grpBtnWrap';
      add.parentNode.insertBefore(wrap,add);
      wrap.appendChild(add);
    }
    if(g.parentNode!==wrap)wrap.appendChild(g);

    g.onclick=(e)=>{e.preventDefault();createGroupDialog();};

    /* 4. Прячем обе кнопки в админ-панели */
    if(typeof setAdminMode==='function'){
      const orig=setAdminMode;
      try{
        setAdminMode=function(v){
          const r=orig(v);
          // v: false/'chats' — чаты; 'users'/'reports'/true — админ-режим (обе кнопки прячем)
          const isChats = (v===false || v==='chats' || v==null);
          const w=document.querySelector('#grpBtnWrap');
          if(w)w.style.display=isChats?'flex':'none';
          return r;
        };
        if(typeof adminMode!=='undefined'&&adminMode){const w=document.querySelector('#grpBtnWrap');if(w)w.style.display='none';}
      }catch(e){}
    }
  })();
})();
const GP = 'group:';
/* ================== ГРУППЫ: смена названия и аватарки ================== */
(function(){
  const GPRE='group:';
  const svgGroup='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';

  /* Список чатов: показываем аватарку группы, если она есть */
  const RC0=renderChats;
  renderChats=function(){
    RC0();
    try{
      const q=($('#search').value||'').trim().toLowerCase().replace(/^@/,'');
      const shown=chats.filter(c=>!q||c.name.toLowerCase().includes(q)||c.username.includes(q));
      const list=$('#chatList');
      for(let i=0;i<shown.length&&i<list.children.length;i++){
        const c=shown[i]; if(!c.isGroup||!c.avatar)continue;
        const av=list.children[i]&&list.children[i].querySelector('.avatar');
        if(!av)continue;
        av.innerHTML='';
        const img=document.createElement('img'); img.src=c.avatar;
        img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:inherit';
        av.appendChild(img);
      }
    }catch(e){}
  };

  /* Шапка: клик по аватарке группы меняет её */
  const RH0=renderHeader;
  renderHeader=function(){
    RH0();
    try{
      const c=findChat(active);
      const canEdit=c&&c.isGroup&&c.group&&c.group.canEdit;
      if(canEdit){
        $('#chAva').style.cursor='pointer';
        $('#chAva').title='Сменить аватарку группы';
        $('#chAva').onclick=()=>{ gpanel=c.group; grpAvaPick(); };
      } else { $('#chAva').style.cursor=''; $('#chAva').title=''; $('#chAva').onclick=null; }
    }catch(e){}
  };

  /* Панель участников: кнопки «Сменить аватарку» и «Переименовать» */
  const RGP0=renderGroupPanel;
  renderGroupPanel=function(){
    RGP0();
    try{ patchGroupPanel(); }catch(e){}
  };
  function patchGroupPanel(){
    if(!gpanel||!gpanelOv||!gpanel.canEdit)return;
    const card=gpanelOv.querySelector('.gp-card'); if(!card)return;
    const sec=document.createElement('div');
    sec.style.cssText='display:flex;align-items:center;gap:10px;padding-bottom:12px;margin-bottom:10px;border-bottom:1px solid var(--border)';
    const av=document.createElement('div'); av.className='avatar grp-av';
    av.style.cssText='width:46px;height:46px;border-radius:12px;flex-shrink:0;cursor:pointer';
    if(gpanel.avatar){
      av.innerHTML='';
      const img=document.createElement('img'); img.src=gpanel.avatar;
      img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:inherit';
      av.appendChild(img);
    } else av.innerHTML=svgGroup;
    av.onclick=grpAvaPick;
    sec.appendChild(av);
    const btns=document.createElement('div'); btns.style.cssText='display:flex;flex-direction:column;gap:6px;flex:1';
    const bAva=document.createElement('button'); bAva.textContent='Сменить аватарку';
    bAva.style.cssText='background:var(--accent);color:#fff;border:0;border-radius:10px;padding:8px;font-size:13px;font-weight:600;cursor:pointer';
    bAva.onclick=grpAvaPick;
    const bName=document.createElement('button'); bName.textContent='Переименовать';
    bName.style.cssText='background:var(--panel2);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:8px;font-size:13px;font-weight:600;cursor:pointer';
    bName.onclick=renameGroup;
    btns.appendChild(bAva); btns.appendChild(bName);
    sec.appendChild(btns);
    card.insertBefore(sec, card.children[1]||card.firstChild);
  }

  /* Переименование */
  async function renameGroup(){
    if(!gpanel)return;
    const nn=await dgPrompt('Новое название группы',{title:'Переименование группы',value:gpanel.name||'',placeholder:'1–50 символов',okText:'Сохранить',
      validate:v=>{const t=v.trim(); if(!t)return 'Введите название'; if(t.length>50)return 'Название: до 50 символов'; return null;}});
    if(nn===null)return;
    socket.emit('group update info',{id:gpanel.id,name:nn.trim()},(r)=>{
      if(r&&r.ok){
        const c=findChat(GPRE+gpanel.id);
        if(c){ c.name=nn.trim(); if(c.group)c.group.name=nn.trim(); }
        gpanel.name=nn.trim();
        renderChats(); renderHeader(); renderGroupPanel();
      } else dgAlert((r&&r.error)||'Ошибка');
    });
  }

  /* Аватарка группы */
  let grpAvaInput=null;
  function grpAvaPick(){
    if(!gpanel)return;
    if(!grpAvaInput){
      grpAvaInput=document.createElement('input');
      grpAvaInput.type='file'; grpAvaInput.accept='image/*';
      grpAvaInput.style.display='none';
      document.body.appendChild(grpAvaInput);
      grpAvaInput.addEventListener('change',()=>{
        const f=grpAvaInput.files&&grpAvaInput.files[0];
        grpAvaInput.value='';
        if(f) uploadGroupAvatar(f);
      });
    }
    grpAvaInput.click();
  }
  async function uploadGroupAvatar(file){
    const id=gpanel&&gpanel.id; if(!id)return;
    const fd=new FormData(); fd.append('token',token); fd.append('image',file);
    let r;
    try{ r=await fetch('/upload',{method:'POST',body:fd}).then(x=>x.json()); }
    catch(e){ return dgAlert('Ошибка загрузки картинки'); }
    if(!r||!r.ok) return dgAlert((r&&r.error)||'Ошибка загрузки');
    socket.emit('group update info',{id,avatar:r.file},(res)=>{
      if(res&&res.ok){
        const c=findChat(GPRE+id);
        if(c){ c.avatar=r.file; if(c.group)c.group.avatar=r.file; }
        if(gpanel&&gpanel.id===id)gpanel.avatar=r.file;
        renderChats(); renderHeader(); renderGroupPanel();
      } else dgAlert((res&&r&&res.error)||'Ошибка');
    });
  }

  /* После обновления списка обновляем и шапку открытой группы */
  const LC0=loadChats;
  loadChats=function(cb){
    LC0(function(){
      try{ if(active&&String(active).startsWith(GPRE)) renderHeader(); }catch(e){}
      if(cb)cb();
    });
  };
})();
/* ================== НЕПРОЧИТАННЫЕ + УВЕДОМЛЕНИЯ + ПЕРЕСЫЛКА ================== */
(function(){
  const GPRE='group:';
  let unread={};
  const baseTitle=document.title;
  const msgCache=new Map();

  function totalUnread(){ let s=0; for(const k in unread) s+=(unread[k]||0); return s; }
  function updateTitle(){ document.title=(totalUnread()>0?'('+totalUnread()+') ':'')+baseTitle; }
  function chatName(id){ const c=findChat(id); return c?c.name:(String(id).indexOf(GPRE)===0?'Группа':String(id)); }
  function myUsername(){
    try{
      if(typeof window.me!=='undefined'&&window.me&&window.me.username)return window.me.username;
      if(typeof window.profile!=='undefined'&&window.profile&&window.profile.username)return window.profile.username;
    }catch(e){}
    return null;
  }

  function seenChat(id){
    unread[id]=0;
    try{ socket.emit('chat seen',{chat:id}); }catch(e){}
    updateTitle(); renderChats();
  }

  function notify(chatId,msg){
    try{
      if(!('Notification' in window))return;
      if(Notification.permission!=='granted')return;
      let body=(msg&&msg.text)?String(msg.text):'';
      if(!body&&msg&&msg.file)body='📷 Картинка';
      body=body.slice(0,120);
      const n=new Notification(chatName(chatId),{body});
      n.onclick=()=>{ try{ window.focus(); n.close(); }catch(e){} };
    }catch(e){}
  }
  document.addEventListener('click',function(){
    try{ if('Notification' in window&&Notification.permission==='default') Notification.requestPermission(); }catch(e){}
  },{once:true});
  window.addEventListener('focus',()=>{ try{ if(active&&unread[active]) seenChat(active); }catch(e){} });
  document.addEventListener('visibilitychange',()=>{ try{ if(!document.hidden&&active&&unread[active]) seenChat(active); }catch(e){} });

  function noteIncoming(chatId,msg){
    try{
      if(!chatId)return;
      const mine=myUsername();
      if(mine&&msg&&msg.from===mine)return;
      const isActive=(chatId===active&&!document.hidden&&document.hasFocus());
      if(isActive){ seenChat(chatId); return; }
      unread[chatId]=(unread[chatId]||0)+1;
      updateTitle(); renderChats();
      if(msg && mine && msg.text && new RegExp('@'+mine+'\\b','i').test(msg.text)) playMention();
      if(document.hidden) notify(chatId,msg);
    }catch(e){}
  }

  /* Мягкий звук упоминания (без файлов — синтез через WebAudio) */
  let mentionCtx=null;
  function playMention(){
    try{
      if(localStorage.getItem('darkgram_sound')==='off')return;
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return;
      if(!mentionCtx) mentionCtx=new AC();
      const ctx=mentionCtx;
      if(ctx.state==='suspended'){ try{ ctx.resume(); }catch(e){} }
      const now=ctx.currentTime;
      [880,1174].forEach((f,i)=>{
        const o=ctx.createOscillator(), g=ctx.createGain();
        o.type='sine'; o.frequency.value=f;
        g.gain.setValueAtTime(0.0001,now+i*0.12);
        g.gain.exponentialRampToValueAtTime(0.09,now+i*0.12+0.02);
        g.gain.exponentialRampToValueAtTime(0.0001,now+i*0.12+0.14);
        o.connect(g).connect(ctx.destination);
        o.start(now+i*0.12); o.stop(now+i*0.12+0.16);
      });
    }catch(e){}
  }

  /* --- ловим входящие сообщения по форме данных, а не по названию события --- */
  function deepMsg(x,depth){
    if(!x||typeof x!=='object'||depth>2)return null;
    const m=(x.msg&&typeof x.msg==='object')?x.msg:x;
    const from=(typeof m.from==='string')?m.from:(m.from&&m.from.username)||m.author||(m.user&&m.user.username);
    if(!from||!((typeof m.text==='string'&&m.text.length)||(typeof m.file==='string'&&m.file)))return null;
    const chat=(typeof x.chat==='string'&&x.chat)||(typeof x.chatId==='string'&&x.chatId)
      ||(typeof m.chat==='string'&&m.chat)||(typeof m.chatId==='string'&&m.chatId)
      ||(x.group&&x.group.id?GPRE+x.group.id:null)||(m.group&&m.group.id?GPRE+m.group.id:null);
    if(!chat)return null;
    return {chat,from,text:m.text,file:m.file,id:(m._id||m.id||m.mid||null)};
  }
  const origOne=socket.onevent;
  socket.onevent=function(packet){
    try{
      if(packet&&Array.isArray(packet.data)){
        for(const a of packet.data.slice(1)){
          const info=deepMsg(a,0);
          if(info){
            if(info.id){ msgCache.set(String(info.id),{chat:info.chat,from:info.from,text:info.text||'',file:info.file||null});
              if(msgCache.size>800)msgCache.delete(msgCache.keys().next().value); }
            noteIncoming(info.chat,{from:info.from,text:info.text,file:info.file});
          }
        }
      }
    }catch(e){}
    origOne.call(socket,packet);
  };

  socket.on('unread state',d=>{ try{ if(d&&d.counts){ unread=d.counts; updateTitle(); renderChats(); } }catch(e){} });
  function requestUnread(){ try{ socket.emit('unread get',(r)=>{ if(r&&r.ok&&r.counts){ unread=r.counts; updateTitle(); renderChats(); } }); }catch(e){} }
  if(socket.connected)requestUnread();
  socket.on('connect',requestUnread);

  /* --- бейджи в списке чатов --- */
  const RC0=renderChats;
  renderChats=function(){
    RC0();
    try{
      const list=$('#chatList'); if(!list)return;
      const q=($('#search').value||'').trim().toLowerCase().replace(/^@/,'');
      const shown=chats.filter(c=>!q||c.name.toLowerCase().includes(q)||c.username.includes(q));
      for(let i=0;i<shown.length;i++){
        const item=list.children[i]; if(!item)continue;
        if(getComputedStyle(item).position==='static')item.style.position='relative';
        const n=unread[shown[i].username]||0;
        let b=item.querySelector('.unb');
        if(n>0){
          if(!b){ b=document.createElement('div'); b.className='unb';
            b.style.cssText='position:absolute;top:6px;right:8px;background:var(--accent);color:#fff;border-radius:10px;min-width:18px;height:18px;line-height:18px;text-align:center;font-size:11px;font-weight:700;padding:0 5px';
            item.appendChild(b); }
          b.textContent=n>99?'99+':String(n);
        } else if(b) b.remove();
      }
    }catch(e){}
  };

  /* --- сброс при открытии чата --- */
  const RH0=renderHeader;
  renderHeader=function(){
    RH0();
    try{ if(active) seenChat(active); }catch(e){}
  };

  /* ================== ПЕРЕСЫЛКА ================== */
  let learnedSend=null, fwdMenu=null, askedOnce=false;

  const origEmit=socket.emit.bind(socket);
  socket.emit=function(ev){
    const args=Array.prototype.slice.call(arguments,1);
    try{
      if(typeof ev==='string'&&args.length){
        let chatId=null,msgObj=null;
        for(const a of args){
          if(typeof a==='string'&&chats.some(c=>c.username===a)) chatId=a;
          else if(a&&typeof a==='object'){
            if(chatId==null&&(typeof a.chat==='string'||typeof a.chatId==='string')) chatId=a.chat||a.chatId;
            if(((typeof a.text==='string'&&a.text.length)||(typeof a.file==='string'))) msgObj=a;
          }
        }
        if(chatId&&msgObj) learnedSend={ev,args:args.slice(),chatId};
      }
    }catch(e){}
    return origEmit(ev,...args);
  };

  const LC0=loadChats;
  loadChats=function(cb){
    LC0(function(){
      try{
        if(!askedOnce){ askedOnce=true; setTimeout(requestUnread,300); }
        if(active) seenChat(active);
      }catch(e){}
      if(cb)cb();
    });
  };

  function pickMsgEl(t){
    try{ return t.closest?t.closest('.msg,[data-id],[data-mid],[data-msg],.message'):null; }catch(e){ return null; }
  }
  function extractMsg(el){
    try{
      const id=el.getAttribute&&(el.getAttribute('data-id')||el.getAttribute('data-mid')||el.getAttribute('data-msg'));
      if(id&&msgCache.has(String(id)))return Object.assign({},msgCache.get(String(id)));
      const txt=(el.innerText||el.textContent||'');
      for(const [mid,rec] of msgCache){
        if(rec.chat===active&&rec.text&&txt.includes(rec.text))return{text:rec.text,file:rec.file};
      }
      let file=null;
      for(const img of el.querySelectorAll('img')){
        if(img.closest('.avatar')||/(ava|avatar)/i.test(img.className||''))continue;
        try{ const u=new URL(img.src,location.href); if(u.pathname.indexOf('/uploads/')===0)file=u.pathname; }catch(e){}
      }
      let text=txt.trim().replace(/\d{1,2}:\d{2}\s*$/,'').trim();
      return {text:text,file:file};
    }catch(e){ return null; }
  }

  function showFwdMenu(x,y,msg){
    hideFwdMenu();
    if(!msg||(!msg.text&&!msg.file))return;
    fwdMenu=document.createElement('div');
    fwdMenu.style.cssText='position:fixed;z-index:999999;background:var(--panel);border:1px solid var(--border);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.35);overflow:hidden';
    const b=document.createElement('div'); b.textContent='↪ Переслать';
    b.style.cssText='padding:10px 16px;cursor:pointer;color:var(--text);font-size:14px;font-weight:600;white-space:nowrap';
    b.onmouseenter=()=>b.style.background='var(--panel2)';
    b.onmouseleave=()=>b.style.background='';
    b.onclick=(e)=>{ e.stopPropagation(); hideFwdMenu(); pickTarget(msg,(t)=>doForward(t,msg)); };
    fwdMenu.appendChild(b);
    document.body.appendChild(fwdMenu);
    const r=fwdMenu.getBoundingClientRect();
    fwdMenu.style.left=Math.max(8,Math.min(x,innerWidth-r.width-8))+'px';
    fwdMenu.style.top=Math.max(8,Math.min(y,innerHeight-r.height-8))+'px';
  }
  function hideFwdMenu(){ if(fwdMenu){ try{fwdMenu.remove();}catch(e){} fwdMenu=null; } }
  document.addEventListener('contextmenu',e=>{
    const el=pickMsgEl(e.target);
    if(!el)return;
    e.preventDefault();
    showFwdMenu(e.clientX,e.clientY,extractMsg(el));
  });
  document.addEventListener('click',hideFwdMenu);
  window.addEventListener('scroll',hideFwdMenu,true);
  let lpT=null;
  document.addEventListener('touchstart',e=>{
    const el=pickMsgEl(e.target); if(!el)return;
    lpT=setTimeout(()=>{ try{ const t=e.touches[0]; showFwdMenu(t.clientX,t.clientY,extractMsg(el)); }catch(err){} },550);
  },{passive:true});
  const lpClear=()=>{ if(lpT){clearTimeout(lpT);lpT=null;} };
  document.addEventListener('touchend',lpClear);
  document.addEventListener('touchmove',lpClear,{passive:true});

  function pickTarget(msg,cb){
    const ov=document.createElement('div');
    ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99999;display:flex;align-items:center;justify-content:center';
    const card=document.createElement('div');
    card.style.cssText='background:var(--panel);border:1px solid var(--border);border-radius:16px;padding:16px;width:min(360px,92vw);max-height:70vh;display:flex;flex-direction:column';
    const h=document.createElement('div'); h.textContent='Куда переслать';
    h.style.cssText='font-weight:700;margin-bottom:10px;color:var(--text)';
    card.appendChild(h);
    const box=document.createElement('div');
    box.style.cssText='overflow:auto;display:flex;flex-direction:column;gap:6px';
    const targets=(chats||[]).filter(c=>c.username!==active);
    if(!targets.length){
      const d=document.createElement('div'); d.textContent='Нет других чатов'; d.style.color='var(--text)'; box.appendChild(d);
    }
    for(const c of targets){
      const row=document.createElement('div');
      row.style.cssText='display:flex;align-items:center;gap:10px;padding:10px;border-radius:12px;cursor:pointer;background:var(--panel2);border:1px solid var(--border)';
      const nm=document.createElement('div');
      nm.textContent=c.name;
      nm.style.cssText='font-weight:600;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      row.appendChild(nm);
      row.onclick=()=>{ ov.remove(); cb(c.username); };
      box.appendChild(row);
    }
    card.appendChild(box);
    const cancel=document.createElement('button'); cancel.textContent='Отмена';
    cancel.style.cssText='margin-top:10px;background:var(--panel2);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:8px;cursor:pointer';
    cancel.onclick=()=>ov.remove();
    card.appendChild(cancel);
    ov.appendChild(card); document.body.appendChild(ov);
    ov.onclick=(e)=>{ if(e.target===ov)ov.remove(); };
  }

  function buildForwardArgs(target,msg){
    if(!learnedSend)return null;
    const out=learnedSend.args.map(a=>{
      if(a&&typeof a==='object'){ try{ return JSON.parse(JSON.stringify(a)); }catch(e){ return {}; } }
      if(typeof a==='function')return function(){};
      return a;
    });
    const chatKey=learnedSend.chatId;
    const walk=(o,depth)=>{
      if(!o||typeof o!=='object'||depth>4)return;
      for(const k of Object.keys(o)){
        const v=o[k];
        if(typeof v==='string'){ if(k==='chat'||k==='chatId'||k==='to'||v===chatKey)o[k]=target; }
        else if(v&&typeof v==='object')walk(v,depth+1);
      }
    };
    for(const a of out)walk(a,0);
    const fill=(o,depth)=>{
      if(!o||typeof o!=='object'||depth>4)return false;
      if(typeof o.text==='string'||('text' in o)||msg.text)o.text=msg.text||'';
      if(typeof o.file==='string'||('file' in o)||msg.file)o.file=msg.file||null;
      for(const k of ['reply','replyTo','replyId','quoted'])if(k in o)o[k]=null;
      return (typeof o.text==='string')||(typeof o.file==='string');
    };
    let done=false;
    for(const a of out){ if(fill(a,0)){done=true;break;} }
    return done?{ev:learnedSend.ev,args:out}:null;
  }

  function doForward(target,msg){
    const built=buildForwardArgs(target,msg);
    if(!built)return dgAlert('Сначала отправьте в этой сессии любое сообщение — после этого пересылка заработает');
    socket.emit(built.ev,...built.args);
    const c=findChat(target);
    dgAlert('Переслано в «'+(c?c.name:target)+'»');
  }
  /* Меню по выделенному тексту живёт в отдельном блоке ниже — отдаём ему эти функции */
  window.dgPickTarget=pickTarget;
  window.dgDoForward=doForward;
})();

/* ---------- Мобильная адаптация ---------- */
(function(){
  const mq = window.matchMedia('(max-width: 768px)');
  const isMobile = () => mq.matches;
  const app = document.getElementById('app');

  // Кнопка «Назад» в шапке чата (вставляем один раз)
  const header = document.getElementById('chatHeader');
  if (header && !header.querySelector('.mobile-back')) {
    const b = document.createElement('button');
    b.className = 'icon-btn mobile-back';
    b.setAttribute('aria-label', 'Назад к списку чатов');
    b.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
    b.addEventListener('click', (e) => { e.preventDefault(); closeChat(); });
    header.insertBefore(b, header.firstChild);
  }

  // Крестик в шапке — полное закрытие чата (ПК и мобилки)
  const closeBtn = document.getElementById('chatClose');
  if (closeBtn) closeBtn.addEventListener('click', (e) => { e.preventDefault(); closeChat(); });

  // Esc на ПК также закрывает открытый чат (только если не открыт диалог)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const mm = document.querySelector('#mediaModal.active');
    if (mm) { mm.classList.remove('active'); return; }
    if (document.querySelector('.dg-overlay, .gp-overlay')) return;
    if (active) closeChat();
  });

  // Горячие клавиши
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable);
    // Alt+M — медиа чата
    if (e.altKey && (e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь')) {
      if (active) { e.preventDefault(); openMediaModal(); }
      return;
    }
    // Alt+P — профиль
    if (e.altKey && (e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'З')) {
      if (me) { e.preventDefault(); $('#profileBtn') && $('#profileBtn').click(); }
      return;
    }
  });

  // Аппаратная кнопка «Назад» на Android / свайп-назад в iOS-браузере
  history.replaceState({ dg: 'root' }, '');
  window.addEventListener('popstate', () => {
    if (active) { closeChat(); }
  });
  document.addEventListener('click', (e) => {
    if (!isMobile() || !app) return;
    if (e.target.closest('.chat-item')) history.pushState({ dg: 'chat' }, '');
  }, true);

  // Тап по сообщению — показать кнопки (ответить, реакции и т.д.)
  document.addEventListener('click', (e) => {
    if (!isMobile()) return;
    const bubble = e.target.closest('.bubble');
    document.querySelectorAll('.row.show-actions').forEach(r => {
      if (!bubble || !r.contains(bubble)) r.classList.remove('show-actions');
    });
    if (bubble) {
      const row = bubble.closest('.row');
      if (row) row.classList.add('show-actions');
    }
  });

  // Если экран стал широким (повернули телефон / открыли на ПК) — сбрасываем режим
  const onChange = () => { if (!mq.matches && app) app.classList.remove('mobile-chat-open'); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
})();

/* ---------- Меню действий по выделенному тексту ---------- */
(function(){
  let backdrop=null, menu=null, selText='';

  function closeSelMenu(){
    if(menu){ try{menu.remove();}catch(e){} menu=null; }
    if(backdrop){ try{backdrop.remove();}catch(e){} backdrop=null; }
    selText='';
  }

  /* Какой чат/группа сейчас открыт — чтобы понять, можно ли править */
  function selMsgInfo(){
    try{
      const sel=window.getSelection();
      if(!sel||sel.isCollapsed||!sel.rangeCount)return null;
      const range=sel.getRangeAt(0);
      let node=range.commonAncestorContainer;
      if(node.nodeType===3)node=node.parentNode;
      const bubble=node&&node.closest?node.closest('#messages .bubble'):null;
      if(!bubble)return null;
      const row=bubble.closest('.row');
      const id=row&&row.dataset?row.dataset.id:null;
      const text=String(sel.toString()||'').trim();
      if(!text)return null;
      return { bubble, row, id, text };
    }catch(e){ return null; }
  }

  function findMsgById(id){
    try{
      const msgs=store[active]||[];
      return msgs.find(m=>String(m._id)===String(id))||null;
    }catch(e){ return null; }
  }

  function msgFile(m){
    if(!m)return null;
    if(m.img)return m.img;
    if(m.file)return m.file;
    return null;
  }

  function openSelMenu(info, x, y){
    closeSelMenu();
    selText=info.text;

    backdrop=document.createElement('div');
    backdrop.className='sel-backdrop';
    backdrop.addEventListener('click', closeSelMenu);
    backdrop.addEventListener('touchend', (e)=>{ e.preventDefault(); closeSelMenu(); });
    document.body.appendChild(backdrop);

    const m=findMsgById(info.id);
    const mine=m&&m.from===me.username;
    const isBc=active===BROADCAST;
    const isGrp=String(active||'').startsWith(GP);
    const whoName=(m&&m.from)?whoIs(m.from):'';
    const quoted=(info.text.length>34?info.text.slice(0,34)+'…':info.text);

    menu=document.createElement('div');
    menu.className='sel-menu';

    const q=document.createElement('div');
    q.className='sel-quote';
    q.textContent='«'+quoted+'»';
    menu.appendChild(q);

    function addBtn(label, paths, handler, o){
      o=o||{};
      const b=document.createElement('button');
      if(o.danger)b.className='sel-danger';
      b.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg><span>'+esc(label)+'</span>';
      if(o.disabled)b.setAttribute('disabled','');
      b.onclick=function(e){ e.preventDefault(); e.stopPropagation(); closeSelMenu(); handler(); };
      menu.appendChild(b);
    }

    /* Переслать — работает всегда, если есть текст/картинка */
    addBtn('Переслать'+(whoName?' (от '+whoName+')':''),
      '<path d="M9 17l-6-6 6-6"/><path d="M3 11h11a6 6 0 0 1 6 6v3"/>',
      function(){
        const msg={text:selText,file:msgFile(m)};
        if(typeof window.dgPickTarget==='function') window.dgPickTarget(msg,function(t){ window.dgDoForward(t,msg); });
      });

    /* Изменить — только свои сообщения (в канале и группах — по тем же правилам,
       что и в обычном меню сообщения) */
    const hasContent=!!(m&&(typeof m.text==='string'));
    if(m&&!isBc&&hasContent){
      let canEdit=mine;
      if(!canEdit&&isGrp&&m.from!==me.username){
        const gc=findChat(active);
        const mm=gc&&gc.group?(gc.group.members||[]).find(x=>x.username===me.username)||{}:{};
        canEdit=isRoot()||mm.role==='owner'||(mm.role==='admin'&&(mm.perms||{}).delMsg);
      }
      addBtn(mine?'Изменить':'Изменить','<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
        function(){
          const cur=findMsgById(info.id);
          dgPrompt('Изменить сообщение:',{
            title:'Редактирование',
            icon:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
            value:cur?cur.text:'',
            okText:'Сохранить',
            validate:v=>v.trim()?'':null
          }).then(function(t2){
            if(t2!==null&&t2.trim())socket.emit('edit message',{id:info.id,text:t2.trim()},function(r){ if(r&&!r.ok)dgAlert(r.error); });
          });
        },
        {disabled:!canEdit});
    }

    /* Скопировать — необязательно, но удобно на ПК */
    addBtn('Копировать',
      '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
      function(){
        try{
          if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(selText);
          else { const ta=document.createElement('textarea'); ta.value=selText; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
        }catch(e){}
      });

    document.body.appendChild(menu);

    /* Позиционируем около выделения, но не за краем экрана */
    let left=x, top=y, r=null;
    try{ r=window.getSelection().getRangeAt(0).getBoundingClientRect(); }catch(e){}
    const mr=menu.getBoundingClientRect();
    if(r&&r.width||r&&r.height){
      left=r.left+r.width/2-mr.width/2;
      top=r.bottom+8;
      if(top+mr.height>innerHeight-8) top=Math.max(8, r.top-mr.height-8);
    }else{
      left=x-mr.width/2; top=y;
    }
    left=Math.max(8, Math.min(left, innerWidth-mr.width-8));
    top=Math.max(8, Math.min(top, innerHeight-mr.height-8));
    menu.style.left=left+'px';
    menu.style.top=top+'px';
  }

  /* ПК: отпускаем кнопку мыши после выделения.
     Показываем меню, только если реально протянули мышью, а не кликнули. */
  let downX=0, downY=0, downOnBubble=false;
  document.addEventListener('mousedown', function(e){
    downX=e.clientX; downY=e.clientY;
    downOnBubble=!!(e.target.closest&&e.target.closest('#messages .bubble'));
  }, true);

  document.addEventListener('mouseup', function(e){
    if(menu && menu.contains(e.target))return;
    if(!downOnBubble)return;
    const dragged=Math.abs(e.clientX-downX)>3||Math.abs(e.clientY-downY)>3;
    if(!dragged)return;
    setTimeout(function(){
      if(menu)return;
      const info=selMsgInfo();
      if(!info)return;
      openSelMenu(info, e.clientX, e.clientY);
    },10);
  });

  /* Мобилки: после выделения показываем меню.
     Активируем, только когда выделение реально изменилось (не просто клик). */
  let touchHold=null, lastSel='';
  document.addEventListener('selectionchange', function(){
    if(menu)return;
    const info=selMsgInfo();
    if(!info){ lastSel=''; return; }
    const cur=(active||'')+'|'+(info.id||'')+'|'+info.text;
    if(cur===lastSel)return;
    lastSel=cur;
    touchHold&&clearTimeout(touchHold);
    touchHold=setTimeout(function(){
      if(menu)return;
      const i2=selMsgInfo();
      if(!i2)return;
      const ae=document.activeElement;
      if(ae&&(ae.tagName==='INPUT'||ae.tagName==='TEXTAREA'))return;
      let x=innerWidth/2, y=innerHeight/2;
      try{ const r=window.getSelection().getRangeAt(0).getBoundingClientRect(); x=r.left+r.width/2; y=r.bottom; }catch(e){}
      openSelMenu(i2, x, y);
    },260);
  });

  document.addEventListener('keydown', function(e){ if(e.key==='Escape'&&menu)closeSelMenu(); });

  /* Смена чата или перерисовка ленты — меню закрываем, выделение сбрасываем */
  const closeOnReset=function(){ if(menu)closeSelMenu(); lastSel=''; };
  window.addEventListener('darkgram:chat-changed', closeOnReset);
})();

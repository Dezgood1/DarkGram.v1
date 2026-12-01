/* ============================================================
   Darkgram — модуль: голосовые сообщения (v1)
   public/features/voice.js
   Запись, красивый плеер в пузыре, отправка тем же
   конвейером, что и обычные сообщения. app.js не трогаем.
   ============================================================ */
(function(){
  'use strict';
  if (window.__dgVoiceLoaded) return;
  window.__dgVoiceLoaded = true;

  const GP = 'group:';
  const BROADCAST = '__broadcast';
  const MARKER = '🎤 Голосовое сообщение';
  const MAX_MS = 300000;          /* жёсткий лимит записи — 5 минут */

  /* ---------- Стили ---------- */
  const css = ''
    + '.dg-vmic{display:flex;align-items:center;justify-content:center;width:38px;height:38px;'
    + 'border-radius:10px;flex-shrink:0;color:var(--muted);cursor:pointer;touch-action:manipulation;'
    + '-webkit-tap-highlight-color:transparent}'
    + '.dg-vmic:hover{color:var(--accent-2);background:var(--panel2)}'
    + '.composer{position:relative}'
    + '.dg-vrec{position:absolute;inset:0;z-index:6;display:flex;align-items:center;gap:10px;'
    + 'padding:0 10px;background:var(--panel);border-radius:14px}'
    + '.dg-vdot{width:10px;height:10px;border-radius:50%;background:#ef4444;flex-shrink:0;animation:dgVP 1s ease-in-out infinite}'
    + '@keyframes dgVP{50%{opacity:.25}}'
    + '.dg-vtime{font-size:13px;color:var(--text,#eee);min-width:40px;font-variant-numeric:tabular-nums}'
    + '.dg-vwave{flex:1;display:flex;align-items:center;justify-content:center;gap:3px;height:26px;overflow:hidden}'
    + '.dg-vwave i{width:3px;border-radius:2px;background:var(--accent-2,#a78bfa);animation:dgVW .9s ease-in-out infinite}'
    + '@keyframes dgVW{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}'
    + '.dg-vwave i:nth-child(2){animation-delay:.15s}.dg-vwave i:nth-child(3){animation-delay:.3s}'
    + '.dg-vwave i:nth-child(4){animation-delay:.45s}.dg-vwave i:nth-child(5){animation-delay:.6s}'
    + '.dg-vwave i:nth-child(6){animation-delay:.75s}'
    + '.dg-vbtn-x,.dg-vbtn-ok{width:38px;height:38px;border-radius:50%;border:none;flex-shrink:0;'
    + 'display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation}'
    + '.dg-vbtn-x{color:#f87171;background:transparent}'
    + '.dg-vbtn-x:hover{background:rgba(239,68,68,.12)}'
    + '.dg-vbtn-ok{color:#fff;background:linear-gradient(135deg,var(--accent,#8b5cf6),#a855f7)}'
    + '.dg-voice{display:flex;align-items:center;gap:10px;min-width:200px;max-width:250px;margin:2px 0 4px}'
    + '.dg-voice.off{opacity:.55}'
    + '.dg-vbtn{width:34px;height:34px;border-radius:50%;border:none;flex-shrink:0;color:#fff;'
    + 'background:linear-gradient(135deg,var(--accent,#8b5cf6),#a855f7);display:flex;align-items:center;'
    + 'justify-content:center;cursor:pointer;touch-action:manipulation}'
    + '.dg-vbtn:disabled{opacity:.4;cursor:default}'
    + '.dg-vbars{flex:1;display:flex;align-items:center;gap:2px;height:26px}'
    + '.dg-vbars i{width:3px;border-radius:2px;background:rgba(255,255,255,.38);transition:background .12s}'
    + '.dg-vbars i.on{background:#fff}'
    + '.dg-vdur{font-size:11px;opacity:.85;min-width:34px;text-align:right;font-variant-numeric:tabular-nums}';
  const st=document.createElement('style');
  st.id='dg-voice-css'; st.textContent=css;
  document.head.appendChild(st);

  /* ---------- Утилиты ---------- */
  const $=s=>document.querySelector(s);
  function toast(msg){
    if(typeof dgAlert==='function'){ dgAlert(msg); return; }
    const t=document.createElement('div');
    t.style.cssText='position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:99999;'
      +'background:#2a2a35;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;max-width:80vw';
    t.textContent=msg; document.body.appendChild(t);
    setTimeout(()=>t.remove(),2600);
  }
  function fmt(sec){
    sec=Math.max(0,Math.round(sec));
    const m=Math.floor(sec/60), s=sec%60;
    return m+':'+(s<10?'0':'')+s;
  }
  function hash(str){
    let h=0; str=String(str||'');
    for(let i=0;i<str.length;i++){ h=(h*31+str.charCodeAt(i))|0; }
    return Math.abs(h);
  }

  /* ---------- Знание активного чата и событие отправки ---------- */
  function activeChat(){ try{ if(typeof active!=='undefined'&&active) return active; }catch(e){} return null; }
  function currentReplyId(){
    try{ if(typeof replyTo!=='undefined'&&replyTo) return replyTo._id||replyTo.id||null; }catch(e){}
    return null;
  }

  /* Сниффер: запоминаем, каким событием уходят сообщения в каждый чат —
     как это делает модуль пересылки. Работает после первого же текстового сообщения. */
  const learned={};
  const origEmit=socket.emit.bind(socket);
  socket.emit=function(ev){
    try{
      if(typeof ev==='string'){
        const args=Array.prototype.slice.call(arguments,1);
        const a0=args.find(a=>a&&typeof a==='object'&&!Array.isArray(a));
        if(a0&&(typeof a0.text==='string'||typeof a0.img==='string')){
          const chat=activeChat();
          if(chat) learned[chat]={ev,obj:Object.assign({},a0)};
        }
      }
    }catch(e){}
    return origEmit.apply(socket,arguments);
  };

  function sendVoice(src,dur){
    const chat=activeChat(); if(!chat)return;
    const replyId=currentReplyId();
    let ev,obj;
    const tpl=learned[chat];
    if(tpl){
      ev=tpl.ev; obj=Object.assign({},tpl.obj);
      delete obj.img; delete obj.replyId;
    } else if(chat===BROADCAST){
      ev='broadcast message'; obj={};
    } else if(chat.indexOf(GP)===0){
      ev='group message'; obj={groupId:chat.slice(GP.length)};
    } else {
      ev='private message'; obj={to:chat};
    }
    obj.text=MARKER; obj.voice=src; obj.voiceDur=Math.round(dur);
    if(replyId)obj.replyId=replyId;
    origEmit(ev,obj,(res)=>{ if(res&&!res.ok)toast(res.error||'Не удалось отправить голосовое'); });
    /* как в основном коде: после отправки сбрасываем полосу ответа */
    try{ if(typeof replyTo!=='undefined') replyTo=null; if(typeof updateReplyBar==='function')updateReplyBar(); }catch(e){}
  }

  /* ---------- Запись ---------- */
  let rec=null, chunks=[], recStart=0, recTimer=null, pendingAction=null, stream=null;

  function pickMime(){
    if(!window.MediaRecorder||!MediaRecorder.isTypeSupported)return '';
    const list=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'];
    for(const m of list) if(MediaRecorder.isTypeSupported(m)) return m;
    return '';
  }
  function extOf(mime){
    if(!mime)return '.webm';
    if(mime.indexOf('mp4')>=0)return '.m4a';
    if(mime.indexOf('ogg')>=0)return '.ogg';
    return '.webm';
  }

  async function startRec(){
    if(!navigator.mediaDevices||!window.MediaRecorder)return toast('Запись не поддерживается этим браузером');
    if(rec)return;
    try{ stream=await navigator.mediaDevices.getUserMedia({audio:true}); }
    catch(e){ return toast('Нет доступа к микрофону — разрешите его в настройках браузера'); }
    const mime=pickMime();
    try{
      rec=mime?new MediaRecorder(stream,{mimeType:mime,audioBitsPerSecond:32000})
              :new MediaRecorder(stream,{audioBitsPerSecond:32000});
    }catch(e){ try{ rec=new MediaRecorder(stream); }catch(e2){ return toast('Запись не поддерживается'); } }
    chunks=[]; pendingAction=null;
    rec.ondataavailable=e=>{ if(e.data&&e.data.size)chunks.push(e.data); };
    rec.onstop=()=>finishRec();
    rec.start(250); recStart=Date.now();
    showBar();
    recTimer=setInterval(()=>{
      const el=Date.now()-recStart;
      if(el>=MAX_MS){ stopRec('send'); }
      else { const t=$('#dgVTime'); if(t)t.textContent=fmt(el/1000); }
    },200);
  }
  function stopRec(action){
    if(!rec)return;
    pendingAction=action;
    try{ rec.stop(); }catch(e){ finishRec(); }
  }

  async function uploadAudio(blob,ext){
    const token=localStorage.getItem('darkgram_token')||'';
    const tries=[
      ['audio','voice'+ext],
      ['image','voice'+ext]   /* на случай, если сервер строго ждёт поле image */
    ];
    for(const [field,name] of tries){
      try{
        const fd=new FormData();
        fd.append('token',token); fd.append(field,blob,name);
        const r=await fetch('/upload',{method:'POST',body:fd});
        const j=await r.json();
        if(j&&j.ok&&j.file)return j.file;
      }catch(e){}
    }
    return null;
  }

  function finishRec(){
    clearInterval(recTimer); recTimer=null;
    hideBar();
    const action=pendingAction; pendingAction=null;
    if(stream){ stream.getTracks().forEach(t=>t.stop()); stream=null; }
    const r=rec; rec=null;
    if(action!=='send'||!r||!chunks.length)return;
    const dur=(Date.now()-recStart)/1000; recStart=0;
    if(dur<0.5){ chunks=[]; return toast('Слишком короткая запись'); }
    const blob=new Blob(chunks,{type:(r.mimeType||'audio/webm').split(';')[0]});
    chunks=[];
    const ext=extOf(r.mimeType||'');
    (async()=>{
      const file=await uploadAudio(blob,ext);
      if(file){ sendVoice(file,dur); return; }
      /* сервер не принял аудио — отправляем как base64 прямо в сообщении */
      if(blob.size>650000)return toast('Голосовое слишком длинное для отправки');
      const fr=new FileReader();
      fr.onload=()=>{ sendVoice(fr.result,dur); };
      fr.readAsDataURL(blob);
    })();
  }

  /* ---------- Панель записи поверх композера ---------- */
  let bar=null;
  function showBar(){
    const comp=$('.composer'); if(!comp)return;
    bar=document.createElement('div'); bar.className='dg-vrec';
    bar.innerHTML='<span class="dg-vdot"></span>'
      +'<span class="dg-vtime" id="dgVTime">0:00</span>'
      +'<span class="dg-vwave">'+'<i></i>'.repeat(6)+'</span>'
      +'<button type="button" class="dg-vbtn-x" title="Отменить"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg></button>'
      +'<button type="button" class="dg-vbtn-ok" title="Отправить"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg></button>';
    bar.querySelector('.dg-vbtn-x').onclick=()=>stopRec('cancel');
    bar.querySelector('.dg-vbtn-ok').onclick=()=>stopRec('send');
    comp.appendChild(bar);
  }
  function hideBar(){ if(bar){ bar.remove(); bar=null; } }

  /* ---------- Кнопка микрофона ---------- */
  const MIC='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><line x1="12" y1="18" x2="12" y2="21"/></svg>';
  let micEl=null;
  function addBtn(){
    const comp=$('.composer'); if(!comp)return false;
    if($('#voiceMic'))return true;
    micEl=document.createElement('button');
    micEl.className='icon-btn dg-vmic'; micEl.id='voiceMic';
    micEl.type='button'; micEl.title='Голосовое сообщение';
    micEl.innerHTML=MIC;
    micEl.onclick=(e)=>{ e.preventDefault(); e.stopPropagation();
      if(rec)return;
      if($('#msgInput')&&$('#msgInput').disabled)return;
      startRec(); };
    const att=$('#attachBtn');
    if(att)comp.insertBefore(micEl,att); else comp.insertBefore(micEl,comp.firstChild);
    const mi=$('#msgInput');
    if(mi){
      const sync=()=>{ micEl.style.display=mi.disabled?'none':'flex'; };
      sync();
      new MutationObserver(sync).observe(mi,{attributes:true,attributeFilter:['disabled']});
    }
    if(!window.MediaRecorder)micEl.style.display='none';
    return true;
  }
  let tries=0;
  (function init(){
    if(addBtn())return;
    if(++tries<200){ setTimeout(init,50); return; }
    console.warn('[Darkgram:voice] композер не найден, модуль отключён');
  })();

  /* ---------- Плеер в пузырях ---------- */
  const ICON_PLAY='<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  const ICON_PAUSE='<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';

  let audioEl=null, playingId=null;
  function cssEsc(s){ return String(s).replace(/"/g,'\\"'); }
  function setBtn(wrap,play){ const b=wrap&&wrap.querySelector('.dg-vbtn'); if(b)b.innerHTML=play?ICON_PLAY:ICON_PAUSE; }
  function paint(id,fraction){
    const wrap=document.querySelector('.dg-voice[data-id="'+cssEsc(id)+'"]');
    if(!wrap)return;
    const bars=wrap.querySelectorAll('.dg-vbars i');
    const n=Math.round(fraction*bars.length);
    bars.forEach((b,i)=>b.classList.toggle('on',i<n));
  }
  function togglePlay(id,src,wrap){
    if(playingId===id&&audioEl&&!audioEl.paused){ audioEl.pause(); paint(id,1); playingId=null; setBtn(wrap,true); return; }
    if(!audioEl){
      audioEl=new Audio();
      audioEl.addEventListener('timeupdate',()=>{ if(playingId&&audioEl.duration)paint(playingId,audioEl.currentTime/audioEl.duration); });
      audioEl.addEventListener('ended',()=>{
        if(playingId){
          paint(playingId,0);
          const prev=document.querySelector('.dg-voice[data-id="'+cssEsc(playingId)+'"]');
          if(prev)setBtn(prev,true);
        }
        playingId=null;
      });
    }
    if(playingId&&playingId!==id){
      const prev=document.querySelector('.dg-voice[data-id="'+cssEsc(playingId)+'"]');
      if(prev)setBtn(prev,true);
      paint(playingId,0);
    }
    audioEl.src=src; playingId=id; setBtn(wrap,false); paint(id,0);
    audioEl.play().catch(()=>{ toast('Не удалось воспроизвести'); });
  }

  function buildPlayer(id,src,dur){
    const wrap=document.createElement('div');
    wrap.className='dg-voice'+(src?'':' off'); wrap.dataset.id=id;
    const btn=document.createElement('button');
    btn.className='dg-vbtn'; btn.type='button';
    btn.innerHTML=ICON_PLAY;
    if(!src)btn.disabled=true;
    const bars=document.createElement('div'); bars.className='dg-vbars';
    const h=hash(id);
    for(let i=0;i<28;i++){
      const b=document.createElement('i');
      b.style.height=(4+((h>>(i%11))&7)+((i*7)%5))+'px';
      bars.appendChild(b);
    }
    const durEl=document.createElement('span');
    durEl.className='dg-vdur';
    durEl.textContent=typeof dur==='number'?fmt(dur):(src?'…':'—');
    wrap.appendChild(btn); wrap.appendChild(bars); wrap.appendChild(durEl);
    if(src){
      btn.onclick=(e)=>{ e.stopPropagation(); togglePlay(id,src,wrap); };
      const probe=new Audio(); probe.preload='metadata';
      probe.addEventListener('loadedmetadata',()=>{
        if(durEl.textContent==='…'&&probe.duration&&isFinite(probe.duration))
          durEl.textContent=fmt(probe.duration);
      },{once:true});
      probe.src=src;
    }
    return wrap;
  }

  /* После каждой перерисовки ленты превращаем голосовые сообщения в плееры.
     Данные берём прямо из store основного приложения — надёжнее любых обходов. */
  function enhance(){
    const box=$('#messages'); if(!box)return;
    let chatKey=null; try{ chatKey=(typeof active!=='undefined')?active:null; }catch(e){}
    const msgs=(typeof store!=='undefined'&&store[chatKey])||[];
    const byId=new Map(msgs.map(m=>[String(m._id||m.id||''),m]));
    box.querySelectorAll('.row[data-id]').forEach(row=>{
      const id=row.dataset.id;
      const bub=row.querySelector('.bubble'); if(!bub||bub.querySelector('.dg-voice'))return;
      const m=byId.get(id);
      const src=(m&&typeof m.voice==='string')?m.voice:null;
      const markerSpan=bub.querySelector('span');
      const hasMarker=markerSpan&&(markerSpan.textContent||'').indexOf('🎤')===0;
      if(!src&&!hasMarker)return;
      if(markerSpan)markerSpan.remove();
      const br=bub.querySelector('br'); if(br)br.remove();
      const dur=(m&&typeof m.voiceDur==='number')?m.voiceDur:null;
      const player=buildPlayer(id,src,dur);
      const rq=bub.querySelector('.reply-quote');
      if(rq){ if(rq.nextSibling)bub.insertBefore(player,rq.nextSibling); else bub.appendChild(player); }
      else bub.insertBefore(player,bub.firstChild);
    });
  }

  if(typeof renderMessages==='function'){
    const RM0=renderMessages;
    renderMessages=function(scrollToId){
      const r=RM0(scrollToId);
      try{ enhance(); }catch(e){}
      return r;
    };
  }
})();

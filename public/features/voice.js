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
    + '.dg-vbars{flex:1;display:flex;align-items:center;gap:2px;height:26px;cursor:pointer;touch-action:manipulation}'
    + '.dg-vbars i{width:3px;border-radius:2px;background:rgba(255,255,255,.38);transition:background .12s}'
    + '.dg-vbars i.on{background:#fff}'
    + '.dg-vtime{font-size:10.5px;opacity:.8;min-width:36px;text-align:right;font-variant-numeric:tabular-nums;flex-shrink:0}'
    + '.dg-vspeed{font-size:10px;font-weight:700;opacity:.85;padding:2px 5px;border-radius:7px;'
    + 'border:1px solid rgba(255,255,255,.18);background:transparent;color:inherit;flex-shrink:0;line-height:1.1;cursor:pointer}'
    + '.dg-vspeed:hover{background:rgba(255,255,255,.12)}'
    + '.dg-voice.mini{min-width:0}'
    + '.dg-voice.mini .dg-vbars{max-width:120px}';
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

  /* Больше не перехватываем socket.emit — отправка явная, в sendVoice(). */
  const origEmit=socket.emit.bind(socket);

  function sendVoice(src,dur){
    const chat=activeChat();
    if(!chat){ toast('Сначала откройте чат'); return; }
    /* active может быть отображаемым именем — сервер ждёт username */
    let to=chat;
    try{
      if(chat!==BROADCAST && !String(chat).startsWith(GP)){
        const c=(typeof findChat==='function')?findChat(chat):null;
        if(c&&c.username)to=c.username;
      }
    }catch(e){}
    if(!src){ toast('Не удалось подготовить аудио'); return; }
    const replyId=currentReplyId();

    /* Собираем payload явно, без «выученных» шаблонов:
       сервер принимает голосовые только через private/broadcast message. */
    let ev,obj;
    if(chat===BROADCAST){
      ev='broadcast message';
      obj={};
    } else {
      /* группы и личка идут одним событием 'private message',
         в to передаётся либо username, либо 'group:<id>' */
      ev='private message';
      obj={to:to};
    }
    obj.text=MARKER;
    obj.voice=src;
    obj.voiceDur=Math.max(1,Math.round(dur||1));
    if(replyId)obj.replyId=replyId;

    origEmit(ev,obj,(res)=>{
      if(res && res.ok===false){
        toast(res.error||'Не удалось отправить голосовое');
      }
      /* Ничего локально не вставляем: сервер присылает сообщение обратно
         через 'private message', и app.js сам добавляет его в store.
         Раньше здесь был «оптимистичный» echo — из-за него был дубль. */
    });
    /* как в основном коде: после отправки сбрасываем полосу ответа */
    try{ if(typeof replyTo!=='undefined') replyTo=null; if(typeof updateReplyBar==='function')updateReplyBar(); }catch(e){}
  }

  /* ---------- Запись ---------- */
  let rec=null, chunks=[], recStart=0, recTimer=null, pendingAction=null, stream=null;
  /* Параллельная запись через WebAudio → WAV. Нужна потому, что MediaRecorder
     в Android WebView пишет webm/opus, который сам WebView потом не играет.
     Пишем сырой PCM и собираем wav-файл — он играет везде. */
  let waCtx=null, waProc=null, waSrc=null, waChunks=[], waRate=44100, waTotal=0, waLimit=0;

  function pickMime(){
    if(!window.MediaRecorder||!MediaRecorder.isTypeSupported)return '';
    /* Приоритет — mp4/aac: его понимает и старый Android WebView,
       и Safari/iOS. WebM/opus оставляем как запасной на десктопе. */
    const list=[
      'audio/mp4;codecs=mp4a.40.2',
      'audio/mp4',
      'audio/aac',
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus'
    ];
    for(const m of list) if(MediaRecorder.isTypeSupported(m)) return m;
    return '';
  }
  function extOf(mime){
    if(!mime)return '.webm';
    if(mime.indexOf('mp4')>=0)return '.m4a';
    if(mime.indexOf('ogg')>=0)return '.ogg';
    return '.webm';
  }

  /* Старт параллельного PCM-захвата (WAV). Ошибки не фатальны:
     если WebAudio недоступен, останется обычная запись MediaRecorder. */
  function startWavCapture(s){
    stopWavCapture(false);
    try{
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return;
      waCtx=new AC();
      waRate=waCtx.sampleRate||44100;
      waSrc=waCtx.createMediaStreamSource(s);
      /* ScriptProcessor — единственный вариант, который работает и в старом WebView */
      waProc=waCtx.createScriptProcessor(4096,1,1);
      waChunks=[];
      waTotal=0;
      waLimit=waRate*300;   /* те же 5 минут, что и MAX_MS */
      waProc.onaudioprocess=(e)=>{
        try{
          if(waTotal>=waLimit)return;
          const inp=e.inputBuffer.getChannelData(0);
          waChunks.push(new Float32Array(inp));
          waTotal+=inp.length;
        }catch(err){}
      };
      /* onaudioprocess срабатывает только при подключении в цепочку.
         Подключаем через глушитель: сигнал нужен для захвата, но не для
         звука в динамик (иначе был бы «эхо»-микрофон). */
      const mute=waCtx.createGain();
      mute.gain.value=0;
      waSrc.connect(waProc);
      waProc.connect(mute);
      mute.connect(waCtx.destination);
    }catch(e){ stopWavCapture(false); }
  }
  function stopWavCapture(keep){
    try{ if(waProc){ waProc.onaudioprocess=null; waProc.disconnect(); } }catch(e){}
    try{ if(waSrc)waSrc.disconnect(); }catch(e){}
    try{ if(waCtx&&waCtx.state!=='closed')waCtx.close(); }catch(e){}
    waProc=null; waSrc=null; waCtx=null;
    if(!keep)waChunks=[];
  }
  /* Собираем PCM в WAV-блоб (16 бит, моно). */
  function wavBlobFromChunks(){
    const chs=waChunks; waChunks=[];
    if(!chs.length)return null;
    let total=0;
    for(const c of chs)total+=c.length;
    if(!total)return null;
    const buf=new DataView(new ArrayBuffer(44+total*2));
    const w=(o,s)=>{ for(let i=0;i<s.length;i++)buf.setUint8(o+i,s.charCodeAt(i)); };
    w(0,'RIFF'); buf.setUint32(4,36+total*2,true); w(8,'WAVEfmt ');
    buf.setUint32(16,16,true); buf.setUint16(20,1,true); buf.setUint16(22,1,true);
    buf.setUint32(24,waRate,true); buf.setUint32(28,waRate*2,true);
    buf.setUint16(32,2,true); buf.setUint16(34,16,true);
    w(36,'data'); buf.setUint32(40,total*2,true);
    let off=44;
    for(const c of chs){
      for(let i=0;i<c.length;i++){
        let s=Math.max(-1,Math.min(1,c[i]));
        buf.setInt16(off,s<0?s*0x8000:s*0x7fff,true); off+=2;
      }
    }
    return new Blob([buf.buffer],{type:'audio/wav'});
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
    /* Параллельно пишем PCM → WAV: он играет и в старом Android WebView. */
    startWavCapture(stream);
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
    const fd=new FormData();
    fd.append('token',token); fd.append('audio',blob,'voice'+ext);
    try{
      const r=await fetch('/upload-audio',{method:'POST',body:fd});
      const j=await r.json();
      if(j&&j.ok&&j.file)return j.file;
    }catch(e){}
    /* Сервер аудио не принял — вернём null, отправим data-URL прямо в сообщении. */
    return null;
  }

  function finishRec(){
    clearInterval(recTimer); recTimer=null;
    hideBar();
    const action=pendingAction; pendingAction=null;
    if(stream){ stream.getTracks().forEach(t=>t.stop()); stream=null; }
    const r=rec; rec=null;
    const rawType=r?((r.mimeType||'audio/webm').split(';')[0]):'audio/webm';
    /* Сначала забираем PCM, пока контекст ещё жив. */
    const wav=wavBlobFromChunks();
    stopWavCapture(false);
    if(action!=='send')return;
    const dur=(Date.now()-recStart)/1000; recStart=0;
    if(dur<0.5){ chunks=[]; return toast('Слишком короткая запись'); }
    /* WebView пишет webm/opus и сам его не играет — поэтому если удалось
       захапать PCM, отправляем готовый WAV (его играет везде). */
    const compChunks=chunks; chunks=[];
    /* Пустые/битые записи (несколько байт заголовка) не отправляем:
       иначе в ленте появляется вечный «проигрыватель без звука». */
    /* WAV не сжимается: 1 сек моно 44.1 кГц ≈ 86 КБ, сервер принимает 2 МБ.
       Если WAV по размеру не проходит — отправляем сжатый mp4/webm. */
    let up=null, upExt='.webm';
    if(wav && wav.size>=1024 && wav.size<=1.8*1024*1024){ up=wav; upExt='.wav'; }
    else if(compChunks.length){
      const cb=new Blob(compChunks,{type:rawType});
      if(cb.size>=1024){ up=cb; upExt=extOf(rawType); }
    }
    if(!up)return toast('Запись не получилась — попробуйте ещё раз');
    if(up.size>650000 && upExt!=='.wav' && up.size>1.9*1024*1024)return toast('Голосовое слишком длинное');
    const finalUp=up, finalExt=upExt;
    (async()=>{
      const file=await uploadAudio(finalUp,finalExt);
      if(file){ sendVoice(file,dur); return; }
      /* сервер не принял аудио — отправляем как base64 прямо в сообщении */
      if(finalUp.size>650000)return toast('Голосовое слишком длинное для отправки');
      const fr=new FileReader();
      fr.onload=()=>{ sendVoice(fr.result,dur); };
      fr.readAsDataURL(finalUp);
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
    comp.insertBefore(micEl, att || $('#sendBtn') || null);
    const mi=$('#msgInput');
    // Показываем микрофон, пока поле пустое; на непустом тексте прячем — как в TG.
    if(mi){
      const sync=()=>{
        if(mi.disabled){ micEl.style.display='none'; return; }
        micEl.style.display=((mi.value||'').trim()?'none':'flex');
      };
      sync();
      mi.addEventListener('input', sync);
      new MutationObserver(sync).observe(mi,{attributes:true,attributeFilter:['disabled','value']});
    }
    // MediaRecorder проверяем мягко: кнопку не прячем насовсем,
    // а отключаем «запись» с понятной подсказкой при нажатии.
    if(!window.MediaRecorder || !navigator.mediaDevices){
      micEl.title='Запись не поддерживается этим браузером';
      micEl.style.opacity='.45';
    }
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

  let audioEl=null, playingId=null, playQueue=null;   /* очередь для автозапуска следующего */
  function cssEsc(s){ return String(s).replace(/"/g,'\\"'); }
  function wrapOf(id){ return document.querySelector('.dg-voice[data-id="'+cssEsc(id)+'"]'); }
  function setBtn(wrap,play){ const b=wrap&&wrap.querySelector('.dg-vbtn'); if(b)b.innerHTML=play?ICON_PLAY:ICON_PAUSE; }
  function setTime(wrap,cur,dur){
    if(!wrap)return;
    const el=wrap.querySelector('.dg-vtime'); if(!el)return;
    el.textContent = typeof dur==='number' && isFinite(dur) && dur>0
      ? fmt(cur)+' / '+fmt(dur) : fmt(cur);
  }
  function paint(id,fraction){
    const wrap=wrapOf(id);
    if(!wrap)return;
    const bars=wrap.querySelectorAll('.dg-vbars i');
    const n=Math.round(fraction*bars.length);
    bars.forEach((b,i)=>b.classList.toggle('on',i<n));
  }
  /* перемотка по клику на бары */
  function seekTo(id, fraction){
    if(!audioEl || playingId!==id || !audioEl.duration || !isFinite(audioEl.duration))return;
    try{ audioEl.currentTime = Math.max(0,Math.min(1,fraction))*audioEl.duration; }
    catch(e){}
    paint(id,fraction);
    setTime(wrapOf(id),audioEl.currentTime,audioEl.duration);
  }
  /* следующее голосовое в ленте — автоплей как в TG */
  function nextVoiceAfter(id){
    const all=Array.from(document.querySelectorAll('.dg-voice[data-id]'));
    const idx=all.findIndex(w=>w.dataset.id===id);
    if(idx<0)return null;
    for(let j=idx+1;j<all.length;j++){
      const w=all[j];
      if(!w.classList.contains('off')){ return w; }
    }
    return null;
  }
  /* WebView на Android не умеет декодировать webm/opus из <audio>.
     Конвертируем в PCM/WAV через WebAudio — этот формат играет везде. */
  const wavCache=new Map();
  function toWavUrl(src){
    if(wavCache.has(src))return Promise.resolve(wavCache.get(src));
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return Promise.reject(new Error('no webaudio'));
    return fetch(src).then(r=>r.arrayBuffer()).then(buf=>{
      const ctx=new AC();
      return ctx.decodeAudioData(buf).then(audio=>{
        const ch=audio.numberOfChannels, len=audio.length;
        const chans=[];
        for(let i=0;i<ch;i++)chans.push(audio.getChannelData(i));
        const out=new DataView(new ArrayBuffer(44+len*ch*2));
        const w=(o,s)=>{ for(let i=0;i<s.length;i++)out.setUint8(o+i,s.charCodeAt(i)); };
        w(0,'RIFF'); out.setUint32(4,36+len*ch*2,true); w(8,'WAVEfmt ');
        out.setUint32(16,16,true); out.setUint16(20,1,true); out.setUint16(22,ch,true);
        out.setUint32(24,audio.sampleRate,true); out.setUint32(28,audio.sampleRate*ch*2,true);
        out.setUint16(32,ch*2,true); out.setUint16(34,16,true);
        w(36,'data'); out.setUint32(40,len*ch*2,true);
        let off=44;
        for(let i=0;i<len;i++){
          for(let c=0;c<ch;c++){
            let s=Math.max(-1,Math.min(1,chans[c][i]));
            out.setInt16(off,s<0?s*0x8000:s*0x7fff,true); off+=2;
          }
        }
        try{ ctx.close(); }catch(e){}
        const blob=new Blob([out.buffer],{type:'audio/wav'});
        const url=URL.createObjectURL(blob);
        wavCache.set(src,url);
        return url;
      });
    });
  }

  function playFail(){
    const err=audioEl&&audioEl.error;
    const codes={1:'воспроизведение прервано',2:'ошибка сети',3:'не удалось декодировать аудио',4:'формат не поддерживается'};
    const why=err&&codes[err.code]?codes[err.code]:'ошибка воспроизведения';
    const cur=playingId?wrapOf(playingId):null;
    if(cur)setBtn(cur,true);
    playingId=null;
    toast('Не удалось проиграть: '+why);
  }
  function togglePlay(id,src,wrap){
    if(playingId===id&&audioEl&&!audioEl.paused){ audioEl.pause(); playingId=null; setBtn(wrap,true); return; }
    if(!audioEl){
      audioEl=new Audio();
      audioEl.preload='metadata';
      /* Если браузер не смог декодировать (webm/opus в WebView) —
         один раз пробуем WAV через WebAudio, иначе показываем причину. */
      audioEl.addEventListener('error',()=>{
        const curSrc=audioEl.dataset.dgSrc||'';
        if(curSrc && !audioEl.dataset.dgTriedWav && /^blob:|^data:|^https?:|^\//.test(curSrc)){
          audioEl.dataset.dgTriedWav='1';
          toWavUrl(curSrc).then(url=>{
            audioEl.src=url;
            audioEl.playbackRate=speedRate;
            audioEl.play().catch(()=>{});
          }).catch(playFail);
          return;
        }
        playFail();
      });
      audioEl.addEventListener('loadedmetadata',()=>{
        /* нативное декодирование удалось — спрячем WAV-фолбэк из состояния */
        delete audioEl.dataset.dgTriedWav;
        const spd=wrap&&wrap.querySelector('.dg-vspeed');
        if(spd) spd.style.display='';
      });
      audioEl.addEventListener('timeupdate',()=>{
        if(playingId&&audioEl.duration){
          paint(playingId,audioEl.currentTime/audioEl.duration);
          setTime(wrapOf(playingId),audioEl.currentTime,audioEl.duration);
        }
      });
      audioEl.addEventListener('ended',()=>{
        const ended=playingId;
        if(ended){
          paint(ended,0);
          const prev=wrapOf(ended);
          if(prev){ setBtn(prev,true); setTime(prev,0,audioEl.duration); }
        }
        playingId=null;
        // автоплей следующего голосового, если оно есть и мы не ушли в другой чат
        const next=ended?nextVoiceAfter(ended):null;
        if(next && next.dataset.src){
          playingId=null; togglePlay(next.dataset.id,next.dataset.src,next);
        }
      });
    }
    if(playingId&&playingId!==id){
      const prev=wrapOf(playingId);
      if(prev){ setBtn(prev,true); paint(playingId,0); setTime(prev,0,audioEl.duration); }
    }
    audioEl.src=src; audioEl.dataset.dgSrc=src; delete audioEl.dataset.dgTriedWav;
    playingId=id; setBtn(wrap,false); paint(id,0);
    audioEl.playbackRate=speedRate;
    audioEl.play().catch(()=>{ /* событие error обработает повтор через WAV */ });
  }
  /* скорость 1x → 1.5x → 2x */
  const SPEEDS=[1,1.5,2];
  let speedRate=1;
  function cycleSpeed(btn){
    speedRate=SPEEDS[(SPEEDS.indexOf(speedRate)+1)%SPEEDS.length];
    if(audioEl)audioEl.playbackRate=speedRate;
    document.querySelectorAll('.dg-vspeed').forEach(b=>b.textContent=speedRate+'x');
  }

  function buildPlayer(id,src,dur){
    const wrap=document.createElement('div');
    wrap.className='dg-voice'+(src?'':' off'); wrap.dataset.id=id;
    if(src)wrap.dataset.src=src;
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
    const timeEl=document.createElement('span');
    timeEl.className='dg-vtime';
    timeEl.textContent=typeof dur==='number'?fmt(dur):(src?'0:00':'—');
    wrap.appendChild(btn); wrap.appendChild(bars); wrap.appendChild(timeEl);
    // скрытая кнопка скорости — проявится при первом воспроизведении
    const spd=document.createElement('button');
    spd.className='dg-vspeed'; spd.type='button'; spd.textContent=speedRate+'x';
    spd.title='Скорость воспроизведения'; spd.style.display='none';
    spd.onclick=(e)=>{ e.stopPropagation(); cycleSpeed(spd); };
    wrap.appendChild(spd);
    if(src){
      btn.onclick=(e)=>{ e.stopPropagation(); togglePlay(id,src,wrap); };
      bars.onclick=(e)=>{
        e.stopPropagation();
        const r=bars.getBoundingClientRect();
        if(!r.width)return;
        seekTo(id, (e.clientX-r.left)/r.width);
        if(playingId!==id) togglePlay(id,src,wrap);
      };
      const probe=new Audio(); probe.preload='metadata';
      probe.addEventListener('loadedmetadata',()=>{
        if(probe.duration&&isFinite(probe.duration)&&probe.duration>0){
          if(typeof dur!=='number')timeEl.textContent=fmt(probe.duration);
          if(playingId===id)setTime(wrap,audioEl?audioEl.currentTime:0,probe.duration);
        }
      },{once:true});
      /* webm/opus в старом WebView не декодируется — тогда длительность
         не показываем, но плеер не трогаем: он сам переключится на WAV. */
      probe.addEventListener('error',()=>{}, {once:true});
      probe.src=src;
    }
    return wrap;
  }

  /* После каждой перерисовки ленты превращаем голосовые сообщения в плееры.
     Данные берём прямо из store основного приложения — надёжнее любых обходов. */
  /* Собираем сообщения из всех чатов в store, а не только из активного:
     при перерисовке active может ещё не совпасть с ключом (группа/броадкаст),
     и матч по _id надёжнее любого chatKey. */
  function lookupMsg(id){
    try{
      if(typeof store!=='undefined'&&store){
        for(const k in store){
          const arr=store[k]; if(!arr||!arr.length)continue;
          const hit=arr.find(m=>String(m._id||m.id||'')===id);
          if(hit)return hit;
        }
      }
    }catch(e){}
    return null;
  }
  function srcOf(m){
    if(!m)return null;
    if(typeof m.voice==='string'&&m.voice)return m.voice;
    return null;
  }
  /* data:audio/... — это уже готовый data-URL, его можно отдать в <audio> как есть.
     Но если сервер вернул сырой base64 без префикса — достраиваем MIME. */
  function normalizeSrc(src,m){
    if(!src)return null;
    const s=String(src);
    if(/^data:/.test(s)) return s;
    if(/^blob:|^https?:|^\//.test(s)) return s;
    /* длинная строка без схемы — почти наверняка base64 */
    if(s.length>256 && /^[A-Za-z0-9+/=\s]+$/.test(s.slice(0,256))){
      const mt=(m&&m.voiceMime)||'audio/mp4';
      return 'data:'+mt+';base64,'+s.replace(/\s+/g,'');
    }
    return s;
  }

  function enhance(){
    const box=$('#messages'); if(!box)return;
    let chatKey=null; try{ chatKey=(typeof active!=='undefined')?active:null; }catch(e){}
    const msgs=(typeof store!=='undefined'&&store[chatKey])||[];
    const byId=new Map(msgs.map(m=>[String(m._id||m.id||''),m]));
    box.querySelectorAll('.row[data-id]').forEach(row=>{
      const id=row.dataset.id;
      const bub=row.querySelector('.bubble'); if(!bub)return;
      /* Сначала быстрый путь по активному чату, затем полный поиск по store. */
      const m=byId.get(id)||lookupMsg(id);
      const src=normalizeSrc(srcOf(m),m);
      // Маркер бывает не только в первом span (например, после <br> или внутри reply-quote)
      const allSpans=bub.querySelectorAll('span');
      let markerSpan=null;
      allSpans.forEach(s=>{
        if(!markerSpan && (s.textContent||'').indexOf('🎤')===0 && !s.closest('.dg-voice')) markerSpan=s;
      });
      const hasMarker=!!markerSpan;
      if(!src&&!hasMarker)return;
      if(bub.querySelector('.dg-voice')){
        // плеер уже есть — просто обновим src, если он появился позже
        const existing=bub.querySelector('.dg-voice');
        const dur=(m&&typeof m.voiceDur==='number')?m.voiceDur:null;
        if(src&&existing.dataset.src!==src){
          const fresh=buildPlayer(id,src,dur);
          existing.replaceWith(fresh);
        }
        if(markerSpan)markerSpan.remove();
        return;
      }
      if(markerSpan)markerSpan.remove();
      const br=bub.querySelector('br'); if(br)br.remove();
      const dur=(m&&typeof m.voiceDur==='number')?m.voiceDur:null;
      const player=buildPlayer(id,src,dur);
      const rq=bub.querySelector('.reply-quote');
      if(rq){ if(rq.nextSibling)bub.insertBefore(player,rq.nextSibling); else bub.appendChild(player); } else bub.insertBefore(player,bub.firstChild);
    });
  }

  /* Надёжный хук: не полагаемся на одну обёртку — вешаем на контейнер. */
  function hookFeed(){
    const box=$('#messages'); if(!box)return false;
    if(box.dataset.dgVoiceHooked)return true;
    box.dataset.dgVoiceHooked='1';
    const mo=new MutationObserver(()=>{ try{ enhance(); }catch(e){} });
    mo.observe(box,{childList:true});
    try{ enhance(); }catch(e){}
    return true;
  }

  /* Основной путь — MutationObserver на #messages; плюс подстраховка обёрткой. */
  (function initFeed(){
    let tries=0;
    (function tick(){
      if(hookFeed()){ 
        // мгновенно прогоняем, если лента уже отрисована
        return;
      }
      if(++tries<300) setTimeout(tick,50);
    })();
  })();

  function wrapRenderVoice(){
    if(typeof renderMessages!=='function')return false;
    if(renderMessages.__dgVoiceWrapped)return true;
    const RM0=renderMessages;
    const wrapped=function(scrollToId){
      const r=RM0(scrollToId);
      try{ enhance(); }catch(e){}
      return r;
    };
    wrapped.__dgVoiceWrapped=true;
    renderMessages=wrapped;
    try{ enhance(); }catch(e){}
    return true;
  }
  if(!wrapRenderVoice()){
    let tries=0;
    const t=setInterval(()=>{
      if(wrapRenderVoice()||++tries>300)clearInterval(t);
    },50);
  }
})();

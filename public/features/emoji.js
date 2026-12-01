/* ============================================================
   Darkgram — модуль: эмодзи-панель (v2)
   public/features/emoji.js
   Клик — через делегирование в capture-фазе: живёт вне зависимости
   от пересборок композера и чужих обработчиков.
   ============================================================ */
(function(){
  'use strict';
  if (window.__dgEmojiLoaded) return;
  window.__dgEmojiLoaded = true;

  var CATS = [
    { icon:'😀', name:'Смайлы', list:'😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😗 😙 😚 😋 😛 😝 🤪 🤨 🧐 🤓 😎 🥳 😏 😒 😞 😔 😟 😕 🙁 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😴 🤤 😪 🤐 🥴 🤢 🤮 🤧 😷 🤒'.split(' ') },
    { icon:'👋', name:'Жесты', list:'👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🙏 💪 ✍️ 💅'.split(' ') },
    { icon:'❤️', name:'Сердца', list:'❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 ✨ ⭐ 🌟 💫 🔥 💥 💯 ✅ ❌ ❗ ❓'.split(' ') },
    { icon:'🐶', name:'Животные', list:'🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦅 🦉 🐺 🐴 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🐙 🦀 🐡 🐠 🐟 🐬 🐳 🦈'.split(' ') },
    { icon:'🍕', name:'Еда', list:'🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🍆 🥔 🥕 🌽 🌶️ 🥒 🥦 🍄 🍞 🥐 🥖 🥨 🥞 🧇 🧀 🍗 🥩 🍤 🍕 🍔 🍟 🌭 🥪 🌮 🍜 🍝 🍣 🍱 🍚 🍦 🍰 🎂 🍫 🍬 🍭 🍩 🍪 ☕ 🍵 🧋 🥤 🍺 🍷'.split(' ') },
    { icon:'🎉', name:'Разное', list:'🎉 🎊 🎈 🎁 🏆 🥇 🥈 🥉 ⚽ 🏀 🏈 ⚾ 🎾 🏓 🎮 🎲 🎯 🎬 🎵 🎶 🎤 🎧 📱 💻 ⌚ 💡 🔒 🔑 💰 💸 📦 🚀 ✈️ 🚗 🚙 🚌 🚲 🏠 🏢 🌍 🌙 ☀️ ⛅ 🌧️ ❄️ 🌈 ⏰'.split(' ') }
  ];

  var css = ''
    + '.dg-emoji-btn{display:flex;align-items:center;justify-content:center;width:38px;height:38px;'
    + 'border-radius:10px;flex-shrink:0;color:var(--muted);cursor:pointer;pointer-events:auto;'
    + 'touch-action:manipulation;-webkit-tap-highlight-color:transparent;position:relative;z-index:2}'
    + '.dg-emoji-btn:hover{color:var(--accent-2);background:var(--panel2)}'
    + '.dg-emoji-panel{position:fixed;left:50%;transform:translateX(-50%);width:min(400px,94vw);'
    + 'background:var(--panel);border:1px solid var(--border);border-radius:16px;padding:8px;'
    + 'box-shadow:0 -8px 30px rgba(0,0,0,.5);z-index:9999;display:none;animation:dgEIn .16s ease;pointer-events:auto}'
    + '.dg-emoji-panel.open{display:block}'
    + '@keyframes dgEIn{from{opacity:0;transform:translateX(-50%) translateY(8px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}'
    + '.dg-emoji-head{display:flex;align-items:center;gap:4px;margin-bottom:6px}'
    + '.dg-emoji-tabs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;flex:1}'
    + '.dg-emoji-tabs::-webkit-scrollbar{display:none}'
    + '.dg-emoji-tab{flex-shrink:0;font-size:20px;width:40px;height:34px;border-radius:8px;opacity:.55;cursor:pointer;touch-action:manipulation}'
    + '.dg-emoji-tab:hover{opacity:.85}'
    + '.dg-emoji-tab.active{opacity:1;background:var(--panel2)}'
    + '.dg-emoji-close{width:30px;height:34px;border-radius:8px;color:var(--muted);font-size:18px;flex-shrink:0;cursor:pointer}'
    + '.dg-emoji-close:hover{color:var(--text);background:var(--panel2)}'
    + '.dg-emoji-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(38px,1fr));'
    + 'gap:2px;max-height:216px;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}'
    + '.dg-emoji-cell{font-size:24px;line-height:1;height:38px;border-radius:8px;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation}'
    + '.dg-emoji-cell:hover{background:var(--panel2)}'
    + '@media (max-width:768px){'
    + '.dg-emoji-cell{height:42px;font-size:26px}'
    + '.dg-emoji-tab{width:42px;height:38px}'
    + '.dg-emoji-grid{max-height:46vh}}';

  var st=document.createElement('style');
  st.id='dg-emoji-css'; st.textContent=css;
  document.head.appendChild(st);

  function insert(emoji){
    var inp=document.getElementById('msgInput');
    if(!inp||inp.disabled)return;
    var s=inp.selectionStart!=null?inp.selectionStart:inp.value.length;
    var e=inp.selectionEnd!=null?inp.selectionEnd:s;
    inp.value=inp.value.slice(0,s)+emoji+inp.value.slice(e);
    var p=s+emoji.length;
    inp.focus(); inp.setSelectionRange(p,p);
    try{ inp.dispatchEvent(new Event('input',{bubbles:true})); }catch(err){}
  }

  var panel=null, grid=null, openCat=0;

  function markTabs(){
    if(!panel)return;
    var ts=panel.querySelectorAll('.dg-emoji-tab');
    for(var i=0;i<ts.length;i++) ts[i].classList.toggle('active',i===openCat);
  }

  function fillGrid(){
    if(!grid)return;
    grid.innerHTML='';
    CATS[openCat].list.forEach(function(e){
      var c=document.createElement('button');
      c.className='dg-emoji-cell'; c.type='button'; c.textContent=e;
      grid.appendChild(c);
    });
    grid.scrollTop=0;
  }

  function buildPanel(){
    panel=document.createElement('div');
    panel.className='dg-emoji-panel'; panel.id='dgEmojiPanel';
    var head=document.createElement('div'); head.className='dg-emoji-head';
    var tabs=document.createElement('div'); tabs.className='dg-emoji-tabs';
    CATS.forEach(function(cat,i){
      var t=document.createElement('button');
      t.className='dg-emoji-tab'+(i===openCat?' active':'');
      t.type='button'; t.textContent=cat.icon; t.title=cat.name;
      tabs.appendChild(t);
    });
    var close=document.createElement('button');
    close.className='dg-emoji-close'; close.type='button';
    close.textContent='✕'; close.title='Закрыть';
    head.appendChild(tabs); head.appendChild(close);
    grid=document.createElement('div'); grid.className='dg-emoji-grid';
    panel.appendChild(head); panel.appendChild(grid);
    document.body.appendChild(panel);
    fillGrid();

    /* обработчики панели — тоже через делегирование, один на панель */
    panel.addEventListener('click',function(e){
      var t=e.target;
      if(t.classList.contains('dg-emoji-close')){ hidePanel(); return; }
      if(t.classList.contains('dg-emoji-tab')){
        var ts=tabs.querySelectorAll('.dg-emoji-tab');
        for(var i=0;i<ts.length;i++) if(ts[i]===t){ openCat=i; break; }
        fillGrid(); markTabs(); return;
      }
      if(t.classList.contains('dg-emoji-cell')){ insert(t.textContent); }
    });
  }

  function positionPanel(){
    if(!panel||!panel.classList.contains('open'))return;
    var comp=document.querySelector('.composer'); if(!comp)return;
    var r=comp.getBoundingClientRect();
    panel.style.bottom=(window.innerHeight-r.top+6)+'px';
  }

  function togglePanel(){
    if(!panel)buildPanel();
    if(panel.classList.contains('open')){ hidePanel(); return; }
    var inp=document.getElementById('msgInput');
    if(inp&&inp.disabled)return; /* чат только для чтения */
    panel.classList.add('open');
    positionPanel();
  }

  function hidePanel(){
    if(panel)panel.classList.remove('open');
  }

  var SMILE='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>';

  function addBtn(){
    var comp=document.querySelector('.composer');
    var inp=document.getElementById('msgInput');
    if(!comp||!inp)return false;
    if(document.getElementById('emojiBtn'))return true;
    var b=document.createElement('button');
    b.className='icon-btn dg-emoji-btn'; b.id='emojiBtn';
    b.type='button'; b.title='Эмодзи';
    b.innerHTML=SMILE;
    comp.insertBefore(b, comp.firstChild);
    return true;
  }

  var tries=0;
  (function init(){
    if(addBtn())return;
    if(++tries<200){ setTimeout(init,50); return; }
    console.warn('[Darkgram:emoji] композер не найден, модуль отключён');
  })();

  /* ===== ГЛАВНОЕ ИЗМЕНЕНИЕ =====
     Клик по кнопке ловим делегированием в capture-фазе на document.
     Такой слушатель не потеряется при пересборке композера и сработает
     раньше любых чужих обработчиков. */
  document.addEventListener('click', function(e){
    var btn=e.target.closest&&e.target.closest('#emojiBtn');
    if(!btn)return;
    e.preventDefault();
    e.stopPropagation();
    togglePanel();
  }, true);

  /* Клик по мимо панели закрывает её — тоже capture, единая точка входа */
  document.addEventListener('mousedown', function(e){
    if(!panel||!panel.classList.contains('open'))return;
    if(panel.contains(e.target))return;
    if(e.target.closest&&e.target.closest('#emojiBtn'))return;
    hidePanel();
  }, true);

  document.addEventListener('keydown',function(e){
    if(e.key==='Escape')hidePanel();
  });
  window.addEventListener('resize',positionPanel);
  window.addEventListener('orientationchange',function(){ setTimeout(positionPanel,200); });
})();

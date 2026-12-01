/* ============================================================
   Darkgram — модуль: виджеты и плавность (v1)
   public/features/widgets.js
   Всё аддитивно: перехватываем renderMessages, вешаем свои
   наблюдатели и вставляем свои элементы. Логику app.js не меняем.

   Что внутри:
   - разделители по датам в ленте
   - непрочитанные: «↧ N новых» при входе в чат
   - плавающая кнопка «вниз» с бейджем
   - плавное появление сообщений (stagger)
   - typing-индикатор с точками
   - пульс онлайн-точки
   - поиск по чату в шапке
   - меню профиля в шапке
   - двойной клик по сообщению → быстрый 👍/❤️ (через реакцию, если есть)
   ============================================================ */
(function(){
  'use strict';
  if(window.__dgWidgetsLoaded) return;
  window.__dgWidgetsLoaded = true;

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* ---------- Стили ---------- */
  const CSS = `
  /* разделитель по дате */
  .dg-date-sep{display:flex;align-items:center;justify-content:center;margin:14px 0 10px;position:relative}
  .dg-date-sep span{font-size:11px;font-weight:600;letter-spacing:.02em;color:rgba(255,255,255,.5);
    background:rgba(30,30,40,.72);border:1px solid rgba(255,255,255,.08);padding:4px 12px;border-radius:20px;
    backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:0 2px 8px rgba(0,0,0,.25)}

  /* плавное появление сообщений */
  @keyframes dgRowIn{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
  #messages .row.dg-anim{animation:dgRowIn .28s cubic-bezier(.32,.72,0,1) both}

  /* непрочитанные */
  .dg-unread-bar{display:flex;align-items:center;gap:8px;margin:10px 0;padding:0 4px}
  .dg-unread-bar::before,.dg-unread-bar::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,rgba(167,139,250,.5),transparent)}
  .dg-unread-bar span{font-size:11px;font-weight:600;color:#c4b5fd;padding:3px 10px;border-radius:12px;
    background:rgba(139,92,246,.16);border:1px solid rgba(167,139,250,.3)}

  /* кнопка вниз */
  .dg-jump-down{position:absolute;right:18px;bottom:86px;z-index:7;width:42px;height:42px;border-radius:50%;
    display:none;align-items:center;justify-content:center;color:#fff;
    background:rgba(30,30,40,.78);border:1px solid rgba(255,255,255,.14);
    backdrop-filter:blur(18px) saturate(180%);-webkit-backdrop-filter:blur(18px) saturate(180%);
    box-shadow:0 6px 20px rgba(0,0,0,.42);cursor:pointer;
    transition:transform .16s cubic-bezier(.32,.72,0,1),opacity .18s,background .2s}
  .dg-jump-down.show{display:flex;animation:dgRowIn .2s ease}
  .dg-jump-down:hover{background:rgba(139,92,246,.55)}
  .dg-jump-down:active{transform:scale(.9)}
  .dg-jump-down .dg-jump-badge{position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;line-height:18px;
    padding:0 5px;border-radius:10px;font-size:11px;font-weight:700;text-align:center;color:#fff;
    background:linear-gradient(180deg,#a78bfa,#8b5cf6);box-shadow:0 2px 6px rgba(124,58,237,.5)}

  /* typing-точки */
  #typing .dg-typing-dots{display:inline-flex;gap:3px;vertical-align:middle;margin-left:2px}
  #typing .dg-typing-dots i{width:5px;height:5px;border-radius:50%;background:var(--accent-2,#a78bfa);
    opacity:.4;animation:dgTyping 1.1s ease-in-out infinite}
  #typing .dg-typing-dots i:nth-child(2){animation-delay:.18s}
  #typing .dg-typing-dots i:nth-child(3){animation-delay:.36s}
  @keyframes dgTyping{0%,60%,100%{opacity:.35;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}

  /* пульс онлайна */
  .dot{position:relative}
  .dot::after{content:"";position:absolute;inset:0;border-radius:50%;background:var(--green,#22c55e);
    animation:dgPulse 2s ease-out infinite}
  @keyframes dgPulse{0%{box-shadow:0 0 0 0 rgba(34,197,94,.5)}70%{box-shadow:0 0 0 6px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}
  .ch-status.online::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;
    background:var(--green,#22c55e);margin-right:6px;vertical-align:middle;box-shadow:0 0 0 3px rgba(34,197,94,.15)}

  /* быстрые действия в шапке */
  .dg-head-actions{display:flex;align-items:center;gap:2px;margin-left:auto;flex-shrink:0}

  /* поиск по чату */
  .dg-chat-search{position:absolute;left:0;right:0;bottom:0;z-index:8;display:none;align-items:center;gap:8px;
    padding:10px 14px;background:rgba(20,20,28,.85);border-top:1px solid rgba(255,255,255,.07);
    backdrop-filter:blur(24px) saturate(170%);-webkit-backdrop-filter:blur(24px) saturate(170%)}
  .dg-chat-search.open{display:flex;animation:dgRowIn .18s ease}
  .dg-chat-search input{flex:1;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.09);
    border-radius:14px;padding:9px 12px;color:var(--text,#ececf2);font-size:14px;outline:none}
  .dg-chat-search input:focus{border-color:rgba(167,139,250,.55);box-shadow:0 0 0 3px rgba(139,92,246,.14)}
  .dg-chat-search .dg-cs-count{font-size:12px;color:rgba(255,255,255,.45);min-width:44px;text-align:center;font-variant-numeric:tabular-nums}
  .dg-chat-search button{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;
    color:rgba(255,255,255,.6);flex-shrink:0}
  .dg-chat-search button:hover{color:#fff;background:rgba(255,255,255,.1)}

  /* подсветка найденного */
  .row.dg-search-hit .bubble{outline:2px solid rgba(167,139,250,.7);box-shadow:0 0 0 5px rgba(139,92,246,.14)}
  .row.dg-search-cur .bubble{outline:2px solid #fff;box-shadow:0 0 0 6px rgba(255,255,255,.14)}

  /* мини-панель профиля */
  .dg-userpop{position:absolute;top:100%;left:12px;z-index:60;width:260px;padding:14px;
    background:rgba(24,24,32,.9);border:1px solid rgba(255,255,255,.13);border-radius:18px;
    backdrop-filter:blur(30px) saturate(180%);-webkit-backdrop-filter:blur(30px) saturate(180%);
    box-shadow:0 18px 48px rgba(0,0,0,.55);display:none}
  .dg-userpop.open{display:block;animation:dgRowIn .16s ease}
  .dg-userpop .dg-up-row{display:flex;align-items:center;gap:10px;cursor:pointer;padding:8px;border-radius:12px;
    color:var(--text,#ececf2);font-size:14px;font-weight:600}
  .dg-userpop .dg-up-row:hover{background:rgba(255,255,255,.07)}
  .dg-userpop .dg-up-row.danger{color:#f87171}
  .dg-userpop .dg-up-row.danger:hover{background:rgba(248,113,113,.12)}

  /* реакции: поп */
  .dg-react-pop{position:absolute;z-index:70;display:none;gap:3px;padding:6px;
    background:rgba(30,30,40,.9);border:1px solid rgba(255,255,255,.14);border-radius:16px;
    backdrop-filter:blur(24px) saturate(180%);-webkit-backdrop-filter:blur(24px) saturate(180%);
    box-shadow:0 14px 36px rgba(0,0,0,.55)}
  .dg-react-pop.open{display:flex;animation:dgRowIn .14s ease}
  .dg-react-pop button{width:34px;height:34px;border-radius:10px;font-size:19px;cursor:pointer;
    transition:transform .12s cubic-bezier(.32,.72,0,1),background .15s}
  .dg-react-pop button:hover{background:rgba(255,255,255,.12);transform:scale(1.15)}

  /* fallback-реакции в пузыре */
  .dg-reacts{display:flex;flex-wrap:wrap;gap:3px;margin-top:4px}
  .dg-reacts .dg-react-chip{font-size:12px;padding:2px 7px;border-radius:10px;cursor:pointer;
    background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.1)}
  .dg-reacts .dg-react-chip.mine{background:rgba(139,92,246,.28);border-color:rgba(167,139,250,.5)}

  @media (max-width:768px){
    .dg-jump-down{right:12px;bottom:74px;width:40px;height:40px}
    .dg-userpop{width:calc(100vw - 24px);left:12px}
  }
  @media (prefers-reduced-motion:reduce){
    #messages .row.dg-anim{animation:none}
    .dg-jump-down{transition:none}
    #typing .dg-typing-dots i{animation:none;opacity:.7}
    .dot::after{animation:none}
  }
  `;
  const st = document.createElement('style');
  st.id = 'dg-widgets-css';
  st.textContent = CSS;
  document.head.appendChild(st);

  /* ---------- Доступ к состоянию приложения ---------- */
  function appState(){
    try {
      return {
        active: (typeof active !== 'undefined') ? active : null,
        me: (typeof me !== 'undefined') ? me : null,
        store: (typeof store !== 'undefined') ? store : {},
        findChat: (typeof findChat === 'function') ? findChat : function(){ return null; },
        socket: (typeof socket !== 'undefined') ? socket : null
      };
    } catch(e){ return { active:null, me:null, store:{}, findChat:function(){return null;}, socket:null }; }
  }

  /* ---------- Дата-разделители ---------- */
  function dayKey(ts){
    const d = new Date(ts || Date.now());
    return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  }
  function dayLabel(ts){
    const d = new Date(ts || Date.now());
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const that = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = Math.round((today - that) / 86400000);
    if(diff === 0) return 'Сегодня';
    if(diff === 1) return 'Вчера';
    const months = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
    if(d.getFullYear() === now.getFullYear()) return d.getDate() + ' ' + months[d.getMonth()];
    return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* ---------- Кнопка «вниз» ---------- */
  let jumpBtn = null, unreadCount = 0;
  function ensureJumpBtn(){
    const wrap = $('#chatWrap');
    if(!wrap) return null;
    if(jumpBtn && jumpBtn.parentNode === wrap) return jumpBtn;
    jumpBtn = document.createElement('button');
    jumpBtn.className = 'dg-jump-down';
    jumpBtn.type = 'button';
    jumpBtn.setAttribute('aria-label','Прокрутить вниз');
    jumpBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>' +
      '<span class="dg-jump-badge" style="display:none"></span>';
    jumpBtn.addEventListener('click', () => {
      const box = $('#messages');
      if(box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
      unreadCount = 0; updateJumpBadge();
    });
    wrap.appendChild(jumpBtn);
    return jumpBtn;
  }
  function updateJumpBadge(){
    if(!jumpBtn) return;
    const b = jumpBtn.querySelector('.dg-jump-badge');
    if(!b) return;
    if(unreadCount > 0){ b.textContent = unreadCount > 99 ? '99+' : String(unreadCount); b.style.display = ''; }
    else b.style.display = 'none';
  }
  function nearBottom(el, threshold){
    if(!el) return true;
    return (el.scrollHeight - el.scrollTop - el.clientHeight) < (threshold || 90);
  }

  /* ---------- Поиск по чату ---------- */
  let searchBar = null, searchHits = [], searchIdx = -1;
  function ensureSearchBar(){
    const wrap = $('#chatWrap');
    if(!wrap) return null;
    if(searchBar && searchBar.parentNode === wrap) return searchBar;
    searchBar = document.createElement('div');
    searchBar.className = 'dg-chat-search';
    searchBar.innerHTML =
      '<input type="text" placeholder="Поиск в чате" autocomplete="off">' +
      '<span class="dg-cs-count"></span>' +
      '<button type="button" class="dg-cs-prev" aria-label="Назад"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg></button>' +
      '<button type="button" class="dg-cs-next" aria-label="Вперёд"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>' +
      '<button type="button" class="dg-cs-close" aria-label="Закрыть"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>';
    const inp = searchBar.querySelector('input');
    let t = null;
    inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(runSearch, 160); });
    inp.addEventListener('keydown', (e) => {
      if(e.key === 'Enter'){ e.preventDefault(); stepSearch(e.shiftKey ? -1 : 1); }
      if(e.key === 'Escape') closeSearch();
    });
    searchBar.querySelector('.dg-cs-next').addEventListener('click', () => stepSearch(1));
    searchBar.querySelector('.dg-cs-prev').addEventListener('click', () => stepSearch(-1));
    searchBar.querySelector('.dg-cs-close').addEventListener('click', closeSearch);
    wrap.appendChild(searchBar);
    return searchBar;
  }
  function runSearch(){
    if(!searchBar) return;
    const box = $('#messages');
    if(!box) return;
    const q = (searchBar.querySelector('input').value || '').trim().toLowerCase();
    $$('.row', box).forEach(r => r.classList.remove('dg-search-hit','dg-search-cur'));
    searchHits = []; searchIdx = -1;
    if(q){
      $$('.row', box).forEach(r => {
        const bub = r.querySelector('.bubble');
        const txt = bub ? (bub.textContent || '').toLowerCase() : '';
        if(txt.indexOf(q) >= 0){ r.classList.add('dg-search-hit'); searchHits.push(r); }
      });
      if(searchHits.length){ searchIdx = 0; focusSearchHit(); }
    }
    updateSearchCount();
  }
  function updateSearchCount(){
    if(!searchBar) return;
    const c = searchBar.querySelector('.dg-cs-count');
    if(!c) return;
    c.textContent = searchHits.length ? (searchIdx + 1) + '/' + searchHits.length : '0/0';
  }
  function stepSearch(dir){
    if(!searchHits.length) return;
    searchIdx = (searchIdx + dir + searchHits.length) % searchHits.length;
    focusSearchHit(); updateSearchCount();
  }
  function focusSearchHit(){
    $$('.dg-search-cur').forEach(r => r.classList.remove('dg-search-cur'));
    const el = searchHits[searchIdx];
    if(!el) return;
    el.classList.add('dg-search-cur');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function openSearch(){
    const bar = ensureSearchBar();
    if(!bar) return;
    bar.classList.add('open');
    const inp = bar.querySelector('input');
    if(inp){ inp.value = ''; setTimeout(() => inp.focus(), 30); }
    runSearch();
  }
  function closeSearch(){
    if(!searchBar) return;
    searchBar.classList.remove('open');
    const box = $('#messages');
    if(box) $$('.row', box).forEach(r => r.classList.remove('dg-search-hit','dg-search-cur'));
    searchHits = []; searchIdx = -1;
  }

  /* ---------- Меню профиля ---------- */
  let userPop = null;
  function ensureUserPop(){
    const sidebar = $('#sidebar');
    if(!sidebar) return null;
    if(userPop && userPop.parentNode) return userPop;
    userPop = document.createElement('div');
    userPop.className = 'dg-userpop';
    userPop.innerHTML =
      '<div class="dg-up-row" data-act="profile">Мой профиль</div>' +
      '<div class="dg-up-row danger" data-act="logout">Выйти</div>';
    userPop.addEventListener('click', (e) => {
      const row = e.target.closest('[data-act]');
      if(!row) return;
      const act = row.dataset.act;
      userPop.classList.remove('open');
      if(act === 'profile'){
        const pb = $('#profileBtn');
        if(pb) pb.click();
      } else if(act === 'logout'){
        const lo = $('#logoutBtn');
        if(lo) lo.click();
        else if(typeof logout === 'function') logout();
      }
    });
    sidebar.style.position = 'relative';
    sidebar.appendChild(userPop);
    return userPop;
  }

  /* ---------- Вставка кнопок в шапку ---------- */
  function ensureHeadActions(){
    const header = $('#chatHeader');
    if(!header) return null;
    let acts = header.querySelector('.dg-head-actions');
    if(acts) return acts;
    acts = document.createElement('div');
    acts.className = 'dg-head-actions';

    const searchBtn = document.createElement('button');
    searchBtn.className = 'icon-btn';
    searchBtn.type = 'button';
    searchBtn.title = 'Поиск в чате';
    searchBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>';
    searchBtn.addEventListener('click', () => {
      if(searchBar && searchBar.classList.contains('open')) closeSearch();
      else openSearch();
    });
    acts.appendChild(searchBtn);

    const delBtn = header.querySelector('#delBtn');
    if(delBtn) header.insertBefore(acts, delBtn);
    else header.appendChild(acts);
    return acts;
  }

  /* ---------- Пост-обработка ленты после renderMessages ---------- */
  let lastRenderKey = '';
  function decorateMessages(){
    const box = $('#messages');
    if(!box) return;
    const st8 = appState();
    const msgs = st8.store[st8.active] || [];

    // 1. дата-разделители + плавное появление
    let lastDay = '';
    const rows = $$('.row', box);
    rows.forEach((row, i) => {
      const m = msgs.find(x => String(x._id) === String(row.dataset.id));
      const ts = m ? m.at : null;
      const dk = dayKey(ts);
      if(dk !== lastDay){
        const sep = document.createElement('div');
        sep.className = 'dg-date-sep';
        sep.innerHTML = '<span>' + dayLabel(ts) + '</span>';
        row.parentNode.insertBefore(sep, row);
        lastDay = dk;
      }
      if(!row.dataset.dgAnim){
        row.dataset.dgAnim = '1';
        row.classList.add('dg-anim');
        row.style.animationDelay = Math.min(i * 12, 180) + 'ms';
        row.addEventListener('animationend', () => {
          row.classList.remove('dg-anim');
          row.style.animationDelay = '';
        }, { once: true });
      }
    });

    // 2. кнопка вниз
    ensureJumpBtn();
    if(jumpBtn) jumpBtn.classList.toggle('show', !nearBottom(box, 120));

    // 3. реакции, если есть (из app.js store)
    enhanceReactions(box, msgs);

    updateJumpBadge();
  }

  /* ---------- Реакции: чипы в пузырях ---------- */
  /* Сервер отдаёт [{emoji:'🔥', users:['a','b']}], а старый виджет ждал
     объект {emoji:[users]}. Приводим оба формата к одному виду. */
  function normalizeReacts(reactions){
    const out = [];
    if(Array.isArray(reactions)){
      for(const r of reactions){
        if(!r) continue;
        const emo = r.emoji || r.emo;
        const users = Array.isArray(r.users) ? r.users : [];
        if(emo && users.length) out.push({ emo, users });
      }
      return out;
    }
    if(reactions && typeof reactions === 'object'){
      Object.keys(reactions).forEach(emo => {
        const val = reactions[emo];
        const users = Array.isArray(val) ? val : [];
        if(users.length) out.push({ emo, users });
      });
    }
    return out;
  }
  function enhanceReactions(box, msgs){
    const st8 = appState();
    $$('.row', box).forEach(row => {
      const bub = row.querySelector('.bubble');
      if(!bub) return;
      const m = msgs.find(x => String(x._id) === String(row.dataset.id));
      if(!m) return;
      const old = bub.querySelector('.dg-reacts');
      /* app.js уже рисует чипы реакций сам (.chips/.chip) — не дублируем их */
      if(old) old.remove();
      if(bub.querySelector('.chips')) return;
      const reacts = normalizeReacts(m.reactions || m.reacts || null);
      if(!reacts.length) return;
      const wrap = document.createElement('div');
      wrap.className = 'dg-reacts';
      bub.appendChild(wrap);
      reacts.forEach(({ emo, users }) => {
        const mine = st8.me && users.indexOf(st8.me.username) >= 0;
        const chip = document.createElement('span');
        chip.className = 'dg-react-chip' + (mine ? ' mine' : '');
        chip.textContent = emo + (users.length ? ' ' + users.length : '');
        chip.addEventListener('click', (e) => { e.stopPropagation(); sendReaction(m, emo); });
        wrap.appendChild(chip);
      });
    });
  }
  function sendReaction(msg, emo){
    const st8 = appState();
    if(!st8.socket || !msg) return;
    st8.socket.emit('react message', { id: msg._id, emoji: emo }, (res) => {
      if(res && res.ok !== false){
        if(res.message && st8.store[st8.active]){
          const idx = st8.store[st8.active].findIndex(x => String(x._id) === String(msg._id));
          if(idx >= 0) st8.store[st8.active][idx] = Object.assign({}, st8.store[st8.active][idx], res.message);
        }
        if(typeof renderMessages === 'function') renderMessages();
      }
    });
  }

  /* ---------- Поп быстрых реакций ---------- */
  let reactPop = null;
  const QUICK = ['👍','❤️','🔥','😂','😮','😢'];
  function ensureReactPop(){
    if(reactPop && reactPop.parentNode) return reactPop;
    reactPop = document.createElement('div');
    reactPop.className = 'dg-react-pop';
    QUICK.forEach(e => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = e;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const msg = reactPop._msg;
        reactPop.classList.remove('open');
        if(msg) sendReaction(msg, e);
      });
      reactPop.appendChild(b);
    });
    document.body.appendChild(reactPop);
    return reactPop;
  }
  function showReactPop(anchor, msg){
    const pop = ensureReactPop();
    pop._msg = msg;
    pop.classList.add('open');
    const r = anchor.getBoundingClientRect();
    const pw = pop.offsetWidth || 240;
    const ph = pop.offsetHeight || 46;
    let left = r.left + r.width / 2 - pw / 2;
    left = Math.max(8, Math.min(window.innerWidth - pw - 8, left));
    let top = r.top - ph - 8;
    if(top < 8) top = r.bottom + 8;
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.style.position = 'fixed';
  }
  document.addEventListener('click', () => {
    if(reactPop) reactPop.classList.remove('open');
    if(userPop) userPop.classList.remove('open');
  }, true);

  /* ---------- Двойной клик / двойной тап по сообщению ---------- */
  let lastTap = { id: '', t: 0 };
  function findMsgAt(target){
    const row = target.closest && target.closest('.row[data-id]');
    if(!row) return null;
    const st8 = appState();
    const msgs = st8.store[st8.active] || [];
    const m = msgs.find(x => String(x._id) === String(row.dataset.id));
    return m ? { row: row, msg: m } : null;
  }
  function quickReact(target){
    const hit = findMsgAt(target);
    if(!hit) return false;
    sendReaction(hit.msg, '👍');
    return true;
  }
  document.addEventListener('dblclick', (e) => {
    if(!e.target.closest('#messages')) return;
    if(quickReact(e.target)) e.preventDefault();
  });

  /* ---------- Скролл: кнопка вниз + сброс непрочитанных ---------- */
  function bindScroll(){
    const box = $('#messages');
    if(!box || box.dataset.dgScroll) return;
    box.dataset.dgScroll = '1';
    box.addEventListener('scroll', () => {
      if(!jumpBtn) return;
      const nb = nearBottom(box, 120);
      jumpBtn.classList.toggle('show', !nb);
      if(nb && unreadCount){ unreadCount = 0; updateJumpBadge(); }
    }, { passive: true });
  }

  /* ---------- Типизированный индикатор с точками ---------- */
  function decorateTyping(){
    const el = $('#typing');
    if(!el) return;
    const txt = (el.textContent || '').trim();
    let dots = el.querySelector('.dg-typing-dots');
    if(!txt){ if(dots) dots.remove(); return; }
    if(/печатает/i.test(txt)){
      if(!dots){
        dots = document.createElement('span');
        dots.className = 'dg-typing-dots';
        dots.innerHTML = '<i></i><i></i><i></i>';
        el.appendChild(dots);
      }
    } else if(dots){ dots.remove(); }
  }

  /* ---------- Оборачиваем renderMessages ---------- */
  let wrapped = false;
  function wrapRender(){
    if(wrapped) return true;
    if(typeof renderMessages !== 'function') return false;
    const orig = renderMessages;
    renderMessages = function(scrollToId){
      const res = orig.apply(this, arguments);
      try { decorateMessages(); } catch(e){}
      try { bindScroll(); } catch(e){}
      return res;
    };
    wrapped = true;
    return true;
  }

  /* ---------- Наблюдатели ---------- */
  function init(){
    if(!wrapRender()){
      let tries = 0;
      const t = setInterval(() => {
        if(wrapRender() || ++tries > 200){ clearInterval(t); }
        else { /* ждём app.js */ }
        if(tries > 200) clearInterval(t);
      }, 50);
    }
    ensureJumpBtn();
    bindScroll();
    ensureHeadActions();
    ensureUserPop();
    ensureSearchBar();

    // typing-узел меняет текст — обрабатываем
    const typ = $('#typing');
    if(typ){
      const mo1 = new MutationObserver(() => { try { decorateTyping(); } catch(e){} });
      mo1.observe(typ, { childList: true, characterData: true, subtree: true });
    }

    // новые сообщения — приблизимся к low-effort: следим за #messages
    const box = $('#messages');
    if(box){
      let prevCount = $$('.row', box).length;
      const mo2 = new MutationObserver(() => {
        const n = $$('.row', box).length;
        if(n > prevCount && !nearBottom(box, 120)){
          unreadCount += (n - prevCount);
          updateJumpBadge();
          if(jumpBtn) jumpBtn.classList.add('show');
        }
        prevCount = n;
      });
      mo2.observe(box, { childList: true });
    }

    // при открытии чата — сбрасываем непрочитанные и ищем новые
    document.addEventListener('click', (e) => {
      if(e.target.closest('.chat-item')){
        unreadCount = 0; updateJumpBadge();
        setTimeout(() => { try { decorateMessages(); bindScroll(); } catch(err){} }, 80);
        setTimeout(() => { try { decorateMessages(); } catch(err){} }, 400);
      }
    }, true);

    // профиль клик — поп
    const prof = $('#profileBtn');
    if(prof){
      prof.addEventListener('contextmenu', (e) => { e.preventDefault(); openUserPop(); });
      prof.addEventListener('click', (e) => {
        // если пользователь кликнул правой или с Alt — меню
        if(e.altKey){ e.preventDefault(); e.stopPropagation(); openUserPop(); }
      }, true);
    }

    // горячие клавиши: Ctrl+F — поиск по чату
    document.addEventListener('keydown', (e) => {
      if((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && $('#app') && $('#app').classList.contains('active')){
        if($('#chatWrap') && $('#chatWrap').classList.contains('active')){
          e.preventDefault(); openSearch();
        }
      }
      if(e.key === 'Escape' && searchBar && searchBar.classList.contains('open')) closeSearch();
      if((e.ctrlKey || e.metaKey) && e.key === 'End'){ const b = $('#messages'); if(b) b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }); }
    });
  }

  function openUserPop(){
    const pop = ensureUserPop();
    if(!pop) return;
    pop.classList.toggle('open');
  }

  // двойной тап по bubble на мобиле
  document.addEventListener('touchend', (e) => {
    const t = e.target;
    if(!t.closest || !t.closest('#messages')) return;
    const hit = findMsgAt(t);
    if(!hit) return;
    const now = Date.now();
    if(lastTap.id === String(hit.msg._id) && now - lastTap.t < 320){
      lastTap = { id: '', t: 0 };
      showReactPop(hit.row.querySelector('.bubble') || hit.row, hit.msg);
    } else {
      lastTap = { id: String(hit.msg._id), t: now };
    }
  }, { passive: true });

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

'use strict';
/* ============================================================
   Darkgram — сквозное шифрование личных чатов (E2EE)
   public/features/e2ee.js

   Ключи живут ТОЛЬКО в браузере, на сервер уходит лишь публичный ключ.
   Сервер видит шифротекст {enc:{v,iv,ct}} и не может его прочитать.

   Схема:
     - Пара ECDH P-256 на устройстве (приватный ключ не покидает браузер).
     - Общий секрет с собеседником = ECDH(myPriv, hisPub) -> AES-GCM ключ.
     - Сообщение шифруется AES-GCM, в чат уходит {enc:{v,iv,ct}}.

   Режим мягкий:
     - нет публичного ключа у собеседника / нет WebCrypto -> текст как обычно;
     - старое сообщение без шифра -> показывается как было.
   ============================================================ */
(function () {
  if (typeof io !== 'function') return;
  const socket = io();
  const ready = !!(window.crypto && window.crypto.subtle && window.TextEncoder);
  if (!ready) {
    console.warn('E2EE: WebCrypto недоступен — сообщения уходят без шифрования');
    return;
  }

  const PRIV_KEY = 'darkgram_e2ee_priv_v1';
  const B64 = {
    enc: (buf) => btoa(String.fromCharCode.apply(null, new Uint8Array(buf))),
    dec: (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0)),
  };

  let myPriv = null;        // CryptoKey (ECDH private)
  let myPubB64 = null;      // base64 raw public key
  let myUsername = null;
  const pubCache = {};      // username -> base64 public key
  const deriveCache = {};   // username|theirPub -> CryptoKey (AES-GCM)

  /* ---------- Ключи устройства ---------- */
  async function loadOrCreateKeys() {
    try {
      const saved = localStorage.getItem(PRIV_KEY);
      if (saved) {
        const j = JSON.parse(saved);
        if (!j || !j.priv || !j.pub) throw new Error('bad saved key');
        myPriv = await crypto.subtle.importKey(
          'jwk', j.priv, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']
        );
        myPubB64 = j.pub;
        return;
      }
      const pair = await crypto.subtle.generateKey(
        { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']
      );
      const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
      const rawPub = await crypto.subtle.exportKey('raw', pair.publicKey);
      myPubB64 = B64.enc(rawPub);
      localStorage.setItem(PRIV_KEY, JSON.stringify({ priv: jwk, pub: myPubB64 }));
      myPriv = pair.privateKey;
    } catch (e) {
      console.warn('E2EE: не удалось подготовить ключи', e);
      myPriv = null; myPubB64 = null;
    }
  }

  function publishKey() {
    if (!myPubB64 || !myUsername) return;
    socket.emit('e2ee publish', { pub: myPubB64, for: myUsername }, () => {});
  }

  function fetchPub(username) {
    return new Promise((resolve) => {
      if (!username) return resolve(null);
      if (pubCache[username]) return resolve(pubCache[username]);
      socket.emit('e2ee get key', { username }, (r) => {
        if (r && r.ok && r.pub) { pubCache[username] = r.pub; return resolve(r.pub); }
        resolve(null);
      });
    });
  }

  async function sharedAesKey(otherUser) {
    if (!myPriv || !otherUser) return null;
    const theirPubB64 = await fetchPub(otherUser);
    if (!theirPubB64) return null;
    if (theirPubB64 === myPubB64) return null; // сам с собой
    const cacheId = otherUser + '|' + theirPubB64;
    if (deriveCache[cacheId]) return deriveCache[cacheId];
    try {
      const theirPub = await crypto.subtle.importKey(
        'raw', B64.dec(theirPubB64), { name: 'ECDH', namedCurve: 'P-256' }, false, []
      );
      const aes = await crypto.subtle.deriveKey(
        { name: 'ECDH', public: theirPub }, myPriv,
        { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
      );
      deriveCache[cacheId] = aes;
      return aes;
    } catch (e) { return null; }
  }

  /* ---------- Шифрование / расшифровка ---------- */
  async function encryptFor(otherUser, plaintext) {
    try {
      const key = await sharedAesKey(otherUser);
      if (!key) return null;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv }, key, new TextEncoder().encode(String(plaintext))
      );
      return { v: 1, iv: B64.enc(iv), ct: B64.enc(ct) };
    } catch (e) { return null; }
  }

  async function decryptFrom(otherUser, enc) {
    if (!enc || !enc.ct || !enc.iv) return null;
    try {
      const key = await sharedAesKey(otherUser);
      if (!key) return null;
      const pt = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: B64.dec(enc.iv) }, key, B64.dec(enc.ct)
      );
      return new TextDecoder().decode(pt);
    } catch (e) { return null; }
  }

  /* ---------- Публичный API для app.js ---------- */
  window.DG = window.DG || {};
  window.DG.encryptFor = encryptFor;
  window.DG.e2eeReady = ready;
  window.DG.decryptAll = async function () {
    const store = window.__dgStore;
    const active = window.__dgActive;
    if (!store) return;
    let changed = false;
    const keys = active ? [active] : Object.keys(store);
    for (const chat of keys) {
      const list = store[chat];
      if (!Array.isArray(list)) continue;
      for (const m of list) {
        if (!m || !m.enc || m._dec) continue;
        const other = getOther(m);
        const plain = await decryptFrom(other, m.enc);
        if (plain != null) m.text = plain; else if (!m.text) m.text = '🔒 Зашифрованное сообщение';
        m.encrypted = true;
        m._dec = true;
        changed = true;
      }
    }
    if (changed && typeof window.dgRenderMessages === 'function' && active) window.dgRenderMessages();
  };
  window.DG.decryptMessage = async function (msg) {
    if (!msg || !msg.enc || msg._dec) return msg;
    const other = getOther(msg);
    const plain = await decryptFrom(other, msg.enc);
    if (plain != null) msg.text = plain; else if (!msg.text) msg.text = '🔒 Зашифрованное сообщение';
    msg.encrypted = true;
    msg._dec = true;
    return msg;
  };

  function getOther(msg) {
    if (!msg) return null;
    return (msg.from === myUsername) ? msg.to : msg.from;
  }

  /* ---------- Хуки на события клиента ---------- */
  function hookIncoming() {
    socket.on('private message', (msg) => {
      if (!msg || !msg.enc) return;
      window.DG.decryptMessage(msg).then(() => {
        if (window.__dgActive === msg.chatId || window.__dgActive === getOther(msg)) {
          if (typeof window.dgRenderMessages === 'function') window.dgRenderMessages();
        }
      }).catch(() => {});
    });
  }

  function hookOpenChat() {
    document.addEventListener('darkgram:logged-in', (e) => {
      const detail = (e && e.detail) || {};
      myUsername = detail.me && detail.me.username || myUsername;
      publishKey();
      setTimeout(() => window.DG.decryptAll().catch(() => {}), 300);
    });
    window.addEventListener('darkgram:chat-changed', () => {
      setTimeout(() => window.DG.decryptAll().catch(() => {}), 120);
    });
  }

  /* ---------- Инициализация ---------- */
  socket.on('connect', () => {
    if (myPubB64) publishKey();
  });

  loadOrCreateKeys().then(() => {
    publishKey();
    hookIncoming();
    hookOpenChat();
  });

  // Периодически повторяем публикацию (после логина/смены аккаунта)
  setInterval(() => { if (myPubB64 && myUsername) publishKey(); }, 60000);

  console.log('🔐 E2EE (клиент) готов');
})();

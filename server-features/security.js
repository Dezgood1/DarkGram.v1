'use strict';
/* ============================================================
   Darkgram — безопасность (сервер)
   server-features/security.js
   2FA (коды по времени), активные сессии, защита от перебора.
   Подключается из server.js, не меняет существующий код входа.
   ============================================================ */
const crypto = require('crypto');

module.exports = function securityModule({ getDb, userByToken, emitTo, io, onLoggedIn, publicUser }) {
  const db = () => getDb();
  const users = () => db().collection('users');

  /* ---------- 2FA: секрет и TOTP-коды ---------- */
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  function b32encode(buf) {
    let bits = 0, value = 0, out = '';
    for (const byte of buf) {
      value = (value << 8) | byte;
      bits += 8;
      while (bits >= 5) {
        out += B32[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) out += B32[(value << (5 - bits)) & 31];
    return out;
  }

  function b32decode(str) {
    const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
    let bits = 0, value = 0;
    const bytes = [];
    for (const ch of clean) {
      const idx = B32.indexOf(ch);
      if (idx < 0) continue;
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }
    return Buffer.from(bytes);
  }

  // 6-значный код по шагу времени 30 секунд (совместимость с Google Authenticator)
  function totp(secretB32, step) {
    const key = b32decode(secretB32);
    if (!key.length) return '';
    const counter = Math.floor((step != null ? step : Date.now() / 1000) / 30);
    const buf = Buffer.alloc(8);
    buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
    buf.writeUInt32BE(counter % 0x100000000, 4);
    const h = crypto.createHmac('sha1', key).update(buf).digest();
    const off = h[h.length - 1] & 0x0f;
    const code = (((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3]) % 1000000;
    return String(code).padStart(6, '0');
  }

  // Разрешаем ±1 шаг (часы могут чуть отличаться)
  function verifyTotp(secretB32, code) {
    const c = String(code || '').replace(/\D/g, '');
    if (c.length !== 6 || !secretB32) return false;
    const now = Date.now() / 1000;
    for (const d of [-1, 0, 1]) {
      if (totp(secretB32, now + d * 30) === c) return true;
    }
    return false;
  }

  function newSecret() {
    return b32encode(crypto.randomBytes(20));
  }

  /* ---------- Защита от перебора ---------- */
  const attempts = new Map(); // key -> {count, until}
  const MAX_ATTEMPTS = 8;
  const WINDOW_MS = 10 * 60 * 1000;

  function attemptKey(socket, username) {
    const ip = (socket.handshake && (socket.handshake.address || '')) || 'local';
    return ip + '|' + String(username || '').toLowerCase();
  }

  function isLocked(key) {
    const rec = attempts.get(key);
    if (!rec) return false;
    if (rec.until && rec.until > Date.now()) return true;
    if (rec.until && rec.until <= Date.now()) { attempts.delete(key); return false; }
    return false;
  }

  function noteFail(key) {
    const rec = attempts.get(key) || { count: 0, until: 0 };
    rec.count++;
    if (rec.count >= MAX_ATTEMPTS) {
      rec.until = Date.now() + WINDOW_MS;
      rec.count = 0;
    }
    attempts.set(key, rec);
    // Чистим старые записи
    if (attempts.size > 5000) {
      for (const [k, v] of attempts) {
        if (!v.until || v.until < Date.now() - WINDOW_MS) attempts.delete(k);
      }
    }
  }

  function noteOk(key) { attempts.delete(key); }

  /* ---------- Ограничение частоты сообщений ---------- */
  // Не больше MSG_LIMIT сообщений за MSG_WINDOW мс с одного сокета.
  // Защищает от флуда и случайных зацикливаний клиента.
  const MSG_LIMIT = 20;
  const MSG_WINDOW = 10 * 1000;
  const msgTimes = new Map(); // socket.id -> [timestamps]

  function allowMessage(socket) {
    const id = socket && socket.id;
    if (!id) return true;
    const now = Date.now();
    const list = (msgTimes.get(id) || []).filter(t => now - t < MSG_WINDOW);
    if (list.length >= MSG_LIMIT) {
      msgTimes.set(id, list);
      return false;
    }
    list.push(now);
    msgTimes.set(id, list);
    return true;
  }

  function resetMsgLimit(socket) {
    if (socket && socket.id) msgTimes.delete(socket.id);
  }

  /* ---------- Сессии ---------- */
  // В базе у пользователя хранится список активных сессий (до 20).
  const MAX_SESSIONS = 20;

  function sessionLabel(socket) {
    const ua = (socket.handshake && socket.handshake.headers && socket.handshake.headers['user-agent']) || '';
    if (/android/i.test(ua)) return 'Android';
    if (/iphone|ipad|ipod/i.test(ua)) return 'iPhone / iPad';
    if (/windows/i.test(ua)) return 'Windows';
    if (/mac os/i.test(ua)) return 'Mac';
    if (/linux/i.test(ua)) return 'Linux';
    return 'Браузер';
  }

  async function registerSession(username, token, socket) {
    const now = new Date();
    const sess = {
      token,
      label: sessionLabel(socket),
      ip: (socket.handshake && socket.handshake.address) || '',
      createdAt: now,
      lastSeen: now,
    };
    const user = await users().findOne({ username }, { projection: { sessions: 1 } });
    const list = Array.isArray(user && user.sessions) ? user.sessions.filter(s => s && s.token) : [];
    list.unshift(sess);
    const trimmed = list.slice(0, MAX_SESSIONS);
    await users().updateOne({ username }, { $set: { sessions: trimmed } });
    return sess;
  }

  async function touchSession(username, token) {
    if (!username || !token) return;
    try {
      const user = await users().findOne({ username }, { projection: { sessions: 1 } });
      const list = (user && user.sessions) || [];
      const s = list.find(x => x && x.token === token);
      if (!s) return;
      s.lastSeen = new Date();
      await users().updateOne({ username }, { $set: { sessions: list } });
    } catch (e) {}
  }

  async function revokeSession(username, token) {
    try {
      const user = await users().findOne({ username }, { projection: { sessions: 1 } });
      const list = ((user && user.sessions) || []).filter(x => x && x.token !== token);
      await users().updateOne({ username }, { $set: { sessions: list } });
    } catch (e) {}
  }

  function publicSessions(user, currentToken) {
    const list = Array.isArray(user && user.sessions) ? user.sessions : [];
    return list.filter(s => s && s.token).map(s => ({
      id: String(s.token).slice(0, 8),
      label: s.label || 'Устройство',
      ip: s.ip || '',
      current: !!currentToken && s.token === currentToken,
      createdAt: s.createdAt,
      lastSeen: s.lastSeen,
    }));
  }

  /* ---------- События сокета ---------- */
  io.on('connection', (socket) => {
    socket.on('disconnect', () => { resetMsgLimit(socket); });

    /* --- 2FA: состояние --- */
    socket.on('2fa status', async (cb) => {
      try {
        const me = await userByToken(socket.data.token);
        if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
        cb && cb({ ok: true, enabled: !!me.twofaEnabled });
      } catch (e) {
        cb && cb({ ok: false, error: 'Ошибка' });
      }
    });

    /* --- 2FA: включение (шаг 1 — выдать секрет) --- */
    socket.on('2fa setup', async (cb) => {
      try {
        const me = await userByToken(socket.data.token);
        if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
        if (me.twofaEnabled) return cb && cb({ ok: false, error: 'Двухфакторка уже включена' });
        const secret = newSecret();
        await users().updateOne({ _id: me._id }, { $set: { twofaPendingSecret: secret } });
        const uri = 'otpauth://totp/Darkgram:' + encodeURIComponent(me.username) + '?secret=' + secret + '&issuer=Darkgram&digits=6&period=30';
        // Показываем и сам секрет (можно ввести вручную) и текущий код для проверки
        cb && cb({ ok: true, secret, uri, currentCode: totp(secret) });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось начать настройку 2FA' });
      }
    });

    /* --- 2FA: подтверждение (шаг 2) --- */
    socket.on('2fa enable', async ({ code }, cb) => {
      try {
        const me = await userByToken(socket.data.token);
        if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
        if (me.twofaEnabled) return cb && cb({ ok: false, error: 'Уже включена' });
        if (!me.twofaPendingSecret) return cb && cb({ ok: false, error: 'Сначала запросите настройку' });
        if (!verifyTotp(me.twofaPendingSecret, code)) return cb && cb({ ok: false, error: 'Неверный код' });
        await users().updateOne(
          { _id: me._id },
          { $set: { twofaEnabled: true, twofaSecret: me.twofaPendingSecret }, $unset: { twofaPendingSecret: '' } }
        );
        cb && cb({ ok: true });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось включить 2FA' });
      }
    });

    /* --- 2FA: отключение (нужен пароль) --- */
    socket.on('2fa disable', async ({ password }, cb) => {
      try {
        const me = await userByToken(socket.data.token);
        if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
        if (!me.twofaEnabled) return cb && cb({ ok: false, error: '2FA не включена' });
        const { checkPassword } = socket.__dgPw || {};
        // Пароль проверяет сам server.js: пробуем через общий хелпер, если он передан
        let okPw = true;
        if (typeof checkPassword === 'function') okPw = checkPassword(String(password || ''), me.passSalt, me.passHash);
        else {
          // Резервный путь: сверяем вручную тем же scrypt
          try {
            const a = crypto.scryptSync(String(password || ''), me.passSalt, 32).toString('hex');
            okPw = a === me.passHash;
          } catch (e) { okPw = false; }
        }
        if (!okPw) return cb && cb({ ok: false, error: 'Неверный пароль' });
        await users().updateOne(
          { _id: me._id },
          { $unset: { twofaEnabled: '', twofaSecret: '', twofaPendingSecret: '' } }
        );
        cb && cb({ ok: true });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось отключить 2FA' });
      }
    });

    /* --- Проверка 2FA при входе --- */
    // server.js после верного пароля (если у пользователя включена 2FA) отвечает
    // { ok:false, need2fa:true, temp } и сохраняет socket.data.twofaTemp.
    // Клиент присылает '2fa login' с { code, temp }, получая полноценный вход.
    socket.on('2fa login', async ({ code, temp }, cb) => {
      try {
        const t = socket.data.twofaTemp;
        if (!t || !t.username || t.temp !== temp) {
          return cb && cb({ ok: false, error: 'Сессия проверки истекла — войдите заново' });
        }
        if (Date.now() > t.until) {
          socket.data.twofaTemp = null;
          return cb && cb({ ok: false, error: 'Код подтверждения просрочен — войдите заново' });
        }
        const user = await users().findOne({ username: t.username });
        if (!user || !user.twofaEnabled) return cb && cb({ ok: false, error: '2FA не настроена' });
        if (isLocked(attemptKey(socket, t.username))) {
          return cb && cb({ ok: false, error: 'Слишком много попыток — подождите' });
        }
        if (!verifyTotp(user.twofaSecret, code)) {
          noteFail(attemptKey(socket, t.username));
          return cb && cb({ ok: false, error: 'Неверный код' });
        }
        noteOk(attemptKey(socket, t.username));
        socket.data.twofaTemp = null;
        // Полноценный вход: выдаём новый токен и регистрируем сессию
        const token = crypto.randomBytes(24).toString('hex');
        await users().updateOne({ _id: user._id }, { $set: { sessionToken: token, lastSeen: new Date() } });
        await registerSession(user.username, token, socket);
        socket.data.username = user.username;
        socket.data.token = token;
        const fresh = await users().findOne({ _id: user._id });
        if (onLoggedIn) onLoggedIn(socket, fresh);
        const out = publicUser ? publicUser(fresh) : { username: fresh.username, name: fresh.name };
        cb && cb({ ok: true, me: out, token });
      } catch (e) {
        cb && cb({ ok: false, error: 'Ошибка проверки 2FA' });
      }
    });

    /* --- Сессии: список --- */
    socket.on('sessions list', async (cb) => {
      try {
        const me = await userByToken(socket.data.token);
        if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
        cb && cb({ ok: true, sessions: publicSessions(me, socket.data.token) });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось получить сессии' });
      }
    });

    /* --- Сессии: завершить другую --- */
    socket.on('sessions revoke', async ({ id }, cb) => {
      try {
        const me = await userByToken(socket.data.token);
        if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
        const shortId = String(id || '');
        if (!shortId) return cb && cb({ ok: false, error: 'Нет сессии' });
        const active = await users().findOne({ _id: me._id }, { projection: { sessions: 1 } });
        const target = ((active && active.sessions) || []).find(s => s && String(s.token).slice(0, 8) === shortId);
        if (!target) return cb && cb({ ok: false, error: 'Сессия не найдена' });
        if (target.token === socket.data.token) return cb && cb({ ok: false, error: 'Это текущая сессия' });
        await revokeSession(me.username, target.token);
        if (me.sessionToken === target.token) {
          await users().updateOne({ _id: me._id }, { $unset: { sessionToken: '' } });
        }
        emitTo(me.username, 'session revoked', { id: shortId });
        cb && cb({ ok: true });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось завершить сессию' });
      }
    });

    /* --- Сессии: завершить все остальные --- */
    socket.on('sessions revoke others', async (cb) => {
      try {
        const me = await userByToken(socket.data.token);
        if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
        const active = await users().findOne({ _id: me._id }, { projection: { sessions: 1 } });
        const keep = ((active && active.sessions) || []).filter(s => s && s.token === socket.data.token);
        await users().updateOne({ _id: me._id }, { $set: { sessions: keep } });
        emitTo(me.username, 'sessions changed', {});
        cb && cb({ ok: true });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось завершить сессии' });
      }
    });
  });

  /* ---------- Экспорт для server.js ---------- */
  return {
    totp,
    verifyTotp,
    newSecret,
    isLocked,
    noteFail,
    noteOk,
    attemptKey,
    registerSession,
    touchSession,
    revokeSession,
    publicSessions,
    allowMessage,
    resetMsgLimit,
  };
};

'use strict';
/* ============================================================
   Darkgram — серверный модуль: голосовые сообщения
   server-features/voice.js
   Подключается блоком в конце server.js. Основной код не трогаем.
   ============================================================ */
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const crypto = require('crypto');
const { ObjectId } = require('mongodb');

const MAX_FILE = 2 * 1024 * 1024;   // 2 МБ на аудиофайл
const MAX_B64 = 1200000;            // запасной путь: base64 прямо в сообщении

module.exports = function voiceModule({ app, io, getDb, userByToken, pendingVoice, patchMessages }) {
  const ROOT = path.join(__dirname, '..');
  const voiceDir = path.join(ROOT, 'public', 'uploads', 'voice');
  if (!fs.existsSync(voiceDir)) fs.mkdirSync(voiceDir, { recursive: true });

  function extFromMime(m) {
    if (!m) return '.weba';
    if (m.indexOf('mp4') >= 0) return '.m4a';
    if (m.indexOf('ogg') >= 0) return '.ogg';
    if (m.indexOf('mpeg') >= 0) return '.mp3';
    if (m.indexOf('wav') >= 0) return '.wav';
    return '.weba';
  }

  const audioUpload = multer({
    storage: multer.diskStorage({
      destination: voiceDir,
      filename: (req, file, cb) => {
        let ext = (path.extname(file.originalname) || '').toLowerCase();
        if (!ext || ext.length > 6) ext = extFromMime(file.mimetype);
        cb(null, Date.now() + '-' + crypto.randomBytes(6).toString('hex') + ext);
      },
    }),
    limits: { fileSize: MAX_FILE },
    fileFilter: (req, file, cb) => {
      if (file.mimetype && file.mimetype.indexOf('audio/') === 0) cb(null, true);
      else cb(new Error('Можно загружать только аудио'));
    },
  });

  // Приём аудио: отдельный эндпоинт, чтобы не трогать /upload для картинок
  app.post('/upload-audio', audioUpload.single('audio'), async (req, res) => {
    try {
      if (patchMessages) patchMessages();
      if (!req.file) return res.status(400).json({ error: 'Файл не получен' });
      const user = await userByToken(req.body.token);
      if (!user || user.banned) return res.status(401).json({ error: 'Сначала войдите в мессенджер' });
      res.json({ ok: true, file: '/uploads/voice/' + req.file.filename });
    } catch (e) {
      res.status(400).json({ error: e.message || 'Ошибка загрузки' });
    }
  });

  // Примечание: маршрут /uploads/voice/* с правильным Content-Type
  // регистрируется в server.js ДО express.static — иначе статика
  // отдаёт .webm как video/webm и браузер не проигрывает голосовое.

  // Ошибка multer из нашего роута — отвечаем JSON, а не HTML-страницей
  app.use((err, req, res, next) => {
    if (req && req.originalUrl && req.originalUrl.indexOf('/upload-audio') === 0) {
      return res.status(400).json({ error: (err && err.message) || 'Ошибка загрузки аудио' });
    }
    next(err);
  });

  // Что можно положить в сообщение: только наш файл или короткий base64
  function sanitizeVoice(v) {
    if (typeof v !== 'string') return null;
    if (v.indexOf('/uploads/voice/') === 0 && v.indexOf('..') === -1 && v.length < 200) return v;
    if (v.indexOf('data:audio/') === 0 && v.length <= MAX_B64) return v;
    return null;
  }
  function clampDur(d) {
    const n = Number(d);
    return n > 0 && n < 3600 ? Math.round(n) : null;
  }

  function grab(socket, ev) {
    const hs = socket.listeners(ev).slice();
    socket.removeAllListeners(ev);
    return hs;
  }

  // Перехват отправки: если в сообщении есть voice — запоминаем его
  // и подмешиваем в документ прямо перед insertOne (см. patchMessages).
  // Работает для личных чатов, групп и объявлений, не переписывая их код.
  io.on('connection', (socket) => {
    /* private message покрывает и группы (to: 'group:<id>') — сервер группы
       обрабатывает тот же ивент, поэтому voice работает везде. */
    for (const ev of ['private message', 'broadcast message']) {
      const H = grab(socket, ev);
      socket.on(ev, (data, cb) => {
        const v = data ? sanitizeVoice(data.voice) : null;
        if (!v) { for (const h of H) h.call(socket, data, cb); return; }
        try {
          if (patchMessages) patchMessages();
          const u = socket.data && socket.data.username;
          /* Для групп pendingVoice по from может «перетереть» чужой голос,
             поэтому вставляем напрямую в data — тогда insertOne сохранит его
             для любого чата, включая группы. */
          data.voice = v;
          if (data.voiceDur != null) data.voiceDur = clampDur(data.voiceDur);
          if (u) pendingVoice.set(u, { voice: v, voiceDur: clampDur(data.voiceDur) });
          const wrappedCb = (res) => {
            try {
              const me = socket.data && socket.data.username;
              if (me) pendingVoice.delete(me);
            } catch (e) {}
            return cb && cb(res);
          };
          for (const h of H) h.call(socket, data, wrappedCb);
        } catch (e) {
          for (const h of H) h.call(socket, data, cb);
        }
      });
    }

    // Аудиофайл удаляется вместе с сообщением
    const H_DEL = grab(socket, 'delete message');
    socket.on('delete message', async (data, cb) => {
      let voicePath = null;
      try {
        const db = getDb();
        if (db && data && data.id) {
          let doc;
          try { doc = await db.collection('messages').findOne({ _id: new ObjectId(String(data.id)) }); } catch (e) {}
          if (doc && typeof doc.voice === 'string' && doc.voice.indexOf('/uploads/voice/') === 0) voicePath = doc.voice;
        }
      } catch (e) {}
      const wrappedCb = (res) => {
        if (voicePath) { try { fs.unlinkSync(path.join(ROOT, 'public', voicePath)); } catch (e) {} }
        return cb && cb(res);
      };
      for (const h of H_DEL) h.call(socket, data, wrappedCb);
    });
  });
};

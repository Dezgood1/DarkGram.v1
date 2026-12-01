'use strict';
/* ============================================================
   Darkgram — доп. возможности (сервер)
   server-features/extra.js
   Реакции, закреплённые сообщения, упоминания, файлы,
   поиск по чату, статистика. Подключается из server.js.
   ============================================================ */
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const crypto = require('crypto');
const { ObjectId } = require('mongodb');

module.exports = function extraModule({ app, io, getDb, userByToken, emitTo }) {
  const ROOT = path.join(__dirname, '..');
  const filesDir = path.join(ROOT, 'public', 'uploads', 'files');
  if (!fs.existsSync(filesDir)) fs.mkdirSync(filesDir, { recursive: true });

  const ALLOWED_REACT = ['❤️','🔥','😂','👍','😮','😢','🎉'];

  /* ---------- Загрузка файлов (любых) ---------- */
  const fileUpload = multer({
    storage: multer.diskStorage({
      destination: filesDir,
      filename: (req, file, cb) => {
        let ext = (path.extname(file.originalname) || '').toLowerCase();
        if (!/^\.[a-z0-9]{1,8}$/.test(ext)) ext = '';
        cb(null, Date.now() + '-' + crypto.randomBytes(6).toString('hex') + ext);
      },
    }),
    limits: { fileSize: 25 * 1024 * 1024 }, // 25 МБ
  });

  app.post('/upload-file', fileUpload.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'Файл не получен' });
      const user = await userByToken(req.body.token);
      if (!user || user.banned) return res.status(401).json({ error: 'Сначала войдите в мессенджер' });
      res.json({
        ok: true,
        file: '/uploads/files/' + req.file.filename,
        name: req.file.originalname || req.file.filename,
        size: req.file.size,
        mime: req.file.mimetype || 'application/octet-stream',
      });
    } catch (e) {
      res.status(400).json({ error: e.message || 'Ошибка загрузки' });
    }
  });

  /* ---------- Хелперы ---------- */
  const GP = 'group:';

  async function me(socket) {
    return userByToken(socket.data.token);
  }

  function isGroupChat(chatId) { return String(chatId || '').startsWith(GP); }

  async function canAccessChat(me, chatId) {
    if (!chatId) return false;
    if (isGroupChat(chatId)) {
      try {
        const g = await getDb().collection('groups').findOne({ _id: new ObjectId(chatId.slice(GP.length)) });
        if (!g) return false;
        if (me.role === 'root') return true;
        return !!(g.members || []).find(m => m.username === me.username);
      } catch (e) { return false; }
    }
    if (chatId === 'broadcast') return true;
    return String(chatId).split('__').includes(me.username);
  }

  function broadcastTargets(chatId, groupMembers, sender) {
    if (isGroupChat(chatId)) return groupMembers || [];
    if (chatId === 'broadcast') return null; // io.emit
    const parts = String(chatId).split('__');
    return parts.filter(p => p !== sender);
  }

  async function chatRecipients(chatId, sender) {
    if (isGroupChat(chatId)) {
      try {
        const g = await getDb().collection('groups').findOne({ _id: new ObjectId(chatId.slice(GP.length)) });
        return (g && g.members ? g.members.map(m => m.username) : []);
      } catch (e) { return []; }
    }
    return String(chatId).split('__').filter(p => p && p !== sender);
  }

  async function emitChat(chatId, ev, payload, sender) {
    if (chatId === 'broadcast') { io.emit(ev, payload); return; }
    const list = await chatRecipients(chatId, sender);
    for (const u of list) emitTo(u, ev, payload);
    if (sender) emitTo(sender, ev, payload);
  }

  /* ---------- Экспорт / резервная копия чата ---------- */
  // Возвращает все сообщения чата в удобном для скачивания виде (JSON).
  async function collectChatMessages(user, chatId) {
    const db = getDb();
    if (chatId === 'broadcast') {
      return db.collection('messages').find({ broadcast: true }).sort({ createdAt: 1 }).limit(5000).toArray();
    }
    if (isGroupChat(chatId)) {
      let oid;
      try { oid = new ObjectId(chatId.slice(GP.length)); } catch (e) { return []; }
      return db.collection('messages').find({ groupId: oid }).sort({ createdAt: 1 }).limit(5000).toArray();
    }
    // личный чат: сообщения в обе стороны
    const other = String(chatId).split('__').filter(p => p && p !== user.username)[0] || chatId;
    return db.collection('messages').find({
      $or: [
        { from: user.username, to: other },
        { from: other, to: user.username },
      ],
    }).sort({ createdAt: 1 }).limit(5000).toArray();
  }

  function normalizeExport(m) {
    return {
      at: m.createdAt || null,
      from: m.from || '',
      text: m.text || '',
      img: m.img || null,
      voice: m.voice || null,
      file: m.file ? { name: m.fileName || '', size: m.fileSize || 0, url: m.file } : null,
      replyTo: m.replyTo || null,
    };
  }

  /* ---------- Реакции ---------- */
  io.on('connection', (socket) => {
    /* --- Экспорт чата: отдаём JSON --- */
    socket.on('export chat', async ({ chatId }, cb) => {
      try {
        const user = await me(socket);
        if (!user) return cb && cb({ ok: false, error: 'Сначала войдите' });
        const target = String(chatId || '').trim();
        if (!target) return cb && cb({ ok: false, error: 'Чат не выбран' });
        if (!(await canAccessChat(user, target))) {
          return cb && cb({ ok: false, error: 'Нет доступа к этому чату' });
        }
        const raw = await collectChatMessages(user, target);
        const messages = (raw || []).map(normalizeExport);
        cb && cb({
          ok: true,
          title: target === 'broadcast' ? 'Darkgram' : target,
          exportedAt: new Date().toISOString(),
          count: messages.length,
          messages,
        });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось экспортировать чат' });
      }
    });

    socket.on('react message', async ({ id, emoji }, cb) => {
      try {
        const user = await me(socket);
        if (!user) return cb && cb({ ok: false, error: 'Сначала войдите' });
        if (!id) return cb && cb({ ok: false, error: 'Нет сообщения' });
        const e = String(emoji || '').trim();
        if (ALLOWED_REACT.indexOf(e) === -1) return cb && cb({ ok: false, error: 'Неизвестная реакция' });

        let doc;
        try { doc = await getDb().collection('messages').findOne({ _id: new ObjectId(String(id)) }); } catch (err) {}
        if (!doc) return cb && cb({ ok: false, error: 'Сообщение не найдено' });
        if (!(await canAccessChat(user, doc.chatId))) return cb && cb({ ok: false, error: 'Нет доступа' });

        const reactions = Array.isArray(doc.reactions) ? doc.reactions.slice() : [];
        let entry = reactions.find(r => r.emoji === e);
        if (!entry) { entry = { emoji: e, users: [] }; reactions.push(entry); }
        entry.users = Array.isArray(entry.users) ? entry.users.slice() : [];
        const i = entry.users.indexOf(user.username);
        if (i >= 0) entry.users.splice(i, 1); else entry.users.push(user.username);
        const clean = reactions.filter(r => r.users.length);

        await getDb().collection('messages').updateOne(
          { _id: doc._id },
          { $set: { reactions: clean } }
        );
        await emitChat(doc.chatId, 'message reaction', { id: String(doc._id), reactions: clean }, doc.from);
        cb && cb({ ok: true, reactions: clean });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось поставить реакцию' });
      }
    });

    /* ---------- Закрепление сообщений ---------- */
    socket.on('pin message', async ({ id, pinned }, cb) => {
      try {
        const user = await me(socket);
        if (!user) return cb && cb({ ok: false, error: 'Сначала войдите' });
        let doc;
        try { doc = await getDb().collection('messages').findOne({ _id: new ObjectId(String(id)) }); } catch (err) {}
        if (!doc) return cb && cb({ ok: false, error: 'Сообщение не найдено' });
        if (!(await canAccessChat(user, doc.chatId))) return cb && cb({ ok: false, error: 'Нет доступа' });

        /* Закреплять могут автор, root и админы группы */
        let allowed = doc.from === user.username || user.role === 'root';
        if (!allowed && isGroupChat(doc.chatId)) {
          try {
            const g = await getDb().collection('groups').findOne({ _id: new ObjectId(doc.chatId.slice(GP.length)) });
            const mm = g && (g.members || []).find(m => m.username === user.username);
            allowed = !!(mm && (mm.role === 'owner' || mm.role === 'admin'));
          } catch (e) {}
        }
        if (!allowed) return cb && cb({ ok: false, error: 'Нет прав закреплять это сообщение' });

        const setPinned = pinned === undefined ? !doc.pinned : !!pinned;
        await getDb().collection('messages').updateOne({ _id: doc._id }, { $set: { pinned: setPinned } });
        await emitChat(doc.chatId, 'message pinned', { id: String(doc._id), pinned: setPinned }, doc.from);
        cb && cb({ ok: true, pinned: setPinned });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось закрепить' });
      }
    });

    socket.on('pinned messages', async ({ chat }, cb) => {
      try {
        const user = await me(socket);
        if (!user) return cb && cb({ ok: false, error: 'Сначала войдите' });
        if (!(await canAccessChat(user, chat))) return cb && cb({ ok: false, error: 'Нет доступа' });
        const docs = await getDb().collection('messages')
          .find({ chatId: String(chat), pinned: true })
          .sort({ createdAt: -1 }).limit(10).toArray();
        cb && cb({
          ok: true,
          messages: docs.map(d => ({ id: String(d._id), from: d.from, text: d.text || '', img: d.img || null, at: d.createdAt })),
        });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось получить закреплённые' });
      }
    });

    /* ---------- Поиск по конкретному чату ---------- */
    socket.on('search in chat', async ({ chat, q }, cb) => {
      try {
        const user = await me(socket);
        if (!user) return cb && cb({ ok: false, error: 'Сначала войдите' });
        if (!(await canAccessChat(user, chat))) return cb && cb({ ok: false, error: 'Нет доступа' });
        const query = String(q || '').trim().slice(0, 100);
        if (!query) return cb && cb({ ok: true, messages: [] });
        const rx = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        const docs = await getDb().collection('messages')
          .find({ chatId: String(chat), text: rx })
          .sort({ createdAt: -1 }).limit(50).toArray();
        cb && cb({
          ok: true,
          messages: docs.map(d => ({ id: String(d._id), from: d.from, text: d.text || '', img: d.img || null, at: d.createdAt })),
        });
      } catch (e) {
        cb && cb({ ok: false, error: 'Ошибка поиска' });
      }
    });

    /* ---------- Упоминания: отметить прочитанным ---------- */
    socket.on('mentions get', async (cb) => {
      try {
        const user = await me(socket);
        if (!user) return cb && cb({ ok: false });
        const docs = await getDb().collection('messages')
          .find({ mentions: user.username, from: { $ne: user.username } })
          .sort({ createdAt: -1 }).limit(50).toArray();
        cb && cb({
          ok: true,
          mentions: docs.map(d => ({
            id: String(d._id), chatId: d.chatId, from: d.from,
            text: d.text || '', at: d.createdAt,
          })),
        });
      } catch (e) {
        cb && cb({ ok: false });
      }
    });

    /* ---------- Жалобы на сообщения ---------- */
    // Сохраняем жалобу в коллекцию reports; повторная жалоба того же
    // пользователя на то же сообщение не дублируется.
    socket.on('report message', async ({ id, reason }, cb) => {
      try {
        const user = await me(socket);
        if (!user) return cb && cb({ ok: false, error: 'Сначала войдите' });
        if (!id) return cb && cb({ ok: false, error: 'Нет сообщения' });
        let oid;
        try { oid = new ObjectId(String(id)); } catch (e) { return cb && cb({ ok: false, error: 'Неверное сообщение' }); }
        const msg = await getDb().collection('messages').findOne({ _id: oid });
        if (!msg) return cb && cb({ ok: false, error: 'Сообщение не найдено' });
        if (msg.from === user.username) return cb && cb({ ok: false, error: 'Нельзя жаловаться на своё сообщение' });
        const existing = await getDb().collection('reports').findOne({
          messageId: String(oid), by: user.username, status: 'open',
        });
        if (existing) return cb && cb({ ok: false, error: 'Вы уже жаловались на это сообщение' });
        await getDb().collection('reports').insertOne({
          messageId: String(oid),
          chatId: msg.chatId || '',
          from: msg.from || '',
          text: (msg.text || '').slice(0, 500),
          img: msg.img || null,
          by: user.username,
          reason: String(reason || '').trim().slice(0, 300) || 'Без причины',
          status: 'open',
          createdAt: new Date(),
        });
        cb && cb({ ok: true });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось отправить жалобу' });
      }
    });

    /* ---------- Жалобы: список для root ---------- */
    socket.on('reports list', async (cb) => {
      try {
        const user = await me(socket);
        if (!user || user.role !== 'root') return cb && cb({ ok: false, error: 'Только для root' });
        const docs = await getDb().collection('reports')
          .find({ status: 'open' }).sort({ createdAt: -1 }).limit(100).toArray();
        cb && cb({
          ok: true,
          reports: docs.map(d => ({
            id: String(d._id),
            messageId: d.messageId,
            chatId: d.chatId,
            from: d.from,
            text: d.text || '',
            img: d.img || null,
            by: d.by,
            reason: d.reason || '',
            at: d.createdAt,
          })),
        });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось получить жалобы' });
      }
    });

    /* ---------- Жалобы: решение root (удалить сообщение / отклонить / забанить) ---------- */
    socket.on('report resolve', async ({ id, action }, cb) => {
      try {
        const user = await me(socket);
        if (!user || user.role !== 'root') return cb && cb({ ok: false, error: 'Только для root' });
        let oid;
        try { oid = new ObjectId(String(id)); } catch (e) { return cb && cb({ ok: false, error: 'Неверная жалоба' }); }
        const rep = await getDb().collection('reports').findOne({ _id: oid });
        if (!rep) return cb && cb({ ok: false, error: 'Жалоба не найдена' });
        const act = String(action || 'dismiss');

        if (act === 'delete' || act === 'ban') {
          // Удаляем само сообщение, если оно ещё есть
          let moid;
          try { moid = new ObjectId(String(rep.messageId)); } catch (e) {}
          if (moid) {
            const msg = await getDb().collection('messages').findOne({ _id: moid });
            if (msg) {
              if (msg.img) { try { fs.unlinkSync(path.join(ROOT, 'public', msg.img)); } catch (e) {} }
              await getDb().collection('messages').deleteOne({ _id: moid });
              await emitChat(msg.chatId, 'message deleted', { id: String(moid), chatId: msg.chatId }, msg.from);
            }
          }
          if (act === 'ban' && rep.from) {
            await getDb().collection('users').updateOne({ username: rep.from }, { $set: { banned: true } });
          }
        }

        await getDb().collection('reports').updateOne(
          { _id: oid },
          { $set: { status: act === 'dismiss' ? 'dismissed' : 'resolved', actedBy: user.username, actedAt: new Date() } }
        );
        cb && cb({ ok: true });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось обработать жалобу' });
      }
    });

    /* ---------- Статистика для root ---------- */
    socket.on('admin stats', async (cb) => {
      try {
        const user = await me(socket);
        if (!user || user.role !== 'root') return cb && cb({ ok: false, error: 'Только для root' });
        const now = new Date();
        const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000);
        const [users, onlineNow, msgTotal, msgDay, groupsCount, chatsCount] = await Promise.all([
          getDb().collection('users').countDocuments({}),
          getDb().collection('users').countDocuments({ sessionToken: { $ne: null } }),
          getDb().collection('messages').countDocuments({}),
          getDb().collection('messages').countDocuments({ createdAt: { $gte: dayAgo } }),
          getDb().collection('groups').countDocuments({}),
          getDb().collection('users').find({}, { projection: { avatar: 1 } }).toArray(),
        ]);
        cb && cb({
          ok: true,
          stats: {
            users, onlineNow, msgTotal, msgDay, groups: groupsCount,
            avatars: chatsCount.filter(u => u.avatar).length,
          },
        });
      } catch (e) {
        cb && cb({ ok: false, error: 'Не удалось получить статистику' });
      }
    });
  });

  console.log('✅ Доп. функции сервера подключены (/upload-file, реакции, пины, поиск по чату, статистика)');
};

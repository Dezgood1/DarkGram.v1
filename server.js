require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');
const { MongoClient, ObjectId } = require('mongodb');
const multer = require('multer');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// ---------- Папка и приём картинок ----------
const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '.png').toLowerCase();
      cb(null, Date.now() + '-' + crypto.randomBytes(6).toString('hex') + ext);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Можно отправлять только картинки'));
  },
});

// Отдельная папка для аватарок
const avatarsDir = path.join(__dirname, 'public', 'uploads', 'avatars');
if (!fs.existsSync(avatarsDir)) fs.mkdirSync(avatarsDir, { recursive: true });

const avaUpload = multer({
  storage: multer.diskStorage({
    destination: avatarsDir,
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '.png').toLowerCase();
      cb(null, Date.now() + '-' + crypto.randomBytes(6).toString('hex') + ext);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // аватаркам хватит 5 МБ
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Можно загружать только картинки'));
  },
});

// Отдельная папка для баннеров профиля (в т.ч. анимированные GIF)
const bannersDir = path.join(__dirname, 'public', 'uploads', 'banners');
if (!fs.existsSync(bannersDir)) fs.mkdirSync(bannersDir, { recursive: true });

const bannerUpload = multer({
  storage: multer.diskStorage({
    destination: bannersDir,
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '.gif').toLowerCase();
      cb(null, Date.now() + '-' + crypto.randomBytes(6).toString('hex') + ext);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Можно загружать только картинки'));
  },
});

// ---------- Аудио отдаём с правильным Content-Type ----------
// Express по умолчанию отдаёт .webm как video/webm, из-за чего некоторые
// браузеры отказываются проигрывать голосовые. Роут ДО express.static,
// иначе статика успевает раньше и ставит неверный MIME.
const AUDIO_MIME = {
  '.webm': 'audio/webm',
  '.weba': 'audio/webm',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};
const voiceFilesDir = path.join(__dirname, 'public', 'uploads', 'voice');
app.get('/uploads/voice/*', (req, res, next) => {
  const name = path.basename(req.path || '');
  if (name.indexOf('..') !== -1) return next();
  const type = AUDIO_MIME[path.extname(name).toLowerCase()];
  if (!type) return next();
  const abs = path.join(voiceFilesDir, name);
  if (path.dirname(abs) !== voiceFilesDir) return next();
  res.setHeader('Content-Type', type);
  res.setHeader('Accept-Ranges', 'bytes');
  res.sendFile(abs, { headers: { 'Content-Type': type } }, (err) => { if (err) next(err); });
});

app.use(express.static(path.join(__dirname, 'public')));

// Найти пользователя по токену сессии
async function userByToken(token) {
  token = String(token || '');
  if (!token) return null;
  return db.collection('users').findOne({ sessionToken: token });
}

// Загрузка картинки в чат
app.post('/upload', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Файл не получен' });
    const user = await userByToken(req.body.token);
    if (!user || user.banned) return res.status(401).json({ error: 'Сначала войдите в мессенджер' });
    res.json({ ok: true, file: '/uploads/' + req.file.filename });
  } catch (e) {
    res.status(400).json({ error: e.message || 'Ошибка загрузки' });
  }
});

// Загрузка аватарки профиля
app.post('/avatar', avaUpload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Файл не получен' });
    const user = await userByToken(req.body.token);
    if (!user || user.banned) return res.status(401).json({ error: 'Сначала войдите в мессенджер' });
    if (user.avatar) {
      try { fs.unlinkSync(path.join(__dirname, 'public', user.avatar)); } catch (e) {}
    }
    const avatar = '/uploads/avatars/' + req.file.filename;
    await db.collection('users').updateOne({ _id: user._id }, { $set: { avatar } });
    broadcastProfile(await db.collection('users').findOne({ _id: user._id }));
    res.json({ ok: true, avatar });
  } catch (e) {
    res.status(400).json({ error: e.message || 'Ошибка загрузки' });
  }
});

// Загрузка баннера профиля (анимированный GIF тоже подойдёт)
app.post('/banner', bannerUpload.single('banner'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Файл не получен' });
    const user = await userByToken(req.body.token);
    if (!user || user.banned) return res.status(401).json({ error: 'Сначала войдите в мессенджер' });
    if (user.banner && user.banner.indexOf('/uploads/banners/') === 0) {
      try { fs.unlinkSync(path.join(__dirname, 'public', user.banner)); } catch (e) {}
    }
    const banner = '/uploads/banners/' + req.file.filename;
    await db.collection('users').updateOne({ _id: user._id }, { $set: { banner } });
    broadcastProfile(await db.collection('users').findOne({ _id: user._id }));
    res.json({ ok: true, banner });
  } catch (e) {
    res.status(400).json({ error: e.message || 'Ошибка загрузки' });
  }
});

app.use((err, req, res, next) => {
  res.status(400).json({ error: err.message || 'Ошибка загрузки' });
});

const client = new MongoClient(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 10000,
});
let db;

// ---------- Root-аккаунт (данные в root.config.js, этот файл не попадает в сеть) ----------
let ROOT_CONFIG;
try {
  ROOT_CONFIG = require('./root.config');
} catch (e) {
  console.error('❌ Не найден файл root.config.js рядом с server.js.');
  console.error('   Создайте его в корне проекта — так же, как server.js, НЕ в папке public.');
  process.exit(1);
}
const ROOT_USERNAME = ROOT_CONFIG.username;
const ROOT_NAME = ROOT_CONFIG.name;
const ROOT_PASSWORD = ROOT_CONFIG.password;
const BROADCAST_CHAT = '__broadcast';

// Онлайн: username -> множество socket.id (несколько вкладок одного человека)
const online = new Map();

// Стабильный id диалога для пары (не зависит от порядка)
function makeChatId(a, b) {
  return [a, b].sort().join('__');
}

function isOnline(u) {
  return online.has(u) && online.get(u).size > 0;
}

function emitTo(u, event, payload) {
  const ids = online.get(u);
  if (ids) for (const id of ids) io.to(id).emit(event, payload);
}

// Правила @username: латиница, цифры и подчёркивание, 3-20 символов
const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

function normalizeUsername(v) {
  return String(v || '').trim().replace(/^@+/, '').toLowerCase();
}


// ---------- Пароли (соль + scrypt) ----------
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 32).toString('hex');
}
function checkPassword(password, salt, hash) {
  try {
    const a = Buffer.from(hashPassword(password, salt), 'hex');
    const b = Buffer.from(hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch (e) {
    return false;
  }
}

// ---------- Профили ----------
function publicUser(u) {
  if (!u) return null;
  return {
    username: u.username,
    name: u.name,
    bio: u.bio || '',
    avatar: u.avatar || null,
    frame: u.frame || '',
    banner: u.banner || '',
    lastSeen: u.lastSeen || null,
    verified: !!u.verified,
    role: u.role === 'root' ? 'root' : null,
    /* Оформление ника: цвет (hex), корона, радуга */
    nickColor: u.nickColor || '',
    crown: !!u.crown,
    rainbow: !!u.rainbow,
  };
}

function broadcastProfile(u) {
  if (u) io.emit('profile updated', publicUser(u));
}

// Голосовые: общий санитайзер (объявлен до msgOut, чтобы не было TDZ)
const VOICE_MAX_B64 = 1200000;
function sanitizeVoice(v) {
  if (typeof v !== 'string') return null;
  if (v.indexOf('/uploads/voice/') === 0 && v.indexOf('..') === -1 && v.length < 200) return v;
  if (v.indexOf('data:audio/') === 0 && v.length <= VOICE_MAX_B64) return v;
  return null;
}
function clampVoiceDur(d) {
  const n = Number(d);
  return n > 0 && n < 3600 ? Math.round(n) : null;
}

// Приводим документ сообщения из базы к формату фронта
function msgOut(doc) {
  const o = {
    _id: String(doc._id),
    chatId: doc.chatId,
    from: doc.from,
    to: doc.to || null,
    text: doc.text || '',
    img: doc.img || null,
    file: doc.file || null,
    fileName: doc.fileName || null,
    reply: doc.reply || null,
    read: !!doc.read,
    edited: !!doc.edited,
    pinned: !!doc.pinned,
    reactions: Array.isArray(doc.reactions) ? doc.reactions : [],
    at: doc.createdAt,
  };
  if (typeof doc.fileSize === 'number') o.fileSize = doc.fileSize;
  /* Голосовые: без этих двух полей клиент не может воспроизвести
     запись — пузырь приходит с маркером, но без источника. */
  if (typeof doc.voice === 'string' && doc.voice) {
    o.voice = doc.voice;
    if (doc.voiceDur != null) o.voiceDur = doc.voiceDur;
  }
  /* E2EE: сервер передаёт шифротекст как есть, не пытаясь его читать */
  if (doc.enc && typeof doc.enc === 'object' && doc.enc.ct && doc.enc.iv) o.enc = doc.enc;
  return o;
}

// Зарегистрировать сокет за пользователем
function enterUser(socket, user) {
  socket.data.username = user.username;
  socket.data.token = user.sessionToken || null;
  if (!online.has(user.username)) online.set(user.username, new Set());
  online.get(user.username).add(socket.id);
  io.emit('presence', { username: user.username, online: true });
}

// Заблокированный пользователь: выкидываем все его вкладки
async function kickUser(username, reason) {
  emitTo(username, 'force logout', { reason: reason || 'Аккаунт заблокирован администратором' });
  const ids = online.get(username);
  if (ids) {
    for (const id of ids) {
      const s = io.sockets.sockets.get(id);
      if (s) setTimeout(() => s.disconnect(true), 300);
    }
    online.delete(username);
  }
  await db.collection('users').updateOne(
    { username },
    { $set: { banned: true }, $unset: { sessionToken: '' } }
  );
  io.emit('presence', { username, online: false });
}

// Действия админ-панели и их названия для подтверждений
const ADMIN_ACTIONS = {
  make_root: 'make_root',
  revoke_root: 'revoke_root',
  verify: 'verify',
  unverify: 'unverify',
  ban: 'ban',
  unban: 'unban',
  set_password: 'set_password',
  delete_user: 'delete_user',
  set_style: 'set_style',
  reset_style: 'reset_style',
};

/* Допустимые цвета выданного ника (hex) — плюс пусто = без цвета */
const NICK_COLORS = ['', '#fbbf24', '#f97316', '#ef4444', '#ec4899', '#a855f7',
  '#8b5cf6', '#6366f1', '#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#22c55e',
  '#f43f5e', '#eab308', '#ffffff'];

// Разослать свежий список пользователей всем root-аккаунтам онлайн
async function pushAdminList() {
  const roots = await db.collection('users').find({ role: 'root' }).toArray();
  const users = await adminUserList();
  for (const r of roots) {
    if (r.banned) continue;
    emitTo(r.username, 'admin users changed', { users });
  }
}

async function adminUserList() {
  const docs = await db.collection('users').find({}).sort({ username: 1 }).toArray();
  return docs.map((u) => ({
    username: u.username,
    name: u.name,
    avatar: u.avatar || null,
    verified: !!u.verified,
    banned: !!u.banned,
    role: u.role === 'root' ? 'root' : null,
    online: isOnline(u.username),
    lastSeen: u.lastSeen || null,
    nickColor: u.nickColor || '',
    crown: !!u.crown,
    banner: u.banner || '',
  }));
}

async function start() {
  try {
    console.log('🔌 Пытаюсь подключиться к MongoDB...');
    await client.connect();
    db = client.db('darkgram');
    console.log('✅ Сервер подключён к MongoDB!');

    // Индексы
    await db.collection('users').createIndex({ username: 1 }, { unique: true });
    await db.collection('messages').createIndex({ chatId: 1, createdAt: -1 });
    await db.collection('messages').createIndex({ chatId: 1, to: 1, read: 1 });

    // Гарантируем существование root-аккаунта (пароль зашит в коде)
    const rootUser = await db.collection('users').findOne({ username: ROOT_USERNAME });
    if (!rootUser) {
      const salt = crypto.randomBytes(16).toString('hex');
      await db.collection('users').insertOne({
        name: ROOT_NAME,
        username: ROOT_USERNAME,
        passSalt: salt,
        passHash: hashPassword(ROOT_PASSWORD, salt),
        avatar: null,
        bio: 'Официальный аккаунт Darkgram',
        role: 'root',
        verified: true,
        banned: false,
        friends: [],
        createdAt: new Date(),
      });
      console.log('👑 Root-аккаунт создан: @' + ROOT_USERNAME);
    } else {
      // Подчиняем root-аккаунт конфигу: флаги всегда актуальны
      const set = { role: 'root', verified: true, banned: false };
      if (!checkPassword(ROOT_PASSWORD, rootUser.passSalt, rootUser.passHash)) {
        // Пароль в root.config.js изменился — применяем его и сбрасываем сессии root
        const salt = crypto.randomBytes(16).toString('hex');
        set.passSalt = salt;
        set.passHash = hashPassword(ROOT_PASSWORD, salt);
        kickUser(ROOT_USERNAME, 'Пароль root-аккаунта изменён — войдите заново');
        console.log('🔑 Пароль root-аккаунта обновлён из root.config.js');
      }
      await db.collection('users').updateOne({ username: ROOT_USERNAME }, { $set: set });
      console.log('👑 Root-аккаунт на месте: @' + ROOT_USERNAME);
    }

    const PORT = process.env.PORT || 3000;
    server.listen(PORT, () => console.log('🚀 Сервер работает на порту ' + PORT));
  } catch (err) {
    console.error('❌ Критическая ошибка подключения к БД:', err.message);
    if (err.message.includes('authentication')) {
      console.error('👉 Похоже, пароль в .env не совпадает с паролем пользователя в Atlas.');
    } else if (err.message.includes('timed out')) {
      console.error('👉 Похоже, IP не добавлен в Network Access в Atlas.');
    }
    process.exit(1);
  }
}

/* ---------- Модуль безопасности: 2FA, сессии, антиперебор ---------- */
let security = null;
try {
  const securityModule = require('./server-features/security');
  security = securityModule({
    getDb: () => db,
    userByToken,
    emitTo,
    io,
    publicUser,
    onLoggedIn: (sock, user) => enterUser(sock, user),
  });
} catch (e) {
  console.error('❌ Не удалось подключить server-features/security.js:', e.message);
}

io.on('connection', (socket) => {
  console.log('👤 Подключение:', socket.id);

  // ---------- Регистрация ----------
  socket.on('register', async ({ name, username, password }, cb) => {
    try {
      name = String(name || '').trim();
      username = normalizeUsername(username);
      password = String(password || '');

      if (!name || name.length < 2 || name.length > 30) {
        return cb({ ok: false, error: 'Имя — от 2 до 30 символов' });
      }
      if (!USERNAME_RE.test(username)) {
        return cb({ ok: false, error: '@username — 3–20 символов: латиница, цифры и подчёркивание' });
      }
      if (password.length < 4) {
        return cb({ ok: false, error: 'Пароль — минимум 4 символа' });
      }
      if (username === ROOT_USERNAME) {
        return cb({ ok: false, error: 'Это имя зарезервировано системой' });
      }
      const exists = await db.collection('users').findOne({ username });
      if (exists) {
        return cb({ ok: false, error: '@' + username + ' уже занят — придумайте другой' });
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const token = crypto.randomBytes(24).toString('hex');
      const doc = {
        name,
        username,
        passSalt: salt,
        passHash: hashPassword(password, salt),
        avatar: null,
        bio: '',
        role: null,
        verified: false,
        banned: false,
        friends: [],
        sessionToken: token,
        lastSeen: null,
        createdAt: new Date(),
      };
      await db.collection('users').insertOne(doc);
      enterUser(socket, doc);
      if (security) { try { await security.registerSession(username, token, socket); } catch (e) {} }
      console.log('🆕 Регистрация: @' + username);
      cb({ ok: true, me: publicUser(doc), token });
      await pushAdminList();
    } catch (e) {
      cb({ ok: false, error: 'Ошибка регистрации' });
    }
  });

  // ---------- Вход (обычный и root — по одному и тому же событию) ----------
  socket.on('login', async ({ username, password }, cb) => {
    try {
      username = normalizeUsername(username);
      const user = await db.collection('users').findOne({ username });
      if (!user) {
        return cb({ ok: false, error: 'Аккаунт не найден — перейдите на вкладку «Регистрация»' });
      }
      if (security && security.isLocked(security.attemptKey(socket, username))) {
        return cb({ ok: false, error: 'Слишком много попыток входа — подождите 10 минут' });
      }
      if (!checkPassword(String(password || ''), user.passSalt, user.passHash)) {
        if (security) security.noteFail(security.attemptKey(socket, username));
        return cb({ ok: false, error: 'Неверный пароль' });
      }
      if (user.banned) {
        return cb({ ok: false, error: 'Аккаунт заблокирован администратором' });
      }
      if (security) security.noteOk(security.attemptKey(socket, username));
      /* Включена двухфакторка: не пускаем без кода */
      if (user.twofaEnabled) {
        const temp = crypto.randomBytes(16).toString('hex');
        socket.data.twofaTemp = { username: user.username, temp, until: Date.now() + 5 * 60 * 1000 };
        return cb({ ok: false, need2fa: true, username: user.username, temp, error: 'Введите код из приложения-аутентификатора' });
      }
      const token = crypto.randomBytes(24).toString('hex');
      await db.collection('users').updateOne({ _id: user._id }, { $set: { sessionToken: token, lastSeen: new Date() } });
      const fresh = await db.collection('users').findOne({ _id: user._id });
      enterUser(socket, fresh);
      if (security) { try { await security.registerSession(fresh.username, token, socket); } catch (e) {} }
      console.log('🔑 Вход: @' + username);
      cb({ ok: true, me: publicUser(fresh), token });
    } catch (e) {
      cb({ ok: false, error: 'Ошибка входа' });
    }
  });

  // ---------- Автовход по токену ----------
  socket.on('auto login', async ({ token }, cb) => {
    try {
      const user = await userByToken(token);
      if (!user) return cb({ ok: false });
      if (user.banned) {
        return cb({ ok: false, error: 'Аккаунт заблокирован администратором' });
      }
      enterUser(socket, user);
      if (security) { try { await security.touchSession(user.username, token); } catch (e) {} }
      cb({ ok: true, me: publicUser(user), token });
    } catch (e) {
      cb({ ok: false });
    }
  });

  // ---------- Выход ----------
  socket.on('logout', async (...args) => {
    // Фронтенд шлёт только колбэк — берём первый аргумент-функцию
    const cb = args.find((a) => typeof a === 'function');
    const u = socket.data.username;
    if (u) {
      const ids = online.get(u);
      if (ids && ids.has(socket.id)) {
        ids.delete(socket.id);
        // Сессия гаснет, только когда закрыта последняя вкладка —
        // иначе выход из одной вкладки убил бы автовход во второй
        if (!ids.size) {
          online.delete(u);
          io.emit('presence', { username: u, online: false });
          await db.collection('users').updateOne(
            { username: u },
            { $set: { lastSeen: new Date() }, $unset: { sessionToken: '' } }
          );
          await pushAdminList();
        }
      } else {
        await db.collection('users').updateOne({ username: u }, { $unset: { sessionToken: '' } });
      }
    }
    if (cb) cb({ ok: true });
    socket.disconnect(true);
  });

  // ---------- Список чатов ----------
  socket.on('load chats', async (cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });

      const friends = me.friends || [];
      const docs = await db.collection('users').find({ username: { $in: friends } }).toArray();
      const chats = [];
      for (const u of docs) {
        const chatId = makeChatId(me.username, u.username);
        const lastArr = await db.collection('messages').find({ chatId }).sort({ createdAt: -1 }).limit(1).toArray();
        const unread = await db.collection('messages').countDocuments({ chatId, to: me.username, read: false });
        chats.push({
          username: u.username,
          name: u.name,
          avatar: u.avatar || null,
          frame: u.frame || '',
          banner: u.banner || '',
          bio: u.bio || '',
          online: isOnline(u.username),
          lastSeen: u.lastSeen || null,
          verified: !!u.verified,
          role: u.role === 'root' ? 'root' : null,
          nickColor: u.nickColor || '',
          crown: !!u.crown,
          unread,
          last: lastArr[0]
            ? { from: lastArr[0].from, text: lastArr[0].text || '', img: lastArr[0].img || null, at: lastArr[0].createdAt }
            : null,
        });
      }

      // Канал объявлений — всегда первым
      const blArr = await db.collection('messages').find({ chatId: 'broadcast' }).sort({ createdAt: -1 }).limit(1).toArray();
      const bUnread = await db.collection('messages').countDocuments({
        chatId: 'broadcast',
        from: { $ne: me.username },
        createdAt: { $gt: me.broadcastReadAt || new Date(0) },
      });
      chats.unshift({
        username: BROADCAST_CHAT,
        broadcast: true,
        name: 'Объявления',
        avatar: null,
        bio: 'Официальный канал Darkgram',
        online: true,
        lastSeen: null,
        verified: true,
        role: 'root',
        unread: bUnread,
        last: blArr[0]
          ? { from: blArr[0].from, text: blArr[0].text || '', img: blArr[0].img || null, at: blArr[0].createdAt }
          : null,
      });

      cb && cb({ ok: true, chats });
    } catch (e) {
      cb && cb({ ok: false, error: 'Не удалось загрузить чаты' });
    }
  });

  // ---------- Открыть личный чат ----------
  socket.on('open chat', async (username, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      username = normalizeUsername(username);
      const friend = await db.collection('users').findOne({ username });
      if (!friend) return cb && cb({ ok: false, error: 'Пользователь не найден' });
      const chatId = makeChatId(me.username, username);
      const docs = await db.collection('messages').find({ chatId }).sort({ createdAt: 1 }).limit(200).toArray();
      await db.collection('messages').updateMany({ chatId, to: me.username, read: false }, { $set: { read: true } });
      cb({ ok: true, messages: docs.map(msgOut) });
    } catch (e) {
      cb({ ok: false, error: 'Не удалось открыть чат' });
    }
  });

  // ---------- Открыть канал объявлений ----------
  socket.on('open broadcast', async (cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      const docs = await db.collection('messages').find({ chatId: 'broadcast' }).sort({ createdAt: 1 }).limit(200).toArray();
      await db.collection('users').updateOne({ _id: me._id }, { $set: { broadcastReadAt: new Date() } });
      cb && cb({ ok: true, messages: docs.map(msgOut) });
    } catch (e) {
      cb && cb({ ok: false, error: 'Не удалось открыть канал' });
    }
  });

  // ---------- Личное сообщение ----------
  socket.on('private message', async (data, cb) => {
    let { to, text, img, replyId } = data || {};
    const voice = data ? sanitizeVoice(data.voice) : null;
    const voiceDur = data ? clampVoiceDur(data.voiceDur) : null;
    if (voice && !text) text = data.text || '';
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      if (me.banned) return cb && cb({ ok: false, error: 'Аккаунт заблокирован администратором' });
      if (security && !security.allowMessage(socket)) {
        return cb && cb({ ok: false, error: 'Слишком часто — подождите пару секунд' });
      }

      to = normalizeUsername(to);
      if (to === BROADCAST_CHAT) {
        return cb && cb({ ok: false, error: 'В этот чат могут писать только администраторы' });
      }
      const friend = await db.collection('users').findOne({ username: to });
      if (!friend) return cb && cb({ ok: false, error: 'Пользователь не найден' });

      text = String(text || '').trim();
      /* E2EE: шифротекст сам по себе — это контент, пустым сообщение не считается */
      const hasEnc = !!(data && data.enc && typeof data.enc === 'object' && data.enc.ct && data.enc.iv);
      if (!text && !img && !voice && !hasEnc) return cb && cb({ ok: false, error: 'Пустое сообщение' });
      if (text.length > 4000) return cb && cb({ ok: false, error: 'Слишком длинное сообщение' });

      // Реплай: подтягиваем оригинал из этого же чата
      let reply = null;
      if (replyId) {
        try {
          const orig = await db.collection('messages').findOne({ _id: new ObjectId(String(replyId)) });
          if (orig && orig.chatId === makeChatId(me.username, to)) {
            reply = { id: String(orig._id), from: orig.from, text: orig.text || '', img: orig.img || null };
          }
        } catch (e) { /* неверный id — игнорируем */ }
      }

      const doc = {
        chatId: makeChatId(me.username, to),
        from: me.username,
        to,
        text,
        img: img || null,
        reply,
        read: false,
        edited: false,
        createdAt: new Date(),
      };
      if (data.file) { doc.file = String(data.file); if (data.fileName) doc.fileName = String(data.fileName).slice(0,200); if (data.fileSize) doc.fileSize = Number(data.fileSize)||0; }
      if (data.mentions && Array.isArray(data.mentions)) doc.mentions = data.mentions.slice(0,20);
      if (voice) { doc.voice = voice; if (voiceDur != null) doc.voiceDur = voiceDur; }
      /* E2EE: сохраняем шифротекст как есть — сервер его не читает */
      if (data.enc && typeof data.enc === 'object' && data.enc.ct && data.enc.iv && String(data.enc.ct).length < 20000) {
        doc.enc = { v: Number(data.enc.v) || 1, iv: String(data.enc.iv), ct: String(data.enc.ct) };
      }
      const ins = await db.collection('messages').insertOne(doc);
      doc._id = ins.insertedId;

      const out = msgOut(doc);
      emitTo(me.username, 'private message', out);
      emitTo(to, 'private message', out);
      cb && cb({ ok: true });
    } catch (e) {
      cb && cb({ ok: false, error: 'Ошибка отправки' });
    }
  });

  // ---------- Объявление всем (только root) ----------
  socket.on('broadcast message', async (data, cb) => {
    let { text, img } = data || {};
    const voice = data ? sanitizeVoice(data.voice) : null;
    const voiceDur = data ? clampVoiceDur(data.voiceDur) : null;
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      if (me.role !== 'root') return cb && cb({ ok: false, error: 'Только для администраторов' });

      text = String(text || '').trim();
      if (!text && !img && !voice) return cb && cb({ ok: false, error: 'Пустое сообщение' });
      if (text.length > 4000) return cb && cb({ ok: false, error: 'Слишком длинное объявление' });

      const doc = {
        chatId: 'broadcast',
        from: ROOT_USERNAME,
        to: null,
        text,
        img: img || null,
        reply: null,
        read: false,
        edited: false,
        createdAt: new Date(),
      };
      if (data.file) { doc.file = String(data.file); if (data.fileName) doc.fileName = String(data.fileName).slice(0,200); if (data.fileSize) doc.fileSize = Number(data.fileSize)||0; }
      if (data.mentions && Array.isArray(data.mentions)) doc.mentions = data.mentions.slice(0,20);
      if (voice) { doc.voice = voice; if (voiceDur != null) doc.voiceDur = voiceDur; }
      const ins = await db.collection('messages').insertOne(doc);
      doc._id = ins.insertedId;
      io.emit('private message', msgOut(doc));
      cb && cb({ ok: true });
      console.log('📢 Объявление от @' + ROOT_USERNAME);
    } catch (e) {
      cb && cb({ ok: false, error: 'Ошибка отправки' });
    }
  });

  // ---------- Редактирование ----------
  socket.on('edit message', async ({ id, text }, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      if (me.banned) return cb && cb({ ok: false, error: 'Аккаунт заблокирован' });
      text = String(text || '').trim();
      if (!text) return cb && cb({ ok: false, error: 'Пустое сообщение' });
      if (text.length > 4000) return cb && cb({ ok: false, error: 'Слишком длинное сообщение' });

      let doc;
      try { doc = await db.collection('messages').findOne({ _id: new ObjectId(String(id)) }); } catch (e) {}
      if (!doc) return cb && cb({ ok: false, error: 'Сообщение не найдено' });
      if (doc.from !== me.username && me.role !== 'root') return cb && cb({ ok: false, error: 'Можно редактировать только свои сообщения' });

      await db.collection('messages').updateOne({ _id: doc._id }, { $set: { text, edited: true } });
      const payload = { id: String(doc._id), text };
      if (doc.chatId === 'broadcast') {
        io.emit('message edited', payload);
      } else {
        emitTo(doc.from, 'message edited', payload);
        if (doc.to) emitTo(doc.to, 'message edited', payload);
      }
      cb({ ok: true });
    } catch (e) {
      cb({ ok: false, error: 'Ошибка редактирования' });
    }
  });

  // ---------- Удаление ----------
  socket.on('delete message', async ({ id }, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      if (me.banned) return cb && cb({ ok: false, error: 'Аккаунт заблокирован' });

      let doc;
      try { doc = await db.collection('messages').findOne({ _id: new ObjectId(String(id)) }); } catch (e) {}
      if (!doc) return cb && cb({ ok: false, error: 'Сообщение не найдено' });
      if (doc.from !== me.username && me.role !== 'root') return cb && cb({ ok: false, error: 'Можно удалять только свои сообщения' });

      if (doc.img) {
        try { fs.unlinkSync(path.join(__dirname, 'public', doc.img)); } catch (e) {}
      }
      await db.collection('messages').deleteOne({ _id: doc._id });
      const payload = { id: String(doc._id) };
      if (doc.chatId === 'broadcast') {
        io.emit('message deleted', payload);
      } else {
        emitTo(doc.from, 'message deleted', payload);
        if (doc.to) emitTo(doc.to, 'message deleted', payload);
      }
      cb({ ok: true });
    } catch (e) {
      cb({ ok: false, error: 'Ошибка удаления' });
    }
  });


  // ---------- Прочтение ----------
  socket.on('read chat', async (username) => {
    const me = await userByToken(socket.data.token);
    if (!me) return;
    username = normalizeUsername(username);
    const chatId = makeChatId(me.username, username);
    await db.collection('messages').updateMany({ chatId, to: me.username, read: false }, { $set: { read: true } });
    emitTo(username, 'read chat', { by: me.username });
  });

  // ---------- «Печатает…» ----------
  socket.on('typing', async ({ to, typing }) => {
    const me = await userByToken(socket.data.token);
    if (!me) return;
    to = normalizeUsername(to);
    if (!to || to === BROADCAST_CHAT) return;
    emitTo(to, 'typing', { from: me.username, typing: !!typing });
  });

  // ---------- Поиск по сообщениям ----------
  socket.on('search messages', async (raw, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      if (me.banned) return cb && cb({ ok: false, error: 'Аккаунт заблокирован' });
      const q = String(raw || '').trim().slice(0, 100);
      if (!q) return cb && cb({ ok: true, messages: [] });
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const docs = await db.collection('messages').find({
        text: rx,
        $or: [{ from: me.username }, { to: me.username }, { chatId: 'broadcast' }]
      }).sort({ at: -1 }).limit(30).toArray();
      cb && cb({ ok: true, messages: docs.map(msgOut) });
    } catch (e) {
      cb && cb({ ok: false, error: 'Ошибка поиска' });
    }
  });

  // ---------- Друзья ----------
  socket.on('add friend', async (rawName, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      if (me.banned) return cb && cb({ ok: false, error: 'Аккаунт заблокирован' });
      const username = normalizeUsername(rawName);
      if (!USERNAME_RE.test(username)) return cb && cb({ ok: false, error: 'Некорректный @username' });
      if (username === me.username) return cb && cb({ ok: false, error: 'Это вы сами 🙂' });
      const friend = await db.collection('users').findOne({ username });
      if (!friend) return cb && cb({ ok: false, error: 'Пользователь @' + username + ' не найден' });

      const myFriends = new Set(me.friends || []);
      if (myFriends.has(username)) return cb && cb({ ok: false, error: 'Чат с этим пользователем уже есть' });
      myFriends.add(username);
      const friendFriends = new Set(friend.friends || []);
      friendFriends.add(me.username);

      await db.collection('users').updateOne({ _id: me._id }, { $set: { friends: Array.from(myFriends) } });
      await db.collection('users').updateOne({ _id: friend._id }, { $set: { friends: Array.from(friendFriends) } });

      emitTo(me.username, 'chats changed');
      emitTo(username, 'chats changed');
      cb({ ok: true });
    } catch (e) {
      cb({ ok: false, error: 'Ошибка добавления' });
    }
  });

  socket.on('remove friend', async (rawName, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      const username = normalizeUsername(rawName);
      if (username === BROADCAST_CHAT) return cb && cb({ ok: false, error: 'Канал объявлений удалить нельзя' });
      const friend = await db.collection('users').findOne({ username });
      if (!friend) return cb && cb({ ok: false, error: 'Пользователь не найден' });

      await db.collection('users').updateOne({ _id: me._id }, { $pull: { friends: username } });
      await db.collection('users').updateOne({ _id: friend._id }, { $pull: { friends: me.username } });
      emitTo(me.username, 'chats changed');
      emitTo(username, 'chats changed');
      cb({ ok: true });
    } catch (e) {
      cb({ ok: false, error: 'Ошибка удаления' });
    }
  });

  // ---------- Профиль ----------
  /* Профиль другого пользователя — для карточки по клику на ник/аву */
  socket.on('user profile', async (rawName, cb) => {
    try {
      const meU = await userByToken(socket.data.token);
      if (!meU) return cb && cb({ ok: false, error: 'Сначала войдите' });
      const username = normalizeUsername(rawName);
      const u = await db.collection('users').findOne({ username });
      if (!u) return cb && cb({ ok: false, error: 'Пользователь не найден' });
      const isFriend = (meU.friends || []).includes(username);
      const friendCount = (u.friends || []).length;
      cb && cb({
        ok: true,
        user: Object.assign(publicUser(u), {
          online: isOnline(username),
          isFriend,
          isSelf: username === meU.username,
          friends: friendCount,
        }),
      });
    } catch (e) {
      cb && cb({ ok: false, error: 'Ошибка загрузки профиля' });
    }
  });

  socket.on('profile update', async ({ name, bio, frame, nickColor, crown, rainbow, verified }, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      if (me.banned) return cb && cb({ ok: false, error: 'Аккаунт заблокирован' });
      name = String(name || '').trim();
      bio = String(bio || '').trim();
      if (!name || name.length < 2 || name.length > 30) {
        return cb && cb({ ok: false, error: 'Имя — от 2 до 30 символов' });
      }
      if (bio.length > 200) return cb && cb({ ok: false, error: '«О себе» — максимум 200 символов' });
      const patch = { name, bio };
      /* Рамка аватарки: только из белого списка и только встроенные пути */
      if (frame !== undefined) {
        const f = String(frame || '').trim();
        const ALLOWED_FRAMES = ['', '/frames/frame_legend.png'];
        if (!ALLOWED_FRAMES.includes(f)) return cb && cb({ ok: false, error: 'Неизвестная рамка' });
        patch.frame = f;
      }
      /* Свой ник-стиль: цвет из палитры + корона (как у @weinky) */
      if (nickColor !== undefined) {
        const c = String(nickColor || '').trim().toLowerCase();
        /* Пустая строка = «без цвета», это допустимо, иначе палитра без сброса */
        if (c && !NICK_COLORS.includes(c) && !c.startsWith('#')) {
          return cb && cb({ ok: false, error: 'Недопустимый цвет' });
        }
        patch.nickColor = c;
      }
      if (crown !== undefined) patch.crown = !!crown;
      /* Радужный ник и галочка верификации — тоже самообслуживание из «Персонализации» */
      if (rainbow !== undefined) patch.rainbow = !!rainbow;
      if (verified !== undefined) patch.verified = !!verified;
      await db.collection('users').updateOne({ _id: me._id }, { $set: patch });
      const fresh = await db.collection('users').findOne({ _id: me._id });
      broadcastProfile(fresh);
      cb({ ok: true, me: publicUser(fresh) });
    } catch (e) {
      cb({ ok: false, error: 'Ошибка сохранения' });
    }
  });

  // ===================== АДМИН-ПАНЕЛЬ (только root) =====================

  socket.on('admin users', async (cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me || me.role !== 'root') return cb && cb({ ok: false, error: 'Только для администраторов' });
      cb && cb({ ok: true, users: await adminUserList(), canRevokeRoot: me.username === ROOT_USERNAME });
    } catch (e) {
      cb && cb({ ok: false, error: 'Ошибка загрузки списка' });
    }
  });

  socket.on('admin action', async ({ username, action, password, nickColor, crown }, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me || me.role !== 'root') return cb && cb({ ok: false, error: 'Только для администраторов' });

      username = normalizeUsername(username);
      const target = await db.collection('users').findOne({ username });
      if (!target) return cb && cb({ ok: false, error: 'Пользователь не найден' });
      // Выдавать root может только главный root (аккаунт из root.config.js)
      if (action === 'make_root' && me.username !== ROOT_USERNAME) {
        return cb && cb({ ok: false, error: 'Выдавать root может только главный root' });
      }
      if (target.role === 'root') {
        const canRevoke = me.username === ROOT_USERNAME && action === 'revoke_root' && target.username !== ROOT_USERNAME;
        if (!canRevoke) return cb && cb({ ok: false, error: 'Root-аккаунты изменять нельзя' });
      }
      if (!ADMIN_ACTIONS[action]) return cb && cb({ ok: false, error: 'Неизвестное действие' });

      if (action === 'make_root') {
        await db.collection('users').updateOne({ _id: target._id }, { $set: { role: 'root', verified: true } });
      } else if (action === 'revoke_root') {
        await db.collection('users').updateOne({ _id: target._id }, { $set: { role: null } });
      } else if (action === 'verify') {
        await db.collection('users').updateOne({ _id: target._id }, { $set: { verified: true } });
      } else if (action === 'unverify') {
        await db.collection('users').updateOne({ _id: target._id }, { $set: { verified: false } });
      } else if (action === 'ban') {
        await kickUser(username, 'Аккаунт заблокирован администратором');
      } else if (action === 'unban') {
        await db.collection('users').updateOne({ _id: target._id }, { $set: { banned: false } });
      } else if (action === 'set_password') {
        if (String(password || '').length < 4) {
          return cb && cb({ ok: false, error: 'Пароль должен быть минимум 4 символа' });
        }
        const salt = crypto.randomBytes(16).toString('hex');
        await db.collection('users').updateOne(
          { _id: target._id },
          {
            $set: { passSalt: salt, passHash: hashPassword(String(password), salt) },
            $unset: { sessionToken: '' },
          }
        );
        // Выкидываем пользователя, но НЕ баним (kickUser здесь не годится — он ставит banned)
        emitTo(username, 'force logout', { reason: 'Администратор изменил ваш пароль — войдите заново' });
        const ids = online.get(username);
        if (ids) {
          for (const id of ids) {
            const s = io.sockets.sockets.get(id);
            if (s) setTimeout(() => s.disconnect(true), 300);
          }
          online.delete(username);
        }
        io.emit('presence', { username, online: false });
        console.log('🔑 Root сменил пароль @' + username);
      } else if (action === 'set_style') {
        const color = String(nickColor || '').trim().toLowerCase();
        if (!NICK_COLORS.includes(color)) return cb && cb({ ok: false, error: 'Недопустимый цвет' });
        await db.collection('users').updateOne(
          { _id: target._id },
          { $set: { nickColor: color, crown: !!crown } }
        );
      } else if (action === 'reset_style') {
        await db.collection('users').updateOne(
          { _id: target._id },
          { $set: { nickColor: '', crown: false } }
        );
      } else if (action === 'delete_user') {
        emitTo(username, 'force logout', { reason: 'Аккаунт удалён администратором' });
        const ids = online.get(username);
        if (ids) {
          for (const id of ids) {
            const s = io.sockets.sockets.get(id);
            if (s) setTimeout(() => s.disconnect(true), 300);
          }
          online.delete(username);
        }
        io.emit('presence', { username, online: false });
        if (target.avatar) {
          try { fs.unlinkSync(path.join(__dirname, 'public', target.avatar)); } catch (e) {}
        }
        const ownMsgs = await db.collection('messages').find({ $or: [{ from: username }, { to: username }] }).toArray();
        for (const m of ownMsgs) {
          if (m.img) { try { fs.unlinkSync(path.join(__dirname, 'public', m.img)); } catch (e) {} }
        }
        await db.collection('messages').deleteMany({ $or: [{ from: username }, { to: username }] });
        await db.collection('users').deleteOne({ _id: target._id });
        await db.collection('users').updateMany({}, { $pull: { friends: username } });
        io.emit('chats changed');
        await pushAdminList();
        console.log('🗑 Root удалил аккаунт @' + username);
      }

      const fresh = await db.collection('users').findOne({ _id: target._id });
      broadcastProfile(fresh);
      await pushAdminList();
      cb({ ok: true });
    } catch (e) {
      cb({ ok: false, error: 'Ошибка действия' });
    }
  });

  // ---------- Отключение ----------
  socket.on('disconnect', async () => {
    const username = socket.data.username;
    if (!username) return;
    const ids = online.get(username);
    if (ids) {
      ids.delete(socket.id);
      if (ids.size === 0) {
        online.delete(username);
        await db.collection('users').updateOne({ username }, { $set: { lastSeen: new Date() } });
        io.emit('presence', { username, online: false });
        await pushAdminList();
      }
    }
  });
});

start();

/* ================== ГРУППЫ — вставить в самый конец server.js ================== */
(function(){
  const GP = 'group:'; // префикс chatId групп
  const gcol = () => db.collection('groups');

  function myMember(g, username){ return (g.members||[]).find(m=>m.username===username); }
  function canInGroup(g, me, perm){
    if(me.role==='root') return true;
    const mm = myMember(g, me.username); if(!mm) return false;
    if(mm.role==='owner') return true;
    if(mm.role==='admin') return perm ? !!(mm.perms && mm.perms[perm]) : false;
    return false;
  }
  function gmsgOut(doc, forUser){
    const o = msgOut(doc);
    o.read = (doc.readBy||[]).some(u=>u!==doc.from) || doc.read === true;
    if(doc && typeof doc.voice === 'string'){ o.voice = doc.voice; if(doc.voiceDur != null) o.voiceDur = doc.voiceDur; }
    return o;
  }
  async function enrichGroup(g){
    const names = (g.members||[]).map(m=>m.username);
    const us = await db.collection('users').find({ username: { $in: names } }).toArray();
    const byU = {}; for(const u of us) byU[u.username]=u;
    return {
      id: String(g._id), name: g.name, owner: g.owner,
      members: (g.members||[]).map(m=>({
        username: m.username, role: m.role,
        name: (byU[m.username]||{}).name || m.username,
        avatar: (byU[m.username]||{}).avatar || null,
        verified: !!(byU[m.username]||{}).verified,
        perms: m.perms ? { add: !!m.perms.add, delMsg: !!m.perms.delMsg, delUsers: !!m.perms.delUsers } : null,
      })),
    };
  }
  function notifyGroup(g, extra){
    const list = (g.members||[]).map(m=>m.username);
    if(extra) list.push(extra);
    for(const u of new Set(list)) emitTo(u, 'chats changed');
  }

  // Перехватываем соединение: личные чаты работают как раньше, группы — поверх
  const ORIG_CONN = io.listeners('connection');
  io.removeAllListeners('connection');
  io.on('connection', (socket)=>{
    for(const fn of ORIG_CONN){ try{ fn(socket); }catch(e){} }

    const grab = (ev)=>{ const hs = socket.listeners(ev).slice(); socket.removeAllListeners(ev); return hs; };
    const run = (hs, ...args)=>{ for(const h of hs){ try{ h.apply(socket, args); }catch(e){} } };

    // ---- Список чатов + группы ----
    const H_LOAD = grab('load chats');
    socket.on('load chats', async (cb)=>{
      const me = await userByToken(socket.data.token);
      if(!me) return run(H_LOAD, cb);
      const wrapped = (res)=>{ (async()=>{
        try{
          if(res && res.ok && Array.isArray(res.chats)){
            const gs = await gcol().find({ 'members.username': me.username }).sort({ createdAt: 1 }).toArray();
            const list = [];
            for(const g of gs){
              const chatId = GP + g._id;
              const lastArr = await db.collection('messages').find({ chatId }).sort({ createdAt: -1 }).limit(1).toArray();
              const unread = await db.collection('messages').countDocuments({ chatId, readBy: { $ne: me.username } });
              const eg = await enrichGroup(g);
              list.push({ username: chatId, isGroup: true, groupId: String(g._id), name: g.name,
                online: false, unread,
                last: lastArr[0] ? { from: lastArr[0].from, text: lastArr[0].text || '', img: lastArr[0].img || null, at: lastArr[0].createdAt } : null,
                group: eg });
            }
            const bIdx = (res.chats.length && res.chats[0].broadcast) ? 1 : 0;
            res.chats.splice(bIdx, 0, ...list);
            res.groups = list;
          }
          cb && cb(res);
        }catch(e){ cb && cb(res); }
      })(); };
      run(H_LOAD, wrapped);
    });

    // ---- Открытие чата (в том числе группы) ----
    const H_OPEN = grab('open chat');
    socket.on('open chat', async (username, cb)=>{
      if(typeof username==='string' && username.startsWith(GP)){
        try{
          const me = await userByToken(socket.data.token);
          if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
          let g; try{ g = await gcol().findOne({ _id: new ObjectId(username.slice(GP.length)) }); }catch(e){}
          if(!g) return cb && cb({ ok:false, error:'Группа не найдена' });
          if(!myMember(g, me.username) && me.role!=='root') return cb && cb({ ok:false, error:'Вы не участник группы' });
          const chatId = GP + g._id;
          const docs = await db.collection('messages').find({ chatId }).sort({ createdAt: 1 }).limit(200).toArray();
          await db.collection('messages').updateMany({ chatId, readBy: { $ne: me.username } }, { $addToSet: { readBy: me.username } });
          for(const m of (g.members||[])) if(m.username!==me.username) emitTo(m.username, 'read chat', { by: me.username, group: String(g._id) });
          cb && cb({ ok:true, messages: docs.map(d=>gmsgOut(d, me.username)) });
        }catch(e){ cb && cb({ ok:false, error:'Не удалось открыть группу' }); }
        return;
      }
      run(H_OPEN, username, cb);
    });

    // ---- Сообщения: личные и в группы ----
    const H_PM = grab('private message');
    socket.on('private message', async (data, cb)=>{
      const to = data && typeof data.to==='string' ? data.to : '';
      if(to.startsWith(GP)){
        try{
          const me = await userByToken(socket.data.token);
          if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
          if(me.banned) return cb && cb({ ok:false, error:'Аккаунт заблокирован' });
          let g; try{ g = await gcol().findOne({ _id: new ObjectId(to.slice(GP.length)) }); }catch(e){}
          if(!g) return cb && cb({ ok:false, error:'Группа не найдена' });
          const mm = myMember(g, me.username);
          if(!mm && me.role!=='root') return cb && cb({ ok:false, error:'Вы не участник группы' });
          const text = String(data.text||'').trim();
          const img = data.img || null;
          const voice = sanitizeVoice(data.voice);
          const voiceDur = clampVoiceDur(data.voiceDur);
          if(!text && !img && !voice) return cb && cb({ ok:false, error:'Пустое сообщение' });
          if(text.length>4000) return cb && cb({ ok:false, error:'Слишком длинное сообщение' });
          let reply = null;
          if(data.replyId){
            try{
              const orig = await db.collection('messages').findOne({ _id: new ObjectId(String(data.replyId)) });
              if(orig && orig.chatId === GP + g._id) reply = { id: String(orig._id), from: orig.from, text: orig.text || '', img: orig.img || null };
            }catch(e){}
          }
          const doc = { chatId: GP + g._id, from: me.username, to: null, text, img, reply,
            read:false, readBy:[me.username], edited:false, createdAt:new Date() };
          if (data.file) { doc.file = String(data.file); if (data.fileName) doc.fileName = String(data.fileName).slice(0,200); if (data.fileSize) doc.fileSize = Number(data.fileSize)||0; }
          if (data.mentions && Array.isArray(data.mentions)) doc.mentions = data.mentions.slice(0,20);
          if (voice) { doc.voice = voice; if (voiceDur != null) doc.voiceDur = voiceDur; }
          const ins = await db.collection('messages').insertOne(doc);
          doc._id = ins.insertedId;
          const out = gmsgOut(doc, me.username);
          for(const m of (g.members||[])) emitTo(m.username, 'private message', out);
          cb && cb({ ok:true });
        }catch(e){ cb && cb({ ok:false, error:'Ошибка отправки' }); }
        return;
      }
      run(H_PM, data, cb);
    });

    // ---- «Печатает…» в группах ----
    const H_TYP = grab('typing');
    socket.on('typing', async (data)=>{
      const to = data && typeof data.to==='string' ? data.to : '';
      if(to.startsWith(GP)){
        const me = await userByToken(socket.data.token); if(!me) return;
        let g; try{ g = await gcol().findOne({ _id: new ObjectId(to.slice(GP.length)) }); }catch(e){}
        if(!g || !myMember(g, me.username)) return;
        for(const m of (g.members||[])) if(m.username!==me.username)
          emitTo(m.username, 'typing', { from: me.username, typing: !!data.typing, group: String(g._id) });
        return;
      }
      run(H_TYP, data);
    });

    // ---- Прочтения в группах ----
    const H_READ = grab('read chat');
    socket.on('read chat', async (username)=>{
      if(typeof username==='string' && username.startsWith(GP)){
        const me = await userByToken(socket.data.token); if(!me) return;
        let g; try{ g = await gcol().findOne({ _id: new ObjectId(username.slice(GP.length)) }); }catch(e){}
        if(!g || !myMember(g, me.username)) return;
        const chatId = GP + g._id;
        await db.collection('messages').updateMany({ chatId, readBy: { $ne: me.username } }, { $addToSet: { readBy: me.username } });
        for(const m of (g.members||[])) if(m.username!==me.username) emitTo(m.username, 'read chat', { by: me.username, group: String(g._id) });
        return;
      }
      run(H_READ, username);
    });

    // ---- Редактирование в группах ----
    const H_EDIT = grab('edit message');
    socket.on('edit message', async (data, cb)=>{
      let doc; try{ doc = await db.collection('messages').findOne({ _id: new ObjectId(String(data && data.id)) }); }catch(e){}
      if(doc && doc.chatId && doc.chatId.startsWith(GP)){
        try{
          const me = await userByToken(socket.data.token);
          if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
          if(me.banned) return cb && cb({ ok:false, error:'Аккаунт заблокирован' });
          const g = await gcol().findOne({ _id: new ObjectId(doc.chatId.slice(GP.length)) });
          if(!g) return cb && cb({ ok:false, error:'Группа не найдена' });
          const text = String(data.text||'').trim();
          if(!text) return cb && cb({ ok:false, error:'Пустое сообщение' });
          if(doc.from!==me.username && !canInGroup(g, me, 'delMsg'))
            return cb && cb({ ok:false, error:'Можно редактировать только свои сообщения' });
          await db.collection('messages').updateOne({ _id: doc._id }, { $set: { text, edited: true } });
          const payload = { id: String(doc._id), text };
          for(const m of (g.members||[])) emitTo(m.username, 'message edited', payload);
          cb && cb({ ok:true });
        }catch(e){ cb && cb({ ok:false, error:'Ошибка редактирования' }); }
        return;
      }
      run(H_EDIT, data, cb);
    });

    // ---- Удаление в группах: владелец — всё, админ — по праву, участник — своё ----
    const H_DEL = grab('delete message');
    socket.on('delete message', async (data, cb)=>{
      let doc; try{ doc = await db.collection('messages').findOne({ _id: new ObjectId(String(data && data.id)) }); }catch(e){}
      if(doc && doc.chatId && doc.chatId.startsWith(GP)){
        try{
          const me = await userByToken(socket.data.token);
          if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
          if(me.banned) return cb && cb({ ok:false, error:'Аккаунт заблокирован' });
          const g = await gcol().findOne({ _id: new ObjectId(doc.chatId.slice(GP.length)) });
          if(!g) return cb && cb({ ok:false, error:'Группа не найдена' });
          if(doc.from!==me.username && !canInGroup(g, me, 'delMsg'))
            return cb && cb({ ok:false, error:'Нет права удалять это сообщение' });
          if(doc.img){ try{ fs.unlinkSync(path.join(__dirname, 'public', doc.img)); }catch(e){} }
          await db.collection('messages').deleteOne({ _id: doc._id });
          const payload = { id: String(doc._id) };
          for(const m of (g.members||[])) emitTo(m.username, 'message deleted', payload);
          notifyGroup(g);
          cb && cb({ ok:true });
        }catch(e){ cb && cb({ ok:false, error:'Ошибка удаления' }); }
        return;
      }
      run(H_DEL, data, cb);
    });

    // ---- Поиск: личные чаты + группы ----
    const H_SEARCH = grab('search messages');
    socket.on('search messages', async (raw, cb)=>{
      try{
        const me = await userByToken(socket.data.token);
        if(!me || !String(raw||'').trim()) return run(H_SEARCH, raw, cb);
        const gs = await gcol().find({ 'members.username': me.username }).toArray();
        const ids = gs.map(g=>GP + g._id);
        let gmsgs = [];
        if(ids.length){
          const rx = new RegExp(String(raw).trim().slice(0,100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
          gmsgs = (await db.collection('messages').find({ chatId: { $in: ids }, text: rx }).sort({ createdAt: -1 }).limit(30).toArray())
            .map(d=>gmsgOut(d, me.username));
        }
        const wrapped = (res)=>{
          if(res && res.ok && Array.isArray(res.messages)){
            const all = res.messages.concat(gmsgs).sort((a,b)=>new Date(b.at)-new Date(a.at)).slice(0,30);
            cb && cb(Object.assign({}, res, { messages: all }));
          } else cb && cb(res);
        };
        run(H_SEARCH, raw, wrapped);
      }catch(e){ run(H_SEARCH, raw, cb); }
    });

    // ---- Root удалил аккаунт — вычищаем его из групп ----
    socket.on('admin action', async (data)=>{
      try{
        if(data && data.action==='delete_user'){
          const u = normalizeUsername(data.username);
          if(u){ await gcol().updateMany({ 'members.username': u }, { $pull: { members: { username: u } } }); }
        }
      }catch(e){}
    });

    // ================== Управление группами ==================

    socket.on('group candidates', async (cb)=>{
      try{
        const me = await userByToken(socket.data.token);
        if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
        const docs = await db.collection('users')
          .find({ username: { $ne: me.username }, banned: { $ne: true } }, { projection: { username:1, name:1, avatar:1 } })
          .sort({ name: 1 }).limit(200).toArray();
        cb && cb({ ok:true, users: docs.map(u=>({ username:u.username, name:u.name, avatar:u.avatar||null })) });
      }catch(e){ cb && cb({ ok:false, error:'Ошибка' }); }
    });

    socket.on('create group', async (data, cb)=>{
      try{
        const me = await userByToken(socket.data.token);
        if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
        if(me.banned) return cb && cb({ ok:false, error:'Аккаунт заблокирован' });
        const name = String(data && data.name || '').trim();
        if(name.length<1 || name.length>50) return cb && cb({ ok:false, error:'Название: от 1 до 50 символов' });
        const raw = Array.isArray(data.members) ? data.members : [];
        const users = Array.from(new Set(raw.map(normalizeUsername).filter(u=>u && u!==me.username)));
        const docs = await db.collection('users').find({ username: { $in: users } }).toArray();
        const valid = docs.map(u=>u.username);
        const doc = { name, owner: me.username, createdAt: new Date(),
          members: [{ username: me.username, role:'owner', perms:null }]
            .concat(valid.map(u=>({ username:u, role:'member', perms:null }))) };
        const ins = await gcol().insertOne(doc);
        notifyGroup(doc);
        cb && cb({ ok:true, id: String(ins.insertedId) });
      }catch(e){ cb && cb({ ok:false, error:'Не удалось создать группу' }); }
    });

    socket.on('group info', async (data, cb)=>{
      try{
        const me = await userByToken(socket.data.token);
        if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
        let g; try{ g = await gcol().findOne({ _id: new ObjectId(String(data && data.id)) }); }catch(e){}
        if(!g) return cb && cb({ ok:false, error:'Группа не найдена' });
        if(!myMember(g, me.username) && me.role!=='root') return cb && cb({ ok:false, error:'Вы не участник группы' });
        cb && cb({ ok:true, group: await enrichGroup(g) });
      }catch(e){ cb && cb({ ok:false, error:'Ошибка' }); }
    });

    socket.on('group add', async (data, cb)=>{
      try{
        const me = await userByToken(socket.data.token);
        if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
        let g; try{ g = await gcol().findOne({ _id: new ObjectId(String(data && data.id)) }); }catch(e){}
        if(!g) return cb && cb({ ok:false, error:'Группа не найдена' });
        if(!canInGroup(g, me, 'add')) return cb && cb({ ok:false, error:'Нет права добавлять участников' });
        const users = Array.from(new Set(((data && data.usernames)||[]).map(normalizeUsername).filter(Boolean)));
        const docs = await db.collection('users').find({ username: { $in: users } }).toArray();
        const existing = new Set((g.members||[]).map(m=>m.username));
        const add = [];
        for(const u of docs) if(!existing.has(u.username)) add.push({ username: u.username, role:'member', perms:null });
        if(!add.length) return cb && cb({ ok:true });
        await gcol().updateOne({ _id: g._id }, { $push: { members: { $each: add } } });
        notifyGroup(g, add.map(a=>a.username));
        cb && cb({ ok:true });
      }catch(e){ cb && cb({ ok:false, error:'Не удалось добавить' }); }
    });

    socket.on('group remove', async (data, cb)=>{
      try{
        const me = await userByToken(socket.data.token);
        if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
        let g; try{ g = await gcol().findOne({ _id: new ObjectId(String(data && data.id)) }); }catch(e){}
        if(!g) return cb && cb({ ok:false, error:'Группа не найдена' });
        const target = normalizeUsername(data && data.username);
        const tm = myMember(g, target);
        if(!tm) return cb && cb({ ok:true });
        if(tm.role==='owner') return cb && cb({ ok:false, error:'Владельца группы удалить нельзя' });
        const mm = myMember(g, me.username);
        let allowed = false;
        if(me.role==='root') allowed = true;
        else if(mm && mm.role==='owner') allowed = true;
        else if(mm && mm.role==='admin' && mm.perms && mm.perms.delUsers && tm.role==='member') allowed = true;
        if(!allowed) return cb && cb({ ok:false, error:'Нет права удалять участников' });
        await gcol().updateOne({ _id: g._id }, { $pull: { members: { username: target } } });
        notifyGroup(g, target);
        cb && cb({ ok:true });
      }catch(e){ cb && cb({ ok:false, error:'Не удалось исключить' }); }
    });

    socket.on('group promote', async (data, cb)=>{
      try{
        const me = await userByToken(socket.data.token);
        if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
        let g; try{ g = await gcol().findOne({ _id: new ObjectId(String(data && data.id)) }); }catch(e){}
        if(!g) return cb && cb({ ok:false, error:'Группа не найдена' });
        const mm = myMember(g, me.username);
        if(!(me.role==='root' || (mm && mm.role==='owner'))) return cb && cb({ ok:false, error:'Права настраивает только владелец' });
        const target = normalizeUsername(data && data.username);
        const tm = myMember(g, target);
        if(!tm) return cb && cb({ ok:false, error:'Участник не найден' });
        if(tm.role==='owner') return cb && cb({ ok:false, error:'У владельца уже все права' });
        const p = data.perms || {};
        const upd = data.admin
          ? { role:'admin', perms:{ add: !!p.add, delMsg: !!p.delMsg, delUsers: !!p.delUsers } }
          : { role:'member', perms:null };
        await gcol().updateOne({ _id: g._id, 'members.username': target },
          { $set: { 'members.$.role': upd.role, 'members.$.perms': upd.perms } });
        notifyGroup(g);
        cb && cb({ ok:true });
      }catch(e){ cb && cb({ ok:false, error:'Ошибка' }); }
    });

    socket.on('group leave', async (data, cb)=>{
      try{
        const me = await userByToken(socket.data.token);
        if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
        let g; try{ g = await gcol().findOne({ _id: new ObjectId(String(data && data.id)) }); }catch(e){}
        if(!g) return cb && cb({ ok:true });
        const mm = myMember(g, me.username);
        if(!mm) return cb && cb({ ok:true });
        if(mm.role==='owner'){
          await gcol().deleteOne({ _id: g._id });
          await db.collection('messages').deleteMany({ chatId: GP + g._id });
          notifyGroup(g);
          return cb && cb({ ok:true, deleted:true });
        }
        await gcol().updateOne({ _id: g._id }, { $pull: { members: { username: me.username } } });
        notifyGroup(g);
        cb && cb({ ok:true });
      }catch(e){ cb && cb({ ok:false, error:'Ошибка' }); }
    });

    socket.on('group delete', async (data, cb)=>{
      try{
        const me = await userByToken(socket.data.token);
        if(!me) return cb && cb({ ok:false, error:'Сначала войдите' });
        let g; try{ g = await gcol().findOne({ _id: new ObjectId(String(data && data.id)) }); }catch(e){}
        if(!g) return cb && cb({ ok:true });
        const mm = myMember(g, me.username);
        if(!(me.role==='root' || (mm && mm.role==='owner'))) return cb && cb({ ok:false, error:'Только владелец может удалить группу' });
        await db.collection('messages').deleteMany({ chatId: GP + g._id });
        await gcol().deleteOne({ _id: g._id });
        notifyGroup(g);
        cb && cb({ ok:true });
      }catch(e){ cb && cb({ ok:false, error:'Ошибка удаления' }); }
    });
  });
})();
/* ================== ГРУППЫ: смена названия и аватарки ================== */
(function(){
  const GP = 'group:';
  const gcol = () => db.collection('groups');
  function myMember(g, u){ return (g.members||[]).find(m=>m.username===u); }
  function canEditInfo(g, me){
    const mm = myMember(g, me.username);
    return me.role==='root' || !!(mm && (mm.role==='owner' || mm.role==='admin'));
  }
  async function enrich(g, me){
    const names=(g.members||[]).map(m=>m.username);
    const us=await db.collection('users').find({username:{$in:names}}).toArray();
    const byU={}; for(const u of us) byU[u.username]=u;
    return {
      id:String(g._id), name:g.name, avatar:g.avatar||null, owner:g.owner,
      canEdit: me ? canEditInfo(g, me) : false,
      members:(g.members||[]).map(m=>({
        username:m.username, role:m.role,
        name:(byU[m.username]||{}).name||m.username,
        avatar:(byU[m.username]||{}).avatar||null,
        verified:!!(byU[m.username]||{}).verified,
        perms:m.perms?{add:!!m.perms.add,delMsg:!!m.perms.delMsg,delUsers:!!m.perms.delUsers}:null,
      })),
    };
  }

  io.on('connection',(socket)=>{

    // Смена названия/аватарки группы
    socket.on('group update info', async (data, cb)=>{
      try{
        const me=await userByToken(socket.data.token);
        if(!me) return cb&&cb({ok:false,error:'Сначала войдите'});
        if(me.banned) return cb&&cb({ok:false,error:'Аккаунт заблокирован'});
        let g; try{ g=await gcol().findOne({_id:new ObjectId(String(data&&data.id))}); }catch(e){}
        if(!g) return cb&&cb({ok:false,error:'Группа не найдена'});
        if(!canEditInfo(g, me)) return cb&&cb({ok:false,error:'Менять название и аватарку могут владелец и админы'});
        const set={};
        if(data && typeof data.name==='string'){
          const name=data.name.trim();
          if(name.length<1||name.length>50) return cb&&cb({ok:false,error:'Название: от 1 до 50 символов'});
          set.name=name;
        }
        if(data && data.avatar!==undefined){
          if(data.avatar===null) set.avatar=null;
          else if(typeof data.avatar==='string' && /^\/uploads\/[A-Za-z0-9._-]+$/.test(data.avatar)) set.avatar=data.avatar;
          else return cb&&cb({ok:false,error:'Неверный файл аватарки'});
          if(g.avatar){ try{ fs.unlinkSync(path.join(__dirname,'public',g.avatar)); }catch(e){} }
        }
        if(!Object.keys(set).length) return cb&&cb({ok:false,error:'Нечего менять'});
        await gcol().updateOne({_id:g._id},{$set:set});
        const fresh=await gcol().findOne({_id:g._id});
        const list=(fresh.members||[]).map(m=>m.username);
        for(const u of new Set(list)) emitTo(u,'chats changed');
        cb&&cb({ok:true});
      }catch(e){ cb&&cb({ok:false,error:'Ошибка сохранения'}); }
    });

    // Улучшенный group info: теперь отдаёт аватарку и право на изменение
    const OLD_GI=socket.listeners('group info').slice();
    socket.removeAllListeners('group info');
    socket.on('group info', async (data, cb)=>{
      try{
        const me=await userByToken(socket.data.token);
        if(!me){ for(const fn of OLD_GI) fn.call(socket,data,cb); return; }
        let g; try{ g=await gcol().findOne({_id:new ObjectId(String(data&&data.id))}); }catch(e){}
        if(!g){ for(const fn of OLD_GI) fn.call(socket,data,cb); return; }
        if(!myMember(g,me.username)&&me.role!=='root'){ for(const fn of OLD_GI) fn.call(socket,data,cb); return; }
        cb&&cb({ok:true,group:await enrich(g,me)});
      }catch(e){ for(const fn of OLD_GI) fn.call(socket,data,cb); }
    });

    // Дополняем load chats: у групп появляются avatar и canEdit
    const OLD_LC=socket.listeners('load chats').slice();
    socket.removeAllListeners('load chats');
    socket.on('load chats', async (cb)=>{
      const wrapped=(res)=>{ (async()=>{
        try{
          if(res&&res.ok&&Array.isArray(res.chats)){
            const me=await userByToken(socket.data.token);
            if(me){
              const gs=await gcol().find({'members.username':me.username}).toArray();
              const byId={}; for(const g of gs) byId[GP+String(g._id)]=g;
              for(const c of res.chats){
                if(!c.isGroup)continue;
                const g=byId[c.username]; if(!g)continue;
                c.avatar=g.avatar||null;
                if(c.group){ c.group.avatar=g.avatar||null; c.group.canEdit=canEditInfo(g,me); }
              }
            }
          }
        }catch(e){}
        cb&&cb(res);
      })(); };
      for(const fn of OLD_LC) fn.call(socket,wrapped);
    });

  });
})();
/* ================== НЕПРОЧИТАННЫЕ: счётчики на сервере ================== */
(function(){
  const GPRE='group:';
  const ucol=()=>db.collection('users');
  function ckey(id){ return String(id||'').replace(/\./g,'_'); }

  function looksLikeMsg(x){
    if(!x||typeof x!=='object')return false;
    const m=(x.msg&&typeof x.msg==='object')?x.msg:x;
    const from=(typeof m.from==='string')?m.from:(m.from&&m.from.username)||m.author||(m.user&&m.user.username);
    const hasBody=((typeof m.text==='string'&&m.text.length)||(typeof m.file==='string'&&m.file));
    return !!(from&&hasBody);
  }
  function chatIdOf(x){
    if(!x||typeof x!=='object')return null;
    const m=(x.msg&&typeof x.msg==='object')?x.msg:x;
    return (typeof x.chat==='string'&&x.chat)||(typeof x.chatId==='string'&&x.chatId)
      ||(typeof m.chat==='string'&&m.chat)||(typeof m.chatId==='string'&&m.chatId)
      ||(x.group&&x.group.id?GPRE+x.group.id:null)||(m.group&&m.group.id?GPRE+m.group.id:null);
  }
  function fromOf(x){
    const m=(x.msg&&typeof x.msg==='object')?x.msg:x;
    return (typeof m.from==='string')?m.from:(m.from&&m.from.username)||m.author||(m.user&&m.user.username)||null;
  }

  async function pushUnread(username){
    try{
      const u=await ucol().findOne({username});
      const counts={};
      if(u&&u.unread) for(const k in u.unread) if(u.unread[k]) counts[k]=u.unread[k];
      emitTo(username,'unread state',{counts});
    }catch(e){}
  }

  let wrapped=false;
  try{
    if(typeof emitTo==='function'){
      const orig=emitTo;
      emitTo=function(user,ev,data,...rest){
        try{
          if(typeof user==='string'&&data&&looksLikeMsg(data)){
            const chat=chatIdOf(data), from=fromOf(data);
            if(chat&&from&&from!==user){
              const k=ckey(chat), sig=user+'|'+chat+'|'+from+'|'+((data.msg||data).text||'');
              const now=Date.now(), last=recent.get(sig);
              if(!(last&&now-last<800)){
                recent.set(sig,now);
                if(recent.size>500)recent.delete(recent.keys().next().value);
                ucol().updateOne({username:user},{$inc:{['unread.'+k]:1}}).then(()=>pushUnread(user)).catch(()=>{});
              }
            }
          }
        }catch(e){}
        return orig(user,ev,data,...rest);
      };
      wrapped=true;
    }
  }catch(e){}
  const recent=new Map();

  io.on('connection',(socket)=>{
    socket.on('unread get',(cb)=>{
      (async()=>{
        try{
          const me=await userByToken(socket.data.token);
          if(!me)return cb&&cb({ok:false});
          const counts={};
          if(me.unread) for(const k in me.unread) if(me.unread[k]) counts[k]=me.unread[k];
          cb&&cb({ok:true,counts});
        }catch(e){ cb&&cb({ok:false}); }
      })();
    });
    socket.on('chat seen',async(data)=>{
      try{
        const me=await userByToken(socket.data.token);
        if(!me||!data||typeof data.chat!=='string')return;
        await ucol().updateOne({username:me.username},{$set:{['unread.'+ckey(data.chat)]:0}});
        pushUnread(me.username);
      }catch(e){}
    });
  });

  if(!wrapped) console.log('[unread] emitTo не переопределился — счётчик будет работать только внутри сессии');
})();

/* ---------- Голосовые: подключение серверного модуля ---------- */
/* Модуль добавляет POST /upload-audio и удаляет аудио вместе с сообщением.
   pendingVoice/patchMessages больше не нужны: voice уже пишется прямо в doc. */
try {
  const voiceModule = require('./server-features/voice');
  voiceModule({
    app,
    io,
    getDb: () => db,
    userByToken,
    pendingVoice: new Map(),
    patchMessages: () => {},
  });
  console.log('🎙 Модуль голосовых подключён (/upload-audio)');
} catch (e) {
  console.error('❌ Не удалось подключить server-features/voice.js:', e.message);
}

/* ---------- Будильник: не даём серверу засыпать ---------- */
/* ---------- Доп. функции: файлы, реакции, пины, поиск по чату ---------- */
try {
  const extraModule = require('./server-features/extra');
  extraModule({ app, io, getDb: () => db, userByToken, emitTo });
} catch (e) {
  console.error('Не удалось подключить server-features/extra.js:', e.message);
}

/* ---------- E2EE: обмен публичными ключами (приватные не покидают браузер) ---------- */
/* ---------- Ресурсы сохраняем в users.e2eePub. Сервер не может расшифровать переписку. */
io.on('connection', (socket) => {
  socket.on('e2ee publish', async ({ pub, for: forUser }, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      const key = String(pub || '');
      // raw P-256 public key в base64 — ровно 88 символов
      if (!/^[A-Za-z0-9+/]{80,120}={0,2}$/.test(key)) return cb && cb({ ok: false, error: 'Неверный ключ' });
      await db.collection('users').updateOne({ _id: me._id }, { $set: { e2eePub: key, e2eeAt: new Date() } });
      cb && cb({ ok: true });
    } catch (e) {
      cb && cb({ ok: false, error: 'Не удалось сохранить ключ' });
    }
  });

  socket.on('e2ee get key', async ({ username }, cb) => {
    try {
      const me = await userByToken(socket.data.token);
      if (!me) return cb && cb({ ok: false, error: 'Сначала войдите' });
      const u = normalizeUsername(username);
      if (!u) return cb && cb({ ok: false, error: 'Нет пользователя' });
      const target = await db.collection('users').findOne({ username: u }, { projection: { e2eePub: 1 } });
      if (!target || !target.e2eePub) return cb && cb({ ok: false, error: 'У пользователя нет ключа' });
      cb && cb({ ok: true, pub: target.e2eePub });
    } catch (e) {
      cb && cb({ ok: false, error: 'Не удалось получить ключ' });
    }
  });
});

const SELF_URL = 'https://darkgram-v1.onrender.com';
setInterval(() => {
  fetch(SELF_URL).catch(() => {});
}, 10 * 60 * 1000); // каждые 10 минут

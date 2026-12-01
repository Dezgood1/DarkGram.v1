'use strict';
/* ============================================================
   Автотесты модуля безопасности (server-features/security.js)
   Запуск: node tests/run.js   (или node --test tests/)
   Без сети и без БД — проверяем чистые функции.
   ============================================================ */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');

// Достаём «чистые» функции через мини-эмуляцию модуля.
const securityModule = require('../server-features/security');

function build() {
  return securityModule({
    getDb: () => ({ collection: () => ({}) }),
    userByToken: async () => null,
    emitTo: () => {},
    io: { on: () => {} },
    publicUser: (u) => u,
    onLoggedIn: () => {},
  });
}

/* ---------- TOTP ---------- */
test('TOTP: код 6 цифр и совпадает с эталонной реализацией', () => {
  const mod = build();
  const secret = 'JBSWY3DPEHPK3PXP'; // известный тестовый ключ
  const code = mod.totp(secret);
  assert.match(code, /^\d{6}$/);

  // Эталон: HMAC-SHA1 по RFC 6238
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function b32decode(str) {
    let bits = 0, value = 0; const bytes = [];
    for (const ch of String(str).toUpperCase().replace(/[^A-Z2-7]/g, '')) {
      const i = B32.indexOf(ch); if (i < 0) continue;
      value = (value << 5) | i; bits += 5;
      if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
    }
    return Buffer.from(bytes);
  }
  const key = b32decode(secret);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter % 0x100000000, 4);
  const h = crypto.createHmac('sha1', key).update(buf).digest();
  const off = h[h.length - 1] & 0x0f;
  const expected = String((((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3]) % 1000000).padStart(6, '0');
  assert.strictEqual(code, expected);
});

test('TOTP: verify принимает текущий код и отвергает неверный', () => {
  const mod = build();
  const secret = mod.newSecret();
  assert.ok(mod.verifyTotp(secret, mod.totp(secret)));
  assert.strictEqual(mod.verifyTotp(secret, '000000'), false);
  assert.strictEqual(mod.verifyTotp(secret, '12'), false);
  assert.strictEqual(mod.verifyTotp('', '123456'), false);
});

/* ---------- Антиперебор ---------- */
test('Антиперебор: блокировка после 8 неудачных попыток', () => {
  const mod = build();
  const key = 'test-block-' + Date.now();
  assert.strictEqual(mod.isLocked(key), false);
  for (let i = 0; i < 8; i++) mod.noteFail(key);
  assert.strictEqual(mod.isLocked(key), true);
  mod.noteOk(key);
  assert.strictEqual(mod.isLocked(key), false);
});

/* ---------- Ограничение частоты сообщений ---------- */
test('Rate limit: 20 сообщений проходят, 21-е — нет', () => {
  const mod = build();
  const fakeSocket = { id: 'socket-test-' + Date.now() };
  for (let i = 0; i < 20; i++) assert.strictEqual(mod.allowMessage(fakeSocket), true);
  assert.strictEqual(mod.allowMessage(fakeSocket), false);
  mod.resetMsgLimit(fakeSocket);
  assert.strictEqual(mod.allowMessage(fakeSocket), true);
});

/* ---------- base32 roundtrip ---------- */
test('base32: секрет корректной длины и стабилен', () => {
  const mod = build();
  const s1 = mod.newSecret();
  const s2 = mod.newSecret();
  assert.strictEqual(s1.length, 32); // 20 байт -> 32 символа
  assert.notStrictEqual(s1, s2);
  assert.match(s1, /^[A-Z2-7]+$/);
});

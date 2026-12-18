/* ===========================================
   FreeQuiz API dùng chung (Cloudflare Worker + Node local)
   Dữ liệu được lưu trong Turso qua src/libsql.mjs
   =========================================== */
import { createDb } from './libsql.mjs';
import { getSampleQuizzes } from './samples.mjs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store'
};

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS verification_codes (
    user_id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS quizzes (
    id TEXT PRIMARY KEY,
    owner_id TEXT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    cover_image TEXT NOT NULL DEFAULT '',
    data TEXT NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 0,
    visibility TEXT NOT NULL DEFAULT 'public',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS favorites (
    user_id TEXT NOT NULL,
    quiz_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, quiz_id)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_quizzes_owner ON quizzes(owner_id)',
  'CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id)'
];

const initCache = new Map();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS });
}

function error(message, status = 400) {
  return json({ error: message }, status);
}

function randomHex(bytes = 16) {
  const arr = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

function bytesToHex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function hashPassword(password, salt = randomHex(16)) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: hexToBytes(salt),
    iterations: 100000,
    hash: 'SHA-256'
  }, key, 256);
  return `${salt}:${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password, stored) {
  try {
    const [salt] = String(stored).split(':');
    const candidate = await hashPassword(password, salt);
    return candidate === stored;
  } catch {
    return false;
  }
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email || '',
    displayName: row.display_name || row.username,
    role: row.role,
    verified: !!row.verified
  };
}

function normalizeVisibility(v) {
  return ['public', 'users', 'private'].includes(v) ? v : 'public';
}

function quizFromRow(row, userId = null) {
  let data = {};
  try { data = JSON.parse(row.data || '{}'); } catch { data = {}; }
  const isFromAdmin = row.owner_role === 'admin' || !!row.is_sample;
  const visibility = normalizeVisibility(row.visibility || data.visibility);
  return {
    ...data,
    id: row.id,
    mine: !!userId && row.owner_id === userId,
    isFromAdmin,
    isSample: !!row.is_sample,
    visibility,
    ownerId: row.owner_id || null,
    ownerName: row.owner_display_name || row.owner_username || (row.is_sample ? 'Admin' : 'Khách'),
    ownerRole: row.owner_role || (row.is_sample ? 'admin' : 'guest'),
    createdAt: data.createdAt ?? Date.parse(row.created_at),
    updatedAt: data.updatedAt ?? Date.parse(row.updated_at)
  };
}

const QUIZ_SELECT_SQL = `
  SELECT q.*, u.username AS owner_username, u.display_name AS owner_display_name, u.role AS owner_role
  FROM quizzes q
  LEFT JOIN users u ON u.id = q.owner_id
`;

async function ensureReady(db) {
  const key = db.endpoint;
  if (!initCache.has(key)) {
    initCache.set(key, (async () => {
      await db.batch(SCHEMA.map(sql => ({ sql })));

      // Bổ sung cột visibility nếu DB cũ chưa có
      const cols = await db.execute('PRAGMA table_info(quizzes)');
      if (!cols.some(c => c.name === 'visibility')) {
        await db.execute(`ALTER TABLE quizzes ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'`);
      }

      // Seed admin nếu chưa có (demo: admin / admin123)
      const admins = await db.execute('SELECT id FROM users WHERE username = ?', ['admin']);
      if (admins.length === 0) {
        await db.execute(
          `INSERT INTO users (id, username, email, display_name, password_hash, role, verified, created_at)
           VALUES (?, ?, ?, ?, ?, 'admin', 1, ?)`,
          ['user_admin', 'admin', null, 'Admin', await hashPassword('admin123'), new Date().toISOString()]
        );
      }

      // Gán các quiz mẫu mặc định cho admin nếu trước đó owner_id là NULL
      await db.execute(
        `UPDATE quizzes SET owner_id = 'user_admin' WHERE is_sample = 1 AND owner_id IS NULL`
      );

      // Seed sample quizzes nếu DB còn trống
      const count = await db.execute('SELECT COUNT(*) AS n FROM quizzes');
      if ((count[0]?.n || 0) === 0) {
        const samples = getSampleQuizzes();
        const now = new Date().toISOString();
        const statements = samples.map(q => ({
          sql: `INSERT OR IGNORE INTO quizzes
                (id, owner_id, title, category, description, cover_image, data, is_sample, visibility, created_at, updated_at)
                VALUES (?, 'user_admin', ?, ?, ?, ?, ?, 1, 'public', ?, ?)`,
          args: [
            q.id,
            q.title || '',
            q.category || '',
            q.description || '',
            q.coverImage || '',
            JSON.stringify(q),
            new Date(q.createdAt || Date.now()).toISOString(),
            new Date(q.updatedAt || q.createdAt || Date.now()).toISOString()
          ]
        }));
        if (statements.length) await db.batch(statements);
        // tránh biến now unused
        void now;
      }
    })());
  }
  try {
    await initCache.get(key);
  } catch (e) {
    initCache.delete(key);
    throw e;
  }
}

async function userFromRequest(db, request) {
  const token = String(request.headers.get('Authorization') || '')
    .replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const rows = await db.execute(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
    [token]
  );
  return rows[0] || null;
}

async function readBody(request) {
  try { return await request.json(); } catch { return {}; }
}

async function createSession(db, userId) {
  const token = randomHex(24);
  await db.execute(
    'INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)',
    [token, userId, new Date().toISOString()]
  );
  return token;
}

function validEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export async function handleApi(request, env = {}) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }

  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/')) {
    return error('Not found', 404);
  }

  let db;
  try {
    db = createDb(env);
    await ensureReady(db);
  } catch (e) {
    return error(e.message || 'Không kết nối được cơ sở dữ liệu', 500);
  }

  try {
    const user = await userFromRequest(db, request);
    const method = request.method;
    const path = url.pathname;

    if (path === '/api/bootstrap' && method === 'GET') {
      let quizRows;
      if (user?.role === 'admin') {
        quizRows = await db.execute(`${QUIZ_SELECT_SQL} ORDER BY q.created_at DESC`);
      } else if (user) {
        quizRows = await db.execute(
          `${QUIZ_SELECT_SQL}
           WHERE q.visibility IN ('public', 'users') OR (q.visibility = 'private' AND q.owner_id = ?)
           ORDER BY q.created_at DESC`,
          [user.id]
        );
      } else {
        quizRows = await db.execute(
          `${QUIZ_SELECT_SQL}
           WHERE q.visibility = 'public'
           ORDER BY q.created_at DESC`
        );
      }
      const favRows = user
        ? await db.execute('SELECT quiz_id FROM favorites WHERE user_id = ?', [user.id])
        : [];
      return json({
        user: publicUser(user),
        quizzes: quizRows.map(r => quizFromRow(r, user?.id)),
        favorites: favRows.map(r => r.quiz_id)
      });
    }

    if (path === '/api/auth/register' && method === 'POST') {
      const body = await readBody(request);
      const username = String(body.username || '').trim().toLowerCase();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const displayName = String(body.displayName || '').trim() || username;

      if (!/^[a-z0-9_.-]{3,30}$/.test(username)) return error('Tên đăng nhập 3-30 ký tự (chữ, số, _, ., -).');
      if (password.length < 4) return error('Mật khẩu tối thiểu 4 ký tự.');
      if (!validEmail(email)) return error('Vui lòng nhập email hợp lệ để xác thực.');

      const exists = await db.execute('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
      if (exists.length) return error('Tên đăng nhập hoặc email đã được sử dụng.', 409);

      const id = 'user_' + randomHex(8);
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const token = await createSession(db, id);
      await db.batch([
        {
          sql: `INSERT INTO users (id, username, email, display_name, password_hash, role, verified, created_at)
                VALUES (?, ?, ?, ?, ?, 'user', 0, ?)`,
          args: [id, username, email, displayName, await hashPassword(password), new Date().toISOString()]
        },
        {
          sql: 'INSERT INTO verification_codes (user_id, code, created_at) VALUES (?, ?, ?)',
          args: [id, code, new Date().toISOString()]
        }
      ]);
      return json({
        token,
        user: { id, username, email, displayName, role: 'user', verified: false },
        code,
        demo: 'Mã xác thực được trả về trực tiếp vì app chưa có dịch vụ gửi email.'
      });
    }

    if (path === '/api/auth/verify' && method === 'POST') {
      const body = await readBody(request);
      const token = String(body.token || '').trim();
      if (!token) return error('Phiên xác thực không hợp lệ.', 401);
      const rows = await db.execute(
        `SELECT u.*, v.code AS verify_code FROM sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN verification_codes v ON v.user_id = u.id
         WHERE s.token = ?`,
        [token]
      );
      if (!rows.length) return error('Phiên xác thực không hợp lệ.', 401);
      if (!rows[0].verify_code || String(body.code || '').trim() !== rows[0].verify_code) {
        return error('Mã xác thực không đúng.');
      }
      await db.batch([
        { sql: 'UPDATE users SET verified = 1 WHERE id = ?', args: [rows[0].id] },
        { sql: 'DELETE FROM verification_codes WHERE user_id = ?', args: [rows[0].id] }
      ]);
      return json({
        token,
        user: {
          id: rows[0].id,
          username: rows[0].username,
          email: rows[0].email || '',
          displayName: rows[0].display_name || rows[0].username,
          role: rows[0].role,
          verified: true
        }
      });
    }

    if (path === '/api/auth/resend' && method === 'POST') {
      const body = await readBody(request);
      const token = String(body.token || '').trim();
      const rows = await db.execute(
        `SELECT u.id FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
        [token]
      );
      if (!rows.length) return error('Phiên xác thực không hợp lệ.', 401);
      const code = String(Math.floor(100000 + Math.random() * 900000));
      await db.execute(
        `INSERT INTO verification_codes (user_id, code, created_at) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET code = excluded.code, created_at = excluded.created_at`,
        [rows[0].id, code, new Date().toISOString()]
      );
      return json({ code });
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const body = await readBody(request);
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      const rows = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
      if (!rows.length || !(await verifyPassword(password, rows[0].password_hash))) {
        return error('Sai tên đăng nhập hoặc mật khẩu.', 401);
      }
      const token = await createSession(db, rows[0].id);
      return json({ token, user: publicUser(rows[0]) });
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      const token = String(request.headers.get('Authorization') || '')
        .replace(/^Bearer\s+/i, '').trim();
      if (token) await db.execute('DELETE FROM sessions WHERE token = ?', [token]);
      return json({ ok: true });
    }

    if (path === '/api/quizzes' && method === 'POST') {
      const body = await readBody(request);
      const quiz = { ...body };
      quiz.id = String(quiz.id || 'quiz_' + randomHex(8));
      quiz.title = String(quiz.title || '').trim() || 'Quiz không tên';
      quiz.category = String(quiz.category || '').trim() || 'Khác';
      quiz.description = String(quiz.description || '');
      quiz.coverImage = String(quiz.coverImage || '');
      quiz.questions = Array.isArray(quiz.questions) ? quiz.questions : [];
      const requestedVisibility = normalizeVisibility(body.visibility);
      delete quiz.mine;
      delete quiz.isFromAdmin;
      delete quiz.isSample;
      delete quiz.visibility;
      delete quiz.ownerId;
      delete quiz.ownerName;
      delete quiz.ownerRole;

      const existing = await db.execute('SELECT owner_id, visibility FROM quizzes WHERE id = ?', [quiz.id]);
      if (existing.length) {
        const owner = existing[0].owner_id;
        if (!(user && (user.role === 'admin' || owner === user.id))) {
          return error('Bạn không có quyền sửa quiz này.', 403);
        }
        const nextVisibility = user.role === 'admin'
          ? requestedVisibility
          : normalizeVisibility(existing[0].visibility);
        await db.execute(
          `UPDATE quizzes SET title = ?, category = ?, description = ?, cover_image = ?, data = ?, visibility = ?, updated_at = ?
           WHERE id = ?`,
          [quiz.title, quiz.category, quiz.description, quiz.coverImage, JSON.stringify(quiz), nextVisibility, new Date().toISOString(), quiz.id]
        );
      } else {
        const visibility = user?.role === 'admin' ? requestedVisibility : 'public';
        await db.execute(
          `INSERT INTO quizzes
           (id, owner_id, title, category, description, cover_image, data, is_sample, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
          [
            quiz.id,
            user?.id || null,
            quiz.title,
            quiz.category,
            quiz.description,
            quiz.coverImage,
            JSON.stringify(quiz),
            visibility,
            new Date(quiz.createdAt || Date.now()).toISOString(),
            new Date(quiz.updatedAt || quiz.createdAt || Date.now()).toISOString()
          ]
        );
      }
      const rows = await db.execute(`${QUIZ_SELECT_SQL} WHERE q.id = ?`, [quiz.id]);
      return json({ quiz: quizFromRow(rows[0], user?.id) });
    }

    const visibilityMatch = path.match(/^\/api\/quizzes\/([^/]+)\/visibility$/);
    if (visibilityMatch && method === 'POST') {
      if (!user || user.role !== 'admin') {
        return error('Chỉ quản trị viên mới có quyền đổi quyền truy cập.', 403);
      }
      const id = decodeURIComponent(visibilityMatch[1]);
      const body = await readBody(request);
      const visibility = normalizeVisibility(body.visibility);
      const exists = await db.execute('SELECT id FROM quizzes WHERE id = ?', [id]);
      if (!exists.length) return error('Không tìm thấy quiz.', 404);
      await db.execute(
        'UPDATE quizzes SET visibility = ?, updated_at = ? WHERE id = ?',
        [visibility, new Date().toISOString(), id]
      );
      const rows = await db.execute(`${QUIZ_SELECT_SQL} WHERE q.id = ?`, [id]);
      return json({ quiz: quizFromRow(rows[0], user.id) });
    }

    const deleteMatch = path.match(/^\/api\/quizzes\/(.+)$/);
    if (deleteMatch && method === 'DELETE') {
      if (!user) return error('Hãy đăng nhập để xóa quiz.', 401);
      const id = decodeURIComponent(deleteMatch[1]);
      const rows = await db.execute('SELECT owner_id FROM quizzes WHERE id = ?', [id]);
      if (!rows.length) return error('Không tìm thấy quiz.', 404);
      if (user.role !== 'admin' && rows[0].owner_id !== user.id) {
        return error('Bạn không có quyền xóa quiz này.', 403);
      }
      await db.batch([
        { sql: 'DELETE FROM quizzes WHERE id = ?', args: [id] },
        { sql: 'DELETE FROM favorites WHERE quiz_id = ?', args: [id] }
      ]);
      return json({ ok: true });
    }

    if (path === '/api/favorites' && method === 'POST') {
      if (!user) return error('Hãy đăng nhập để dùng yêu thích.', 401);
      const body = await readBody(request);
      const quizId = String(body.quizId || '').trim();
      if (!quizId) return error('Thiếu quizId.');
      const exists = await db.execute(
        'SELECT 1 FROM favorites WHERE user_id = ? AND quiz_id = ?',
        [user.id, quizId]
      );
      if (exists.length) {
        await db.execute('DELETE FROM favorites WHERE user_id = ? AND quiz_id = ?', [user.id, quizId]);
      } else {
        await db.execute(
          'INSERT INTO favorites (user_id, quiz_id, created_at) VALUES (?, ?, ?)',
          [user.id, quizId, new Date().toISOString()]
        );
      }
      const ids = await db.execute('SELECT quiz_id FROM favorites WHERE user_id = ?', [user.id]);
      return json({ favorites: ids.map(r => r.quiz_id) });
    }

    return error('Not found', 404);
  } catch (e) {
    return error(e.message || 'Lỗi máy chủ', 500);
  }
}

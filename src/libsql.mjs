/* ===========================================
   Minimal Turso / libSQL HTTP client
   Dùng fetch nên chạy được trên Cloudflare Workers và Node 18+.
   =========================================== */

function toHttpUrl(databaseUrl) {
  return String(databaseUrl || '')
    .replace(/^(libsql|turso):\/\//i, 'https://')
    .replace(/\/+$/, '');
}

function encodeArg(value) {
  if (value === null || value === undefined) return { type: 'null', value: null };
  if (typeof value === 'boolean') return { type: 'integer', value: value ? '1' : '0' };
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? { type: 'integer', value: String(value) }
      : { type: 'float', value: String(value) };
  }
  if (typeof value === 'object') return { type: 'text', value: JSON.stringify(value) };
  return { type: 'text', value: String(value) };
}

function decodeValue(cell) {
  if (!cell) return null;
  switch (cell.type) {
    case 'null': return null;
    case 'integer':
    case 'float': return Number(cell.value);
    case 'blob': return cell.base64 ?? cell.value ?? '';
    default: return cell.value ?? null;
  }
}

function decodeResult(result) {
  const cols = (result.cols || []).map(c => c.name);
  const rows = (result.rows || []).map(row => {
    const obj = {};
    cols.forEach((name, i) => { obj[name] = decodeValue(row[i]); });
    return obj;
  });
  return {
    rows,
    cols,
    rowsAffected: result.affected_row_count ?? 0,
    lastInsertRowid: result.last_insert_rowid ?? null
  };
}

export function createDb(env = {}) {
  const endpoint = toHttpUrl(env.TURSO_DATABASE_URL || env.TURSO_URL || '');
  const token = env.TURSO_AUTH_TOKEN || env.TURSO_TOKEN || '';

  if (!endpoint || !token) {
    throw new Error('Thiếu TURSO_DATABASE_URL hoặc TURSO_AUTH_TOKEN');
  }

  async function pipeline(requests) {
    const res = await fetch(`${endpoint}/v2/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        requests: [...requests, { type: 'close' }]
      })
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Turso ${res.status}: ${text.slice(0, 300)}`);
    }
    const data = await res.json();
    const results = data.results || [];
    const failed = results.find(r => r.type !== 'ok');
    if (failed) {
      throw new Error(failed.error?.message || 'Turso truy vấn thất bại');
    }
    return results
      .filter(r => r.response?.type === 'execute')
      .map(r => decodeResult(r.response.result));
  }

  return {
    endpoint,
    execute(sql, args = []) {
      return pipeline([{ type: 'execute', stmt: { sql, args: args.map(encodeArg) } }])
        .then(results => results[0]?.rows || []);
    },
    batch(statements) {
      return pipeline(statements.map(s => ({
        type: 'execute',
        stmt: { sql: s.sql, args: (s.args || []).map(encodeArg) }
      })));
    }
  };
}

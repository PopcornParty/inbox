import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { jwt } from 'hono/jwt';
import PostalMime from 'postal-mime';

type Bindings = {
  DB: D1Database;
  JWT_SECRET: string;
  DOMAIN: string;
};

const app = new Hono<{ Bindings: Bindings }>();

app.use('*', cors());

// Simple auth middleware
app.use('/api/*', async (c, next) => {
  if (c.req.path.startsWith('/api/auth/')) return next();
  const auth = c.req.header('Authorization');
  if (!auth?.startsWith('Bearer ')) return c.json({ error: 'Unauthorized' }, 401);
  try {
    const payload = await jwt.verify(auth.slice(7), c.env.JWT_SECRET);
    c.set('userId', payload.sub as string);
    return next();
  } catch {
    return c.json({ error: 'Invalid token' }, 401);
  }
});

// Auth routes
app.post('/api/auth/register', async (c) => {
  const { email, password } = await c.req.json();
  if (!email || !password) return c.json({ error: 'Missing fields' }, 400);
  const id = crypto.randomUUID();
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password + c.env.JWT_SECRET));
  const hashHex = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  await c.env.DB.prepare('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)').bind(id, email, hashHex).run();
  const token = await jwt.sign({ sub: id }, c.env.JWT_SECRET);
  return c.json({ token, userId: id });
});

app.post('/api/auth/login', async (c) => {
  const { email, password } = await c.req.json();
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  if (!user) return c.json({ error: 'Invalid credentials' }, 401);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password + c.env.JWT_SECRET));
  const hashHex = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  if (user.password_hash !== hashHex) return c.json({ error: 'Invalid credentials' }, 401);
  const token = await jwt.sign({ sub: user.id }, c.env.JWT_SECRET);
  return c.json({ token, userId: user.id });
});

// Addresses
app.post('/api/addresses', async (c) => {
  const userId = c.get('userId');
  const { localPart } = await c.req.json();
  const local = localPart || Math.random().toString(36).slice(2, 10);
  const id = crypto.randomUUID();
  try {
    await c.env.DB.prepare('INSERT INTO addresses (id, user_id, local_part, domain) VALUES (?, ?, ?, ?)').bind(id, userId, local, c.env.DOMAIN).run();
    return c.json({ id, address: `${local}@${c.env.DOMAIN}` });
  } catch {
    return c.json({ error: 'Address already exists' }, 409);
  }
});

app.get('/api/addresses', async (c) => {
  const userId = c.get('userId');
  const { results } = await c.env.DB.prepare('SELECT id, local_part, domain, created_at FROM addresses WHERE user_id = ?').bind(userId).all();
  return c.json(results.map(a => ({ ...a, address: `${a.local_part}@${a.domain}` })));
});

app.delete('/api/addresses/:id', async (c) => {
  const userId = c.get('userId');
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM messages WHERE address_id = ?').bind(id).run();
  await c.env.DB.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').bind(id, userId).run();
  return c.json({ ok: true });
});

// Messages
app.get('/api/addresses/:id/messages', async (c) => {
  const userId = c.get('userId');
  const addressId = c.req.param('id');
  const addr = await c.env.DB.prepare('SELECT id FROM addresses WHERE id = ? AND user_id = ?').bind(addressId, userId).first();
  if (!addr) return c.json({ error: 'Not found' }, 404);
  const { results } = await c.env.DB.prepare('SELECT id, from_email, subject, body_text, received_at, is_read FROM messages WHERE address_id = ? ORDER BY received_at DESC').bind(addressId).all();
  return c.json(results);
});

app.get('/api/messages/:id', async (c) => {
  const userId = c.get('userId');
  const msgId = c.req.param('id');
  const msg = await c.env.DB.prepare(`
    SELECT m.* FROM messages m
    JOIN addresses a ON m.address_id = a.id
    WHERE m.id = ? AND a.user_id = ?
  `).bind(msgId, userId).first();
  if (!msg) return c.json({ error: 'Not found' }, 404);
  await c.env.DB.prepare('UPDATE messages SET is_read = 1 WHERE id = ?').bind(msgId).run();
  return c.json(msg);
});

app.delete('/api/messages/:id', async (c) => {
  const userId = c.get('userId');
  const msgId = c.req.param('id');
  await c.env.DB.prepare(`
    DELETE FROM messages WHERE id = ? AND address_id IN (
      SELECT id FROM addresses WHERE user_id = ?
    )
  `).bind(msgId, userId).run();
  return c.json({ ok: true });
});

// Email handler (Cloudflare Email Routing)
export default {
  fetch: app.fetch,
  async email(message: any, env: Bindings) {
    const parser = new PostalMime.default();
    const email = await parser.parse(message.raw);
    const to = message.to;
    const local = to.split('@')[0];
    const domain = to.split('@')[1];
    if (domain !== env.DOMAIN) return;
    const addr = await env.DB.prepare('SELECT id FROM addresses WHERE local_part = ? AND domain = ?').bind(local, domain).first();
    if (!addr) return;
    const id = crypto.randomUUID();
    await env.DB.prepare(
      'INSERT INTO messages (id, address_id, from_email, subject, body_text, body_html) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(id, addr.id, message.from, email.subject || '', email.text || '', email.html || '').run();
  }
};

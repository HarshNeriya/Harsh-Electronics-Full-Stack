import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';

const derive = promisify(scrypt);
const lifetime = 7 * 24 * 60 * 60 * 1000;
const cookieName = 'he_customer';
const email = z
  .string()
  .trim()
  .max(254)
  .email()
  .transform(value => value.toLowerCase());
const credentials = z.object({
  email,
  password: z.string().min(1).max(128),
});
const registration = credentials.extend({
  name: z.string().trim().min(1).max(80),
  password: z.string().min(12).max(128),
});

const digest = token => createHash('sha256').update(token).digest('hex');
const profile = customer => ({
  id: customer._id.toHexString(),
  name: customer.name,
  email: customer.email,
});

function sessionId(req) {
  const token = (req.headers.cookie || '')
    .split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(cookieName + '='))
    ?.slice(cookieName.length + 1);

  return /^[a-f0-9]{64}$/.test(token || '') ? digest(token) : null;
}

export async function findSessionCustomer(db, req) {
  const id = sessionId(req);
  if (!id) return null;

  const session = await db
    .collection('customerSessions')
    .findOne({ _id: id, expiresAt: { $gt: new Date() } });
  if (!session) return null;

  return db.collection('customers').findOne(
    { _id: session.customerId },
    { projection: { name: 1, email: 1 } },
  );
}

export async function initializeCustomerAuth(db) {
  await Promise.all([
    db.collection('customers').createIndex({ email: 1 }, { unique: true }),
    db
      .collection('customerSessions')
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

export function mountCustomerAuth(app, db, { secure }) {
  const customers = db.collection('customers');
  const sessions = db.collection('customerSessions');
  const cookie = {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: '/api',
  };
  const attempts = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many account attempts. Try again later.' },
  });

  async function signIn(req, res, customer, status) {
    const token = randomBytes(32).toString('hex');

    // Store only the token digest so a database read cannot recover the cookie.
    await sessions.insertOne({
      _id: digest(token),
      customerId: customer._id,
      expiresAt: new Date(Date.now() + lifetime),
    });

    const previous = sessionId(req);
    if (previous) await sessions.deleteOne({ _id: previous });

    res
      .cookie(cookieName, token, { ...cookie, maxAge: lifetime })
      .status(status)
      .json({ account: profile(customer) });
  }

  app.post('/api/customer/register', attempts, async (req, res) => {
    const { name, email: normalizedEmail, password } = registration.parse(req.body);
    const salt = randomBytes(16).toString('hex');
    const passwordHash = (await derive(password, salt, 64)).toString('hex');
    const customer = {
      name,
      email: normalizedEmail,
      salt,
      passwordHash,
      createdAt: new Date(),
    };

    try {
      const { insertedId } = await customers.insertOne(customer);
      customer._id = insertedId;
    } catch (error) {
      if (error.code === 11000) {
        return res
          .status(409)
          .json({ error: 'An account already uses this email.' });
      }

      throw error;
    }

    await signIn(req, res, customer, 201);
  });

  app.post('/api/customer/session', attempts, async (req, res) => {
    const { email: normalizedEmail, password } = credentials.parse(req.body);
    const customer = await customers.findOne({ email: normalizedEmail });
    const actual = await derive(
      password,
      customer?.salt || 'customer-login-dummy-salt',
      64,
    );
    const expected = customer
      ? Buffer.from(customer.passwordHash, 'hex')
      : Buffer.alloc(64);

    if (!timingSafeEqual(actual, expected) || !customer) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    await signIn(req, res, customer, 200);
  });

  app.get('/api/customer/session', async (req, res) => {
    const customer = await findSessionCustomer(db, req);
    if (!customer && sessionId(req)) res.clearCookie(cookieName, cookie);

    res.json({ account: customer ? profile(customer) : null });
  });

  app.delete('/api/customer/session', async (req, res) => {
    const id = sessionId(req);
    if (id) await sessions.deleteOne({ _id: id });

    res.clearCookie(cookieName, cookie).status(204).end();
  });
}

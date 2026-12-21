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
  emailVerified: Boolean(customer.emailVerifiedAt),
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

  const customer = await db.collection('customers').findOne(
    { _id: session.customerId },
    { projection: { name: 1, email: 1, passwordChangedAt: 1, emailVerifiedAt: 1 } },
  );
  if (!customer || (session.passwordVersion || 0) !== (customer.passwordChangedAt?.getTime() || 0)) return null;
  return customer;
}

export async function initializeCustomerAuth(db) {
  await Promise.all([
    db.collection('customers').createIndex({ email: 1 }, { unique: true }),
    db.collection('customers').createIndex({ 'passwordReset.digest': 1 }, { sparse: true }),
    db.collection('customers').createIndex({ 'emailProof.digest': 1 }, { sparse: true }),
    db
      .collection('customerSessions')
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

export function mountCustomerAuth(app, db, { secure, accountOrigin, sendMail }) {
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
  const mailEnabled = Boolean(accountOrigin && sendMail);
  const passwordSchema = z.string().min(12).max(128);
  const linkToken = z.string().regex(/^[a-f0-9]{64}$/);

  async function issueEmail(filter, action) {
    const reset = action === 'reset';
    const field = reset ? 'passwordReset' : 'emailProof';
    const token = randomBytes(32).toString('hex');
    const now = Date.now();
    const customer = await customers.findOneAndUpdate({
      ...filter,
      ...(reset ? {} : { emailVerifiedAt: { $exists: false } }),
      $or: [{ [field + '.issuedAt']: { $exists: false } },
        { [field + '.issuedAt']: { $lte: new Date(now - 60000) } }],
    }, {
      $set: { [field]: { digest: digest(token), issuedAt: new Date(now),
        expiresAt: new Date(now + (reset ? 30 * 60 : 24 * 60 * 60) * 1000) } },
    }, { projection: { email: 1 } });
    if (!customer) return;
    const url = new URL('/login/', accountOrigin);
    url.hash = new URLSearchParams({ [action]: token }).toString();
    const subject = reset ? 'Reset your Harsh Electronics password' : 'Verify your Harsh Electronics email';
    void Promise.resolve().then(() => sendMail(customer.email, subject,
      subject + ' using this link:\n' + url.href + '\n\nIf you did not request this, ignore this email.',
    )).catch(() => console.error('Customer account email delivery failed.'));
  }

  app.post('/api/customer/forgot-password', attempts, async (req, res) => {
    const address = email.parse(req.body?.email);
    if (!mailEnabled) return res.status(503).json({ error: 'Account emails are currently unavailable.' });
    await issueEmail({ email: address }, 'reset');
    res.status(202).json({ message: 'If an account uses that email, a reset link will be sent.' });
  });

  app.post('/api/customer/reset-password', attempts, async (req, res) => {
    const { token, password } = z.object({ token: linkToken, password: passwordSchema }).parse(req.body);
    const salt = randomBytes(16).toString('hex');
    const passwordHash = (await derive(password, salt, 64)).toString('hex');
    const result = await customers.updateOne({
      'passwordReset.digest': digest(token), 'passwordReset.expiresAt': { $gt: new Date() },
    }, {
      $set: { salt, passwordHash, passwordChangedAt: new Date(), emailVerifiedAt: new Date() },
      $unset: { passwordReset: '', emailProof: '' },
    });
    if (!result.modifiedCount) return res.status(400).json({ error: 'This reset link is invalid or expired.' });
    res.clearCookie(cookieName, cookie).status(204).end();
  });

  app.post('/api/customer/verification-email', attempts, async (req, res) => {
    const customer = await findSessionCustomer(db, req);
    if (!customer) return res.status(401).json({ error: 'Sign in to verify your email.' });
    if (!mailEnabled) return res.status(503).json({ error: 'Account emails are currently unavailable.' });
    await issueEmail({ _id: customer._id }, 'verify');
    res.status(202).json({ message: 'Check your inbox or spam folder for the verification link.' });
  });

  app.post('/api/customer/verify-email', attempts, async (req, res) => {
    const token = linkToken.parse(req.body?.token);
    const result = await customers.updateOne({
      'emailProof.digest': digest(token), 'emailProof.expiresAt': { $gt: new Date() },
    }, { $set: { emailVerifiedAt: new Date() }, $unset: { emailProof: '' } });
    if (!result.modifiedCount) return res.status(400).json({ error: 'This verification link is invalid or expired.' });
    res.status(204).end();
  });

  async function signIn(req, res, customer, status) {
    const token = randomBytes(32).toString('hex');

    // Store only the token digest so a database read cannot recover the cookie.
    await sessions.insertOne({
      _id: digest(token),
      customerId: customer._id,
      passwordVersion: customer.passwordChangedAt?.getTime() || 0,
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

    if (mailEnabled) await issueEmail({ _id: customer._id }, 'verify');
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

  app.post('/api/customer/password', attempts, async (req, res) => {
    const customer = await findSessionCustomer(db, req);
    if (!customer) return res.status(401).json({ error: 'Sign in to manage your password.' });
    const { currentPassword, newPassword } = z.object({
      currentPassword: z.string().min(1).max(128),
      newPassword: z.string().min(12).max(128),
    }).parse(req.body);
    const stored = await customers.findOne({ _id: customer._id });
    const actual = await derive(currentPassword, stored.salt, 64);
    if (!timingSafeEqual(actual, Buffer.from(stored.passwordHash, 'hex'))) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'Choose a different password.' });
    }
    const salt = randomBytes(16).toString('hex');
    const passwordHash = (await derive(newPassword, salt, 64)).toString('hex');
    const changed = await customers.updateOne(
      { _id: customer._id, passwordHash: stored.passwordHash },
      { $set: { salt, passwordHash, passwordChangedAt: new Date() }, $unset: { passwordReset: '' } },
    );
    if (!changed.matchedCount) return res.status(409).json({ error: 'Password changed. Sign in again.' });
    await sessions.deleteMany({ customerId: customer._id });
    res.clearCookie(cookieName, cookie).status(204).end();
  });

  app.delete('/api/customer/session', async (req, res) => {
    const id = sessionId(req);
    if (id) await sessions.deleteOne({ _id: id });

    res.clearCookie(cookieName, cookie).status(204).end();
  });
}

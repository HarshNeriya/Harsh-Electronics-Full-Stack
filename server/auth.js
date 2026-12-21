import { createHmac, timingSafeEqual } from 'node:crypto';

import { rateLimit } from 'express-rate-limit';
import { Secret, TOTP } from 'otpauth';

const cookieName = 'he_admin';
const lifetime = 8 * 60 * 60;

const mac = (secret, value) =>
  createHmac('sha256', secret).update(value).digest('base64url');

function equal(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);

  return left.length === right.length && timingSafeEqual(left, right);
}

export function adminAuth({ password, secret, secure, adminTotpSecret }, db) {
  if (adminTotpSecret && !/^[A-Z2-7]{32}$/.test(adminTotpSecret)) {
    throw new Error('ADMIN_TOTP_SECRET must be a 32-character Base32 key.');
  }
  const authenticator = adminTotpSecret
    ? new TOTP({ secret: Secret.fromBase32(adminTotpSecret) })
    : null;
  const sessionSignature = expiry => mac(secret, JSON.stringify([expiry, password, adminTotpSecret || '']));
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: '/api',
  };

  function authenticated(req) {
    const token = (req.headers.cookie || '')
      .split(';')
      .map(value => value.trim())
      .find(value => value.startsWith(cookieName + '='))
      ?.slice(cookieName.length + 1);
    const [expiry, signature, extra] = (token || '').split('.');

    return (
      !extra &&
      !!signature &&
      /^\d+$/.test(expiry) &&
      Number(expiry) > Date.now() &&
      equal(signature, sessionSignature(expiry))
    );
  }

  return {
    guard(req, res, next) {
      if (!authenticated(req)) {
        return res.status(401).json({ error: 'Admin sign-in is required.' });
      }

      next();
    },

    loginLimit: rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
    }),

    async login(req, res) {
      const supplied = req.body?.password;

      // Validate the type before comparing fixed-size digests in constant time.
      if (
        typeof supplied !== 'string' ||
        !equal(mac(secret, supplied), mac(secret, password))
      ) {
        return res.status(401).json({ error: 'Incorrect admin password.' });
      }

      if (authenticator) {
        const token = req.body?.code;
        const timestamp = Date.now();
        const delta = typeof token === 'string' && /^\d{6}$/.test(token)
          ? authenticator.validate({ token, timestamp, window: 1 })
          : null;
        if (delta === null) return res.status(401).json({ error: 'Enter a valid authenticator code.' });
        const counter = Math.floor(timestamp / 30000) + delta;
        try {
          await db.collection('adminUsedCodes').insertOne({
            _id: mac(secret, adminTotpSecret + ':' + counter),
            expiresAt: new Date((counter + 2) * 30000),
          });
        } catch (error) {
          if (error.code !== 11000) throw error;
          return res.status(401).json({ error: 'That code was already used. Wait for a new code.' });
        }
      }

      const expiry = String(Date.now() + 1000 * lifetime);
      res
        .cookie(cookieName, expiry + '.' + sessionSignature(expiry), {
          ...cookieOptions,
          maxAge: 1000 * lifetime,
        })
        .json({ authenticated: true });
    },

    session(req, res) {
      res.json({ authenticated: authenticated(req), requiresTotp: Boolean(authenticator) });
    },

    logout(_req, res) {
      res.clearCookie(cookieName, cookieOptions).status(204).end();
    },
  };
}

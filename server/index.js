import { config as dotenv } from 'dotenv';
import { MongoClient } from 'mongodb';

import { createApp, initialize } from './app.js';
import { createMailer, startNotifications } from './notifications.js';

dotenv({ path: 'server/.env' });

const {
  MONGODB_URI,
  MONGODB_DATABASE = 'harsh_electronics',
  ADMIN_PASSWORD,
  SESSION_SECRET,
  PORT = '3001',
  APP_ORIGIN,
  SECURE_COOKIES,
  TRUST_PROXY,
  HOST = '127.0.0.1',
} = process.env;

if (
  !MONGODB_URI ||
  !ADMIN_PASSWORD ||
  ADMIN_PASSWORD.length < 12 ||
  !SESSION_SECRET ||
  SESSION_SECRET.length < 32
) {
  console.error(
    'Set MONGODB_URI, ADMIN_PASSWORD (12+ characters) and SESSION_SECRET ' +
      '(32+ characters) in server/.env or the host environment.',
  );
  process.exit(1);
}

const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

try {
  await client.connect();
  const db = client.db(MONGODB_DATABASE);
  await initialize(db);

  const mailer = createMailer();
  const accountOrigin = new URL(APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://127.0.0.1:' + PORT);
  if (SECURE_COOKIES === 'true' && accountOrigin.protocol !== 'https:') {
    throw new Error('Set APP_ORIGIN to the public HTTPS storefront URL.');
  }
  const app = createApp(db, {
    password: ADMIN_PASSWORD,
    secret: SESSION_SECRET,
    secure: SECURE_COOKIES === 'true',
    trustProxy: TRUST_PROXY === 'true',
    origin: APP_ORIGIN,
    accountOrigin: accountOrigin.origin,
    sendMail: mailer?.sendMail,
    adminTotpSecret: process.env.ADMIN_TOTP_SECRET,
    razorpay: {
      keyId: process.env.RAZORPAY_KEY_ID,
      keySecret: process.env.RAZORPAY_KEY_SECRET,
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET,
    },
  });
  const stopNotifications = startNotifications(db, process.env, mailer);
  const server = app.listen(Number(PORT), HOST, () =>
    console.log(`Harsh Electronics API listening at http://${HOST}:${PORT}`),
  );

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () =>
      server.close(async () => {
        stopNotifications();
        await client.close();
        process.exit(0);
      }),
    );
  }
} catch (error) {
  console.error('MongoDB/API startup failed:', error.name, error.code || '');
  await client.close();
  process.exit(1);
}

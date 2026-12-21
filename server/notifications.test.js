import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startNotifications } from './notifications.js';

test('Brevo setup check uses HTTPS and records acceptance', { timeout: 5000 }, async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true };
  };
  let complete;
  const delivered = new Promise(resolve => { complete = resolve; });
  const collections = {
    notificationSettings: { updateOne: async () => {}, findOne: async () => ({ enabledAt: new Date() }) },
    notificationDeliveries: {
      updateOne: async (_filter, update) => { if (update.$set?.sentAt) complete(); },
      findOneAndUpdate: async () => ({}),
    },
    orders: { find: () => [] },
    offers: { find: () => [] },
  };
  const stop = startNotifications({ collection: name => collections[name] }, {
    BREVO_API_KEY: 'test-key', BREVO_SENDER_EMAIL: 'sender@example.invalid',
    BREVO_TEST_EMAIL: 'recipient@example.invalid',
  });
  t.after(stop);
  await delivered;
  assert.equal(request.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(request.options.headers['api-key'], 'test-key');
  const body = JSON.parse(request.options.body);
  assert.equal(body.sender.email, 'sender@example.invalid');
  assert.equal(body.to[0].email, 'recipient@example.invalid');
});

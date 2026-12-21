import nodemailer from 'nodemailer';

export function startNotifications(db, env = process.env) {
  const useBrevo = Boolean(env.BREVO_API_KEY && env.BREVO_SENDER_EMAIL);
  if (!useBrevo && (!env.SMTP_HOST || !env.SMTP_FROM)) {
    console.log('SMTP notifications disabled: host or sender missing.');
    return () => {};
  }
  const transport = useBrevo ? null : nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT || 587),
    secure: env.SMTP_SECURE === 'true',
    ...(env.SMTP_USER && { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }),
  });
  if (transport) {
    void transport.verify().then(() => {
      console.log('SMTP connection verified.');
    }).catch(error => {
      console.error('SMTP verification failed:', /^[A-Z0-9_]+$/.test(error.code || '') ? error.code : 'SMTP_ERROR');
    });
  }
  async function sendMail(email, subject, text) {
    if (!useBrevo) return transport.sendMail({ from: env.SMTP_FROM, to: email, subject, text });
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Harsh Electronics', email: env.BREVO_SENDER_EMAIL },
        to: [{ email }], subject, textContent: text,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error('Email API rejected request');
  }
  const deliveries = db.collection('notificationDeliveries');
  let running = false;

  async function deliver(key, email, subject, text) {
    if (!email) return;
    const now = new Date();
    await deliveries.updateOne({ _id: key }, { $setOnInsert: { createdAt: now } }, { upsert: true });
    const claim = await deliveries.findOneAndUpdate({
      _id: key, sentAt: { $exists: false },
      $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lte: now } }],
    }, { $set: { leaseUntil: new Date(now.getTime() + 300000) } });
    if (!claim) return;
    try {
      await sendMail(email, subject, text);
      await deliveries.updateOne({ _id: key }, { $set: { sentAt: new Date() }, $unset: { leaseUntil: '' } });
      return true;
    } catch {
      console.error('Notification email delivery failed; retry scheduled.');
    }
  }

  async function process() {
    if (running) return;
    running = true;
    try {
      const settings = db.collection('notificationSettings');
      await settings.updateOne({ _id: 'email' }, { $setOnInsert: { enabledAt: new Date() } }, { upsert: true });
      const { enabledAt } = await settings.findOne({ _id: 'email' });
      // Send one setup check to the configured mailbox, with the same delivery lease as notifications.
      const testEmail = env.BREVO_TEST_EMAIL || env.SMTP_USER;
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail || '')) {
        const sent = await deliver(useBrevo ? 'brevo-setup-check' : 'smtp-setup-check', testEmail, 'Harsh Electronics email setup check',
          'Your Harsh Electronics notification service has sent this setup check email.');
        if (sent) console.log(useBrevo ? 'Brevo setup check accepted.' : 'SMTP setup check accepted by mail server.');
      }
      for await (const order of db.collection('orders').find({
        statusHistory: { $exists: true }, customerId: { $exists: true }, paymentTestMode: { $ne: true },
      })) {
        for (const event of order.statusHistory) {
          if (event.status === 'Awaiting payment' || !(new Date(event.date) >= enabledAt)) continue;
          await deliver(order.id + ':' + event.status, order.customerAccount?.email,
            'Harsh Electronics order ' + event.status,
            'Your order ' + order.id + ' is now ' + event.status + '.');
        }
      }
      for await (const offer of db.collection('offers').find({ 'winner.orderId': { $exists: true } })) {
        if (!(new Date(offer.winner.selectedAt) >= enabledAt)) continue;
        const order = await db.collection('orders').findOne({ id: offer.winner.orderId });
        await deliver('giveaway:' + offer._id, order?.customerAccount?.email,
          'Harsh Electronics giveaway result',
          'You were selected for ' + (offer.prize || offer.title) + '. Please contact Harsh Electronics to arrange collection.');
      }
    } catch {
      console.error('Notification processing failed; retry scheduled.');
    } finally {
      running = false;
    }
  }
  const timer = setInterval(process, 60000);
  timer.unref();
  void process();
  return () => { clearInterval(timer); transport?.close(); };
}

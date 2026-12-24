import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { ZodError, z } from 'zod';

import { brands, catalog, categories } from '../src/data/catalog.js';
import { offerDiscount } from '../src/data/offerDiscount.js';
import { adminAuth } from './auth.js';
import {
  findSessionCustomer,
  initializeCustomerAuth,
  mountCustomerAuth,
} from './customerAuth.js';
import * as schemas from './schemas.js';
import { createRazorpay, PaymentGatewayError } from './razorpay.js';
import { makeSalesInvoice, invoiceStatuses } from './salesInvoice.js';

const noId = { projection: { _id: 0 } };
const coupons = [{ code: 'HARSH10', percent: 10 }];
const defaultCoupon = coupons[0];
const activeOffer = (now) => ({
  enabled: true,
  deletedAt: { $exists: false },
  startsAt: { $lte: now },
  endsAt: { $gt: now },
});

// Keep the movement and its audit entry in the same product update.
const stockHistoryEntry = entry => ({
  stockHistory: {
    $each: [{ at: new Date().toISOString(), availableChange: 0, reservedChange: 0, ...entry }],
    $slice: -200,
  },
});

const stockArrivalDate = z.string().date().refine(
  value => value <= new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date()),
  'Arrival date cannot be in the future.',
);

const publicOrder = record => ({
  id: record.id,
  items: record.items,
  subtotal: record.subtotal,
  discount: record.discount,
  total: record.total,
  status: record.status,
  date: record.date,
  statusHistory: record.statusHistory || [{ status: record.status, date: record.date }],
  ...(record.payment === 'Razorpay' && {
    paymentStatus: record.gatewayPaymentId ? 'paid' : 'pending',
    paymentTestMode: Boolean(record.paymentTestMode),
    refundedAmount: (record.refundedPaise || 0) / 100,
  }),
});

const publicRepair = record => ({
  id: record.id,
  status: record.status,
  preferredDate: record.preferredDate,
});

const reference = prefix =>
  prefix + '-' + randomBytes(12).toString('hex').toUpperCase();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const orderTransitions = {
  'Order requested': ['Confirmed', 'Cancelled'],
  Confirmed: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered'],
  Delivered: [],
  Cancelled: [],
};

export async function initialize(db) {
  const products = db.collection('products');
  const orders = db.collection('orders');
  const bookings = db.collection('repairBookings');
  const catalogSettings = db.collection('catalogSettings');

  await Promise.all([
    initializeCustomerAuth(db),
    db.collection('itemFeedback').createIndex({ orderId: 1, productId: 1, kind: 1 }, { unique: true }),
    db.collection('itemFeedback').createIndex({ productId: 1, kind: 1, createdAt: -1 }),
    db.collection('offers').createIndex({ enabled: 1, endsAt: 1 }),
    products.createIndex({ id: 1 }, { unique: true }),
    products.createIndex({ name: 1 }),
    products.createIndex({ category: 1 }),
    products.createIndex({ brand: 1 }),
    catalogSettings.createIndex({ kind: 1, id: 1 }, { unique: true }),
    orders.createIndex({ id: 1 }, { unique: true }),
    orders.createIndex({ requestId: 1 }, { unique: true }),
    orders.createIndex({ date: -1 }),
    orders.createIndex({ customerId: 1, date: -1 }),
    orders.createIndex({ coupon: 1, date: 1 }),
    orders.createIndex({ gatewayOrderId: 1 }, { unique: true, sparse: true }),
    bookings.createIndex({ id: 1 }, { unique: true }),
    bookings.createIndex({ requestId: 1 }, { unique: true }),
    bookings.createIndex({ date: -1 }),
  ]);

  const meta = db.collection('settings');

  // Insert seeds only once; $setOnInsert also makes interrupted initialization safe to retry.
  if (!(await meta.findOne({ _id: 'catalog-seeded' }))) {
    await products.bulkWrite(
      catalog.map(product => ({
        updateOne: {
          filter: { id: product.id },
          update: { $setOnInsert: product },
          upsert: true,
        },
      })),
      { ordered: false },
    );
    await meta.updateOne(
      { _id: 'catalog-seeded' },
      { $setOnInsert: { date: new Date() } },
      { upsert: true },
    );
  }

  if (!(await meta.findOne({ _id: 'catalog-settings-seeded' }))) {
    const defaults = [
      ...categories.map(row => ({ ...row, kind: 'categories' })),
      ...['Universal', ...brands].map(name => ({
        id: name.toLowerCase(),
        name,
        kind: 'brands',
      })),
    ];

    await catalogSettings.bulkWrite(
      defaults.map(row => ({
        updateOne: {
          filter: { kind: row.kind, id: row.id },
          update: { $setOnInsert: row },
          upsert: true,
        },
      })),
      { ordered: false },
    );
    await meta.updateOne(
      { _id: 'catalog-settings-seeded' },
      { $setOnInsert: { date: new Date() } },
      { upsert: true },
    );
  }
}

async function insertOnce(collection, record) {
  try {
    await collection.insertOne(record);
    return record;
  } catch (error) {
    if (error.code !== 11000) throw error;

    // A duplicate request ID means another identical submission may have won the race.
    const existing = await collection.findOne(
      { requestId: record.requestId },
      noId,
    );
    if (!existing) throw error;

    return existing;
  }
}

export function createApp(db, config) {
  const app = express();
  const products = db.collection('products');
  const orders = db.collection('orders');
  const bookings = db.collection('repairBookings');
  const catalogSettings = db.collection('catalogSettings');
  const offers = db.collection('offers');
  const auth = adminAuth(config, db);
  const razorpay = createRazorpay(config.razorpay);

  async function reconcilePayment(order, payment) {
    if (
      payment.order_id !== order.gatewayOrderId ||
      payment.currency !== 'INR' ||
      payment.amount !== order.total * 100 ||
      !/^pay_[A-Za-z0-9]+$/.test(payment.id)
    ) {
      throw new HttpError(400, 'Payment does not match this order.');
    }
    if (!['captured', 'refunded'].includes(payment.status)) return order;

    const updated = await orders.findOneAndUpdate(
      {
        id: order.id,
        $or: [{ gatewayPaymentId: { $exists: false } }, { gatewayPaymentId: payment.id }],
      },
      [
        {
          $set: {
            gatewayPaymentId: payment.id,
            refundedPaise: { $max: [{ $ifNull: ['$refundedPaise', 0] }, payment.amount_refunded || 0] },
            status: {
              $cond: [{ $eq: ['$status', 'Awaiting payment'] }, 'Order requested', '$status'],
            },
            statusHistory: {
              $cond: [
                { $eq: ['$status', 'Awaiting payment'] },
                { $concatArrays: [{ $ifNull: ['$statusHistory', []] }, [
                  { status: 'Order requested', date: new Date().toISOString() },
                ]] },
                { $ifNull: ['$statusHistory', []] },
              ],
            },
          },
        },
      ],
      { returnDocument: 'after' },
    );
    if (!updated) throw new HttpError(409, 'Another payment is already recorded for this order.');
    return updated;
  }

  if (config.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Frame-Options', 'DENY');
    next();
  });

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin');
      if (
        origin &&
        origin !== config.origin &&
        origin !== req.protocol + '://' + req.get('host')
      ) {
        return res.status(403).json({ error: 'Origin is not allowed.' });
      }

      if (
        ['POST', 'PUT', 'PATCH'].includes(req.method) &&
        !req.is('application/json')
      ) {
        return res.status(415).json({ error: 'Use a JSON request.' });
      }
    }

    next();
  });

  app.post('/api/payments/razorpay/webhook', express.raw({
    type: 'application/json', limit: '128kb', inflate: false,
  }), async (req, res) => {
    if (!razorpay) throw new HttpError(503, 'Online payment is unavailable.');
    if (!Buffer.isBuffer(req.body) || !razorpay.verifyWebhook(req.body, req.get('x-razorpay-signature'))) {
      throw new HttpError(400, 'Invalid webhook signature.');
    }

    let event;
    try {
      event = JSON.parse(req.body.toString('utf8'));
    } catch {
      throw new HttpError(400, 'Invalid webhook JSON.');
    }
    if (event.event === 'payment.captured' || event.event === 'refund.processed') {
      const paymentId = event.event === 'payment.captured'
        ? event.payload?.payment?.entity?.id
        : event.payload?.refund?.entity?.payment_id;
      const id = z.string().regex(/^pay_[A-Za-z0-9]+$/).parse(paymentId);
      const payment = await razorpay.fetchPayment(id);
      if (payment.order_id) {
        const record = await orders.findOne({ gatewayOrderId: payment.order_id });
        if (record) await reconcilePayment(record, payment);
      }
    }
    res.status(204).end();
  });

  const smallJson = express.json({ limit: '128kb' });
  const photoJson = express.json({ limit: '3mb' });
  app.use('/api', (req, res, next) => {
    if (req.method === 'POST' && req.path === '/customer/item-feedback') {
      return photoJson(req, res, next);
    }
    if (req.method === 'PUT' && /^\/admin\/products\/[^/]+\/?$/.test(req.path)) {
      return auth.guard(req, res, () => photoJson(req, res, next));
    }

    return smallJson(req, res, next);
  });

  const submissions = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Try again later.' },
  });

  app.get('/api/health', async (_req, res) => {
    await db.command({ ping: 1 });
    res.json({ ok: true });
  });

  app.get('/api/catalog', async (_req, res) => {
    const [productRows, settings, promotionRows] = await Promise.all([
      products
        .find({}, { projection: { _id: 0, reserved: 0, photo: 0, stockHistory: 0, lowStockThreshold: 0, lastReceivedOn: 0 } })
        .sort({ name: 1 })
        .toArray(),
      catalogSettings.find({}, noId).sort({ name: 1, id: 1 }).toArray(),
      offers.find({ enabled: true, deletedAt: { $exists: false }, endsAt: { $gt: new Date() } }, {
        projection: { title: 1, description: 1, percent: 1, startsAt: 1, endsAt: 1, bogoProductId: 1, prize: 1 },
      })
        .sort({ startsAt: 1 }).toArray(),
    ]);
    const groups = { categories: [], brands: [], banners: [] };

    for (const { kind, ...row } of settings) groups[kind]?.push(row);
    res.json({
      products: productRows,
      coupons,
      offers: promotionRows.map(({ _id, ...offer }) => ({ code: _id, ...offer })),
      ...groups,
    });
  });

  app.get('/api/payments/config', (_req, res) => {
    res.json({ online: Boolean(razorpay), testMode: razorpay?.testMode ?? false });
  });

  app.post('/api/orders', submissions, async (req, res) => {
    const customer = await findSessionCustomer(db, req);
    if (!customer) throw new HttpError(401, 'Sign in to place your order.');
    const input = schemas.order.parse(req.body);
    const customerId = customer._id;
    const online = input.payment === 'Razorpay';
    if (online && !razorpay) throw new HttpError(503, 'Online payment is unavailable.');
    const checkoutHash = online
      ? createHash('sha256').update(JSON.stringify(input)).digest('hex')
      : null;

    async function reply(record, status) {
      // Do not let a request ID reveal an order created in another session.
      if (String(record.customerId ?? '') !== String(customerId ?? '')) {
        throw new HttpError(
          409,
          'This request belongs to a different checkout session.',
        );
      }

      if (online !== (record.payment === 'Razorpay') || (online && record.checkoutHash !== checkoutHash)) {
        throw new HttpError(409, 'Checkout details changed. Try again with the current cart.');
      }
      if (!online || record.gatewayPaymentId) return res.status(status).json(publicOrder(record));
      if (record.paymentTestMode !== razorpay.testMode) {
        throw new HttpError(409, 'The payment environment changed. Start checkout again.');
      }

      if (!record.gatewayOrderId) {
        const amount = record.total * 100;
        const gatewayOrder = await razorpay.createOrder(amount, record.id);
        if (
          !/^order_[A-Za-z0-9]+$/.test(gatewayOrder.id) ||
          gatewayOrder.amount !== amount || gatewayOrder.currency !== 'INR'
        ) {
          throw new PaymentGatewayError('Razorpay could not create the payment. Try again shortly.');
        }
        await orders.updateOne(
          { id: record.id, gatewayOrderId: { $exists: false } },
          { $set: { gatewayOrderId: gatewayOrder.id } },
        );
        record = await orders.findOne({ id: record.id }, noId);
      }
      if (record.gatewayPaymentId) return res.status(status).json(publicOrder(record));

      return res.status(status).json({
        ...publicOrder(record),
        checkout: {
          key: razorpay.keyId,
          orderId: record.gatewayOrderId,
          amount: record.total * 100,
          currency: 'INR',
        },
      });
    }

    const existing = await orders.findOne({ requestId: input.requestId }, noId);
    if (existing) return reply(existing, 200);

    const available = await products
      .find(
        { id: { $in: input.items.map(item => item.id) } },
        { projection: { _id: 0, photo: 0 } },
      )
      .toArray();
    const items = input.items.map(item => {
      const product = available.find(value => value.id === item.id);
      if (!product || product.stock < item.quantity) {
        throw new HttpError(
          409,
          'Stock has changed. Review your cart and try again.',
        );
      }

      return {
        quantity: item.quantity,
        product: {
          id: product.id,
          name: product.name,
          price: product.price,
          part: product.part,
        },
      };
    });

    const subtotal = items.reduce(
      (sum, item) => sum + item.product.price * item.quantity,
      0,
    );
    const code = input.coupon.toUpperCase();
    const selectedCoupon = code === defaultCoupon.code
      ? defaultCoupon
      : code && await offers.findOne({ _id: code, ...activeOffer(new Date()) });
    if (input.coupon && !selectedCoupon) {
      const wasScheduled = await offers.findOne({ _id: code });
      throw new HttpError(wasScheduled ? 409 : 400, 'That coupon is unavailable.');
    }

    const discount = offerDiscount(selectedCoupon, items, subtotal);
    if (selectedCoupon?.bogoProductId && !discount) {
      throw new HttpError(400, 'Add two units of the eligible product to use this offer.');
    }
    const total = subtotal - discount;
    if (online && (!Number.isSafeInteger(total * 100) || total < 1)) {
      throw new HttpError(400, 'This order total cannot be paid online.');
    }
    const record = await insertOnce(orders, {
      ...input,
      customerId,
      customerAccount: { name: customer.name, email: customer.email },
      ...(selectedCoupon && {
        appliedOffer: {
          code,
          title: selectedCoupon.title || code,
          percent: selectedCoupon.percent,
          bogoProductId: selectedCoupon.bogoProductId || '',
          prize: selectedCoupon.prize || '',
          discount,
        },
      }),
      id: reference('HE'),
      items,
      subtotal,
      discount,
      total,
      status: online ? 'Awaiting payment' : 'Order requested',
      statusHistory: [{ status: online ? 'Awaiting payment' : 'Order requested', date: new Date().toISOString() }],
      ...(online && { checkoutHash, paymentTestMode: razorpay.testMode }),
      date: new Date().toISOString(),
    });

    return reply(record, 201);
  });

  app.post('/api/payments/razorpay/verify', submissions, async (req, res) => {
    if (!razorpay) throw new HttpError(503, 'Online payment is unavailable.');
    const data = z.object({
      requestId: schemas.reference,
      razorpay_order_id: z.string().regex(/^order_[A-Za-z0-9]+$/),
      razorpay_payment_id: z.string().regex(/^pay_[A-Za-z0-9]+$/),
      razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i),
    }).parse(req.body);
    const customer = await findSessionCustomer(db, req);
    const order = await orders.findOne({ requestId: data.requestId, payment: 'Razorpay' });
    if (!order || String(order.customerId ?? '') !== String(customer?._id ?? '')) {
      throw new HttpError(404, 'Payment order was not found.');
    }
    if (
      order.gatewayOrderId !== data.razorpay_order_id ||
      !razorpay.verifyCheckout(order.gatewayOrderId, data.razorpay_payment_id, data.razorpay_signature)
    ) {
      throw new HttpError(400, 'Payment signature could not be verified.');
    }
    const payment = await razorpay.fetchPayment(data.razorpay_payment_id);
    const record = await reconcilePayment(order, payment);
    return res.status(record.gatewayPaymentId ? 200 : 202).json(publicOrder(record));
  });

  const feedback = db.collection('itemFeedback');
  app.post('/api/customer/item-feedback', submissions, async (req, res) => {
    const customer = await findSessionCustomer(db, req);
    if (!customer) throw new HttpError(401, 'Sign in again to continue.');
    const input = z.object({
      orderId: z.string().regex(/^HE-[A-F0-9]{24}$/),
      productId: schemas.slug,
      kind: z.enum(['Return', 'Warranty', 'Review']),
      detail: z.string().trim().min(1).max(800),
    }).parse(req.body);
    const order = await orders.findOne({
      id: input.orderId, customerId: customer._id, status: 'Delivered',
      paymentTestMode: { $ne: true }, 'items.product.id': input.productId,
    });
    if (!order) throw new HttpError(403, 'Select a delivered item from your orders.');
    const item = order.items.find(item => item.product.id === input.productId);
    const entry = {
      ...input, productName: item.product.name, createdAt: new Date().toISOString(),
      _id: randomBytes(16).toString('hex'),
    };
    if (input.kind === 'Review') {
      entry.rating = z.number().int().min(1).max(5).parse(req.body.rating);
      if (req.body.photo) {
        entry.photo = schemas.productPhoto.parse(req.body.photo);
        entry.hasPhoto = true;
      }
    } else {
      entry.status = 'Pending';
    }
    try {
      await feedback.insertOne(entry);
    } catch (error) {
      if (error.code !== 11000) throw error;
      throw new HttpError(409, 'Already submitted. Refresh your orders to see the update.');
    }
    const { photo, ...saved } = entry;
    res.status(201).json(saved);
  });

  app.get('/api/products/:id/reviews', async (req, res) => {
    const productId = schemas.slug.parse(req.params.id);
    const reviews = await feedback.find({ productId, kind: 'Review' }, {
      projection: { rating: 1, detail: 1, createdAt: 1, hasPhoto: 1 },
    }).sort({ createdAt: -1 }).toArray();
    res.json(reviews);
  });

  app.get('/api/reviews/:id/photo', async (req, res) => {
    const review = await feedback.findOne({ _id: req.params.id, kind: 'Review' });
    if (!review?.photo) throw new HttpError(404, 'Photo unavailable.');
    res.type(review.photo.type).send(Buffer.from(review.photo.data, 'base64'));
  });

  app.get('/api/customer/orders', async (req, res) => {
    const customer = await findSessionCustomer(db, req);
    if (!customer) throw new HttpError(401, 'Sign in to see your order history.');

    const records = await orders
      .find(
        { customerId: customer._id },
        {
          projection: {
            _id: 0,
            id: 1,
            items: 1,
            subtotal: 1,
            discount: 1,
            total: 1,
            status: 1,
            statusHistory: 1,
            date: 1,
            payment: 1,
            paymentTestMode: 1,
            gatewayPaymentId: 1,
            refundedPaise: 1,
          },
        },
      )
      .sort({ date: -1 })
      .toArray();

    const orderIds = records.map(order => order.id);
    const wins = await offers.find({ 'winner.orderId': { $in: orderIds } }).toArray();
    res.json({
      orders: records.map(publicOrder),
      feedback: await feedback.find({ orderId: { $in: orderIds } }, { projection: { photo: 0 } }).toArray(),
      wins: wins.map(offer => ({ code: offer._id, prize: offer.prize || offer.title, selectedAt: offer.winner.selectedAt })),
    });
  });

  async function sendSalesInvoice(id, owner, res) {
    if (!/^HE-[A-F0-9]{24}$/.test(id)) throw new HttpError(404, 'Order not found.');
    const filter = { id, ...owner };
    const order = await orders.findOne(filter);
    if (!order) throw new HttpError(404, 'Order not found.');
    if (!invoiceStatuses.includes(order.status) || order.paymentTestMode) {
      throw new HttpError(409, 'Sales invoices are available for confirmed, non-test orders.');
    }
    if (order.salesInvoice) return res.json(order.salesInvoice);
    // Support older confirmed orders. Concurrent requests retain the first issued copy.
    const updated = await orders.findOneAndUpdate(
      { ...filter, status: { $in: invoiceStatuses }, salesInvoice: { $exists: false } },
      { $set: { salesInvoice: makeSalesInvoice(order, new Date().toISOString()) } },
      { returnDocument: 'after' },
    );
    const current = updated || await orders.findOne({ ...filter, status: { $in: invoiceStatuses } });
    if (!current?.salesInvoice) throw new HttpError(409, 'The order changed. Reload and try again.');
    return res.json(current.salesInvoice);
  }

  app.get('/api/customer/orders/:id/invoice', async (req, res) => {
    const customer = await findSessionCustomer(db, req);
    if (!customer) throw new HttpError(401, 'Sign in to view your invoice.');
    return sendSalesInvoice(req.params.id, { customerId: customer._id }, res);
  });

  app.get('/api/orders/:id', async (req, res) => {
    const id = z.string().regex(/^HE-[A-F0-9]{24}$/).parse(req.params.id);
    const record = await orders.findOne(
      { id },
      { projection: { _id: 0, id: 1, status: 1, date: 1, shipment: 1 } },
    );
    if (!record) throw new HttpError(404, 'No order matches that reference.');

    res.json(record);
  });

  app.post('/api/repairs', submissions, async (req, res) => {
    const input = schemas.repair.parse(req.body);
    const current = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const part = type => current.find(item => item.type === type).value;

    if (input.date < [part('year'), part('month'), part('day')].join('-')) {
      throw new HttpError(400, 'Choose today or a future service date.');
    }

    const { date: preferredDate, ...fields } = input;
    const record = await insertOnce(bookings, {
      ...fields,
      id: reference('REPAIR'),
      preferredDate,
      status: 'Repair requested',
      date: new Date().toISOString(),
    });

    res.status(201).json(publicRepair(record));
  });

  app.get('/api/session', auth.session);
  mountCustomerAuth(app, db, config);
  app.post('/api/session', auth.loginLimit, auth.login);
  app.delete('/api/session', auth.logout);

  app.get('/api/products/:id/photo', async (req, res) => {
    const id = schemas.slug.parse(req.params.id);
    const row = await products.findOne({ id }, { projection: { photo: 1 } });
    if (!row?.photo) throw new HttpError(404, 'Product photo not found.');

    res.type(row.photo.type).send(Buffer.from(row.photo.data, 'base64'));
  });

  // Apply the admin guard before registering any private management routes.
  app.use('/api/admin', auth.guard);
  app.get('/api/admin/item-feedback', async (_req, res) => {
    res.json(await feedback.find({}, { projection: { photo: 0 } }).sort({ createdAt: -1 }).toArray());
  });
  app.patch('/api/admin/item-feedback/:id', async (req, res) => {
    const status = z.enum(['Approved', 'Declined', 'Completed']).parse(req.body.status);
    const result = await feedback.updateOne({
      _id: req.params.id, kind: { $in: ['Return', 'Warranty'] },
      status: status === 'Completed' ? 'Approved' : 'Pending',
    }, { $set: { status } });
    if (!result.matchedCount) throw new HttpError(409, 'Request changed. Refresh and try again.');
    res.json({ status });
  });

  app.delete('/api/admin/orders/:id/shipment', async (req, res) => {
    const id = z.string().regex(/^HE-[A-F0-9]{24}$/).parse(req.params.id);
    const result = await orders.updateOne({ id }, { $unset: { shipment: '' } });
    if (!result.matchedCount) throw new HttpError(404, 'Order not found.');
    res.status(204).end();
  });

  app.put('/api/admin/orders/:id/shipment', async (req, res) => {
    const id = z.string().regex(/^HE-[A-F0-9]{24}$/).parse(req.params.id);
    const shipment = z.object({
      courier: z.string().trim().min(1).max(80),
      awb: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9 -]{0,63}$/),
      trackingUrl: z.string().trim().max(2048).url().refine(value => {
        try {
          const url = new URL(value);
          return url.protocol === 'https:' && !url.username && !url.password;
        } catch {
          return false;
        }
      }, 'Enter the official courier tracking link using HTTPS.'),
    }).parse(req.body);
    const result = await orders.updateOne({ id }, { $set: { shipment } });
    if (!result.matchedCount) throw new HttpError(404, 'Order not found.');
    res.json(shipment);
  });

  app.get('/api/admin/orders/:id/invoice', (req, res) => sendSalesInvoice(req.params.id, {}, res));

  app.get('/api/admin/offers', async (_req, res) => {
    const rows = await offers.find({ deletedAt: { $exists: false } }).sort({ startsAt: -1 }).toArray();
    res.json(rows.map(({ _id, ...offer }) => ({ code: _id, ...offer })));
  });

  app.put('/api/admin/offers/:code', async (req, res) => {
    const code = schemas.offerCode.parse(req.params.code);
    if (code === defaultCoupon.code) {
      throw new HttpError(400, 'That code is reserved for the store coupon.');
    }
    const offer = schemas.offer.parse(req.body);
    if (offer.bogoProductId && !await products.findOne({ id: offer.bogoProductId })) {
      throw new HttpError(400, 'Choose an existing product for Buy 1 Get 1.');
    }
    const record = {
      ...offer,
      startsAt: new Date(offer.startsAt),
      endsAt: new Date(offer.endsAt),
    };
    try {
      await offers.updateOne({
        _id: code, winner: { $exists: false }, deletedAt: { $exists: false },
      }, { $set: record }, { upsert: true });
    } catch (error) {
      if (error.code === 11000) throw new HttpError(409, 'This offer code is already in use or belongs to a completed or deleted offer.');
      throw error;
    }
    res.json({ code, ...record });
  });

  app.delete('/api/admin/offers/:code', async (req, res) => {
    const code = schemas.offerCode.parse(req.params.code);
    await offers.updateOne(
      { _id: code, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date(), enabled: false } },
    );
    res.status(204).end();
  });

  app.post('/api/admin/offers/:code/draw', async (req, res) => {
    const code = schemas.offerCode.parse(req.params.code);
    const offer = await offers.findOne({ _id: code, deletedAt: { $exists: false } });
    if (!offer) throw new HttpError(404, 'Offer not found.');
    if (offer.winner) return res.json(offer.winner);
    if (!offer.drawEnabled || offer.endsAt > new Date()) {
      throw new HttpError(409, 'Enable the draw and wait until the offer ends.');
    }

    const entrants = orders.aggregate([
      { $match: {
        coupon: new RegExp(`^${code}$`, 'i'),
        date: { $gte: offer.startsAt.toISOString(), $lt: offer.endsAt.toISOString() },
        customerId: { $type: 'objectId' },
        status: { $in: ['Order requested', 'Confirmed', 'Shipped', 'Delivered'] },
        payment: 'Razorpay',
        paymentTestMode: false,
        gatewayPaymentId: { $type: 'string' },
        refundedPaise: { $in: [null, 0] },
      } },
      { $sort: { date: 1, id: 1 } },
      { $group: {
        _id: '$customerId',
        orderId: { $first: '$id' },
        name: { $first: '$name' },
      } },
    ]);
    // Sample each account with equal probability without holding every entrant in memory.
    let selected;
    let entrantCount = 0;
    for await (const entrant of entrants) {
      if (randomInt(++entrantCount) === 0) selected = entrant;
    }
    if (!selected) throw new HttpError(409, 'No eligible paid customers used this offer.');

    const winner = {
      name: selected.name,
      orderId: selected.orderId,
      entrantCount,
      selectedAt: new Date(),
    };
    const saved = await offers.findOneAndUpdate({
      _id: code,
      drawEnabled: true,
      startsAt: offer.startsAt,
      endsAt: offer.endsAt,
      winner: { $exists: false },
      deletedAt: { $exists: false },
    }, { $set: { winner } }, { returnDocument: 'after' });
    if (saved) return res.json(saved.winner);

    const current = await offers.findOne({ _id: code, deletedAt: { $exists: false } });
    if (current?.winner) return res.json(current.winner);
    throw new HttpError(409, 'The offer was updated. Review the schedule and try again.');
  });

  app.get('/api/admin/records', async (_req, res) => {
    const [orderRows, bookingRows] = await Promise.all([
      orders.find({}, noId).sort({ date: -1 }).toArray(),
      bookings.find({}, noId).sort({ date: -1 }).toArray(),
    ]);
    res.json({ orders: orderRows, bookings: bookingRows });
  });

  app.get('/api/admin/inventory', async (_req, res) => {
    res.json(await products.find({}, {
      projection: { _id: 0, id: 1, name: 1, part: 1, model: 1, brand: 1, stock: 1, reserved: 1, lowStockThreshold: 1, lastReceivedOn: 1 },
    }).sort({ name: 1 }).toArray());
  });

  app.get('/api/admin/inventory/:id/history', async (req, res) => {
    const id = schemas.slug.parse(req.params.id);
    const product = await products.findOne({ id }, { projection: { stockHistory: 1 } });
    if (!product) throw new HttpError(404, 'Product not found.');
    res.json((product.stockHistory || []).reverse());
  });

  app.post('/api/admin/inventory/:id/stock', async (req, res) => {
    const id = schemas.slug.parse(req.params.id);
    const { quantity, reason, receivedOn } = z.object({
      quantity: z.number().int().min(1).max(100000),
      reason: z.string().trim().min(1).max(160),
      receivedOn: stockArrivalDate.optional(),
    }).parse(req.body);
    const result = await products.updateOne({ id, stock: { $lte: 100000 - quantity } }, {
      $inc: { stock: quantity },
      ...(receivedOn && { $max: { lastReceivedOn: receivedOn } }),
      $push: stockHistoryEntry({ type: 'Stock added', availableChange: quantity, reason, ...(receivedOn && { receivedOn }) }),
    });
    if (!result.matchedCount) throw new HttpError(409, 'Product is unavailable or the stock limit would be exceeded.');
    res.sendStatus(204);
  });

  app.patch('/api/admin/inventory/:id/threshold', async (req, res) => {
    const id = schemas.slug.parse(req.params.id);
    const { threshold } = z.object({ threshold: z.number().int().min(0).max(100000) }).parse(req.body);
    const result = await products.updateOne({ id }, { $set: { lowStockThreshold: threshold } });
    if (!result.matchedCount) throw new HttpError(404, 'Product not found.');
    res.sendStatus(204);
  });

  app.put('/api/admin/products/:id', async (req, res) => {
    const id = schemas.slug.parse(req.params.id);
    const product = schemas.product.parse(req.body);
    if (product.id !== id) throw new HttpError(400, 'Product ID does not match.');

    const expectedStock = z
      .number()
      .int()
      .min(0)
      .optional()
      .parse(req.body.expectedStock);
    const changes = { ...product };

    // Stock-only edits retain the existing photo; a new upload updates its cache version.
    if (req.body.photoUpload !== undefined) {
      changes.photo = schemas.productPhoto.parse(req.body.photoUpload);
      changes.photoVersion = randomBytes(8).toString('hex');
    }

    const existing = await products.findOne({ id }, { projection: { stock: 1 } });
    const previousStock = expectedStock ?? existing?.stock;
    const stockChange = product.stock - (previousStock ?? 0);
    const { matchedCount } = await products.updateOne(
      previousStock === undefined ? { id, stock: { $exists: false } } : { id, stock: previousStock },
      {
        $set: changes,
        ...(stockChange && { $push: stockHistoryEntry({ type: existing ? 'Stock edited' : 'Opening stock', availableChange: stockChange }) }),
      },
      { upsert: previousStock === undefined },
    );
    if (previousStock !== undefined && !matchedCount) {
      throw new HttpError(409, 'Inventory changed. Reload the product and try again.');
    }

    res.json(
      await products.findOne(
        { id },
        { projection: { _id: 0, reserved: 0, photo: 0, stockHistory: 0, lowStockThreshold: 0, lastReceivedOn: 0 } },
      ),
    );
  });

  app.delete('/api/admin/products/:id', async (req, res) => {
    const id = schemas.slug.parse(req.params.id);
    const removed = await products.deleteOne({
      id,
      reserved: { $not: { $gt: 0 } },
    });

    if (!removed.deletedCount && (await products.findOne({ id }))) {
      throw new HttpError(409, 'This product has reserved stock.');
    }

    res.status(204).end();
  });

  for (const [kind, schema] of Object.entries(schemas.catalogSettings)) {
    const path = '/api/admin/catalog/' + kind + '/:id';

    app.put(path, async (req, res) => {
      const id = schemas.slug.parse(req.params.id);
      const entry = schema.parse(req.body);

      if (kind === 'brands') {
        const current = await catalogSettings.findOne({ kind, id });
        if (
          current &&
          current.name !== entry.name &&
          (await products.findOne({ brand: current.name }))
        ) {
          throw new HttpError(
            409,
            'Reassign products using this brand before renaming it.',
          );
        }
      }

      await catalogSettings.updateOne(
        { kind, id },
        { $set: entry },
        { upsert: true },
      );
      res.json({ id, ...entry });
    });

    app.delete(path, async (req, res) => {
      const id = schemas.slug.parse(req.params.id);
      const entry = await catalogSettings.findOne({ kind, id });
      const used =
        entry &&
        (kind === 'categories'
          ? await products.findOne({ category: id })
          : kind === 'brands' && (await products.findOne({ brand: entry.name })));

      if (used) {
        throw new HttpError(
          409,
          'Reassign products using this record before deleting it.',
        );
      }

      await catalogSettings.deleteOne({ kind, id });
      res.status(204).end();
    });
  }

  for (const [name, collection, statuses] of [
    ['orders', orders, schemas.orderStatuses],
    ['repairs', bookings, schemas.repairStatuses],
  ]) {
    app.patch('/api/admin/' + name + '/:id', async (req, res) => {
      const id = z
        .string()
        .regex(/^(HE|REPAIR)-[A-F0-9]{24}$/)
        .parse(req.params.id);
      const status = z.enum(statuses).parse(req.body?.status);
      const updatedAt = new Date().toISOString();

      if (name === 'repairs') {
        const result = await collection.updateOne(
          { id },
          { $set: { status, updatedAt } },
        );
        if (!result.matchedCount) throw new HttpError(404, 'Record not found.');
      } else {
        const order = await orders.findOne({ id });
        if (!order) throw new HttpError(404, 'Record not found.');
        if (order.status === status) return res.json({ id, status });
        if (!orderTransitions[order.status]?.includes(status)) {
          throw new HttpError(409, 'This order cannot move to that status.');
        }
        if (order.gatewayPaymentId) {
          if (order.paymentTestMode && status === 'Confirmed') {
            throw new HttpError(409, 'Test payments cannot reserve real inventory.');
          }
          const fullyRefunded = order.refundedPaise >= order.total * 100;
          if (status === 'Cancelled' && !fullyRefunded) {
            throw new HttpError(409, 'Refund the payment in Razorpay before cancelling this order.');
          }
          if (fullyRefunded && ['Confirmed', 'Shipped'].includes(status)) {
            throw new HttpError(409, 'A refunded order cannot be fulfilled.');
          }
        }

        const reserve = status === 'Confirmed';
        const release =
          order.stockReserved && ['Cancelled', 'Shipped'].includes(status);

        if (reserve || release) {
          try {
            // Change the order and all affected inventory together to avoid partial reservations.
            await db.client.withSession(session =>
              session.withTransaction(async () => {
                const update = await orders.updateOne(
                  { id, status: order.status },
                  { $set: { status, updatedAt, stockReserved: reserve,
                    ...(reserve && !order.paymentTestMode && { salesInvoice: makeSalesInvoice(order, updatedAt) }) },
                    $push: { statusHistory: { status, date: updatedAt } } },
                  { session },
                );
                if (!update.matchedCount) {
                  throw new HttpError(409, 'The order changed. Reload and try again.');
                }

                for (const { product, quantity } of order.items) {
                  const filter = reserve
                    ? { id: product.id, stock: { $gte: quantity } }
                    : { id: product.id, reserved: { $gte: quantity } };
                  const increment = reserve
                    ? { stock: -quantity, reserved: quantity }
                    : {
                        reserved: -quantity,
                        ...(status === 'Cancelled' ? { stock: quantity } : {}),
                      };
                  const productUpdate = await products.updateOne(
                    filter,
                    {
                      $inc: increment,
                      $push: stockHistoryEntry({
                        type: reserve ? 'Order confirmed' : 'Order ' + status.toLowerCase(),
                        availableChange: increment.stock ?? 0,
                        reservedChange: increment.reserved,
                        orderId: id,
                      }),
                    },
                    { session },
                  );

                  if (!productUpdate.matchedCount) {
                    throw new HttpError(
                      409,
                      'Inventory changed for ' + product.name + '.',
                    );
                  }
                }
              }),
            );
          } catch (error) {
            if (error.code === 20) {
              throw new HttpError(
                503,
                'Stock reservation requires MongoDB Atlas or a replica set.',
              );
            }

            throw error;
          }
        } else {
          const update = await orders.updateOne(
            { id, status: order.status },
            { $set: { status, updatedAt },
              $push: { statusHistory: { status, date: updatedAt } } },
          );
          if (!update.matchedCount) {
            throw new HttpError(409, 'The order changed. Reload and try again.');
          }
        }
      }

      res.json({ id, status });
    });
  }

  app.use('/api', (_req, res) =>
    res.status(404).json({ error: 'API route not found.' }),
  );

  const dist = resolve(config.dist || 'dist');
  if (existsSync(resolve(dist, 'index.html'))) {
    app.use(express.static(dist, { index: 'index.html', maxAge: 0 }));
    app.use((req, res, next) => {
      if (
        req.method !== 'GET' ||
        !req.accepts('html') ||
        req.path.startsWith('/assets/')
      ) {
        return next();
      }

      // Serve the app shell only for HTML navigation, not API or static asset requests.
      res.sendFile(resolve(dist, 'index.html'));
    });
  }

  app.use((error, _req, res, _next) => {
    if (error instanceof PaymentGatewayError) {
      return res.status(502).json({ error: error.message });
    }
    if (error instanceof ZodError) {
      return res
        .status(400)
        .json({
          error: error.issues
            .map(issue =>
              [issue.path.join('.'), issue.message].filter(Boolean).join(': '),
            )
            .join(' | '),
        });
    }

    if (error instanceof HttpError) {
      return res.status(error.status).json({ error: error.message });
    }

    if (error.status === 400 || error.status === 413) {
      return res
        .status(error.status)
        .json({ error: 'Invalid or oversized request.' });
    }

    console.error('API error:', error.name, error.code || '');
    res.status(500).json({ error: 'The server could not complete the request.' });
  });

  return app;
}

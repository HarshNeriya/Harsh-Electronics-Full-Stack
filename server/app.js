import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { ZodError, z } from 'zod';

import { brands, catalog, categories } from '../src/data/catalog.js';
import { adminAuth } from './auth.js';
import {
  findSessionCustomer,
  initializeCustomerAuth,
  mountCustomerAuth,
} from './customerAuth.js';
import * as schemas from './schemas.js';

const noId = { projection: { _id: 0 } };
const coupons = [{ code: 'HARSH10', percent: 10 }];

const publicOrder = record => ({
  id: record.id,
  items: record.items,
  subtotal: record.subtotal,
  discount: record.discount,
  total: record.total,
  status: record.status,
  date: record.date,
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
    products.createIndex({ id: 1 }, { unique: true }),
    products.createIndex({ name: 1 }),
    products.createIndex({ category: 1 }),
    products.createIndex({ brand: 1 }),
    catalogSettings.createIndex({ kind: 1, id: 1 }, { unique: true }),
    orders.createIndex({ id: 1 }, { unique: true }),
    orders.createIndex({ requestId: 1 }, { unique: true }),
    orders.createIndex({ date: -1 }),
    orders.createIndex({ customerId: 1, date: -1 }),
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
  const auth = adminAuth(config);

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

  const smallJson = express.json({ limit: '128kb' });
  const photoJson = express.json({ limit: '3mb' });
  app.use('/api', (req, res, next) => {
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
    const [productRows, settings] = await Promise.all([
      products
        .find({}, { projection: { _id: 0, reserved: 0, photo: 0 } })
        .sort({ name: 1 })
        .toArray(),
      catalogSettings.find({}, noId).sort({ name: 1, id: 1 }).toArray(),
    ]);
    const groups = { categories: [], brands: [], banners: [] };

    for (const { kind, ...row } of settings) groups[kind]?.push(row);
    res.json({ products: productRows, coupons, ...groups });
  });

  app.post('/api/orders', submissions, async (req, res) => {
    const input = schemas.order.parse(req.body);
    const customer = await findSessionCustomer(db, req);
    const customerId = customer?._id;

    function reply(record, status) {
      // Do not let a request ID reveal an order created in another session.
      if (String(record.customerId ?? '') !== String(customerId ?? '')) {
        throw new HttpError(
          409,
          'This request belongs to a different checkout session.',
        );
      }

      return res.status(status).json(publicOrder(record));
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
    const selectedCoupon = coupons.find(
      item => item.code === input.coupon.toUpperCase(),
    );
    if (input.coupon && !selectedCoupon) {
      throw new HttpError(400, 'That coupon is unavailable.');
    }

    const discount = Math.round(
      (subtotal * (selectedCoupon?.percent || 0)) / 100,
    );
    const record = await insertOnce(orders, {
      ...input,
      ...(customerId ? { customerId } : {}),
      id: reference('HE'),
      items,
      subtotal,
      discount,
      total: subtotal - discount,
      status: 'Order requested',
      date: new Date().toISOString(),
    });

    reply(record, 201);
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
            date: 1,
          },
        },
      )
      .sort({ date: -1 })
      .toArray();

    res.json({ orders: records.map(publicOrder) });
  });

  app.get('/api/orders/:id', async (req, res) => {
    const id = z.string().regex(/^HE-[A-F0-9]{24}$/).parse(req.params.id);
    const record = await orders.findOne(
      { id },
      { projection: { _id: 0, id: 1, status: 1, date: 1 } },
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

  app.get('/api/admin/records', async (_req, res) => {
    const [orderRows, bookingRows] = await Promise.all([
      orders.find({}, noId).sort({ date: -1 }).toArray(),
      bookings.find({}, noId).sort({ date: -1 }).toArray(),
    ]);
    res.json({ orders: orderRows, bookings: bookingRows });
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

    const { matchedCount } = await products.updateOne(
      expectedStock === undefined ? { id } : { id, stock: expectedStock },
      { $set: changes },
      { upsert: expectedStock === undefined },
    );
    if (expectedStock !== undefined && !matchedCount) {
      throw new HttpError(409, 'Inventory changed. Reload the product and try again.');
    }

    res.json(
      await products.findOne(
        { id },
        { projection: { _id: 0, reserved: 0, photo: 0 } },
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
                  { $set: { status, updatedAt, stockReserved: reserve } },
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
                    { $inc: increment },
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
            { $set: { status, updatedAt } },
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

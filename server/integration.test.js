import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';

import { MongoClient, ObjectId } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';

import { createApp, initialize } from './app.js';

test(
  'MongoDB-backed catalog, order and repair flows',
  { timeout: 420000 },
  async t => {
    const temporary = process.env.MONGODB_TEST_URI
      ? null
      : await MongoMemoryReplSet.create({
          binary: { version: '8.0.10' },
          replSet: { count: 1 },
        });
    t.after(() => temporary?.stop());

    const client = new MongoClient(
      process.env.MONGODB_TEST_URI || temporary.getUri(),
    );
    t.after(() => client.close());
    await client.connect();

    const db = client.db('he_integration_' + randomUUID().replaceAll('-', ''));
    const password = randomUUID();
    const config = {
      password,
      secret: randomUUID() + randomUUID(),
      secure: false,
    };
    await initialize(db);

    async function listen() {
      const server = createApp(db, config).listen(0, '127.0.0.1');
      await once(server, 'listening');
      t.after(() => new Promise(resolve => server.close(resolve)));
      return 'http://127.0.0.1:' + server.address().port + '/api';
    }

    let url = await listen();
    let cookie = '';
    let checkoutCookie = '';

    async function call(
      path,
      { method = 'GET', body, admin = false, origin, customerCookie = checkoutCookie } = {},
    ) {
      const response = await fetch(url + path, {
        method,
        headers: {
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...(admin || customerCookie
            ? { cookie: admin ? cookie : customerCookie }
            : {}),
          ...(origin ? { origin } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = response.status === 204 ? null : await response.json();

      return { status: response.status, data, headers: response.headers };
    }

    const initial = await call('/catalog');
    const customer = {
      name: 'Session Test',
      email: 'SESSION@example.invalid',
      password: 'example-customer-password',
    };
    const registration = await call('/customer/register', {
      method: 'POST',
      body: customer,
    });
    assert.equal(registration.status, 201);
    assert.equal(registration.data.account.email, 'session@example.invalid');
    assert.equal(registration.data.account.passwordHash, undefined);
    assert.match(registration.headers.get('set-cookie'), /HttpOnly/);
    assert.equal(
      (
        await call('/customer/register', {
          method: 'POST',
          body: customer,
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await call('/customer/session', {
          method: 'POST',
          body: { ...customer, password: 'incorrect' },
        })
      ).status,
      401,
    );

    const customerRequest = (method, sessionCookie) =>
      fetch(url + '/customer/session', {
        method,
        headers: { cookie: sessionCookie },
      });
    const initialCookie = registration.headers.get('set-cookie').split(';')[0];
    assert.equal(
      (await (await customerRequest('GET', initialCookie)).json()).account.id,
      registration.data.account.id,
    );

    const storedCustomer = await db
      .collection('customers')
      .findOne({ email: 'session@example.invalid' });
    assert.equal(storedCustomer.password, undefined);
    assert.match(storedCustomer.passwordHash, /^[a-f0-9]{128}$/);
    await db
      .collection('customerSessions')
      .updateOne(
        { customerId: storedCustomer._id },
        { $set: { expiresAt: new Date(0) } },
      );
    assert.equal(
      (await (await customerRequest('GET', initialCookie)).json()).account,
      null,
    );

    const customerLogin = await call('/customer/session', {
      method: 'POST',
      body: customer,
    });
    assert.equal(customerLogin.status, 200);
    const loggedInCookie = customerLogin.headers.get('set-cookie').split(';')[0];
    assert.equal(
      (await customerRequest('DELETE', loggedInCookie)).status,
      204,
    );
    assert.equal(
      (await (await customerRequest('GET', loggedInCookie)).json()).account,
      null,
    );

    assert.equal(initial.data.products.length, 32);
    assert.equal((await call('/admin/records')).status, 401);
    const signIn = await call('/session', {
      method: 'POST',
      body: { password },
    });
    cookie = signIn.headers.get('set-cookie').split(';')[0];
    assert.equal(signIn.status, 200);
    assert.match(signIn.headers.get('set-cookie'), /HttpOnly/);

    assert.equal(
      (
        await call('/admin/catalog/banners/test-banner', {
          method: 'PUT',
          body: { name: 'Test banner', detail: 'Shop TV parts' },
          admin: true,
        })
      ).status,
      200,
    );
    assert.equal((await call('/catalog')).data.banners[0].name, 'Test banner');
    assert.ok(initial.data.categories.some(row => row.id === 'led-boards'));

    const part = initial.data.products.find(item => item.id === 'remote');
    const newProduct = {
      ...part,
      id: 'part-0123abcd',
      name: 'New test remote',
      part: 'TEST-RC-01',
    };
    const added = await call('/admin/products/' + newProduct.id, {
      method: 'PUT',
      body: newProduct,
      admin: true,
    });
    assert.equal(added.status, 200);
    assert.deepEqual(
      (await call('/catalog')).data.products.find(
        item => item.id === newProduct.id,
      ),
      newProduct,
    );

    const adjusted = { ...part, price: 450, original: 500, stock: 3 };
    assert.equal(
      (
        await call('/admin/products/remote', {
          method: 'PUT',
          body: adjusted,
          admin: true,
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await call('/admin/products/remote', {
          method: 'PUT',
          body: adjusted,
          origin: 'https://other.example',
          admin: true,
        })
      ).status,
      403,
    );

    const sample = {
      requestId: randomUUID(),
      name: 'Demo Customer',
      phone: '0000000000',
      email: 'example@example.invalid',
      address: 'Example only',
      payment: 'Cash on Delivery',
      coupon: 'HARSH10',
      items: [{ id: 'remote', quantity: 2 }],
      total: 1,
    };
    const storeCustomer = await call('/customer/register', {
      method: 'POST', body: { ...customer, email: 'checkout@example.invalid' },
    });
    assert.equal(storeCustomer.status, 201);
    checkoutCookie = storeCustomer.headers.get('set-cookie').split(';')[0];
    const created = await call('/orders', { method: 'POST', body: sample });
    const savedOrder = await db.collection('orders').findOne({ id: created.data.id });
    assert.ok(savedOrder.customerId);
    assert.equal(savedOrder.customerAccount.email, 'checkout@example.invalid');
    assert.equal(savedOrder.appliedOffer.code, 'HARSH10');
    assert.equal(savedOrder.appliedOffer.discount, savedOrder.discount);
    assert.equal(created.status, 201);
    assert.equal(created.data.total, 810);
    assert.equal(created.data.email, undefined);
    const retry = await call('/orders', { method: 'POST', body: sample });
    assert.equal(retry.data.id, created.data.id);
    assert.equal(await db.collection('orders').countDocuments(), 1);
    assert.equal(
      (
        await call('/orders', {
          method: 'POST',
          body: {
            ...sample,
            requestId: randomUUID(),
            items: [{ id: 'remote', quantity: 4 }],
          },
        })
      ).status,
      409,
    );

    const preferredDate = new Date(Date.now() + 3 * 86400000)
      .toISOString()
      .slice(0, 10);
    const input = {
      requestId: randomUUID(),
      name: 'Demo Repair',
      phone: '0000000000',
      brand: 'LG',
      model: '43LM5600',
      type: 'LED',
      size: '43 inches',
      problem: 'No power',
      address: 'Example only',
      date: preferredDate,
    };
    const booking = await call('/repairs', { method: 'POST', body: input });
    assert.equal(booking.status, 201);
    assert.equal(booking.data.preferredDate, preferredDate);

    const list = await call('/admin/records', { admin: true });
    assert.equal(list.data.orders[0].address, 'Example only');
    assert.equal(list.data.bookings[0].model, input.model);
    assert.equal(
      (
        await call('/admin/repairs/' + booking.data.id, {
          method: 'PATCH',
          admin: true,
          body: { status: 'Scheduled' },
        })
      ).status,
      200,
    );

    const competing = await call('/orders', {
      method: 'POST',
      body: { ...sample, requestId: randomUUID() },
    });
    const statuses = await Promise.all(
      [created, competing].map(order =>
        call('/admin/orders/' + order.data.id, {
          method: 'PATCH',
          admin: true,
          body: { status: 'Confirmed' },
        }),
      ),
    );
    assert.deepEqual(
      statuses.map(result => result.status).sort(),
      [200, 409],
    );

    const confirmed = statuses[0].status === 200 ? created : competing;
    const inventoryPath = '/admin/inventory';
    const inventoryRemote = async () => {
      const result = await call(inventoryPath, { admin: true });
      assert.equal(result.status, 200);
      return result.data.find(row => row.id === 'remote');
    };
    assert.equal((await call(inventoryPath)).status, 401);
    const reservedRemote = await inventoryRemote();
    assert.equal(reservedRemote.stock, 1);
    assert.equal(reservedRemote.reserved, 2);
    const invoicePath = '/customer/orders/' + confirmed.data.id + '/invoice';
    assert.equal((await call(invoicePath, { customerCookie: '' })).status, 401);
    const unrelated = await call('/customer/register', {
      method: 'POST', body: { ...customer, email: 'invoice-other@example.invalid' },
    });
    const unrelatedCookie = unrelated.headers.get('set-cookie').split(';')[0];
    assert.equal((await call(invoicePath, { customerCookie: unrelatedCookie })).status, 404);
    const invoiceLogin = await call('/customer/session', {
      method: 'POST', body: { email: 'checkout@example.invalid', password: customer.password },
    });
    assert.equal(invoiceLogin.status, 200);
    const invoiceCookie = invoiceLogin.headers.get('set-cookie').split(';')[0];
    const invoice = await call(invoicePath, { customerCookie: invoiceCookie });
    assert.equal(invoice.status, 200);
    assert.equal(invoice.data.total, confirmed.data.total);
    assert.equal(invoice.data.number, 'HE-INV-' + confirmed.data.id.slice(3));
    assert.equal(invoice.data.gst, undefined);
    const adminInvoice = await call('/admin/orders/' + confirmed.data.id + '/invoice', { admin: true });
    assert.deepEqual(adminInvoice.data, invoice.data);
    const itemPath = '/customer/item-feedback';
    const itemBody = { orderId: confirmed.data.id, productId: 'remote', kind: 'Return', detail: 'Incorrect fit' };
    const submitItem = (body, customerCookie = invoiceCookie) =>
      call(itemPath, { method: 'POST', customerCookie, body });
    assert.equal((await submitItem(itemBody)).status, 403);
    const deliveredId = 'HE-' + randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase();
    await db.collection('orders').insertOne({
      ...savedOrder, _id: new ObjectId(), id: deliveredId, requestId: randomUUID(), status: 'Delivered',
    });
    itemBody.orderId = deliveredId;
    assert.equal((await submitItem(itemBody, unrelatedCookie)).status, 403);
    const request = await submitItem(itemBody);
    assert.equal(request.status, 201);
    assert.equal((await submitItem(itemBody)).status, 409);
    assert.equal((await submitItem({ ...itemBody, kind: 'Warranty' })).status, 201);
    const decision = '/admin/item-feedback/' + request.data._id;
    assert.equal((await call(decision, { method: 'PATCH', admin: true, body: { status: 'Approved' } })).status, 200);
    const historyFeedback = (await call('/customer/orders', { customerCookie: invoiceCookie })).data.feedback;
    assert.equal(historyFeedback.find(entry => entry.kind === 'Return').status, 'Approved');
    const review = await submitItem({ ...itemBody, kind: 'Review', rating: 4,
      photo: { type: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' } });
    assert.equal(review.status, 201);
    const publicReview = (await call('/products/remote/reviews')).data[0];
    assert.equal(publicReview.orderId, undefined);
    assert.equal(publicReview.hasPhoto, true);
    assert.equal((await fetch(url + '/reviews/' + publicReview._id + '/photo')).status, 200);
    await db.collection('orders').deleteOne({ id: deliveredId });
    assert.equal(
      (await call('/catalog')).data.products.find(
        product => product.id === 'remote',
      ).stock,
      1,
    );
    assert.equal(
      (await call('/admin/products/remote', { method: 'DELETE', admin: true }))
        .status,
      409,
    );
    assert.equal(
      (
        await call('/admin/orders/' + confirmed.data.id, {
          method: 'PATCH',
          admin: true,
          body: { status: 'Cancelled' },
        })
      ).status,
      200,
    );
    assert.equal(
      (await call('/catalog')).data.products.find(
        product => product.id === 'remote',
      ).stock,
      3,
    );
    const releasedRemote = await inventoryRemote();
    assert.equal(releasedRemote.reserved, 0);
    assert.equal((await call(inventoryPath + '/remote/threshold', {
      method: 'PATCH', admin: true, body: { threshold: 4 },
    })).status, 204);
    assert.equal((await inventoryRemote()).lowStockThreshold, 4);
    assert.equal((await call(inventoryPath + '/remote/stock', {
      method: 'POST', admin: true, body: { quantity: 2, reason: 'Test delivery', receivedOn: '2025-01-10' },
    })).status, 204);
    assert.equal((await inventoryRemote()).stock, 5);
    const stockHistory = await call(inventoryPath + '/remote/history', { admin: true });
    assert.equal((await inventoryRemote()).lastReceivedOn, '2025-01-10');
    assert.equal(stockHistory.data[0].receivedOn, '2025-01-10');
    assert.deepEqual(stockHistory.data.slice(0, 3).map(({ type, availableChange, reservedChange }) =>
      [type, availableChange, reservedChange]), [
      ['Stock added', 2, 0], ['Order cancelled', 2, -2], ['Order confirmed', -2, 2],
    ]);
    assert.equal(
      (await call('/admin/products/remote', { method: 'DELETE', admin: true }))
        .status,
      204,
    );

    await initialize(db);
    url = await listen();
    const records = await call('/admin/records', { admin: true });
    assert.equal(records.data.bookings[0].status, 'Scheduled');
    assert.equal(
      records.data.orders.find(order => order.id === confirmed.data.id).status,
      'Cancelled',
    );
    assert.equal(
      (await call('/catalog')).data.products.some(
        product => product.id === 'remote',
      ),
      false,
    );

    const tracked = await call('/orders/' + confirmed.data.id);
    assert.deepEqual(Object.keys(tracked.data).sort(), ['date', 'id', 'status']);
    assert.equal(tracked.data.status, 'Cancelled');
    const shipmentPath = '/admin/orders/' + confirmed.data.id + '/shipment';
    const shipment = { courier: 'Example Courier', awb: 'TEST-1234', trackingUrl: 'https://courier.example.invalid/track/TEST-1234' };
    assert.equal((await call(shipmentPath, { method: 'PUT', body: shipment })).status, 401);
    assert.equal((await call(shipmentPath, {
      method: 'PUT', admin: true, body: { ...shipment, trackingUrl: 'javascript:alert(1)' },
    })).status, 400);
    assert.equal((await call(shipmentPath, { method: 'PUT', admin: true, body: shipment })).status, 200);
    assert.deepEqual((await call('/orders/' + confirmed.data.id)).data, { ...tracked.data, shipment });

    const firstCustomer = await call('/customer/session', {
      method: 'POST',
      body: customer,
    });
    const secondCustomer = await call('/customer/register', {
      method: 'POST',
      body: { ...customer, email: 'other@example.invalid' },
    });
    const firstCookie = firstCustomer.headers.get('set-cookie').split(';')[0];
    const secondCookie = secondCustomer.headers.get('set-cookie').split(';')[0];
    const history = '/customer/orders';
    assert.equal((await call(history)).status, 401);

    const checkout = {
      ...sample,
      email: customer.email,
      items: [{ id: 'bn94-15331a', quantity: 1 }],
    };
    const firstInput = { ...checkout, requestId: randomUUID() };
    const firstOrder = await call('/orders', {
      method: 'POST',
      body: firstInput,
      customerCookie: firstCookie,
    });
    const secondOrder = await call('/orders', {
      method: 'POST',
      body: {
        ...checkout,
        requestId: randomUUID(),
        customerId: registration.data.account.id,
      },
      customerCookie: secondCookie,
    });
    assert.equal(firstOrder.status, 201);
    assert.equal(secondOrder.status, 201);
    assert.equal(
      (
        await call('/orders', {
          method: 'POST',
          body: firstInput,
          customerCookie: secondCookie,
        })
      ).status,
      409,
    );

    const guestOrder = await call('/orders', {
      method: 'POST',
      customerCookie: '',
      body: { ...checkout, requestId: randomUUID() },
    });
    assert.equal(guestOrder.status, 401);
    const firstHistory = await call(history, { customerCookie: firstCookie });
    const secondHistory = await call(history, { customerCookie: secondCookie });
    assert.deepEqual(
      firstHistory.data.orders.map(order => order.id),
      [firstOrder.data.id],
    );
    assert.deepEqual(
      secondHistory.data.orders.map(order => order.id),
      [secondOrder.data.id],
    );
    assert.equal(firstHistory.data.orders[0].email, undefined);
    assert.equal(firstHistory.data.orders[0].address, undefined);

    const onlineInput = { ...checkout, requestId: randomUUID(), payment: 'Razorpay' };
    const submitOnline = () => call('/orders', {
      method: 'POST', body: onlineInput, customerCookie: firstCookie,
    });
    assert.equal((await submitOnline()).status, 503);

    let amount;
    let paymentStatus = 'authorized';
    let refundedPaise = 0;
    let gatewayOrders = 0;
    const keySecret = randomUUID();
    const webhookSecret = randomUUID();
    const sign = (secret, body) => createHmac('sha256', secret).update(body).digest('hex');
    config.razorpay = {
      keyId: 'rzp_test_placeholder',
      keySecret,
      webhookSecret,
      fetcher: async (endpoint, options) => {
        if (endpoint.endsWith('/orders')) {
          const body = JSON.parse(options.body);
          amount = body.amount;
          assert.equal(body.currency, 'INR');
          assert.equal(amount, 233900);
          gatewayOrders += 1;
          return Response.json({ id: 'order_RazorpayTest', amount, currency: 'INR' });
        }
        assert.match(endpoint, /\/payments\/pay_RazorpayTest$/);
        return Response.json({
          id: 'pay_RazorpayTest', order_id: 'order_RazorpayTest', amount,
          currency: 'INR', status: paymentStatus, amount_refunded: refundedPaise,
        });
      },
    };
    url = await listen();
    assert.deepEqual((await call('/payments/config')).data, { online: true, testMode: true });
    const pending = await submitOnline();
    assert.equal(pending.status, 201);
    assert.equal(pending.data.status, 'Awaiting payment');
    assert.equal(pending.data.checkout.amount, amount);
    assert.deepEqual((await submitOnline()).data.checkout, pending.data.checkout);
    assert.equal(gatewayOrders, 1);

    const proof = {
      requestId: onlineInput.requestId,
      razorpay_order_id: 'order_RazorpayTest',
      razorpay_payment_id: 'pay_RazorpayTest',
      razorpay_signature: sign(keySecret, 'order_RazorpayTest|pay_RazorpayTest'),
    };
    const verify = (body, customerCookie = firstCookie) =>
      call('/payments/razorpay/verify', { method: 'POST', body, customerCookie });
    assert.equal((await verify(proof, secondCookie)).status, 404);
    assert.equal((await verify({ ...proof, razorpay_signature: '0'.repeat(64) })).status, 400);
    assert.equal((await verify(proof)).status, 202);

    const webhook = (event, payload, secret = webhookSecret) => {
      const body = JSON.stringify({ event, payload });
      return fetch(url + '/payments/razorpay/webhook', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-razorpay-signature': sign(secret, body),
        },
        body,
      });
    };
    const captured = { payment: { entity: { id: 'pay_RazorpayTest' } } };
    paymentStatus = 'captured';
    assert.equal((await webhook('payment.captured', captured, keySecret)).status, 400);
    assert.equal((await webhook('payment.captured', captured)).status, 204);
    assert.equal((await webhook('payment.captured', captured)).status, 204);
    const paid = await verify(proof);
    assert.equal(paid.data.paymentStatus, 'paid');
    assert.equal(paid.data.status, 'Order requested');
    assert.equal((await submitOnline()).data.checkout, undefined);
    assert.equal((await call(history, { customerCookie: firstCookie })).data.orders
      .find(order => order.id === pending.data.id).paymentStatus, 'paid');

    paymentStatus = 'refunded';
    refundedPaise = amount;
    const refund = { refund: { entity: { payment_id: 'pay_RazorpayTest' } } };
    assert.equal((await webhook('refund.processed', refund)).status, 204);
    assert.equal((await submitOnline()).data.refundedAmount, 2339);

    const offerPath = '/admin/offers/FLASH20';
    const now = Date.now();
    const time = offset => new Date(now + offset).toISOString();
    const campaign = {
      title: 'Flash deals on TV parts',
      description: 'Save 20 percent during the sale.',
      percent: 20,
      startsAt: time(60_000),
      endsAt: time(120_000),
      enabled: false,
    };
    const saveOffer = (updates = {}, admin = true) => call(offerPath, {
      method: 'PUT', admin, body: { ...campaign, ...updates },
    });
    const offerProduct = await db.collection('products').findOne({
      stock: { $gte: 1 },
      $or: [{ reserved: 0 }, { reserved: { $exists: false } }],
    });
    assert.ok(offerProduct);
    const offerOrder = () => call('/orders', {
      method: 'POST',
      customerCookie: firstCookie,
      body: {
        ...sample, requestId: randomUUID(), coupon: 'FLASH20',
        items: [{ id: offerProduct.id, quantity: 1 }],
      },
    });
    const hasPublicOffer = async () =>
      (await call('/catalog')).data.offers.some(offer => offer.code === 'FLASH20');
    assert.equal((await saveOffer({}, false)).status, 401);
    assert.equal((await saveOffer({ endsAt: time(0) })).status, 400);
    assert.equal((await saveOffer()).status, 200);
    assert.equal(await hasPublicOffer(), false);
    assert.equal((await saveOffer({ enabled: true })).status, 200);
    assert.equal(await hasPublicOffer(), true);
    const early = await offerOrder();
    assert.equal(early.status, 409);
    assert.match(early.data.error, /coupon is unavailable/);
    assert.equal((await saveOffer({ enabled: true, startsAt: time(-60_000) })).status, 200);
    const discounted = await offerOrder();
    assert.equal(discounted.status, 201, discounted.data.error);
    assert.equal(discounted.data.discount, Math.round(discounted.data.subtotal * 0.2));
    assert.equal((await saveOffer({
      enabled: true, startsAt: time(-60_000), endsAt: time(-30_000),
    })).status, 200);
    assert.equal(await hasPublicOffer(), false);
    const expired = await offerOrder();
    assert.equal(expired.status, 409);
    assert.match(expired.data.error, /coupon is unavailable/);

    const draw = (admin = true) => call(offerPath + '/draw', { method: 'POST', admin, body: {} });
    assert.equal((await draw(false)).status, 401);
    assert.equal((await saveOffer({ drawEnabled: true, enabled: true })).status, 200);
    assert.match((await draw()).data.error, /wait until the offer ends/);
    assert.equal((await saveOffer({
      drawEnabled: true, enabled: true, startsAt: time(-60_000), endsAt: time(-30_000),
    })).status, 200);
    assert.match((await draw()).data.error, /No eligible/);

    const eligibleAccount = new ObjectId();
    const paidEntry = {
      coupon: 'flash20',
      date: time(-45_000),
      payment: 'Razorpay',
      paymentTestMode: false,
      refundedPaise: 0,
      status: 'Confirmed',
      name: 'Paid customer',
    };
    const entrants = [
      { customerId: eligibleAccount },
      { customerId: eligibleAccount, date: time(-40_000) },
      { customerId: new ObjectId(), paymentTestMode: true },
      { customerId: new ObjectId(), refundedPaise: 100 },
      { customerId: new ObjectId(), status: 'Cancelled' },
      { customerId: new ObjectId(), date: time(0) },
      {},
    ];
    await db.collection('orders').insertMany(entrants.map((entry, index) => ({
      ...paidEntry,
      ...entry,
      id: 'HE-DRAW-' + index,
      requestId: randomUUID(),
      gatewayPaymentId: 'pay_AwardFixture' + index,
    })));
    const results = await Promise.all([draw(), draw()]);
    assert.equal(results[0].status, 200);
    assert.equal(results[1].status, 200);
    assert.deepEqual(results[0].data, results[1].data);
    assert.equal(results[0].data.entrantCount, 1);
    assert.equal(results[0].data.orderId, 'HE-DRAW-0');
    assert.equal((await saveOffer()).status, 409);
    const adminOffers = await call('/admin/offers', { admin: true });
    assert.deepEqual(adminOffers.data.find(offer => offer.code === 'FLASH20').winner, results[0].data);

    assert.equal((await call(offerPath, { method: 'DELETE' })).status, 401);
    assert.equal((await call(offerPath, { method: 'DELETE', admin: true })).status, 204);
    assert.equal((await draw()).status, 404);
    assert.equal((await call('/admin/offers', { admin: true })).data.some(offer => offer.code === 'FLASH20'), false);
    assert.equal((await db.collection('offers').findOne({ _id: 'FLASH20' })).winner.orderId, 'HE-DRAW-0');
    assert.equal((await db.collection('orders').findOne({ id: discounted.data.id })).appliedOffer.code, 'FLASH20');

    const loginForSecurity = () => call('/customer/session', { method: 'POST', body: customer });
    const securitySession = await loginForSecurity();
    assert.equal(securitySession.status, 200);
    const securityCookie = securitySession.headers.get('set-cookie').split(';')[0];
    const changePassword = currentPassword => call('/customer/password', {
      method: 'POST', customerCookie: securityCookie,
      body: { currentPassword, newPassword: 'a-new-long-customer-password' },
    });
    assert.equal((await changePassword('incorrect')).status, 401);
    assert.equal((await changePassword(customer.password)).status, 204);
    assert.equal((await (await customerRequest('GET', securityCookie)).json()).account, null);
    assert.equal((await loginForSecurity()).status, 401);
    assert.equal((await call('/customer/session', {
      method: 'POST', body: { ...customer, password: 'a-new-long-customer-password' },
    })).status, 200);

    const mail = new Map();
    config.accountOrigin = 'https://shop.example.invalid';
    config.sendMail = async (_email, subject, body) => mail.set(subject, body);
    url = await listen();

    const adminLogin = supplied => call('/session', { method: 'POST', body: { password: supplied } });
    assert.equal((await call('/session')).data.authenticated, false);
    assert.equal((await call('/session', { admin: true })).data.authenticated, true);
    assert.equal((await adminLogin('incorrect')).status, 401);
    assert.equal((await adminLogin(password)).status, 200);

    const recoveryAccount = { ...customer, email: 'recovery@example.invalid' };
    const registered = await call('/customer/register', { method: 'POST', body: recoveryAccount });
    assert.equal(registered.status, 201);
    const recoveryCookie = registered.headers.get('set-cookie').split(';')[0];
    const tokenFromMail = (subject, key) => {
      const link = new URL(mail.get(subject).split('\n')[1]);
      assert.equal(link.origin, config.accountOrigin);
      return new URLSearchParams(link.hash.slice(1)).get(key);
    };
    const verifyToken = tokenFromMail('Verify your Harsh Electronics email', 'verify');
    const verifyEmail = () => call('/customer/verify-email', { method: 'POST', body: { token: verifyToken } });
    assert.equal((await verifyEmail()).status, 204);
    assert.equal((await verifyEmail()).status, 400);
    assert.equal((await call('/customer/session', { customerCookie: recoveryCookie })).data.account.emailVerified, true);

    const forgot = email => call('/customer/forgot-password', { method: 'POST', body: { email } });
    assert.deepEqual((await forgot(recoveryAccount.email)).data, (await forgot('unknown@example.invalid')).data);
    const resetToken = tokenFromMail('Reset your Harsh Electronics password', 'reset');
    const reset = () => call('/customer/reset-password', {
      method: 'POST', body: { token: resetToken, password: 'replacement-test-password' },
    });
    assert.equal((await reset()).status, 204);
    assert.equal((await reset()).status, 400);
    assert.equal((await call('/customer/session', { customerCookie: recoveryCookie })).data.account, null);
    assert.equal((await call('/customer/session', {
      method: 'POST', body: { ...recoveryAccount, password: 'replacement-test-password' },
    })).status, 200);

    await db.dropDatabase();
  },
);

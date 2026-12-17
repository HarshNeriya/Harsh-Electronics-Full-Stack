import { createHmac, timingSafeEqual } from 'node:crypto';

export class PaymentGatewayError extends Error {}

export function validSignature(message, signature, secret) {
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature || '')) return false;
  const expected = createHmac('sha256', secret).update(message).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

export function createRazorpay(config) {
  if (!config?.keyId || !config.keySecret || !config.webhookSecret) return null;
  const { keyId, keySecret, webhookSecret, fetcher = fetch } = config;
  const authorization = 'Basic ' + Buffer.from(keyId + ':' + keySecret).toString('base64');

  async function request(path, body) {
    try {
      const response = await fetcher('https://api.razorpay.com/v1' + path, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: authorization, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) return await response.json();
    } catch {
      // The storefront uses a recoverable message for provider and transport errors.
    }
    throw new PaymentGatewayError('Razorpay is temporarily unavailable. Try again shortly.');
  }

  return {
    keyId,
    testMode: keyId.startsWith('rzp_test_'),
    createOrder: (amount, receipt) =>
      request('/orders', { amount, currency: 'INR', receipt, partial_payment: false }),
    fetchPayment: id => request('/payments/' + encodeURIComponent(id)),
    verifyCheckout: (orderId, paymentId, signature) =>
      validSignature(orderId + '|' + paymentId, signature, keySecret),
    verifyWebhook: (body, signature) => validSignature(body, signature, webhookSecret),
  };
}

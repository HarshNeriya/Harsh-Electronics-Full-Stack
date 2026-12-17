let checkoutScript;

function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  checkoutScript ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error("Couldn’t load Razorpay Checkout. Please try again."));
    };
    document.head.append(script);
  }).catch((error) => {
    checkoutScript = undefined;
    throw error;
  });
  return checkoutScript;
}

export async function openRazorpay(checkout, fields) {
  await loadCheckout();
  return new Promise((resolve, reject) => {
    const payment = new window.Razorpay({
      key: checkout.key,
      amount: checkout.amount,
      currency: checkout.currency,
      order_id: checkout.orderId,
      name: "Harsh Electronics",
      description: "Order payment",
      prefill: { name: fields.name, email: fields.email, contact: fields.phone },
      handler: resolve,
      modal: {
        ondismiss: () => reject(new Error("Payment window closed. You can retry this order.")),
      },
    });
    payment.open();
  });
}

export async function paymentRequestId(details, accountId) {
  const bytes = new TextEncoder().encode(JSON.stringify([accountId, details]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const key = "he-payment-" + Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
  }
  return { id, forget: () => sessionStorage.removeItem(key) };
}

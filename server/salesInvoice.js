// A non-GST sales invoice. Values are copied from the server-priced order.
export function makeSalesInvoice(order, issuedAt) {
  return {
    number: 'HE-INV-' + order.id.slice(3),
    issuedAt,
    orderId: order.id,
    seller: {
      name: 'Harsh Electronics',
      address: 'Canara Bank ke Samne, BR Birla School Rd, near PF Office, Suraj Nagar, Katariya Choukha, Jodhpur, Rajasthan 342014',
    },
    buyer: { name: order.name, address: order.address, email: order.email },
    items: order.items.map(({ product, quantity }) => ({
      name: product.name, part: product.part, price: product.price, quantity,
    })),
    subtotal: order.subtotal,
    discount: order.discount || 0,
    total: order.total,
    paymentMethod: order.payment,
    paymentAtIssue: order.gatewayPaymentId && !order.paymentTestMode ? 'Received' : 'Not recorded as paid',
  };
}

export const invoiceStatuses = ['Confirmed', 'Shipped', 'Delivered'];

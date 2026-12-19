export function offerDiscount(offer, items, subtotal) {
  if (offer?.bogoProductId) {
    const item = items.find(({ product }) => product.id === offer.bogoProductId);
    return item ? Math.floor(item.quantity / 2) * item.product.price : 0;
  }
  return Math.round(subtotal * (offer?.percent || 0) / 100);
}

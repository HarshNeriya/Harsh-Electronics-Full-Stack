export default function StockLabel({ product, detail = false }) {
  const stock = Number(product.stock ?? 0);
  const low = stock > 0 && stock <= (product.lowStockThreshold ?? 2);
  const text = stock <= 0 ? "Out of stock" : low ? `Only ${stock} left` : "In stock";
  return (
    <span className={`stock${stock <= 0 ? " out" : low ? " low" : ""}`}>
      {text}{detail && !low ? " in demo catalog" : ""}
    </span>
  );
}

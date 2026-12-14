import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiHeart } from "react-icons/fi";
import { useStore } from "../context/StoreContext";
export default function ProductActions({ product: p, afterAction }) {
  const [qty, setQty] = useState(1);
  const { add, wishlist, toggleWish } = useStore();
  const navigate = useNavigate();
  return (
    <div className="actions purchase">
      <label>
        Quantity
        <select
          value={qty}
          disabled={!p.stock}
          onChange={(e) => setQty(Number(e.target.value))}
        >
          {Array.from(
            { length: Math.max(1, Math.min(20, p.stock)) },
            (_, i) => (
              <option key={i}>{i + 1}</option>
            ),
          )}
        </select>
      </label>
      <button
        className="button primary"
        disabled={!p.stock}
        onClick={() => {
          add(p, qty);
          afterAction?.();
        }}
      >
        Add to cart
      </button>
      <button
        className="button orange"
        disabled={!p.stock}
        onClick={() => {
          add(p, qty, { open: false });
          afterAction?.();
          navigate("/checkout/");
        }}
      >
        Buy now
      </button>
      <button
        className="icon-button"
        aria-label="Save to wishlist"
        aria-pressed={wishlist.includes(p.id)}
        onClick={() => toggleWish(p.id)}
      >
        <FiHeart />
      </button>
    </div>
  );
}

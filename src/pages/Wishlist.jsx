import { Link } from "react-router-dom";
import { FiHeart } from "react-icons/fi";
import { useStore } from "../context/StoreContext";
import PageTitle from "../components/PageTitle";
import ProductCard from "../components/ProductCard";
export default function Wishlist() {
  const { products, wishlist } = useStore();
  const saved = products.filter((p) => wishlist.includes(p.id));
  return (
    <div className="wrap">
      <PageTitle title="Wishlist" />
      {saved.length ? (
        <div className="products">
          {saved.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="empty">
          <FiHeart />
          <h2>Your wishlist is empty</h2>
          <Link className="button primary" to="/shop/">
            Browse products
          </Link>
        </div>
      )}
    </div>
  );
}

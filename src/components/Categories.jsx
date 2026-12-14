import { Link } from "react-router-dom";
import { useStore } from "../context/StoreContext";
import Media from "./Media";
export default function Categories() {
  const { categoryRows } = useStore();
  return (
    <section id="categories" className="section">
      <div className="section-title">
        <h2>Shop by category</h2>
        <Link to="/shop/">View all products</Link>
      </div>
      <div className="categories">
        {categoryRows.map((c) => (
          <Link
            className="category-card"
            key={c.id}
            to={"/category/" + c.id + "/"}
          >
            <Media tile={c.image ?? 1} />
            <strong>{c.name}</strong>
          </Link>
        ))}
      </div>
    </section>
  );
}

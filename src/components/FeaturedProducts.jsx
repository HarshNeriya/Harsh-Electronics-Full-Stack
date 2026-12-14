import { useState } from "react";
import { Link } from "react-router-dom";
import { SwiperSlide } from "swiper/react";
import CardCarousel from "./CardCarousel";
import { useStore } from "../context/StoreContext";
import ProductCard from "./ProductCard";
const tabs = [
  ["featured", "Featured Products"],
  ["bestseller", "Best Sellers"],
  ["fresh", "New Arrivals"],
  ["deals", "Special Offers"],
];
export default function FeaturedProducts({ deals = false }) {
  const [tab, setTab] = useState("featured");
  const { products } = useStore();
  const list = products.filter((p) =>
    deals || tab === "deals" ? p.price < p.original : p[tab],
  );
  return (
    <section className="section">
      <div className="section-title">
        <h2>{deals ? "Special deals" : "Featured products"}</h2>
        <Link to={deals ? "/shop/?deals=1" : "/shop/"}>
          {deals ? "Shop all deals" : "Shop all"}
        </Link>
      </div>
      {deals ? (
        <CardCarousel
          label="Special deals"
          spaceBetween={18}
          slidesPerView={2}
          breakpoints={{ 700: { slidesPerView: 3 }, 960: { slidesPerView: 4 } }}
        >
          {list.map((p) => (
            <SwiperSlide key={p.id}>
              <ProductCard product={p} />
            </SwiperSlide>
          ))}
        </CardCarousel>
      ) : (
        <>
          <div className="chips" aria-label="Product collections">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                aria-pressed={id === tab}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="products">
            {list.slice(0, 10).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

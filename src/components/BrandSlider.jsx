import { Link } from "react-router-dom";
import { SwiperSlide } from "swiper/react";
import CardCarousel from "./CardCarousel";
import { useStore } from "../context/StoreContext";
export default function BrandSlider() {
  const { brandRows } = useStore();
  return (
    <section className="section">
      <div className="section-title">
        <h2>Shop by TV brand</h2>
      </div>
      <CardCarousel
        label="TV brands"
        spaceBetween={10}
        slidesPerView={3}
        breakpoints={{ 700: { slidesPerView: 5 }, 1100: { slidesPerView: 7 } }}
      >
        {brandRows.map(({ name: brand }) => (
          <SwiperSlide key={brand}>
            <Link
              className="brand-tile"
              to={"/shop/?brand=" + encodeURIComponent(brand)}
            >
              {brand}
            </Link>
          </SwiperSlide>
        ))}
      </CardCarousel>
    </section>
  );
}

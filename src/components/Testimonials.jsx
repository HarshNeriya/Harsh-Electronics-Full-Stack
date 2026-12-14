import { Swiper, SwiperSlide } from "swiper/react";
import { A11y, Pagination } from "swiper/modules";
import { FiUser } from "react-icons/fi";
import { useStoredState } from "../hooks/useStoredState";
const examples = [
  {
    id: "1",
    name: "Sample customer A",
    rating: 5,
    detail: "The shop helped me check my TV model before choosing a remote.",
    service: "TV accessories",
  },
  {
    id: "2",
    name: "Sample customer B",
    rating: 5,
    detail:
      "I shared the fault on WhatsApp and asked the shop for an estimate.",
    service: "TV repair inquiry",
  },
  {
    id: "3",
    name: "Sample customer C",
    rating: 4,
    detail: "I compared the printed part number before placing my order.",
    service: "Spare parts",
  },
];
export default function Testimonials() {
  const [reviews] = useStoredState("he-demo-reviews", examples);
  return (
    <section className="section">
      <div className="section-title">
        <h2>Sample customer reviews</h2>
      </div>
      <Swiper
        modules={[A11y, Pagination]}
        pagination={{ clickable: true }}
        slidesPerView={1}
        breakpoints={{ 650: { slidesPerView: 2 }, 960: { slidesPerView: 3 } }}
        spaceBetween={14}
        className="review-carousel"
      >
        {reviews.map((r) => (
          <SwiperSlide key={r.id}>
            <article className="review-card">
              <span className="avatar">
                <FiUser />
              </span>
              <div>
                <strong>{r.name}</strong>
                <small>{r.service}</small>
              </div>
              <span className="stars" aria-label={r.rating + " out of 5 stars"}>
                {"★".repeat(Number(r.rating) || 0)}
              </span>
              <p>{r.detail}</p>
            </article>
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  );
}

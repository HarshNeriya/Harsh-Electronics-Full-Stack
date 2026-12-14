import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowUpRight, FiPause, FiPlay } from "react-icons/fi";
import { Swiper, SwiperSlide } from "swiper/react";
import { A11y, Autoplay, Navigation, Pagination } from "swiper/modules";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";
import partsImage from "../assets/banners/tv-parts-hero.jpg";
import compatibilityImage from "../assets/banners/tv-compatibility-hero.jpg";
import repairImage from "../assets/banners/tv-repair-hero.jpg";
import { useStore } from "../context/StoreContext";

const slides = [
  {
    theme: "parts",
    tag: "TV SPARE PARTS",
    title: "Find the right part for your TV.",
    description:
      "Shop replacement main boards, power supplies and LED backlights.",
    image: partsImage,
    alt: "Illustrative flat lay of TV circuit boards and LED backlight strips",
    primary: ["Shop TV parts", "/shop/?group=parts"],
    secondary: ["Find my part", "/#part-finder"],
  },
  {
    theme: "compatibility",
    tag: "MODEL COMPATIBILITY",
    title: "Match the part before you order.",
    description:
      "Enter your TV model or the number printed on the original board to narrow down compatible parts.",
    image: compatibilityImage,
    alt: "Illustration of a technician inspecting the connectors on a television circuit board",
    primary: ["Open the part finder", "/#part-finder"],
    secondary: ["Browse the catalog", "/shop/"],
  },
  {
    theme: "repair",
    tag: "TV REPAIR IN JODHPUR",
    title: "Get your TV working again.",
    description:
      "Request a repair for your LED, LCD or Smart TV and tell us what went wrong.",
    image: repairImage,
    alt: "Illustration of a technician examining an open television at a repair bench",
    primary: ["Book a repair", "/book-repair/"],
    secondary: ["View repair services", "/services/"],
  },
];

export default function HeroSlider() {
  const { banners } = useStore();
  const [swiper, setSwiper] = useState(null);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [paused, setPaused] = useState(reducedMotion);
  // Admin banners reuse the three designed slide layouts in sequence.
  const activeSlides = banners
    .map((banner, index) => ({
      ...slides[index % slides.length],
      id: banner.id,
      title: banner.name,
      description: banner.detail,
    }))
    .concat(slides.slice(banners.length));
  const canRotate = activeSlides.length > 1;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function updateMotion(event) {
      setReducedMotion(event.matches);
      if (event.matches) setPaused(true);
    }
    preference.addEventListener("change", updateMotion);
    return () => preference.removeEventListener("change", updateMotion);
  }, []);

  useEffect(() => {
    if (!swiper || swiper.destroyed) return;
    if (paused || !canRotate) {
      if (swiper.autoplay.running) swiper.autoplay.stop();
    } else if (!swiper.autoplay.running) {
      swiper.autoplay.start();
    }
  }, [swiper, paused, canRotate]);

  return (
    <section className="hero" aria-label="Store highlights">
      <Swiper
        modules={[A11y, Autoplay, Navigation, Pagination]}
        onSwiper={setSwiper}
        navigation
        pagination={{ clickable: true }}
        autoplay={{
          delay: 6500,
          pauseOnMouseEnter: true,
          disableOnInteraction: false,
        }}
        speed={reducedMotion ? 0 : 500}
        rewind
        watchOverflow
        onFocusCapture={(event) => {
          if (event.target.closest(".hero-copy")) setPaused(true);
        }}
      >
        {activeSlides.map(
          (
            {
              id,
              theme,
              tag,
              title,
              description,
              image,
              alt,
              primary,
              secondary,
            },
            index,
          ) => (
            <SwiperSlide key={id ?? theme}>
              {({ isActive }) => (
                <article
                  className={"hero-slide hero-slide--" + theme}
                  inert={!isActive}
                >
                  <div className="hero-copy">
                    <span className="eyebrow">{tag}</span>
                    {index === 0 ? <h1>{title}</h1> : <h2>{title}</h2>}
                    <p>{description}</p>
                    <div className="actions">
                      <Link className="button hero-primary" to={primary[1]}>
                        {primary[0]} <FiArrowUpRight aria-hidden="true" />
                      </Link>
                      <Link className="button hero-secondary" to={secondary[1]}>
                        {secondary[0]}
                      </Link>
                    </div>
                  </div>
                  <div className="hero-media">
                    <img
                      src={image}
                      alt={alt}
                      fetchPriority={index === 0 ? "high" : "low"}
                      decoding="async"
                    />
                  </div>
                </article>
              )}
            </SwiperSlide>
          ),
        )}
      </Swiper>
      {canRotate && (
        <button
          type="button"
          className="slider-playback"
          onClick={() => setPaused((value) => !value)}
          aria-label={paused ? "Play slideshow" : "Pause slideshow"}
        >
          {paused ? <FiPlay /> : <FiPause />}
        </button>
      )}
    </section>
  );
}

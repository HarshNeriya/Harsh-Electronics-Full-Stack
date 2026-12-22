import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight, FiArrowLeft, FiPause, FiPlay } from "react-icons/fi";
import { Swiper, SwiperSlide } from "swiper/react";
import { A11y, Autoplay, EffectFade } from "swiper/modules";
import "swiper/css";
import "swiper/css/effect-fade";
import "./HeroSlider.css";
import partsImage from "../assets/banners/tv-parts-hero.jpg";
import compatibilityImage from "../assets/banners/tv-compatibility-hero.jpg";
import repairImage from "../assets/banners/tv-repair-hero.jpg";
import { useStore } from "../context/StoreContext";

const slides = [
  {
    theme: "parts",
    tag: "TV SPARE PARTS",
    title: "The right parts",
    accent: "for your TV.",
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
    title: "Know your model?",
    accent: "Find a match.",
    description:
      "Search by TV model or the part number printed on your board.",
    image: compatibilityImage,
    alt: "Illustration of a technician inspecting the connectors on a television circuit board",
    primary: ["Find my part", "/#part-finder"],
    secondary: ["Shop all", "/shop/"],
  },
  {
    theme: "repair",
    tag: "TV REPAIR IN JODHPUR",
    title: "Bring your TV",
    accent: "back to life.",
    description:
      "Book a local technician for your LED, LCD or Smart TV in Jodhpur.",
    image: repairImage,
    alt: "Illustration of a technician examining an open television at a repair bench",
    primary: ["Book a repair", "/book-repair/"],
    secondary: ["View services", "/services/"],
  },
];

export default function HeroSlider() {
  const { banners } = useStore();
  const [swiper, setSwiper] = useState(null);
  const [active, setActive] = useState(0);
  const progress = useRef(null);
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
      accent: "",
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
    <section className="showcase" aria-label="Store highlights"
      onFocusCapture={event => {
        if (event.target.matches(":focus-visible") && !event.target.closest(".showcase-toggle")) setPaused(true);
      }}>
      <Swiper
        modules={[A11y, Autoplay, EffectFade]}
        onSwiper={setSwiper}
        effect="fade"
        fadeEffect={{ crossFade: true }}
        onSlideChange={instance => {
          setActive(instance.realIndex);
          if (progress.current) progress.current.style.transform = "scaleX(0)";
        }}
        onAutoplayTimeLeft={(_, __, remaining) => {
          if (progress.current) progress.current.style.transform = "scaleX(" + (1 - remaining) + ")";
        }}
        autoplay={{
          delay: 6500,
          pauseOnMouseEnter: true,
          disableOnInteraction: false,
        }}
        speed={reducedMotion ? 0 : 650}
        rewind
        watchOverflow
      >
        {activeSlides.map(
          (
            {
              id,
              theme,
              tag,
              title,
              accent,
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
                  className={"showcase-scene scene-" + theme}
                  inert={!isActive}
                >
                  <div className="showcase-copy">
                    <span className="eyebrow">{tag}</span>
                    {index === 0 ? <h1>{title} <span>{accent}</span></h1> : <h2>{title} <span>{accent}</span></h2>}
                    <p>{description}</p>
                    <div className="actions">
                      <Link className="button showcase-action" to={primary[1]}>
                        {primary[0]} <FiArrowRight aria-hidden="true" />
                      </Link>
                      <Link className="showcase-link" to={secondary[1]}>
                        {secondary[0]}
                      </Link>
                    </div>
                  </div>
                  <div className="showcase-photo">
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
        <div className="showcase-controls">
          <button type="button" aria-label="Previous highlight" onClick={() => swiper?.slidePrev()}><FiArrowLeft /></button>
          <button type="button" aria-label="Next highlight" onClick={() => swiper?.slideNext()}><FiArrowRight /></button>
          <span className="showcase-count">{String(active + 1).padStart(2, "0")}</span>
          <span className="showcase-meter" aria-hidden="true"><span ref={progress} /></span>
          <span>{String(activeSlides.length).padStart(2, "0")}</span>
          <button type="button" className="showcase-toggle" onClick={() => setPaused(!paused)}
            aria-label={paused ? "Play slideshow" : "Pause slideshow"}>
            {paused ? <FiPlay /> : <FiPause />}
          </button>
        </div>
      )}
    </section>
  );
}

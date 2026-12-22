import { useEffect, useState } from "react";
import { Swiper } from "swiper/react";
import { A11y, Autoplay } from "swiper/modules";
import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import "swiper/css";

export default function CardCarousel({ label, children, ...layout }) {
  const [swiper, setSwiper] = useState(null);
  const [locked, setLocked] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const change = (event) => setReducedMotion(event.matches);
    preference.addEventListener("change", change);
    return () => preference.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (!swiper || swiper.destroyed) return;
    if (reducedMotion || focused || locked) swiper.autoplay.stop();
    else if (!swiper.autoplay.running) swiper.autoplay.start();
  }, [swiper, reducedMotion, focused, locked]);

  return (
    <div
      className="card-carousel"
      role="group"
      aria-label={label}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
    >
      {!locked && (
        <div className="card-carousel-controls">
          <button
            type="button"
            className="icon-button"
            aria-label="Previous slide"
            onClick={() => swiper?.slidePrev()}
          >
            <FiChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Next slide"
            onClick={() => swiper?.slideNext()}
          >
            <FiChevronRight aria-hidden="true" />
          </button>
        </div>
      )}
      <Swiper
        {...layout}
        speed={reducedMotion ? 0 : 520}
        modules={[A11y, Autoplay]}
        rewind
        watchOverflow
        autoplay={{
          delay: 5000,
          pauseOnMouseEnter: true,
          disableOnInteraction: false,
        }}
        onSwiper={(instance) => {
          setSwiper(instance);
          setLocked(instance.isLocked);
        }}
        onLock={() => setLocked(true)}
        onUnlock={() => setLocked(false)}
      >
        {children}
      </Swiper>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowUpRight, FiCheck, FiClock, FiGift, FiZap } from "react-icons/fi";
import { useStore } from "../context/StoreContext";

function Countdown({ milliseconds }) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const units = [
    [Math.floor(seconds / 86400), "Days"],
    [Math.floor(seconds / 3600) % 24, "Hours"],
    [Math.floor(seconds / 60) % 60, "Min"],
    [seconds % 60, "Sec"],
  ];
  return (
    <span className="offer-countdown" role="timer">
      {units.map(([value, unit]) => (
        <span key={unit}><strong>{String(value).padStart(2, "0")}</strong><small>{unit}</small></span>
      ))}
    </span>
  );
}

function OfferCard({ offer, now }) {
  const { coupon, setCoupon, notify, products } = useStore();
  const product = products.find(({ id }) => id === offer.bogoProductId);
  const upcoming = Date.parse(offer.startsAt) > now;
  const claimed = coupon === offer.code;
  const prizeOnly = Boolean(offer.prize && !offer.percent && !offer.bogoProductId);
  return (
    <article className={`offer-card${prizeOnly ? " offer-giveaway" : ""}`}>
      <div className="offer-card-top">
        <span className="offer-status">{upcoming ? <FiClock /> : <FiZap />} {upcoming ? "Coming soon" : offer.endsAt ? "Flash deal" : "Store coupon"}</span>
        <span className={offer.bogoProductId || prizeOnly ? "offer-percent offer-bogo" : "offer-percent"}>
          {offer.bogoProductId ? "Buy 1 Get 1 Free" : prizeOnly ? <><FiGift /> Giveaway</> : <>{offer.percent}% <small>OFF</small></>}
        </span>
      </div>
      <h3>{offer.title}</h3>
      <p>{offer.description}</p>
      {prizeOnly && <p>Sign in and complete an eligible online purchase with this code to enter the draw.</p>}
      {product && <Link className="offer-code" style={{ color: "inherit" }} to={`/product/${product.id}/`}>Add 2 × {product.name} to redeem <FiArrowUpRight /></Link>}
      {offer.prize && <div className="offer-code"><FiGift /> Lucky winner gift · {offer.prize}</div>}
      {offer.endsAt && (
        <div className="offer-timing">
          <span>{upcoming ? "Starts in" : "Ends in"}</span>
          <Countdown milliseconds={Date.parse(upcoming ? offer.startsAt : offer.endsAt) - now} />
        </div>
      )}
      <div className="offer-card-footer">
        <span className="offer-code">{offer.code}</span>
        {upcoming ? null : claimed ? (
          <Link className="button" to="/shop/"><FiCheck /> Claimed · Shop now</Link>
        ) : (
          <button className="button" type="button" onClick={() => {
            if (offer.endsAt && Date.parse(offer.endsAt) <= Date.now()) return;
            setCoupon(offer.code);
            notify(prizeOnly ? "Giveaway code added to your cart." : `${offer.code} added to your cart.`, true);
          }}>{prizeOnly ? "Add entry code" : "Claim offer"} <FiArrowUpRight /></button>
        )}
      </div>
    </article>
  );
}

export default function StoreOffers() {
  const { offers, coupons } = useStore();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!offers.length) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [offers.length]);
  const permanent = coupons.find(({ code }) => code === "HARSH10");
  const cards = offers.filter(({ endsAt }) => Date.parse(endsAt) > now);
  if (permanent) cards.push({
    ...permanent,
    title: "Save on TV parts and accessories",
    description: "Claim this coupon to apply the discount in your cart.",
  });
  if (!cards.length) return null;
  return (
    <section id="offers" className="store-offers" aria-labelledby="store-offers-title">
      <div className="offer-heading">
        <h2 id="store-offers-title">Offers &amp; flash deals</h2>
        <Link className="text-button" to="/shop/">Explore the shop <FiArrowUpRight /></Link>
      </div>
      <div className="offers-grid">
        {cards.map((offer) => <OfferCard key={offer.code} offer={offer} now={now} />)}
      </div>
    </section>
  );
}

import { useState } from "react";
import gridImage from "../assets/images/electronics-grid.png";
export default function Media({
  tile,
  src,
  alt = "",
  className = "",
  eager = false,
}) {
  const [failed, setFailed] = useState(null);
  const safeTile = Math.max(0, Math.min(5, Number(tile) || 0));
  if (src && failed !== src)
    return (
      <span className={"photo " + className}>
        <img
          className="product-photo"
          src={src}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={eager ? "high" : "low"}
          onError={() => setFailed(src)}
        />
      </span>
    );
  return (
    <span
      className={"photo media-photo " + className}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      style={{
        "--media-image": `url("${gridImage}")`,
        "--media-position": [
          "0% 0%",
          "50% 0%",
          "100% 0%",
          "0% 50%",
          "50% 50%",
          "100% 50%",
        ][safeTile],
      }}
    >
      <span
        className="media-sprite"
        aria-hidden="true"
        loading={eager ? "eager" : "lazy"}
      />
    </span>
  );
}

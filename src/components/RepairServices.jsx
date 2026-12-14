import { Link } from "react-router-dom";
import { services } from "../data/catalog";
import ledRepair from "../assets/banners/tv-repair-hero.jpg";
import motherboardRepair from "../assets/banners/tv-compatibility-hero.jpg";
import android from "../assets/services/android.jpg";
import backlight from "../assets/services/backlight.jpg";
import display from "../assets/services/display.jpg";
import firmware from "../assets/services/firmware.jpg";
import lcd from "../assets/services/lcd.jpg";
import power from "../assets/services/power.jpg";
import smart from "../assets/services/smart.jpg";
import sound from "../assets/services/sound.jpg";

const images = {
  "LED TV Repair": ledRepair,
  "LCD TV Repair": lcd,
  "Smart TV Repair": smart,
  "Android TV Repair": android,
  "Display and Screen Repair": display,
  "LED Backlight Replacement": backlight,
  "Motherboard Repair": motherboardRepair,
  "Power Supply Repair": power,
  "Sound Problem Repair": sound,
  "Software and Firmware Updates": firmware,
};
export default function RepairServices({ all = false }) {
  return (
    <section className="section">
      <div className="section-title">
        <h2>TV repair services</h2>
        {!all && <Link to="/services/">Explore all services</Link>}
      </div>
      <div className="service-grid">
        {(all ? services : services.slice(0, 4)).map(
          ([name, description], index) => (
            <article className="service-card" key={name}>
              <img
                className="service-photo"
                src={images[name]}
                alt=""
                loading={all && index < 4 ? "eager" : "lazy"}
                decoding="async"
              />
              <div>
                <h3>{name}</h3>
                <p>{description}</p>
                <Link
                  className="button outline"
                  to={"/book-repair/?service=" + encodeURIComponent(name)}
                >
                  Book service
                </Link>
              </div>
            </article>
          ),
        )}
      </div>
    </section>
  );
}

import { Link } from "react-router-dom";
import { useStore } from "../context/StoreContext";
import { SwiperSlide } from "swiper/react";
import {
  LuCable, LuCircuitBoard, LuComponent, LuCpu, LuLayoutGrid, LuLightbulb,
  LuMemoryStick, LuMonitor, LuPlugZap, LuRadioTower, LuSpeaker, LuTv, LuMicrochip,
} from "react-icons/lu";
import CardCarousel from "./CardCarousel";

const icons = {
  "led-boards": LuCpu, "lcd-boards": LuCircuitBoard, backlights: LuLightbulb,
  power: LuPlugZap, tcon: LuMemoryStick, panels: LuMonitor, universal: LuMicrochip,
  remotes: LuRadioTower, speakers: LuSpeaker, mounts: LuTv, cables: LuCable, components: LuComponent,
};
export default function Categories() {
  const { categoryRows } = useStore();
  return (
    <section id="categories" className="section catalog-rail">
      <div className="section-title">
        <h2>Shop by category</h2>
        <Link to="/shop/">Shop all</Link>
      </div>
      <CardCarousel label="TV parts categories" slidesPerView={2} spaceBetween={12} watchSlidesProgress
        breakpoints={{ 651: { slidesPerView: 3.3 }, 740: { slidesPerView: 4.3 }, 1024: { slidesPerView: 6 } }}>
        {categoryRows.map(({id, name}) => {
          const Icon = icons[id] || LuLayoutGrid;
          return (
            <SwiperSlide key={id}>
              <Link className="catalog-tile" to={"/category/" + id + "/"}>
                <span className="catalog-tile-icon"><Icon aria-hidden="true" /></span>
                <strong className="catalog-tile-label">{name}</strong>
              </Link>
            </SwiperSlide>
          );
        })}
      </CardCarousel>
    </section>
  );
}

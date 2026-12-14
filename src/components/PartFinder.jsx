import { useNavigate } from "react-router-dom";
import { FiSearch } from "react-icons/fi";
import { types, sizes } from "../data/catalog";
import { useStore } from "../context/StoreContext";
export default function PartFinder() {
  const navigate = useNavigate();
  const { brandRows } = useStore();
  function find(e) {
    e.preventDefault();
    const search = new URLSearchParams(
      [...new FormData(e.currentTarget)].filter(([, v]) => String(v).trim()),
    );
    navigate("/search/?" + search);
  }
  return (
    <section className="finder" id="part-finder">
      <div>
        <span className="eyebrow">
          <FiSearch /> COMPATIBILITY SEARCH
        </span>
        <h2>Find your TV spare part</h2>
        <p>Use the details printed on your TV or original board.</p>
      </div>
      <form onSubmit={find} className="finder-form">
        <label>
          TV model
          <input name="model" placeholder="e.g. UA32T4340" />
        </label>
        <label>
          Board or part number
          <input name="part" placeholder="e.g. BN94-15331A" />
        </label>
        <label>
          TV brand
          <select name="brand">
            <option value="">Any brand</option>
            {brandRows.map(({ name: x }) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          TV type
          <select name="type">
            <option value="">Any TV type</option>
            {types.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Screen size
          <select name="size">
            <option value="">Any size</option>
            {sizes.map((x) => (
              <option key={x} value={x}>
                {x} inches
              </option>
            ))}
          </select>
        </label>
        <button className="button orange">
          <FiSearch /> Find Spare Parts
        </button>
      </form>
    </section>
  );
}

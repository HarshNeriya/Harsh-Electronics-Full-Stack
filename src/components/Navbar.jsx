import { useState } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import { FiChevronDown, FiGrid, FiMenu, FiX } from "react-icons/fi";
import { useStore } from "../context/StoreContext";
export default function Navbar() {
  const { categoryRows } = useStore();
  const [menu, setMenu] = useState(false);
  const [mobile, setMobile] = useState(false);
  const location = useLocation();
  const [menuPath, setMenuPath] = useState(location.key);
  const open = menu && menuPath === location.key;
  const mobileOpen = mobile && menuPath === location.key;
  const links = [
    ["/", "Home"],
    ["/shop/", "Shop"],
    ["/shop/?group=parts", "TV Spare Parts"],
    ["/shop/?group=accessories", "TV Accessories"],
    ["/services/", "Repair Services"],
    ["/about/", "About Us"],
    ["/contact/", "Contact Us"],
  ];
  function set(which, value) {
    setMenuPath(location.key);
    which(value);
  }
  return (
    <div className="nav-band">
      <nav
        className="wrap nav"
        aria-label="Main navigation"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setMenu(false);
            setMobile(false);
          }
        }}
      >
        <button
          className="nav-toggle"
          aria-expanded={mobileOpen}
          onClick={() => set(setMobile, !mobileOpen)}
        >
          {mobileOpen ? <FiX /> : <FiMenu />} Menu
        </button>
        <div className={"nav-links " + (mobileOpen ? "open" : "")}>
          <button
            className="category-toggle"
            aria-expanded={open}
            onClick={() => set(setMenu, !open)}
          >
            <FiGrid /> All Categories <FiChevronDown />
          </button>
          {links.map(([path, label]) => (
            <NavLink
              key={path}
              to={path}
              end
              onClick={() => {
                setMobile(false);
                setMenu(false);
              }}
              className={() =>
                location.pathname + location.search === path
                  ? "current"
                  : undefined
              }
            >
              {label}
            </NavLink>
          ))}
        </div>
        {open && (
          <div className="mega">
            {categoryRows.map((c) => (
              <Link
                key={c.id}
                to={"/category/" + c.id + "/"}
                onClick={() => {
                  setMenu(false);
                  setMobile(false);
                }}
              >
                {c.name}
              </Link>
            ))}
          </div>
        )}
        <Link className="button orange nav-book" to="/book-repair/">
          Book Repair
        </Link>
      </nav>
    </div>
  );
}

import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { StoreProvider } from "./context/StoreContext";
import App from "./App";
import "./index.css";
import "./storefront.css";
document.addEventListener("pointerdown", () => {
  document.documentElement.dataset.inputMode = "pointer";
}, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Tab" || event.key.startsWith("Arrow")) {
    document.documentElement.dataset.inputMode = "keyboard";
  }
}, true);
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <App />
      </StoreProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

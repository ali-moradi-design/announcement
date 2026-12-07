import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";

import { App } from "./App";
import "./styles/index.css";

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found.");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Caches the app shell for fast reloads and installability. In dev this is a no-op.
registerSW({ immediate: true });

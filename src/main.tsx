import "@fontsource/noto-sans-jp/japanese-400.css";
import "@fontsource/noto-sans-jp/latin-400.css";
import "@fontsource/noto-sans-jp/japanese-500.css";
import "@fontsource/noto-sans-jp/latin-500.css";
import "@fontsource/noto-sans-jp/japanese-700.css";
import "@fontsource/noto-sans-jp/latin-700.css";
import "@fontsource/zen-maru-gothic/japanese-500.css";
import "@fontsource/zen-maru-gothic/latin-500.css";
import "@fontsource/zen-maru-gothic/japanese-700.css";
import "@fontsource/zen-maru-gothic/latin-700.css";
import "@fontsource/klee-one/japanese-400.css";
import "@fontsource/klee-one/latin-400.css";
import "@fontsource/klee-one/japanese-600.css";
import "@fontsource/klee-one/latin-600.css";
import "@fontsource/shippori-mincho/japanese-700.css";
import "@fontsource/shippori-mincho/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-700.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/global.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

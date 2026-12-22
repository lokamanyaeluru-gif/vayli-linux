import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauriEnv } from "./lib/tauri";
import App from "./App";
import "./index.css";

// WebKitGTK folds GTK text scaling into every CSS pixel, including SVG
// dimensions. Match the native logical window coordinates on launch.
async function alignWebviewScale() {
  if (!isTauriEnv() || !navigator.userAgent.includes("Linux")) return;
  const scale = await getCurrentWindow().scaleFactor();
  const zoom = scale / window.devicePixelRatio;
  if (Math.abs(zoom - 1) > 0.001) await getCurrentWebview().setZoom(zoom);
}

alignWebviewScale().catch(console.warn).finally(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});

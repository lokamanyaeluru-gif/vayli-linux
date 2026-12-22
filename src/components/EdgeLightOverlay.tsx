import React, { useEffect, useState } from "react";
import { safeListen } from "../lib/tauri";

interface EdgeLightPayload {
  enabled: boolean;
  color: string;
  intensity: number;
  thickness: number;
}

export const EdgeLightOverlay: React.FC = () => {
  const [cfg, setCfg] = useState<EdgeLightPayload>({
    enabled: false,
    color: "#38bdf8",
    intensity: 0.55,
    thickness: 14,
  });

  useEffect(() => {
    const unlistenPromise = safeListen<EdgeLightPayload>(
      "edge-light-config",
      (payload) => setCfg(payload)
    );
    return () => {
      unlistenPromise.then((fn) => fn()).catch(() => {});
    };
  }, []);

  if (!cfg.enabled) {
    return <div className="w-screen h-screen bg-transparent pointer-events-none" />;
  }

  const spread = Math.round(cfg.thickness * 2.2);
  const blur = Math.round(cfg.thickness * 3.8);

  return (
    <div
      className="fixed inset-0 pointer-events-none transition-all duration-300"
      style={{
        boxShadow: `inset 0 0 ${blur}px ${spread}px ${cfg.color}`,
        opacity: cfg.intensity,
        borderRadius: "10px",
      }}
    />
  );
};

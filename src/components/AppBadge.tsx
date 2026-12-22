import { useVayli } from "../context/VayliContext";

export function appLabel(app: string) {
  const webApp = /^(?:brave|chrome|chromium)-(.+)__-/.exec(app);
  return webApp?.[1] || app.split(".").pop() || app;
}

export function AppBadge({ app, small = false }: { app: string; small?: boolean }) {
  const { appIcons } = useVayli();
  const size = small ? "size-4 rounded text-[10px]" : "size-[30px] rounded-lg text-sm";
  const icon = appIcons[app];
  if (typeof icon === "string") {
    return <img className={`${size} shrink-0 object-contain`} src={icon} alt="" />;
  }
  return (
    <span aria-hidden className={`${size} grid place-items-center bg-current/10 font-semibold uppercase shrink-0`}>
      {appLabel(app).slice(0, 1)}
    </span>
  );
}

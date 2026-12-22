# Vayli Linux

A free, open-source, full-feature Dynamic Island–style notch desktop app built for **Omarchy Linux (Hyprland / Wayland)** with a clean Rust `PlatformBackend` trait architecture ready for **Windows 10/11**.

## Highlights

- **Core Shell & Morphing Notch:**
  - Frameless, transparent, always-on-top overlay anchored to the top center of your chosen monitor.
  - Smooth spring morphing on hover, click, or global hotkey with auto-collapse (unless pinned).
  - **3 Notch Styles:** `Notch` (concave top ears), `Island` (floating pill), and `Line` (ultra-slim status bar).
  - **7 Built-in Themes:** Pure Black, Ember Dark, Vivid, Silver, Modern, Bento, and Liquid Glass.
  - **Ambient & Playful:** Multi-monitor selector, click-through **Edge Light** screen-edge glow, and global cursor-tracking **Eyes** (4 styles: Classic, Cute, Cyber HUD, Feline).
  - **Live Activities:** Now Playing artwork + equalizer + progress, active Pomodoro/countdown timer, PipeWire Volume HUD, Clipboard copied toast, Vayli Drop transfer alerts, and custom banners.
- **All 18 Modular Tools (Toggleable in Settings):**
  1. Music + Synced LRC Lyrics (MPRIS2 `playerctl` + LRCLIB)
  2. Clipboard History (`wl-clipboard` text/links/images + password manager exclusion)
  3. File Shelf (drag-and-drop workspace parking zone)
  4. File Converter (local ImageMagick / `ffmpeg` / document conversion)
  5. Notes (rich markdown scratchpad + interactive checklists)
  6. Timers (Pomodoro, multi-countdown, stopwatch with Live Activity sync)
  7. Calendar (reminders, agenda & live Nager.Date regional holidays)
  8. Clock (world clocks + quick alarms)
  9. Links (quick-launch URL vault with favicons)
  10. Unit Converter (length, weight, temperature, data & live currency FX)
  11. Message (custom pinned marquee + live banner sender)
  12. Screen Time (real Hyprland active window tracker + 24h & app breakdown)
  13. Vayli Drop (built-in Axum HTTP/WebSocket LAN transfer server + QR code)
  14. Weather (Open-Meteo hourly & 5-day forecast, zero API key)
  15. System Monitor (CPU, NVIDIA/AMD/Intel GPU, RAM, disk & network sparklines)
  16. Analytics (Plausible & DataFast API integration)
  17. Revenue (Stripe & Gumroad sales integration)
  18. AI Coding (local agent process detector + 24h session token estimator)
- **Game Mode:** Auto-detects fullscreen Hyprland windows to auto-hide or switch into a minimal FPS/Hz + CPU/GPU/RAM/Net + Clock HUD.
- **Cross-Platform Rust Architecture:** All OS integrations live behind traits in `src-tauri/src/platform/mod.rs` (`linux_wayland/` implemented, `windows_stub.rs` / `windows/` ready for Phase 2).

## Prerequisites on Omarchy Linux

All of these are preinstalled or available via `pacman`:
- `playerctl`, `wl-clipboard`, `ffmpeg`, `imagemagick` (`magick`), `hyprctl`, `wireplumber` (`wpctl`)
- `webkit2gtk-4.1`, `gtk3`, `librsvg`, `libayatana-appindicator`
- Node.js + Rust (this repo includes `mise.toml` pinned to `rust@1.100.0`)

## Running in Development

```bash
cd /home/lokamanya/projects/vayli-linux
npm install
npm run tauri dev
```

## Building a Production Binary

```bash
cd /home/lokamanya/projects/vayli-linux
npm run tauri build
# Binary output: src-tauri/target/release/vayli-linux
```

## Hyprland Window Rules (Omarchy Linux / Hyprland 0.57.2)

Add the rules from [`hyprland/omarchy-vayli.lua`](./hyprland/omarchy-vayli.lua) to `~/.config/hypr/hyprland.lua` (or `~/.config/hypr/custom.lua`):

```lua
o.window({ class = "^(vayli-linux)$", title = "^(Vayli)$" }, {
    name = "vayli-notch",
    float = true,
    pin = true,
    no_shadow = true,
    border_size = 0,
    no_initial_focus = true,
    move = "(monitor_w-window_w)/2 0",
})

o.window({ class = "^(vayli-linux)$", title = "^(Vayli Edge Light)$" }, {
    name = "vayli-edge-light",
    float = true,
    pin = true,
    no_shadow = true,
    no_blur = true,
    border_size = 0,
    no_initial_focus = true,
    move = "0 0",
})
```

For classic `.conf` Hyprland setups, see [`hyprland/vayli.conf`](./hyprland/vayli.conf).

## Global Hotkeys & CLI Remote Control

While Vayli is running, you can control it from any Hyprland keybinding or shell script:

```bash
vayli-linux --toggle                  # Toggle expand/collapse
vayli-linux --hud                     # Toggle Game Stats HUD
vayli-linux --pin                     # Pin/unpin expanded notch
vayli-linux --banner "Build passed!"  # Show a Live Activity banner pill
```

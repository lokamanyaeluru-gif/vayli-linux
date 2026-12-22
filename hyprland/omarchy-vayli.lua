-- Omarchy Linux (Hyprland 0.57.2 Lua config) window rules & hotkeys for Vayli Linux.
-- Add window rules to ~/.config/hypr/hyprland.lua (before require("hypr.float-new"))
-- and keybindings to ~/.config/hypr/bindings.lua.

if o.floating_apps and o.floating_apps.class then
    table.insert(o.floating_apps.class, "^(vayli-linux)$")
end

o.window({ class = "^(vayli-linux)$", title = "^(Vayli)$" }, {
    name = "vayli-notch",
    float = true,
    pin = true,
    decorate = false,
    ["hyprbars:no_bar"] = (hl.plugin and hl.plugin.hyprbars) and true or nil,
    tag = "+hyprglass_disabled",
    no_initial_focus = true,
    no_shadow = true,
    no_blur = true,
    rounding = 0,
    border_size = 0,
    move = "(monitor_w-window_w)/2 0",
})

o.window({ class = "^(vayli-linux)$", title = "^(Vayli Edge Light)$" }, {
    name = "vayli-edge-light",
    float = true,
    pin = true,
    decorate = false,
    ["hyprbars:no_bar"] = (hl.plugin and hl.plugin.hyprbars) and true or nil,
    tag = "+hyprglass_disabled",
    no_initial_focus = true,
    no_focus = true,
    no_shadow = true,
    no_blur = true,
    rounding = 0,
    border_size = 0,
    move = "0 0",
})

o.window({ class = "^(vayli-linux)$", title = "^(Vayli Settings)$" }, {
    name = "vayli-settings",
    float = true,
    size = "1156 866",
    center = true,
    tag = "+hyprglass_disabled",
})

-- Keybindings for ~/.config/hypr/bindings.lua:
-- local vayli_bin = "/home/lokamanya/projects/vayli-linux/src-tauri/target/release/vayli-linux"
-- o.bind("SUPER + N", "Toggle Vayli Notch", vayli_bin .. " --toggle")
-- o.rebind("SUPER + SHIFT + G", "Toggle Vayli Game HUD", vayli_bin .. " --hud")

// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Lightweight CLI remote control for Hyprland keybindings:
    // `vayli-linux --toggle`, `vayli-linux --hud`, `vayli-linux --banner "Build finished!"`
    #[cfg(unix)]
    {
        use std::io::Write;
        use std::os::unix::net::UnixStream;

        let args: Vec<String> = std::env::args().skip(1).collect();
        if let Some(first) = args.first() {
            let ipc_cmd = match first.as_str() {
                "--toggle" => Some("toggle".to_string()),
                "--expand" => Some("expand".to_string()),
                "--collapse" => Some("collapse".to_string()),
                "--pin" => Some("pin".to_string()),
                "--hud" => Some("hud".to_string()),
                "--settings" => Some("settings".to_string()),
                "--tab" => Some(format!("tab:{}", args.get(1).cloned().unwrap_or_default())),
                "--banner" => Some(format!("banner:{}", args[1..].join(" "))),
                _ => None,
            };
            if let Some(cmd) = ipc_cmd {
                if let Ok(mut stream) = UnixStream::connect("/tmp/vayli-linux.sock") {
                    let _ = writeln!(stream, "{}", cmd);
                    return;
                }
            }
        } else if let Ok(mut stream) = UnixStream::connect("/tmp/vayli-linux.sock") {
            // Single-instance guard: launching `vayli-linux` again toggles the live instance
            let _ = writeln!(stream, "toggle");
            return;
        }
    }

    #[cfg(target_os = "windows")]
    {
        use std::io::Write;
        use std::net::TcpStream;

        let args: Vec<String> = std::env::args().skip(1).collect();
        let ipc_cmd = args.first().and_then(|first| match first.as_str() {
            "--toggle" => Some("toggle".to_string()),
            "--expand" => Some("expand".to_string()),
            "--collapse" => Some("collapse".to_string()),
            "--pin" => Some("pin".to_string()),
            "--hud" => Some("hud".to_string()),
            "--settings" => Some("settings".to_string()),
            "--tab" => Some(format!("tab:{}", args.get(1).cloned().unwrap_or_default())),
            "--banner" => Some(format!("banner:{}", args[1..].join(" "))),
            _ => None,
        });

        if !vayli_linux_lib::platform::windows::acquire_single_instance_mutex() {
            let cmd = ipc_cmd.unwrap_or_else(|| "toggle".to_string());
            if let Ok(mut stream) =
                TcpStream::connect(vayli_linux_lib::services::ipc_socket::WINDOWS_IPC_ADDR)
            {
                let _ = writeln!(stream, "{}", cmd);
            }
            return;
        }
    }

    vayli_linux_lib::run()
}

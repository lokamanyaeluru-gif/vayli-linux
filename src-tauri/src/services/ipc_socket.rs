use tauri::{AppHandle, Emitter};

pub const IPC_SOCKET_PATH: &str = "/tmp/vayli-linux.sock";

/// Checks whether an existing Vayli instance is already listening on the IPC socket.
#[cfg(unix)]
pub fn is_instance_running() -> bool {
    std::os::unix::net::UnixStream::connect(IPC_SOCKET_PATH).is_ok()
}

/// Removes the IPC socket file cleanly on shutdown.
#[cfg(unix)]
pub fn cleanup_ipc_socket() {
    let _ = std::fs::remove_file(IPC_SOCKET_PATH);
}

#[cfg(not(unix))]
pub fn cleanup_ipc_socket() {}

/// Starts a lightweight Unix domain socket at `/tmp/vayli-linux.sock` on Linux
/// so Hyprland keybindings (`hl.bind("SUPER + N", ...)`) or CLI helpers can
/// instantly toggle/expand/collapse Vayli or push a custom Live Activity banner.
pub fn start_ipc_listener(app: AppHandle) {
    #[cfg(unix)]
    {
        use tokio::io::{AsyncBufReadExt, BufReader};
        use tokio::net::UnixListener;

        // Guard against stealing a live instance's socket; only remove stale sockets.
        if is_instance_running() {
            log::warn!("Vayli IPC socket is already active; skipping listener bind.");
            return;
        }
        let _ = std::fs::remove_file(IPC_SOCKET_PATH);

        tauri::async_runtime::spawn(async move {
            let Ok(listener) = UnixListener::bind(IPC_SOCKET_PATH) else {
                return;
            };
            loop {
                if let Ok((stream, _)) = listener.accept().await {
                    let app_clone = app.clone();
                    tokio::spawn(async move {
                        let mut reader = BufReader::new(stream);
                        let mut line = String::new();
                        if reader.read_line(&mut line).await.is_ok() {
                            let cmd = line.trim();
                            if !cmd.is_empty() {
                                let _ = app_clone.emit("vayli-ipc-command", cmd);
                            }
                        }
                    });
                }
            }
        });
    }
    #[cfg(not(unix))]
    {
        let _ = app;
    }
}

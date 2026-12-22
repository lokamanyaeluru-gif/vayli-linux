use crate::services::storage::downloads_subdir;
use axum::{
    body::Body,
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        DefaultBodyLimit, Multipart, Path as AxumPath, State,
    },
    http::{header, StatusCode},
    response::{Html, IntoResponse},
    routing::{get, post},
    Json, Router,
};
use chrono::Utc;
use futures_util::{stream, SinkExt, StreamExt};
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::net::{SocketAddr, UdpSocket};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncReadExt;
use tokio::sync::broadcast;
use tower_http::cors::CorsLayer;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DropFileItem {
    pub id: String,
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub direction: String, // "received" | "shared"
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DropNoteItem {
    pub id: String,
    pub text: String,
    pub from: String, // "phone" | "desktop"
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DropStatus {
    pub running: bool,
    pub url: String,
    pub ip: String,
    pub port: u16,
    pub inbox_dir: String,
    pub shared_files: Vec<DropFileItem>,
    pub received_files: Vec<DropFileItem>,
    pub notes: Vec<DropNoteItem>,
}

struct DropSharedState {
    app: AppHandle,
    shared_files: RwLock<Vec<DropFileItem>>,
    received_files: RwLock<Vec<DropFileItem>>,
    notes: RwLock<Vec<DropNoteItem>>,
    ws_tx: broadcast::Sender<String>,
}

pub struct LanDropService {
    running: RwLock<bool>,
    port: RwLock<u16>,
    shutdown_tx: RwLock<Option<tokio::sync::oneshot::Sender<()>>>,
    server_task: RwLock<Option<tauri::async_runtime::JoinHandle<()>>>,
    state: RwLock<Option<Arc<DropSharedState>>>,
}

impl LanDropService {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            running: RwLock::new(false),
            port: RwLock::new(47821),
            shutdown_tx: RwLock::new(None),
            server_task: RwLock::new(None),
            state: RwLock::new(None),
        })
    }

    pub fn detect_lan_ip() -> String {
        for target in [
            "8.8.8.8:80",
            "10.255.255.1:80",
            "192.168.1.1:80",
            "172.16.0.1:80",
        ] {
            if let Ok(socket) = UdpSocket::bind("0.0.0.0:0") {
                if socket.connect(target).is_ok() {
                    if let Ok(addr) = socket.local_addr() {
                        let ip = addr.ip();
                        if !ip.is_loopback() && !ip.is_unspecified() {
                            return ip.to_string();
                        }
                    }
                }
            }
        }
        "127.0.0.1".to_string()
    }

    pub fn status(&self) -> DropStatus {
        let running = *self.running.read();
        let port = *self.port.read();
        let ip = Self::detect_lan_ip();
        let inbox_dir = downloads_subdir("VayliDrop").to_string_lossy().to_string();
        let (shared_files, received_files, notes) = if let Some(st) = self.state.read().as_ref() {
            (
                st.shared_files.read().clone(),
                st.received_files.read().clone(),
                st.notes.read().clone(),
            )
        } else {
            (vec![], vec![], vec![])
        };

        DropStatus {
            running,
            url: format!("http://{}:{}", ip, port),
            ip,
            port,
            inbox_dir,
            shared_files,
            received_files,
            notes,
        }
    }

    pub async fn start(&self, app: AppHandle) -> Result<DropStatus, String> {
        if *self.running.read() {
            return Ok(self.status());
        }

        let (ws_tx, _) = broadcast::channel::<String>(64);
        let shared = Arc::new(DropSharedState {
            app: app.clone(),
            shared_files: RwLock::new(vec![]),
            received_files: RwLock::new(vec![]),
            notes: RwLock::new(vec![]),
            ws_tx,
        });

        let router = Router::new()
            .route("/", get(mobile_page))
            .route("/api/list", get(api_list))
            .route("/api/upload", post(api_upload))
            .route("/api/note", post(api_note))
            .route("/files/{id}", get(download_file))
            .route("/ws", get(ws_handler))
            .layer(DefaultBodyLimit::max(512 * 1024 * 1024)) // 512 MB LAN uploads
            .layer(CorsLayer::permissive())
            .with_state(Arc::clone(&shared));

        let listener = match tokio::net::TcpListener::bind("0.0.0.0:47821").await {
            Ok(l) => l,
            Err(_) => tokio::net::TcpListener::bind("0.0.0.0:0")
                .await
                .map_err(|e| format!("Failed to bind LAN Drop server: {}", e))?,
        };
        let actual_port = listener
            .local_addr()
            .map(|a: SocketAddr| a.port())
            .unwrap_or(47821);

        let (tx, rx) = tokio::sync::oneshot::channel::<()>();
        *self.port.write() = actual_port;
        *self.running.write() = true;
        *self.shutdown_tx.write() = Some(tx);
        *self.state.write() = Some(shared);

        let handle = tauri::async_runtime::spawn(async move {
            let _ = axum::serve(listener, router)
                .with_graceful_shutdown(async {
                    let _ = rx.await;
                })
                .await;
        });
        *self.server_task.write() = Some(handle);

        Ok(self.status())
    }

    pub fn stop(&self) -> DropStatus {
        if let Some(st) = self.state.write().take() {
            let _ = st.ws_tx.send("__shutdown__".to_string());
        }
        if let Some(tx) = self.shutdown_tx.write().take() {
            let _ = tx.send(());
        }
        if let Some(handle) = self.server_task.write().take() {
            handle.abort();
        }
        *self.running.write() = false;
        self.status()
    }

    pub fn share_file(&self, file_path: &str) -> Result<DropStatus, String> {
        let p = PathBuf::from(file_path);
        if !p.exists() {
            return Err("File does not exist".to_string());
        }
        let name = p
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("file")
            .to_string();
        let size_bytes = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
        let item = DropFileItem {
            id: Uuid::new_v4().to_string(),
            name,
            path: file_path.to_string(),
            size_bytes,
            direction: "shared".to_string(),
            created_at: Utc::now().timestamp_millis(),
        };
        if let Some(st) = self.state.read().as_ref() {
            st.shared_files.write().insert(0, item);
            let _ = st.ws_tx.send("refresh".to_string());
        } else {
            return Err("Start Vayli Drop server first".to_string());
        }
        Ok(self.status())
    }

    pub fn remove_shared_file(&self, id: &str) -> DropStatus {
        if let Some(st) = self.state.read().as_ref() {
            st.shared_files.write().retain(|f| f.id != id);
            let _ = st.ws_tx.send("refresh".to_string());
        }
        self.status()
    }

    pub fn send_desktop_note(&self, text: &str) -> Result<DropStatus, String> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Ok(self.status());
        }
        if let Some(st) = self.state.read().as_ref() {
            let note = DropNoteItem {
                id: Uuid::new_v4().to_string(),
                text: trimmed.to_string(),
                from: "desktop".to_string(),
                created_at: Utc::now().timestamp_millis(),
            };
            st.notes.write().insert(0, note);
            let _ = st.ws_tx.send("refresh".to_string());
            Ok(self.status())
        } else {
            Err("Start Vayli Drop server first".to_string())
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MobileFileView {
    id: String,
    name: String,
    size_bytes: u64,
    direction: String,
    created_at: i64,
}

impl From<DropFileItem> for MobileFileView {
    fn from(f: DropFileItem) -> Self {
        Self {
            id: f.id,
            name: f.name,
            size_bytes: f.size_bytes,
            direction: f.direction,
            created_at: f.created_at,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MobileListPayload {
    shared_files: Vec<MobileFileView>,
    received_files: Vec<MobileFileView>,
    notes: Vec<DropNoteItem>,
}

async fn api_list(State(state): State<Arc<DropSharedState>>) -> Json<MobileListPayload> {
    Json(MobileListPayload {
        shared_files: state
            .shared_files
            .read()
            .iter()
            .cloned()
            .map(MobileFileView::from)
            .collect(),
        received_files: state
            .received_files
            .read()
            .iter()
            .cloned()
            .map(MobileFileView::from)
            .collect(),
        notes: state.notes.read().clone(),
    })
}

fn create_new_no_follow(path: &PathBuf) -> std::io::Result<fs::File> {
    let mut opts = OpenOptions::new();
    opts.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.custom_flags(0x20000); // O_NOFOLLOW on Linux
    }
    opts.open(path)
}

async fn api_upload(
    State(state): State<Arc<DropSharedState>>,
    mut multipart: Multipart,
) -> impl IntoResponse {
    let inbox = downloads_subdir("VayliDrop");
    let mut uploaded: Vec<MobileFileView> = vec![];

    while let Ok(Some(field)) = multipart.next_field().await {
        let raw_name = field
            .file_name()
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("drop-{}", Uuid::new_v4()));
        let safe_name = sanitize_upload_filename(&raw_name);

        let Ok(bytes) = field.bytes().await else {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Failed to read upload payload" })),
            )
                .into_response();
        };

        let mut written_dest: Option<PathBuf> = None;
        for attempt in 0..1000u32 {
            let candidate = if attempt == 0 {
                inbox.join(&safe_name)
            } else {
                inbox.join(format!("{}-{}", attempt, safe_name))
            };
            match create_new_no_follow(&candidate) {
                Ok(mut f) => {
                    if let Err(e) = f.write_all(&bytes) {
                        let _ = fs::remove_file(&candidate);
                        return (
                            StatusCode::INTERNAL_SERVER_ERROR,
                            Json(serde_json::json!({ "error": format!("Write failed: {}", e) })),
                        )
                            .into_response();
                    }
                    written_dest = Some(candidate);
                    break;
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(e) => {
                    return (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        Json(serde_json::json!({ "error": format!("Create failed: {}", e) })),
                    )
                        .into_response();
                }
            }
        }

        let Some(dest) = written_dest else {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": "Could not allocate unique destination filename" })),
            )
                .into_response();
        };

        let item = DropFileItem {
            id: Uuid::new_v4().to_string(),
            name: safe_name,
            path: dest.to_string_lossy().to_string(),
            size_bytes: bytes.len() as u64,
            direction: "received".to_string(),
            created_at: Utc::now().timestamp_millis(),
        };
        state.received_files.write().insert(0, item.clone());
        let _ = state.app.emit("vayli-drop-received", &item);
        uploaded.push(MobileFileView::from(item));
    }

    let _ = state.ws_tx.send("refresh".to_string());
    (StatusCode::OK, Json(uploaded)).into_response()
}

#[derive(Deserialize)]
struct NoteBody {
    text: String,
}

async fn api_note(
    State(state): State<Arc<DropSharedState>>,
    Json(body): Json<NoteBody>,
) -> impl IntoResponse {
    let text = body.text.trim().to_string();
    if text.is_empty() {
        return StatusCode::BAD_REQUEST;
    }
    let note = DropNoteItem {
        id: Uuid::new_v4().to_string(),
        text,
        from: "phone".to_string(),
        created_at: Utc::now().timestamp_millis(),
    };
    state.notes.write().insert(0, note.clone());
    let _ = state.app.emit("vayli-drop-note", &note);
    let _ = state.ws_tx.send("refresh".to_string());
    StatusCode::OK
}

pub fn sanitize_content_disposition_filename(raw: &str) -> String {
    let cleaned: String = sanitize_upload_filename(raw)
        .chars()
        .filter(|c| !matches!(c, '"' | '\'' | ';' | '\\' | '\r' | '\n'))
        .collect();
    if cleaned.is_empty() {
        "download.bin".to_string()
    } else {
        cleaned
    }
}

async fn download_file(
    State(state): State<Arc<DropSharedState>>,
    AxumPath(id): AxumPath<String>,
) -> impl IntoResponse {
    let found = state
        .shared_files
        .read()
        .iter()
        .find(|f| f.id == id)
        .cloned();
    if let Some(item) = found {
        if let Ok(file) = tokio::fs::File::open(&item.path).await {
            let safe_disp = sanitize_content_disposition_filename(&item.name);
            let disp = format!("attachment; filename=\"{}\"", safe_disp);
            let chunk_stream = stream::unfold(file, |mut f| async move {
                let mut buf = vec![0u8; 64 * 1024];
                match f.read(&mut buf).await {
                    Ok(0) => None,
                    Ok(n) => {
                        buf.truncate(n);
                        Some((Ok::<Vec<u8>, std::io::Error>(buf), f))
                    }
                    Err(e) => Some((Err(e), f)),
                }
            });
            return (
                StatusCode::OK,
                [
                    (header::CONTENT_TYPE, "application/octet-stream".to_string()),
                    (header::CONTENT_DISPOSITION, disp),
                ],
                Body::from_stream(chunk_stream),
            )
                .into_response();
        }
    }
    (StatusCode::NOT_FOUND, "File not found").into_response()
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<DropSharedState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ws(socket, state))
}

async fn handle_ws(socket: WebSocket, state: Arc<DropSharedState>) {
    let (mut sender, mut receiver) = socket.split();
    let mut rx = state.ws_tx.subscribe();

    let send_task = tokio::spawn(async move {
        while let Ok(msg) = rx.recv().await {
            if msg == "__shutdown__" {
                let _ = sender.send(Message::Close(None)).await;
                break;
            }
            if sender.send(Message::Text(msg.into())).await.is_err() {
                break;
            }
        }
    });

    while let Some(Ok(_)) = receiver.next().await {}
    send_task.abort();
}

async fn mobile_page() -> Html<&'static str> {
    Html(
        r#"<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Vayli Drop</title>
<style>
  *{box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif}
  body{margin:0;background:#08090c;color:#f4f4f6;padding:18px;max-width:520px;margin-inline:auto}
  .card{background:#12141a;border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:16px;margin-bottom:14px}
  h1{font-size:20px;margin:0 0 4px;display:flex;align-items:center;gap:8px}
  .sub{font-size:12px;color:#94a3b8;margin-bottom:14px}
  .btn{background:#38bdf8;color:#05070a;border:0;border-radius:12px;padding:11px 16px;font-weight:600;width:100%;font-size:14px;cursor:pointer}
  .dropzone{border:1.5px dashed rgba(255,255,255,.22);border-radius:14px;padding:22px;text-align:center;margin-bottom:10px;cursor:pointer}
  input[type=text]{width:100%;background:#0a0b0f;border:1px solid rgba(255,255,255,.14);color:#fff;padding:10px 12px;border-radius:10px;margin-bottom:8px}
  .item{display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:13px}
  .item:last-child{border-bottom:0}
  a.dl{color:#38bdf8;text-decoration:none;font-weight:600}
  #status{font-size:12px;color:#4ade80;margin-top:8px;min-height:16px}
</style>
</head>
<body>
  <div class="card">
    <h1>Vayli Drop</h1>
    <div class="sub">Direct LAN transfer to your Omarchy Linux notch</div>
    <label class="dropzone" for="fileInput">
      <div>Tap to select photos, videos, or files</div>
      <input id="fileInput" type="file" multiple style="display:none"/>
    </label>
    <button class="btn" id="uploadBtn">Send Files to Desktop</button>
    <div id="status"></div>
  </div>
  <div class="card">
    <div style="font-weight:600;margin-bottom:8px;font-size:14px">Send Quick Text / Link</div>
    <input id="noteInput" type="text" placeholder="Paste URL or note..."/>
    <button class="btn" id="noteBtn" style="background:#a78bfa">Send to Notch</button>
  </div>
  <div class="card">
    <div style="font-weight:600;margin-bottom:6px;font-size:14px">Shared From Desktop</div>
    <div id="sharedList" style="color:#94a3b8;font-size:13px">Loading...</div>
  </div>
  <div class="card">
    <div style="font-weight:600;margin-bottom:6px;font-size:14px">Recent Notes</div>
    <div id="notesList" style="color:#94a3b8;font-size:13px">None yet</div>
  </div>
<script>
const st = document.getElementById('status');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function load() {
  const r = await fetch('/api/list');
  const d = await r.json();
  const sl = document.getElementById('sharedList');
  sl.innerHTML = d.sharedFiles.length ? d.sharedFiles.map(f =>
    `<div class="item"><span>${esc(f.name)}</span><a class="dl" href="/files/${encodeURIComponent(f.id)}">Download</a></div>`
  ).join('') : 'No files shared from desktop yet.';
  const nl = document.getElementById('notesList');
  nl.innerHTML = d.notes.length ? d.notes.map(n =>
    `<div class="item"><span><b>${esc(n.from)}:</b> ${esc(n.text)}</span></div>`
  ).join('') : 'No notes yet.';
}
document.getElementById('uploadBtn').onclick = async () => {
  const inp = document.getElementById('fileInput');
  if (!inp.files.length) { st.textContent = 'Pick at least one file first.'; return; }
  const fd = new FormData();
  for (const f of inp.files) fd.append('file', f);
  st.textContent = 'Uploading...';
  const r = await fetch('/api/upload', { method: 'POST', body: fd });
  if (r.ok) { st.textContent = 'Sent to desktop Vayli Drop!'; inp.value = ''; load(); }
  else st.textContent = 'Upload failed.';
};
document.getElementById('noteBtn').onclick = async () => {
  const inp = document.getElementById('noteInput');
  if (!inp.value.trim()) return;
  await fetch('/api/note', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text: inp.value }) });
  inp.value = ''; load();
};
const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
try { const ws = new WebSocket(`${wsProto}//${location.host}/ws`); ws.onmessage = () => load(); } catch {}
load();
</script>
</body>
</html>"#,
    )
}

pub fn escape_html(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}

pub fn sanitize_upload_filename(raw: &str) -> String {
    let base = raw.rsplit(['/', '\\']).next().unwrap_or(raw);
    let cleaned: String = base
        .chars()
        .filter(|c| !c.is_control())
        .map(|c| if c == '\0' { '_' } else { c })
        .collect();
    let trimmed = cleaned.trim().trim_start_matches('.').replace("..", "_");
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        "upload.bin".to_string()
    } else {
        trimmed
    }
}

pub fn encode_url_segment(segment: &str) -> String {
    urlencoding::encode(segment).into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escapes_xss_html_characters() {
        let payload = r#"<script>alert("x&y'z")</script>"#;
        assert_eq!(
            escape_html(payload),
            "&lt;script&gt;alert(&quot;x&amp;y&#39;z&quot;)&lt;/script&gt;"
        );
    }

    #[test]
    fn sanitizes_traversal_and_control_chars() {
        assert_eq!(sanitize_upload_filename("../../etc/passwd"), "passwd");
        assert_eq!(sanitize_upload_filename("..\\..\\secret.txt"), "secret.txt");
        assert_eq!(sanitize_upload_filename("hello\x00world.png"), "helloworld.png");
        assert_eq!(sanitize_upload_filename("..."), "upload.bin");
        assert_eq!(sanitize_upload_filename("photo 2026.jpg"), "photo 2026.jpg");
    }

    #[test]
    fn encodes_url_segments_safely() {
        assert_eq!(
            encode_url_segment("a b/c?d#e&f=1"),
            "a%20b%2Fc%3Fd%23e%26f%3D1"
        );
    }

    #[test]
    fn sanitizes_content_disposition_filenames() {
        let out = sanitize_content_disposition_filename("foo\";evil\r\nbar.txt");
        assert!(!out.contains('"'));
        assert!(!out.contains(';'));
        assert!(!out.contains('\r'));
        assert!(!out.contains('\n'));
        assert!(out.ends_with(".txt"));
    }
}

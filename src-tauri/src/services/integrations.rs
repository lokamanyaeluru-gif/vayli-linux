use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use sysinfo::System;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricLine {
    pub time_secs: f64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsResult {
    pub found: bool,
    pub synced: bool,
    pub lines: Vec<LyricLine>,
    pub plain: String,
}

fn parse_lrc(lrc: &str) -> Vec<LyricLine> {
    let mut lines = Vec::new();
    for raw in lrc.lines() {
        let trimmed = raw.trim();
        if !trimmed.starts_with('[') {
            continue;
        }
        if let Some(close) = trimmed.find(']') {
            let tag = &trimmed[1..close];
            let text = trimmed[close + 1..].trim().to_string();
            let parts: Vec<&str> = tag.split(':').collect();
            if parts.len() == 2 {
                if let (Ok(min), Ok(sec)) = (parts[0].parse::<f64>(), parts[1].parse::<f64>()) {
                    lines.push(LyricLine {
                        time_secs: min * 60.0 + sec,
                        text,
                    });
                }
            }
        }
    }
    lines.sort_by(|a, b| a.time_secs.partial_cmp(&b.time_secs).unwrap_or(std::cmp::Ordering::Equal));
    lines
}

pub async fn fetch_synced_lyrics(title: &str, artist: &str) -> LyricsResult {
    if title.trim().is_empty() {
        return LyricsResult {
            found: false,
            synced: false,
            lines: vec![],
            plain: String::new(),
        };
    }

    let client = reqwest::Client::builder()
        .user_agent("VayliLinux/0.1 (https://github.com/vayli-linux)")
        .timeout(Duration::from_secs(6))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let url = format!(
        "https://lrclib.net/api/get?track_name={}&artist_name={}",
        urlencoding::encode(title),
        urlencoding::encode(artist)
    );

    let mut payload = client
        .get(&url)
        .send()
        .await
        .ok()
        .filter(|r| r.status().is_success());

    let json = if let Some(resp) = payload.take() {
        resp.json::<Value>().await.ok()
    } else {
        // Fallback to search endpoint
        let search_url = format!(
            "https://lrclib.net/api/search?q={}",
            urlencoding::encode(&format!("{} {}", artist, title))
        );
        if let Ok(r) = client.get(&search_url).send().await {
            if let Ok(arr) = r.json::<Vec<Value>>().await {
                arr.into_iter().next()
            } else {
                None
            }
        } else {
            None
        }
    };

    if let Some(val) = json {
        let synced_raw = val
            .get("syncedLyrics")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let plain = val
            .get("plainLyrics")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        if !synced_raw.is_empty() {
            let lines = parse_lrc(synced_raw);
            return LyricsResult {
                found: true,
                synced: true,
                lines,
                plain,
            };
        }
        if !plain.is_empty() {
            return LyricsResult {
                found: true,
                synced: false,
                lines: plain
                    .lines()
                    .enumerate()
                    .map(|(i, l)| LyricLine {
                        time_secs: i as f64 * 4.0,
                        text: l.to_string(),
                    })
                    .collect(),
                plain,
            };
        }
    }

    LyricsResult {
        found: false,
        synced: false,
        lines: vec![],
        plain: String::new(),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyticsData {
    pub provider: String,
    pub live_visitors: u64,
    pub pageviews: u64,
    pub visitors: u64,
    pub bounce_rate: f64,
    pub avg_duration_secs: f64,
    pub series: Vec<(String, u64)>,
    pub is_live: bool,
    pub note: Option<String>,
}

pub async fn fetch_analytics(
    provider: &str,
    api_key: &str,
    site_id: &str,
    period: &str,
) -> Result<AnalyticsData, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;

    if provider == "plausible" {
        let auth = format!("Bearer {}", api_key);
        let rt_url = format!(
            "https://plausible.io/api/v1/stats/realtime/visitors?site_id={}",
            urlencoding::encode(site_id)
        );
        let live_visitors: u64 = client
            .get(&rt_url)
            .header("Authorization", &auth)
            .send()
            .await
            .map_err(|e| e.to_string())?
            .text()
            .await
            .unwrap_or_else(|_| "0".to_string())
            .trim()
            .parse()
            .unwrap_or(0);

        let agg_url = format!(
            "https://plausible.io/api/v1/stats/aggregate?site_id={}&period={}&metrics=visitors,pageviews,bounce_rate,visit_duration",
            urlencoding::encode(site_id),
            urlencoding::encode(period)
        );
        let agg_resp = client
            .get(&agg_url)
            .header("Authorization", &auth)
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !agg_resp.status().is_success() {
            return Err(format!("Plausible API returned HTTP {}", agg_resp.status()));
        }
        let agg: Value = agg_resp.json().await.map_err(|e| e.to_string())?;
        let r = &agg["results"];

        let ts_url = format!(
            "https://plausible.io/api/v1/stats/timeseries?site_id={}&period={}",
            urlencoding::encode(site_id),
            urlencoding::encode(period)
        );
        let mut series = vec![];
        if let Ok(ts_resp) = client.get(&ts_url).header("Authorization", &auth).send().await {
            if let Ok(ts_json) = ts_resp.json::<Value>().await {
                if let Some(arr) = ts_json.get("results").and_then(|v| v.as_array()) {
                    for pt in arr {
                        let date = pt.get("date").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        let vis = pt.get("visitors").and_then(|v| v.as_u64()).unwrap_or(0);
                        series.push((date, vis));
                    }
                }
            }
        }

        return Ok(AnalyticsData {
            provider: "plausible".to_string(),
            live_visitors,
            visitors: r["visitors"]["value"].as_u64().unwrap_or(0),
            pageviews: r["pageviews"]["value"].as_u64().unwrap_or(0),
            bounce_rate: r["bounce_rate"]["value"].as_f64().unwrap_or(0.0),
            avg_duration_secs: r["visit_duration"]["value"].as_f64().unwrap_or(0.0),
            series,
            is_live: true,
            note: None,
        });
    }

    // DataFast API
    let url = format!(
        "https://datafa.st/api/v1/analytics/overview?fields=visitors,pageviews,bounce_rate,session_duration&period={}",
        urlencoding::encode(period)
    );
    let resp = client
        .get(&url)
        .header("Authorization", format!("Bearer {}", api_key))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("DataFast API returned HTTP {}", resp.status()));
    }
    let json: Value = resp.json().await.map_err(|e| e.to_string())?;
    let data = json.get("data").unwrap_or(&json);
    Ok(AnalyticsData {
        provider: "datafast".to_string(),
        live_visitors: data.get("liveVisitors").and_then(|v| v.as_u64()).unwrap_or(0),
        visitors: data.get("visitors").and_then(|v| v.as_u64()).unwrap_or(0),
        pageviews: data.get("pageviews").and_then(|v| v.as_u64()).unwrap_or(0),
        bounce_rate: data.get("bounceRate").and_then(|v| v.as_f64()).unwrap_or(0.0),
        avg_duration_secs: data.get("sessionDuration").and_then(|v| v.as_f64()).unwrap_or(0.0),
        series: vec![],
        is_live: true,
        note: None,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaleItem {
    pub id: String,
    pub customer: String,
    pub product: String,
    pub amount_usd: f64,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RevenueData {
    pub provider: String,
    pub today_usd: f64,
    pub month_usd: f64,
    pub mrr_estimate_usd: f64,
    pub recent_sales: Vec<SaleItem>,
    pub is_live: bool,
}

pub async fn fetch_revenue(provider: &str, api_key: &str) -> Result<RevenueData, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;

    let now_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let day_ago = now_secs - 86_400;
    let month_ago = now_secs - 30 * 86_400;

    if provider == "stripe" {
        let url = format!("https://api.stripe.com/v1/charges?limit=50&created[gte]={}", month_ago);
        let resp = client
            .get(&url)
            .basic_auth(api_key, Some(""))
            .send()
            .await
            .map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!("Stripe API returned HTTP {}", resp.status()));
        }
        let json: Value = resp.json().await.map_err(|e| e.to_string())?;
        let mut today_usd = 0.0;
        let mut month_usd = 0.0;
        let mut sales = vec![];

        if let Some(arr) = json.get("data").and_then(|v| v.as_array()) {
            for c in arr {
                if !c.get("paid").and_then(|v| v.as_bool()).unwrap_or(false) {
                    continue;
                }
                let amount = c.get("amount").and_then(|v| v.as_f64()).unwrap_or(0.0) / 100.0;
                let created = c.get("created").and_then(|v| v.as_i64()).unwrap_or(0);
                month_usd += amount;
                if created >= day_ago {
                    today_usd += amount;
                }
                if sales.len() < 12 {
                    sales.push(SaleItem {
                        id: c.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                        customer: c
                            .get("billing_details")
                            .and_then(|b| b.get("email"))
                            .and_then(|v| v.as_str())
                            .or_else(|| c.get("receipt_email").and_then(|v| v.as_str()))
                            .unwrap_or("Customer")
                            .to_string(),
                        product: c
                            .get("description")
                            .and_then(|v| v.as_str())
                            .unwrap_or("Stripe Charge")
                            .to_string(),
                        amount_usd: amount,
                        created_at: created * 1000,
                    });
                }
            }
        }
        return Ok(RevenueData {
            provider: "stripe".to_string(),
            today_usd,
            month_usd,
            mrr_estimate_usd: month_usd,
            recent_sales: sales,
            is_live: true,
        });
    }

    // Gumroad API v2
    let url = format!(
        "https://api.gumroad.com/v2/sales?access_token={}",
        urlencoding::encode(api_key)
    );
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Gumroad API returned HTTP {}", resp.status()));
    }
    let json: Value = resp.json().await.map_err(|e| e.to_string())?;
    let mut today_usd = 0.0;
    let mut month_usd = 0.0;
    let mut sales = vec![];

    if let Some(arr) = json.get("sales").and_then(|v| v.as_array()) {
        for s in arr {
            let price = s.get("price").and_then(|v| v.as_f64()).unwrap_or(0.0) / 100.0;
            let ts = s
                .get("created_at")
                .and_then(|v| v.as_str())
                .and_then(|d| chrono::DateTime::parse_from_rfc3339(d).ok())
                .map(|dt| dt.timestamp())
                .unwrap_or(now_secs);
            if ts >= month_ago {
                month_usd += price;
            }
            if ts >= day_ago {
                today_usd += price;
            }
            if sales.len() < 12 {
                sales.push(SaleItem {
                    id: s.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    customer: s
                        .get("email")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Buyer")
                        .to_string(),
                    product: s
                        .get("product_name")
                        .and_then(|v| v.as_str())
                        .unwrap_or("Gumroad Product")
                        .to_string(),
                    amount_usd: price,
                    created_at: ts * 1000,
                });
            }
        }
    }

    Ok(RevenueData {
        provider: "gumroad".to_string(),
        today_usd,
        month_usd,
        mrr_estimate_usd: month_usd,
        recent_sales: sales,
        is_live: true,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiAgentProcess {
    pub name: String,
    pub pid: u32,
    pub mem_mb: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCodingScan {
    pub active_agents: Vec<AiAgentProcess>,
    pub detected_sessions_24h: usize,
    pub estimated_tokens_24h: u64,
    pub estimated_cost_usd: f64,
    pub breakdown_by_tool: HashMap<String, u64>,
}

fn scan_dir_recent_bytes(path: &PathBuf, cutoff_secs: u64) -> (usize, u64) {
    let mut files = 0usize;
    let mut bytes = 0u64;
    let Ok(entries) = fs::read_dir(path) else {
        return (0, 0);
    };
    for entry in entries.flatten().take(200) {
        let p = entry.path();
        if p.is_dir() {
            let (f, b) = scan_dir_recent_bytes(&p, cutoff_secs);
            files += f;
            bytes += b;
        } else if let Ok(meta) = entry.metadata() {
            let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
            if !matches!(ext, "jsonl" | "json" | "log" | "md") {
                continue;
            }
            if let Ok(mod_t) = meta.modified() {
                let secs = mod_t
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_secs())
                    .unwrap_or(0);
                if secs >= cutoff_secs {
                    files += 1;
                    bytes += meta.len();
                }
            }
        }
    }
    (files, bytes)
}

pub fn scan_ai_coding() -> AiCodingScan {
    let agent_keywords = [
        ("Claude Code", "claude"),
        ("Codex", "codex"),
        ("OpenCode", "opencode"),
        ("Aider", "aider"),
        ("Gemini CLI", "gemini"),
        ("Antigravity", "antigravity"),
        ("Cursor", "cursor"),
        ("Windsurf", "windsurf"),
    ];

    let mut active_agents = Vec::new();
    {
        // Scoped minimal process refresh so sysinfo drops all process handles immediately
        let mut sys = System::new();
        sys.refresh_processes_specifics(
            sysinfo::ProcessesToUpdate::All,
            true,
            sysinfo::ProcessRefreshKind::nothing()
                .with_cmd(sysinfo::UpdateKind::OnlyIfNotSet)
                .with_memory(),
        );
        for (pid, proc_) in sys.processes() {
            let pname = proc_.name().to_string_lossy().to_ascii_lowercase();
            let cmdline = proc_
                .cmd()
                .iter()
                .map(|s| s.to_string_lossy().to_ascii_lowercase())
                .collect::<Vec<_>>()
                .join(" ");
            for (label, kw) in &agent_keywords {
                if pname.contains(kw) || cmdline.contains(&format!("/{}", kw)) {
                    active_agents.push(AiAgentProcess {
                        name: (*label).to_string(),
                        pid: pid.as_u32(),
                        mem_mb: proc_.memory() as f64 / (1024.0 * 1024.0),
                    });
                    break;
                }
            }
            if active_agents.len() >= 12 {
                break;
            }
        }
    }

    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    let now_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let cutoff = now_secs.saturating_sub(86_400);

    let scan_targets = [
        ("Claude Code", home.join(".claude").join("projects")),
        ("Codex", home.join(".codex").join("sessions")),
        ("OpenCode", home.join(".local/share/opencode")),
        ("T3 / Antigravity", home.join(".t3/userdata/providers/antigravity")),
        ("Gemini", home.join(".gemini")),
    ];

    let mut total_sessions = 0usize;
    let mut total_tokens = 0u64;
    let mut breakdown = HashMap::new();

    for (label, dir) in scan_targets {
        if dir.exists() {
            let (f, b) = scan_dir_recent_bytes(&dir, cutoff);
            if f > 0 {
                // ~4 bytes per token in raw JSONL transcripts (conservative ratio / 8 for metadata overhead)
                let est_tokens = (b / 8).max(f as u64 * 1200);
                total_sessions += f;
                total_tokens += est_tokens;
                breakdown.insert(label.to_string(), est_tokens);
            }
        }
    }

    // Blended estimate ~$4.50 per 1M tokens
    let estimated_cost_usd = (total_tokens as f64 / 1_000_000.0) * 4.5;

    AiCodingScan {
        active_agents,
        detected_sessions_24h: total_sessions,
        estimated_tokens_24h: total_tokens,
        estimated_cost_usd,
        breakdown_by_tool: breakdown,
    }
}

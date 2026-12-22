use crate::services::storage::downloads_subdir;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertResult {
    pub input_path: String,
    pub output_path: String,
    pub output_size_bytes: u64,
    pub tool_used: String,
}

fn build_output_path(input: &Path, target_ext: &str) -> PathBuf {
    let stem = input
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("converted");
    let out_dir = downloads_subdir("VayliConverted");
    let mut candidate = out_dir.join(format!("{}.{}", stem, target_ext));
    let mut idx = 1;
    while candidate.exists() {
        candidate = out_dir.join(format!("{}-{}.{}", stem, idx, target_ext));
        idx += 1;
    }
    candidate
}

fn is_image_ext(ext: &str) -> bool {
    matches!(ext, "png" | "jpg" | "jpeg" | "webp" | "bmp" | "gif" | "ico" | "avif" | "tiff")
}

fn is_media_ext(ext: &str) -> bool {
    matches!(
        ext,
        "mp4" | "webm" | "mkv" | "mov" | "avi" | "mp3" | "wav" | "flac" | "ogg" | "m4a" | "aac" | "gif"
    )
}

fn markdown_to_html(md: &str) -> String {
    let mut body = String::new();
    for line in md.lines() {
        let trimmed = line.trim();
        if let Some(h) = trimmed.strip_prefix("### ") {
            body.push_str(&format!("<h3>{}</h3>\n", html_escape(h)));
        } else if let Some(h) = trimmed.strip_prefix("## ") {
            body.push_str(&format!("<h2>{}</h2>\n", html_escape(h)));
        } else if let Some(h) = trimmed.strip_prefix("# ") {
            body.push_str(&format!("<h1>{}</h1>\n", html_escape(h)));
        } else if let Some(li) = trimmed.strip_prefix("- ").or_else(|| trimmed.strip_prefix("* ")) {
            body.push_str(&format!("<li>{}</li>\n", html_escape(li)));
        } else if trimmed.is_empty() {
            body.push_str("<br/>\n");
        } else {
            body.push_str(&format!("<p>{}</p>\n", html_escape(trimmed)));
        }
    }
    format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><style>body{{font-family:system-ui,sans-serif;max-width:740px;margin:40px auto;line-height:1.6;padding:0 20px;color:#111;}}</style></head><body>\n{}</body></html>",
        body
    )
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

fn strip_html_tags(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut in_tag = false;
    for ch in html.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out
}

pub fn sanitize_target_format(raw: &str) -> Result<String, String> {
    let cleaned = raw.trim().trim_start_matches('.').to_ascii_lowercase();
    if cleaned.is_empty()
        || cleaned.len() > 10
        || !cleaned.bytes().all(|b| b.is_ascii_alphanumeric())
    {
        return Err(format!("Invalid target format: {}", raw));
    }
    Ok(cleaned)
}

pub fn convert_file(input_path: &str, target_format: &str) -> Result<ConvertResult, String> {
    let input = Path::new(input_path);
    if !input.exists() {
        return Err(format!("Source file does not exist: {}", input_path));
    }

    let target = sanitize_target_format(target_format)?;
    let src_ext = input
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();

    let output = build_output_path(input, &target);

    // 1. Image conversion via ImageMagick (`magick` / `convert`) or ffmpeg fallback
    if is_image_ext(&src_ext) && is_image_ext(&target) {
        let magick_res = Command::new("magick")
            .arg(input)
            .arg(&output)
            .output();
        if let Ok(o) = magick_res {
            if o.status.success() {
                let sz = fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
                return Ok(ConvertResult {
                    input_path: input_path.to_string(),
                    output_path: output.to_string_lossy().to_string(),
                    output_size_bytes: sz,
                    tool_used: "ImageMagick (magick)".to_string(),
                });
            }
        }
        let ff = Command::new("ffmpeg")
            .args(["-y", "-i"])
            .arg(input)
            .arg(&output)
            .output()
            .map_err(|e| format!("ffmpeg error: {}", e))?;
        if ff.status.success() {
            let sz = fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
            return Ok(ConvertResult {
                input_path: input_path.to_string(),
                output_path: output.to_string_lossy().to_string(),
                output_size_bytes: sz,
                tool_used: "ffmpeg".to_string(),
            });
        }
        return Err(String::from_utf8_lossy(&ff.stderr).to_string());
    }

    // 2. Audio/Video conversion via ffmpeg
    if is_media_ext(&src_ext) || is_media_ext(&target) {
        let mut cmd = Command::new("ffmpeg");
        cmd.args(["-y", "-i"]).arg(input);
        if target == "gif" {
            cmd.args(["-vf", "fps=12,scale=640:-1:flags=lanczos"]);
        } else if target == "mp3" {
            cmd.args(["-vn", "-b:a", "192k"]);
        } else if target == "wav" {
            cmd.args(["-vn"]);
        } else if target == "mp4" {
            cmd.args(["-c:v", "libx264", "-preset", "fast", "-crf", "23", "-c:a", "aac"]);
        }
        cmd.arg(&output);

        let out = cmd.output().map_err(|e| format!("Failed to run ffmpeg: {}", e))?;
        if !out.status.success() {
            let err = String::from_utf8_lossy(&out.stderr);
            let tail: String = err.lines().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n");
            return Err(format!("ffmpeg failed: {}", tail));
        }
        let sz = fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
        return Ok(ConvertResult {
            input_path: input_path.to_string(),
            output_path: output.to_string_lossy().to_string(),
            output_size_bytes: sz,
            tool_used: "ffmpeg".to_string(),
        });
    }

    // 3. Document conversions (built-in pure Rust + pandoc/libreoffice if available)
    if (src_ext == "md" || src_ext == "txt") && target == "html" {
        let raw = fs::read_to_string(input).map_err(|e| e.to_string())?;
        let html = markdown_to_html(&raw);
        fs::write(&output, &html).map_err(|e| e.to_string())?;
        return Ok(ConvertResult {
            input_path: input_path.to_string(),
            output_path: output.to_string_lossy().to_string(),
            output_size_bytes: html.len() as u64,
            tool_used: "Vayli Built-in Document Engine".to_string(),
        });
    }

    if src_ext == "html" && (target == "txt" || target == "md") {
        let raw = fs::read_to_string(input).map_err(|e| e.to_string())?;
        let text = strip_html_tags(&raw);
        fs::write(&output, &text).map_err(|e| e.to_string())?;
        return Ok(ConvertResult {
            input_path: input_path.to_string(),
            output_path: output.to_string_lossy().to_string(),
            output_size_bytes: text.len() as u64,
            tool_used: "Vayli Built-in Document Engine".to_string(),
        });
    }

    if src_ext == "json" && target == "txt" {
        let raw = fs::read_to_string(input).map_err(|e| e.to_string())?;
        let val: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
        let pretty = serde_json::to_string_pretty(&val).map_err(|e| e.to_string())?;
        fs::write(&output, &pretty).map_err(|e| e.to_string())?;
        return Ok(ConvertResult {
            input_path: input_path.to_string(),
            output_path: output.to_string_lossy().to_string(),
            output_size_bytes: pretty.len() as u64,
            tool_used: "Vayli JSON Formatter".to_string(),
        });
    }

    // Try pandoc if installed for rich doc formats (docx, pdf, md, rst, epub)
    if let Ok(out) = Command::new("pandoc")
        .arg(input)
        .arg("-o")
        .arg(&output)
        .output()
    {
        if out.status.success() {
            let sz = fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
            return Ok(ConvertResult {
                input_path: input_path.to_string(),
                output_path: output.to_string_lossy().to_string(),
                output_size_bytes: sz,
                tool_used: "pandoc".to_string(),
            });
        }
    }

    Err(format!(
        "Unsupported conversion from .{} to .{} (install pandoc for rich document conversions)",
        src_ext, target
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_target_format_against_traversal() {
        assert_eq!(sanitize_target_format(".PNG").unwrap(), "png");
        assert_eq!(sanitize_target_format("mp4").unwrap(), "mp4");
        assert!(sanitize_target_format("../sh").is_err());
        assert!(sanitize_target_format("png/../../x").is_err());
        assert!(sanitize_target_format("").is_err());
        assert!(sanitize_target_format("a".repeat(12).as_str()).is_err());
    }
}

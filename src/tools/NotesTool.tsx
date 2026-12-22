import React, { useEffect, useRef, useState } from "react";
import {
  Bold,
  CheckSquare,
  Code,
  Heading2,
  Italic,
  List,
  Plus,
  Square,
  Trash2,
} from "lucide-react";
import { useVayli } from "../context/VayliContext";
import { api } from "../lib/tauri";
import { Card, PillButton, ThemedInput } from "../components/ui";

interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

interface NoteDoc {
  id: string;
  title: string;
  body: string;
  checklist: ChecklistItem[];
  updatedAt: number;
}

const DEFAULT_NOTE: NoteDoc = {
  id: "welcome-note",
  title: "Quick Scratchpad",
  body: "Capture thoughts, terminal commands, or meeting snippets right inside your notch.",
  checklist: [
    { id: "c1", text: "Try Liquid Glass & Ember Dark themes", done: true },
    { id: "c2", text: "Test Vayli Drop from phone on Wi-Fi", done: false },
  ],
  updatedAt: Date.now(),
};

function isSafeLinkUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

/** XSS-safe inline Markdown parser returning React nodes (never uses dangerouslySetInnerHTML). */
function renderInlineMarkdown(
  text: string,
  accent: string
): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern =
    /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[([^\]]+)\]\(([^)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const full = match[0];
    if (full.startsWith("`") && full.endsWith("`")) {
      tokens.push(
        <code
          key={key++}
          className="px-1 py-0.5 rounded bg-white/10 font-mono text-[11px]"
        >
          {full.slice(1, -1)}
        </code>
      );
    } else if (full.startsWith("**") && full.endsWith("**")) {
      tokens.push(
        <strong key={key++} className="font-semibold">
          {full.slice(2, -2)}
        </strong>
      );
    } else if (full.startsWith("*") && full.endsWith("*")) {
      tokens.push(
        <em key={key++} className="italic">
          {full.slice(1, -1)}
        </em>
      );
    } else if (match[2] && match[3]) {
      const label = match[2];
      const href = match[3].trim();
      if (isSafeLinkUrl(href)) {
        tokens.push(
          <a
            key={key++}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:opacity-80"
            style={{ color: accent }}
          >
            {label}
          </a>
        );
      } else {
        tokens.push(label);
      }
    }
    lastIndex = match.index + full.length;
  }
  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

const SafeMarkdownPreview: React.FC<{
  markdown: string;
  accent: string;
}> = ({ markdown, accent }) => {
  if (!markdown.trim()) {
    return <div className="opacity-55 italic">Empty note</div>;
  }

  const lines = markdown.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // consume closing ```
      blocks.push(
        <pre
          key={key++}
          className="p-2 rounded-lg bg-black/45 border border-white/10 font-mono text-[11px] overflow-x-auto my-1"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    // Headings
    const hMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const cls =
        level === 1
          ? "text-sm font-bold mt-1"
          : level === 2
            ? "text-[13px] font-semibold mt-1"
            : "text-xs font-semibold opacity-90 mt-0.5";
      blocks.push(
        <div key={key++} className={cls}>
          {renderInlineMarkdown(hMatch[2], accent)}
        </div>
      );
      i++;
      continue;
    }

    // Checklist line (- [x] or - [ ])
    const chkMatch = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (chkMatch) {
      const done = chkMatch[1].toLowerCase() === "x";
      blocks.push(
        <div key={key++} className="flex items-start gap-1.5 pl-0.5">
          <span
            className="mt-0.5 text-[10px] font-bold shrink-0"
            style={{ color: done ? accent : "rgba(255,255,255,0.45)" }}
          >
            {done ? "☑" : "☐"}
          </span>
          <span className={done ? "line-through opacity-60" : ""}>
            {renderInlineMarkdown(chkMatch[2], accent)}
          </span>
        </div>
      );
      i++;
      continue;
    }

    // Unordered list
    const ulMatch = line.match(/^\s*[-*]\s+(.*)$/);
    if (ulMatch) {
      blocks.push(
        <div key={key++} className="flex items-start gap-1.5 pl-1">
          <span className="opacity-55">•</span>
          <span>{renderInlineMarkdown(ulMatch[1], accent)}</span>
        </div>
      );
      i++;
      continue;
    }

    // Ordered list
    const olMatch = line.match(/^\s*(\d+\.)\s+(.*)$/);
    if (olMatch) {
      blocks.push(
        <div key={key++} className="flex items-start gap-1.5 pl-1">
          <span className="opacity-55 tabular-nums">{olMatch[1]}</span>
          <span>{renderInlineMarkdown(olMatch[2], accent)}</span>
        </div>
      );
      i++;
      continue;
    }

    // Blockquote
    const bqMatch = line.match(/^\s*>\s?(.*)$/);
    if (bqMatch) {
      blocks.push(
        <div
          key={key++}
          className="pl-2 border-l-2 opacity-80 italic"
          style={{ borderColor: accent }}
        >
          {renderInlineMarkdown(bqMatch[1], accent)}
        </div>
      );
      i++;
      continue;
    }

    if (!line.trim()) {
      blocks.push(<div key={key++} className="h-1.5" />);
    } else {
      blocks.push(
        <p key={key++} className="leading-relaxed">
          {renderInlineMarkdown(line, accent)}
        </p>
      );
    }
    i++;
  }

  return <div className="space-y-1">{blocks}</div>;
};

export const NotesTool: React.FC = () => {
  const { themeSpec } = useVayli();
  const [notes, setNotes] = useState<NoteDoc[]>([DEFAULT_NOTE]);
  const [activeId, setActiveId] = useState<string>(DEFAULT_NOTE.id);
  const [newTask, setNewTask] = useState("");
  const [preview, setPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    api.storeLoad<NoteDoc[]>("notes", [DEFAULT_NOTE]).then((loaded) => {
      if (loaded.length > 0) {
        setNotes(loaded);
        setActiveId(loaded[0].id);
      }
    });
  }, []);

  const saveAll = (next: NoteDoc[]) => {
    setNotes(next);
    api.storeSave("notes", next);
  };

  const active = notes.find((n) => n.id === activeId) || notes[0];

  const updateActive = (patch: Partial<NoteDoc>) => {
    if (!active) return;
    const next = notes.map((n) =>
      n.id === active.id ? { ...n, ...patch, updatedAt: Date.now() } : n
    );
    saveAll(next);
  };

  const addNote = () => {
    const doc: NoteDoc = {
      id: `note-${Date.now()}`,
      title: `Note ${notes.length + 1}`,
      body: "",
      checklist: [],
      updatedAt: Date.now(),
    };
    saveAll([doc, ...notes]);
    setActiveId(doc.id);
  };

  const wrapSnippet = (prefix: string, suffix = prefix) => {
    if (!active) return;
    const el = textareaRef.current;
    if (el && !preview) {
      const start = el.selectionStart ?? active.body.length;
      const end = el.selectionEnd ?? active.body.length;
      const selected = active.body.slice(start, end) || "text";
      const nextBody =
        active.body.slice(0, start) +
        prefix +
        selected +
        suffix +
        active.body.slice(end);
      updateActive({ body: nextBody });
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(
          start + prefix.length,
          start + prefix.length + selected.length
        );
      });
      return;
    }
    updateActive({
      body: `${active.body}${active.body ? "\n" : ""}${prefix}text${suffix}`,
    });
  };

  const addCheckItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !newTask.trim()) return;
    updateActive({
      checklist: [
        ...active.checklist,
        { id: `chk-${Date.now()}`, text: newTask.trim(), done: false },
      ],
    });
    setNewTask("");
  };

  return (
    <div className="grid grid-cols-12 gap-2.5 h-[196px]">
      {/* Sidebar list */}
      <div className="col-span-4 flex flex-col gap-2 min-h-0">
        <PillButton active onClick={addNote} className="w-full">
          <Plus className="w-3.5 h-3.5" /> New Note
        </PillButton>
        <div className="flex-1 overflow-y-auto vayli-scroll space-y-1.5 pr-1">
          {notes.map((n) => {
            const sel = n.id === active?.id;
            return (
              <div
                key={n.id}
                onClick={() => setActiveId(n.id)}
                className="p-2 rounded-xl border cursor-pointer flex items-center justify-between gap-1.5"
                style={{
                  background: sel ? themeSpec.accentSoft : themeSpec.cardBg,
                  borderColor: sel ? themeSpec.accent : themeSpec.cardBorder,
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {n.title || "Untitled"}
                  </div>
                  <div
                    className="text-[10px] truncate"
                    style={{ color: themeSpec.textSecondary }}
                  >
                    {n.checklist.length} tasks •{" "}
                    {new Date(n.updatedAt).toLocaleDateString()}
                  </div>
                </div>
                {notes.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const rem = notes.filter((x) => x.id !== n.id);
                      saveAll(rem);
                      if (sel && rem[0]) setActiveId(rem[0].id);
                    }}
                    className="p-1 text-rose-400 hover:bg-rose-500/20 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Editor + Interactive Checklist */}
      {active && (
        <Card className="col-span-8 flex flex-col gap-2 min-h-0">
          <div className="flex items-center justify-between gap-2">
            <input
              value={active.title}
              onChange={(e) => updateActive({ title: e.target.value })}
              className="bg-transparent text-sm font-bold outline-none flex-1"
              placeholder="Note title..."
            />
            <div className="flex items-center gap-1">
              <button
                onClick={() => wrapSnippet("**")}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                title="Bold"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => wrapSnippet("*")}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                title="Italic"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => wrapSnippet("## ", "")}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                title="Heading"
              >
                <Heading2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => wrapSnippet("- ", "")}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                title="List"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => wrapSnippet("`")}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                title="Code"
              >
                <Code className="w-3.5 h-3.5" />
              </button>
              <PillButton
                active={preview}
                onClick={() => setPreview(!preview)}
                className="px-2 py-0.5 text-[10px]"
              >
                {preview ? "Edit" : "Preview"}
              </PillButton>
            </div>
          </div>

          {preview ? (
            <div
              className="flex-1 overflow-y-auto vayli-scroll text-xs p-2.5 rounded-xl"
              style={{
                backgroundColor: themeSpec.isLight
                  ? "rgba(15,23,42,0.05)"
                  : "rgba(0,0,0,0.20)",
                color: themeSpec.textPrimary,
              }}
            >
              <SafeMarkdownPreview
                markdown={active.body}
                accent={themeSpec.accent}
              />
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              value={active.body}
              onChange={(e) => updateActive({ body: e.target.value })}
              placeholder="Write notes in markdown or plain text..."
              className="flex-1 resize-none rounded-xl p-2 text-xs border outline-none vayli-scroll"
              style={{
                borderColor: themeSpec.cardBorder,
                backgroundColor: themeSpec.isLight
                  ? "rgba(15,23,42,0.05)"
                  : "rgba(0,0,0,0.20)",
                color: themeSpec.textPrimary,
              }}
            />
          )}

          {/* Interactive Checklist */}
          <div className="border-t pt-1.5 space-y-1" style={{ borderColor: themeSpec.cardBorder }}>
            <div className="max-h-[46px] overflow-y-auto vayli-scroll space-y-1">
              {active.checklist.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <button
                    onClick={() =>
                      updateActive({
                        checklist: active.checklist.map((c) =>
                          c.id === item.id ? { ...c, done: !c.done } : c
                        ),
                      })
                    }
                    className="flex items-center gap-1.5 text-left cursor-pointer flex-1 min-w-0"
                  >
                    {item.done ? (
                      <CheckSquare
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: themeSpec.accent }}
                      />
                    ) : (
                      <Square
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: themeSpec.textSecondary }}
                      />
                    )}
                    <span
                      className={`truncate ${item.done ? "line-through opacity-55" : ""}`}
                    >
                      {item.text}
                    </span>
                  </button>
                  <button
                    onClick={() =>
                      updateActive({
                        checklist: active.checklist.filter((c) => c.id !== item.id),
                      })
                    }
                    className="opacity-50 hover:opacity-100 text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={addCheckItem} className="flex gap-1.5">
              <ThemedInput
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Add checklist item..."
              />
              <PillButton type="submit">Add</PillButton>
            </form>
          </div>
        </Card>
      )}
    </div>
  );
};

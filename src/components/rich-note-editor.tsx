"use client";

import React, { useEffect, useRef } from "react";
import { Bold, Eraser, Italic, List, Type, Underline } from "lucide-react";
import { isShiftNoteEmpty, sanitizeShiftNoteHtml } from "@/lib/note-format";
import { cn } from "@/lib/utils";

interface RichNoteEditorProps {
  id?: string;
  value: string;
  onChange: (htmlValue: string) => void;
  placeholder?: string;
  minHeightClass?: string;
}

const COLOR_SWATCHES = [
  { label: "Đen đậm (Mặc định)", color: "#0F172A", swatchClass: "bg-slate-900" },
  { label: "Xanh Navy", color: "#0F295C", swatchClass: "bg-[#0F295C]" },
  { label: "Xanh dương", color: "#1D4ED8", swatchClass: "bg-blue-700" },
  { label: "Đỏ lưu ý", color: "#DC2626", swatchClass: "bg-red-600" },
  { label: "Chữ nhạt (Xám)", color: "#64748B", swatchClass: "bg-slate-500" },
];

/**
 * Shared note renderer used identically in Settings preview, Shift History, and PNG Export Board.
 * Preserves line breaks, bold/light weights, italic, underline, colors, sizes, and lists.
 */
export function ShiftNoteDisplay({
  html,
  emptyFallback = "Không có ghi chú thêm",
  className,
}: {
  html: string;
  emptyFallback?: string;
  className?: string;
}) {
  if (isShiftNoteEmpty(html)) {
    return (
      <span
        className={className}
        style={{
          fontSize: "13.5px",
          fontWeight: 500,
          color: "#64748B",
          lineHeight: 1.55,
        }}
      >
        {emptyFallback}
      </span>
    );
  }

  const safeHtml = sanitizeShiftNoteHtml(html);

  return (
    <div
      className={cn(
        "rtg-shift-note-rendered text-[13.5px] leading-[1.55] text-slate-800 whitespace-pre-wrap break-words [&_p]:m-0 [&_div]:m-0 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_b]:font-extrabold [&_strong]:font-extrabold",
        className
      )}
      dangerouslySetInnerHTML={{ __html: safeHtml }}
    />
  );
}

/**
 * Lightweight WYSIWYG rich text editor for GHI CHÚ CA.
 * Supports multi-line Enter breaks, Bold, Italic, Underline, Light text, Font Sizes, Colors & Bullet Lists.
 */
export function RichNoteEditor({
  id,
  value,
  onChange,
  placeholder = "Nhập ghi chú ca (hỗ trợ Enter xuống dòng, in đậm, chữ nhạt, đổi màu)...",
  minHeightClass = "min-h-28",
}: RichNoteEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastHtmlRef = useRef<string>("");

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const normalized = sanitizeShiftNoteHtml(value);
    if (normalized !== lastHtmlRef.current && el.innerHTML !== normalized) {
      el.innerHTML = normalized;
      lastHtmlRef.current = normalized;
    }
  }, [value]);

  function emitChange() {
    const el = editorRef.current;
    if (!el) return;
    const cleaned = sanitizeShiftNoteHtml(el.innerHTML);
    lastHtmlRef.current = cleaned;
    onChange(cleaned);
  }

  function execCommand(cmd: string, arg?: string) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(cmd, false, arg);
    emitChange();
  }

  function applyLightStyle() {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const text = sel.toString();
      document.execCommand(
        "insertHTML",
        false,
        `<span style="font-weight: 400; color: #64748B">${text.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</span>`
      );
    } else {
      document.execCommand("foreColor", false, "#64748B");
    }
    emitChange();
  }

  function applyFontSize(sizeCode: "2" | "3" | "4") {
    execCommand("fontSize", sizeCode);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLDivElement>) {
    e.preventDefault();
    const plain = e.clipboardData.getData("text/plain");
    const htmlWithBreaks = plain
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\r\n|\r|\n/g, "<br>");
    document.execCommand("insertHTML", false, htmlWithBreaks);
    emitChange();
  }

  const isEmpty = isShiftNoteEmpty(value);

  return (
    <div className="rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20">
      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-2.5 py-2">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand("bold")}
          title="In đậm (Ctrl+B)"
          aria-label="In đậm"
          className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-extrabold text-slate-800 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
        >
          <Bold className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand("italic")}
          title="In nghiêng (Ctrl+I)"
          aria-label="In nghiêng"
          className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-800 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
        >
          <Italic className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand("underline")}
          title="Gạch chân (Ctrl+U)"
          aria-label="Gạch chân"
          className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-800 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
        >
          <Underline className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={applyLightStyle}
          title="Chữ nhạt (nhẹ nét, màu xám)"
          className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs font-normal text-slate-500 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
        >
          Chữ nhạt
        </button>

        <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden="true" />

        {/* Font Size Presets */}
        <div className="inline-flex items-center gap-0.5" role="group" aria-label="Cỡ chữ">
          <Type className="h-3.5 w-3.5 text-slate-400 mr-0.5" aria-hidden="true" />
          {[
            { code: "2" as const, label: "Nhỏ" },
            { code: "3" as const, label: "Vừa" },
            { code: "4" as const, label: "Lớn" },
          ].map((s) => (
            <button
              key={s.code}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFontSize(s.code)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
            >
              {s.label}
            </button>
          ))}
        </div>

        <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden="true" />

        {/* Color Swatches */}
        <div className="inline-flex items-center gap-1" role="group" aria-label="Màu chữ">
          {COLOR_SWATCHES.map((swatch) => (
            <button
              key={swatch.color}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => execCommand("foreColor", swatch.color)}
              title={swatch.label}
              aria-label={swatch.label}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white hover:scale-105 transition-transform cursor-pointer"
            >
              <span className={cn("h-4 w-4 rounded-full", swatch.swatchClass)} />
            </button>
          ))}
        </div>

        <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand("insertUnorderedList")}
          title="Danh sách gạch đầu dòng"
          aria-label="Danh sách gạch đầu dòng"
          className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
        >
          <List className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCommand("removeFormat")}
          title="Xóa định dạng vùng đang chọn"
          aria-label="Xóa định dạng"
          className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-600 hover:bg-red-50 hover:text-red-700 cursor-pointer ml-auto"
        >
          <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Editable Content Area */}
      <div className="relative">
        {isEmpty && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3.5 top-3 text-sm text-slate-400 select-none"
          >
            {placeholder}
          </div>
        )}
        <div
          id={id}
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          onInput={emitChange}
          onBlur={emitChange}
          onPaste={handlePaste}
          className={cn(
            "w-full px-3.5 py-3 text-[13.5px] leading-[1.55] text-slate-800 outline-none whitespace-pre-wrap break-words [&_p]:m-0 [&_div]:m-0 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_b]:font-extrabold [&_strong]:font-extrabold",
            minHeightClass
          )}
        />
      </div>
    </div>
  );
}

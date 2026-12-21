/**
 * Safe HTML formatting & sanitization helpers for RTG Shift Notes (GHI CHÚ CA).
 * Ensures line breaks, bold/light weights, italic, underline, font sizes, and text colors
 * configured in Settings render identically in Step 3 and in exported PNG files.
 */

const ALLOWED_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "br",
  "div",
  "p",
  "span",
  "ul",
  "ol",
  "li",
  "font",
]);

const SAFE_COLOR_REGEX = /^(#[0-9a-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(0|1|0?\.\d+)\s*\)|[a-z]{3,20})$/i;
const SAFE_FONT_SIZE_REGEX = /^(\d{1,2}(\.\d+)?(px|rem|em)|small|medium|large)$/i;
const SAFE_FONT_WEIGHT_REGEX = /^(normal|bold|lighter|bolder|[1-9]00)$/i;
const SAFE_TEXT_ALIGN_REGEX = /^(left|center|right)$/i;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeStyleAttr(rawStyle: string): string {
  const safeParts: string[] = [];
  for (const decl of rawStyle.split(";")) {
    const idx = decl.indexOf(":");
    if (idx === -1) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!val || /url\(|expression\(|javascript:/i.test(val)) continue;

    if (prop === "color" && SAFE_COLOR_REGEX.test(val)) {
      safeParts.push(`color: ${val}`);
    } else if (prop === "font-weight" && SAFE_FONT_WEIGHT_REGEX.test(val)) {
      safeParts.push(`font-weight: ${val}`);
    } else if (prop === "font-style" && (val === "italic" || val === "normal")) {
      safeParts.push(`font-style: ${val}`);
    } else if (prop === "text-decoration" && /^(underline|line-through|none)$/i.test(val)) {
      safeParts.push(`text-decoration: ${val}`);
    } else if (prop === "font-size" && SAFE_FONT_SIZE_REGEX.test(val)) {
      safeParts.push(`font-size: ${val}`);
    } else if (prop === "text-align" && SAFE_TEXT_ALIGN_REGEX.test(val)) {
      safeParts.push(`text-align: ${val}`);
    }
  }
  return safeParts.join("; ");
}

export function looksLikeHtmlNote(value: string): boolean {
  return /<\/?(b|strong|i|em|u|br|div|p|span|ul|ol|li|font)\b/i.test(value);
}

/**
 * Converts plain text (preserving newlines) or HTML into sanitized HTML
 * safe for rendering inside both the WYSIWYG editor and PNG export board.
 */
export function sanitizeShiftNoteHtml(input: string): string {
  if (!input) return "";

  if (!looksLikeHtmlNote(input)) {
    return escapeHtml(input).replace(/\r\n|\r|\n/g, "<br>");
  }

  // Client-side DOM parser sanitization (exact & reliable)
  if (typeof window !== "undefined" && typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${input}</div>`, "text/html");
    const root = doc.body.firstElementChild;
    if (!root) return "";

    const cleanNode = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return escapeHtml(node.textContent ?? "");
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return "";

      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      const childrenHtml = Array.from(el.childNodes).map(cleanNode).join("");

      if (!ALLOWED_TAGS.has(tag)) {
        return childrenHtml;
      }

      if (tag === "br") return "<br>";

      // Convert legacy <font color="..." size="..."> emitted by execCommand into clean <span>
      if (tag === "font") {
        const styles: string[] = [];
        const colorAttr = el.getAttribute("color");
        if (colorAttr && SAFE_COLOR_REGEX.test(colorAttr.trim())) {
          styles.push(`color: ${colorAttr.trim()}`);
        }
        const sizeAttr = el.getAttribute("size");
        const sizeMap: Record<string, string> = {
          "1": "11px",
          "2": "12px",
          "3": "13.5px",
          "4": "15px",
          "5": "17px",
        };
        if (sizeAttr && sizeMap[sizeAttr]) {
          styles.push(`font-size: ${sizeMap[sizeAttr]}`);
        }
        const inlineStyle = sanitizeStyleAttr(el.getAttribute("style") ?? "");
        if (inlineStyle) styles.push(inlineStyle);
        return styles.length > 0
          ? `<span style="${styles.join("; ")}">${childrenHtml}</span>`
          : `<span>${childrenHtml}</span>`;
      }

      const safeStyle = sanitizeStyleAttr(el.getAttribute("style") ?? "");
      const styleAttr = safeStyle ? ` style="${safeStyle}"` : "";
      return `<${tag}${styleAttr}>${childrenHtml}</${tag}>`;
    };

    return Array.from(root.childNodes).map(cleanNode).join("");
  }

  // SSR / Node fallback sanitizer: strip unsafe tags & event handlers
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/\son\w+="[^"]*"/gi, "")
    .replace(/\son\w+='[^']*'/gi, "")
    .replace(/javascript:/gi, "");
}

export function extractPlainTextFromNote(input: string): string {
  if (!input) return "";
  if (!looksLikeHtmlNote(input)) return input.trim();
  return input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(div|p|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function isShiftNoteEmpty(input: string): boolean {
  return extractPlainTextFromNote(input).length === 0;
}

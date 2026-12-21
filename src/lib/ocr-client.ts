import { GoogleGenAI, Type } from "@google/genai";
import type { OcrApiResponse, OcrExtractedRow, ProductivityMetric } from "@/types/rtg";

const STORAGE_GEMINI_KEY = "rtg_ops_gemini_api_key_v1";
const PRIMARY_OCR_MODEL = process.env.GEMINI_OCR_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_OCR_MODEL = "gemini-4-hydrogen";
const REQUEST_TIMEOUT_MS = 25_000;

export type OcrTargetMode = "auto" | ProductivityMetric;

const INTERACTIONS_OCR_SCHEMA = {
  type: "object",
  properties: {
    detected_year: { type: "integer" },
    detected_month: { type: "integer" },
    source_title: { type: "string" },
    rows: {
      type: "array",
      items: {
        type: "object",
        properties: {
          employee_name: { type: "string" },
          total_value: { type: "number" },
          lift_value: { type: "number" },
          shifting_value: { type: "number" },
          raw_note: { type: "string" },
        },
        required: ["employee_name"],
      },
    },
  },
  required: ["rows"],
};

const GENERATE_CONTENT_OCR_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detected_year: { type: Type.INTEGER, nullable: true },
    detected_month: { type: Type.INTEGER, nullable: true },
    source_title: { type: Type.STRING, nullable: true },
    rows: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          employee_name: { type: Type.STRING },
          total_value: { type: Type.NUMBER, nullable: true },
          lift_value: { type: Type.NUMBER, nullable: true },
          shifting_value: { type: Type.NUMBER, nullable: true },
          raw_note: { type: Type.STRING, nullable: true },
        },
        required: ["employee_name"],
      },
    },
  },
  required: ["rows"],
};

export function getSavedCustomGeminiKey(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(STORAGE_GEMINI_KEY)?.trim() ?? "";
}

export function saveCustomGeminiKey(key: string): void {
  if (typeof window === "undefined") return;
  const clean = key.trim();
  if (clean) window.localStorage.setItem(STORAGE_GEMINI_KEY, clean);
  else window.localStorage.removeItem(STORAGE_GEMINI_KEY);
}

export function resolveGeminiApiKey(overrideKey?: string): string {
  const custom = overrideKey?.trim() || getSavedCustomGeminiKey();
  if (custom) return custom;
  const viteKey = (typeof import.meta !== "undefined" && import.meta.env?.VITE_GEMINI_API_KEY) || "";
  if (viteKey && !viteKey.includes("your-gemini-api-key")) return viteKey.trim();
  const envKey = process.env.GEMINI_API_KEY || process.env.API_KEY || "";
  if (envKey && !envKey.includes("your-gemini-api-key")) return envKey.trim();
  return "";
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} quá thời gian (${Math.round(ms / 1000)}s).`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function fileToRawBase64(file: File): Promise<{ data: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const [header, base64] = result.includes(",") ? result.split(",") : ["", result];
      const mimeMatch = header.match(/data:([^;]+);base64/i);
      resolve({ data: base64, mimeType: file.type || mimeMatch?.[1] || "image/jpeg" });
    };
    reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh từ thiết bị."));
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses & resizes images to <= 1600px JPEG (0.86 quality) for ultra-fast Vision OCR
 * while keeping Vietnamese table characters crisp and legible.
 */
async function optimizeImageForFastOcr(file: File): Promise<{ data: string; mimeType: string }> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return fileToRawBase64(file);
  }
  // Tiny screenshots (< 450KB) in PNG/JPEG can be sent directly with zero canvas overhead
  if (["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size <= 450 * 1024) {
    return fileToRawBase64(file);
  }

  try {
    const bitmapUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể giải mã ảnh."));
      el.src = bitmapUrl;
    });
    URL.revokeObjectURL(bitmapUrl);

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1000) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1000) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fileToRawBase64(file);

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    const base64 = dataUrl.split(",")[1] ?? "";
    if (!base64) return fileToRawBase64(file);
    return { data: base64, mimeType: "image/jpeg" };
  } catch {
    return fileToRawBase64(file);
  }
}

function parseVietnameseNumber(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.max(0, raw);
  const s = String(raw ?? "").trim();
  if (!s) return 0;
  const cleaned = s.replace(/[^\d.,-]/g, "");
  if (!cleaned) return 0;
  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) return Number(cleaned.replace(/\./g, "")) || 0;
  if (/^\d{1,3}(,\d{3})+$/.test(cleaned)) return Number(cleaned.replace(/,/g, "")) || 0;
  return Math.max(0, Number(cleaned.replace(",", ".")) || 0);
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) return fenceMatch[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

interface RawOcrJsonRow {
  employee_name?: string;
  total_value?: unknown;
  productivity_value?: unknown;
  lift_value?: unknown;
  shifting_value?: unknown;
  raw_note?: string;
}

function parseOcrPayload(
  rawText: string,
  modelUsed: string,
  targetMode: OcrTargetMode,
  elapsedMs: number
): OcrApiResponse {
  const jsonText = extractJsonText(rawText);
  const parsed = JSON.parse(jsonText) as {
    detected_year?: number | null;
    detected_month?: number | null;
    source_title?: string;
    rows?: RawOcrJsonRow[];
  };

  const cleanRows: OcrExtractedRow[] = (Array.isArray(parsed.rows) ? parsed.rows : [])
    .map((r) => {
      const name = String(r.employee_name ?? "").trim();
      const totalRaw = parseVietnameseNumber(r.total_value ?? r.productivity_value);
      const liftRaw = parseVietnameseNumber(r.lift_value);
      const shiftRaw = parseVietnameseNumber(r.shifting_value);

      let productivity_value = totalRaw;
      let lift_value = liftRaw;
      let shifting_value = shiftRaw;

      if (targetMode === "total") {
        productivity_value = totalRaw || liftRaw || shiftRaw;
        lift_value = 0;
        shifting_value = 0;
      } else if (targetMode === "lift") {
        lift_value = liftRaw || totalRaw || shiftRaw;
        productivity_value = 0;
        shifting_value = 0;
      } else if (targetMode === "shifting") {
        shifting_value = shiftRaw || totalRaw || liftRaw;
        productivity_value = 0;
        lift_value = 0;
      } else {
        // Auto mode: if total is missing but lift + shifting exist, compute total
        if (productivity_value === 0 && (lift_value > 0 || shifting_value > 0)) {
          productivity_value = lift_value + shifting_value;
        }
      }

      return {
        employee_name: name,
        productivity_value,
        lift_value,
        shifting_value,
        raw_note: r.raw_note ? String(r.raw_note) : undefined,
        confidence: 0.94,
      };
    })
    .filter((r) => r.employee_name.length > 0);

  return {
    detected_year:
      typeof parsed.detected_year === "number" &&
      parsed.detected_year >= 2020 &&
      parsed.detected_year <= 2100
        ? parsed.detected_year
        : null,
    detected_month:
      typeof parsed.detected_month === "number" &&
      parsed.detected_month >= 1 &&
      parsed.detected_month <= 12
        ? parsed.detected_month
        : null,
    source_title: parsed.source_title ? String(parsed.source_title) : undefined,
    model_used: modelUsed,
    elapsed_ms: elapsedMs,
    rows: cleanRows,
  };
}

function buildCompactOcrPrompt(targetMode: OcrTargetMode): string {
  const modeHint =
    targetMode === "lift"
      ? "Bảng này là Sản lượng Nâng hạ: điền số vào lift_value."
      : targetMode === "shifting"
      ? "Bảng này là Sản lượng Đảo chuyển: điền số vào shifting_value."
      : targetMode === "total"
      ? "Bảng này là Sản lượng Tổng: điền số vào total_value."
      : "Nếu bảng có nhiều cột, điền chính xác: total_value (Tổng / Tổng SL), lift_value (Nâng hạ / Xếp dỡ / Giao nhận), shifting_value (Đảo chuyển / Chuyển bãi). Nếu chỉ có 1 cột số liệu thì điền vào total_value.";

  return [
    "Đọc nhanh bảng sản lượng nhân sự Tổ RTG trong ảnh và xuất JSON.",
    "Giữ chính xác dấu tiếng Việt và ký hiệu phân biệt như '(B)', '(A)'.",
    "Số liệu xuất dạng số thuần (bỏ dấu chấm/phẩy ngăn cách hàng nghìn). Bỏ dòng tiêu đề và dòng Tổng cộng.",
    modeHint,
    "Nếu tiêu đề có tháng/năm, điền detected_month (1-12) và detected_year (4 chữ số).",
  ].join("\n");
}

function formatReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  if (/API_KEY_INVALID|API key not valid|401|403/i.test(raw)) {
    return "GEMINI_API_KEY không hợp lệ hoặc chưa được kích hoạt. Kiểm tra khóa tại aistudio.google.com/apikey.";
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return "Gemini API đang quá giới hạn lượt gọi (429). Vui lòng chờ vài giây rồi thử lại.";
  }
  if (/Failed to fetch|NetworkError/i.test(raw)) {
    return "Lỗi mạng khi kết nối máy chủ Gemini API.";
  }
  return raw || "Không thể đọc số liệu từ hình ảnh này.";
}

/**
 * High-speed Gemini Vision OCR extractor:
 * - Compresses image to <= 1600px JPEG for rapid upload & tokenization.
 * - Uses gemini-3.5-flash-lite with thinking_level="minimal" (2–5s response).
 * - Clean single fallback to generateContent + gemini-4-hydrogen with strict timeout.
 */
export async function extractProductivityFromImage(
  imageFile: File,
  targetMode: OcrTargetMode = "auto",
  apiKeyOverride?: string,
  onProgress?: (stage: string) => void
): Promise<OcrApiResponse> {
  const apiKey = resolveGeminiApiKey(apiKeyOverride);
  if (!apiKey) {
    throw new Error(
      "Chưa có GEMINI_API_KEY. Hãy dán khóa API (lấy miễn phí tại aistudio.google.com/apikey) ở ô cấu hình khóa bên trên."
    );
  }

  const startedAt = Date.now();
  onProgress?.("Đang tối ưu kích thước ảnh...");
  const { data: base64Image, mimeType } = await optimizeImageForFastOcr(imageFile);

  const promptText = buildCompactOcrPrompt(targetMode);
  const ai = new GoogleGenAI({ apiKey });

  // Attempt 1: Fast Interactions API with minimal thinking (gemini-3.5-flash-lite)
  onProgress?.(`Đang đọc bảng bằng ${PRIMARY_OCR_MODEL}...`);
  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: PRIMARY_OCR_MODEL,
        store: false,
        generation_config: {
          thinking_level: "minimal",
          temperature: 0,
        },
        input: [
          { type: "text", text: promptText },
          { type: "image", data: base64Image, mime_type: mimeType },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: INTERACTIONS_OCR_SCHEMA,
        },
      }),
      REQUEST_TIMEOUT_MS,
      `Gemini (${PRIMARY_OCR_MODEL})`
    );

    const text = interaction.output_text?.trim();
    if (text) {
      return parseOcrPayload(text, PRIMARY_OCR_MODEL, targetMode, Date.now() - startedAt);
    }
  } catch (firstErr) {
    // Immediate stop on invalid API key or quota errors — no point wasting time retrying
    const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    if (/API_KEY_INVALID|API key not valid|401|403/i.test(msg)) {
      throw new Error(formatReadableError(firstErr));
    }

    // Attempt 2: Fast generateContent fallback (works across all proxies & tiers)
    onProgress?.(`Đang thử lại qua chế độ tương thích nhanh (${FALLBACK_OCR_MODEL})...`);
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: FALLBACK_OCR_MODEL,
          contents: [
            {
              role: "user",
              parts: [
                { text: promptText },
                {
                  inlineData: {
                    mimeType,
                    data: base64Image,
                  },
                },
              ],
            },
          ],
          config: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: GENERATE_CONTENT_OCR_SCHEMA,
          },
        }),
        REQUEST_TIMEOUT_MS,
        `Gemini (${FALLBACK_OCR_MODEL})`
      );

      const text = response.text?.trim();
      if (text) {
        return parseOcrPayload(text, FALLBACK_OCR_MODEL, targetMode, Date.now() - startedAt);
      }
      throw firstErr;
    } catch (secondErr) {
      throw new Error(`Lỗi đọc ảnh AI OCR: ${formatReadableError(secondErr)}`);
    }
  }

  throw new Error("Gemini không trả về dữ liệu bảng số liệu từ ảnh này.");
}

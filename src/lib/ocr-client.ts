import { GoogleGenAI, Type } from "@google/genai";
import type { OcrApiResponse, OcrExtractedRow } from "@/types/rtg";

const STORAGE_GEMINI_KEY = "rtg_ops_gemini_api_key_v1";
const PRIMARY_OCR_MODEL = process.env.GEMINI_OCR_MODEL || "gemini-4-hydrogen";
const FALLBACK_OCR_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];

// Clean JSON Schema without array union types (["integer", "null"]) which cause 400 INVALID_ARGUMENT
const INTERACTIONS_OCR_JSON_SCHEMA = {
  type: "object",
  properties: {
    detected_year: {
      type: "integer",
      description: "Năm 4 chữ số nhận diện từ tiêu đề bảng sản lượng (nếu có).",
    },
    detected_month: {
      type: "integer",
      description: "Tháng từ 1 đến 12 nhận diện từ tiêu đề bảng sản lượng (nếu có).",
    },
    source_title: {
      type: "string",
      description: "Tiêu đề bảng hoặc ghi chú đầu trang trong ảnh (nếu đọc được).",
    },
    rows: {
      type: "array",
      description: "Danh sách từng nhân sự và giá trị sản lượng lũy kế trích xuất từ bảng.",
      items: {
        type: "object",
        properties: {
          employee_name: {
            type: "string",
            description: "Họ và tên đầy đủ của nhân sự, giữ nguyên ký hiệu phân biệt như (B), (A) nếu có.",
          },
          productivity_value: {
            type: "number",
            description: "Giá trị sản lượng dạng số (không gồm dấu chấm/phẩy ngăn cách hàng nghìn).",
          },
          raw_note: {
            type: "string",
            description: "Ghi chú phụ hoặc tổ/ca đọc được trên dòng đó (nếu có).",
          },
          confidence: {
            type: "number",
            description: "Độ tin cậy từ 0 đến 1 khi đọc dòng này.",
          },
        },
        required: ["employee_name", "productivity_value"],
      },
    },
  },
  required: ["rows"],
};

const GENERATE_CONTENT_OCR_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detected_year: {
      type: Type.INTEGER,
      description: "Năm 4 chữ số nhận diện từ tiêu đề bảng sản lượng (nếu có).",
      nullable: true,
    },
    detected_month: {
      type: Type.INTEGER,
      description: "Tháng từ 1 đến 12 nhận diện từ tiêu đề bảng sản lượng (nếu có).",
      nullable: true,
    },
    source_title: {
      type: Type.STRING,
      description: "Tiêu đề bảng hoặc ghi chú đầu trang trong ảnh (nếu đọc được).",
      nullable: true,
    },
    rows: {
      type: Type.ARRAY,
      description: "Danh sách từng nhân sự và giá trị sản lượng lũy kế trích xuất từ bảng.",
      items: {
        type: Type.OBJECT,
        properties: {
          employee_name: {
            type: Type.STRING,
            description: "Họ và tên đầy đủ của nhân sự, giữ nguyên ký hiệu phân biệt như (B), (A) nếu có.",
          },
          productivity_value: {
            type: Type.NUMBER,
            description: "Giá trị sản lượng dạng số (không gồm dấu chấm/phẩy ngăn cách hàng nghìn).",
          },
          raw_note: {
            type: Type.STRING,
            description: "Ghi chú phụ hoặc tổ/ca đọc được trên dòng đó (nếu có).",
            nullable: true,
          },
          confidence: {
            type: Type.NUMBER,
            description: "Độ tin cậy từ 0 đến 1 khi đọc dòng này.",
            nullable: true,
          },
        },
        required: ["employee_name", "productivity_value"],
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
  if (clean) {
    window.localStorage.setItem(STORAGE_GEMINI_KEY, clean);
  } else {
    window.localStorage.removeItem(STORAGE_GEMINI_KEY);
  }
}

export function resolveGeminiApiKey(overrideKey?: string): string {
  const custom = overrideKey?.trim() || getSavedCustomGeminiKey();
  if (custom) return custom;
  const viteKey =
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_GEMINI_API_KEY) || "";
  if (viteKey && !viteKey.includes("your-gemini-api-key")) return viteKey.trim();
  const envKey = process.env.GEMINI_API_KEY || process.env.API_KEY || "";
  if (envKey && !envKey.includes("your-gemini-api-key")) return envKey.trim();
  return "";
}

function fileToRawBase64(file: File): Promise<{ data: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const [header, base64] = result.includes(",") ? result.split(",") : ["", result];
      const mimeMatch = header.match(/data:([^;]+);base64/i);
      const mimeType = file.type || mimeMatch?.[1] || "image/jpeg";
      resolve({ data: base64, mimeType });
    };
    reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh từ thiết bị."));
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes oversized mobile photos to <= 2048px and normalizes to clean JPEG
 * so OCR uploads are fast, sharp, and always have a valid MIME type.
 */
async function normalizeImageForOcr(file: File): Promise<{ data: string; mimeType: string }> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return fileToRawBase64(file);
  }

  // Keep small PNG/JPEG screenshots untouched if already <= 2.5MB
  const supportedDirect = ["image/jpeg", "image/png", "image/webp"];
  if (supportedDirect.includes(file.type) && file.size <= 2.5 * 1024 * 1024) {
    return fileToRawBase64(file);
  }

  try {
    const bitmapUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể giải mã hình ảnh."));
      el.src = bitmapUrl;
    });
    URL.revokeObjectURL(bitmapUrl);

    const maxDim = 2048;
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

    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    const base64 = dataUrl.split(",")[1] ?? "";
    if (!base64) return fileToRawBase64(file);
    return { data: base64, mimeType: "image/jpeg" };
  } catch {
    return fileToRawBase64(file);
  }
}

function parseVietnameseNumber(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  const s = String(raw ?? "").trim();
  if (!s) return 0;
  // Remove spaces and common units
  const cleaned = s.replace(/[^\d.,-]/g, "");
  if (!cleaned) return 0;
  // Handle Vietnamese thousand separator like "1.250" or "12.450"
  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, "")) || 0;
  }
  // Handle English thousand separator like "1,250"
  if (/^\d{1,3}(,\d{3})+$/.test(cleaned)) {
    return Number(cleaned.replace(/,/g, "")) || 0;
  }
  return Number(cleaned.replace(",", ".")) || 0;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) return fenceMatch[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) {
    return trimmed.slice(start, end + 1);
  }
  return trimmed;
}

function parseOcrPayload(rawText: string, modelUsed: string): OcrApiResponse {
  const jsonText = extractJsonText(rawText);
  const parsed = JSON.parse(jsonText) as Partial<OcrApiResponse>;

  const cleanRows: OcrExtractedRow[] = (Array.isArray(parsed.rows) ? parsed.rows : [])
    .map((r) => ({
      employee_name: String(r.employee_name ?? "").trim(),
      productivity_value: parseVietnameseNumber(r.productivity_value),
      raw_note: r.raw_note ? String(r.raw_note) : undefined,
      confidence:
        typeof r.confidence === "number" && Number.isFinite(r.confidence)
          ? Math.max(0, Math.min(1, r.confidence))
          : 0.9,
    }))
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
    rows: cleanRows,
  };
}

function extractTextFromInteraction(interaction: {
  output_text?: string | null;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  if (interaction.output_text && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  const parts: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type !== "model_output") continue;
    for (const item of step.content ?? []) {
      if (item.type === "text" && item.text) {
        parts.push(item.text);
      }
    }
  }
  return parts.join("\n").trim();
}

function buildOcrPrompt(knownStaffNames: string[]): string {
  const knownStaffHint =
    knownStaffNames.length > 0
      ? `\nDanh sách họ tên nhân sự chuẩn trong hệ thống (ưu tiên đối chiếu chính tả dấu tiếng Việt và giữ đúng ký hiệu phân biệt như "(B)"): ${knownStaffNames.join(", ")}.`
      : "";

  return [
    "Bạn là hệ thống OCR chuyên dụng đọc bảng sản lượng bốc xếp Tổ RTG tại cảng biển Việt Nam.",
    "Hãy đọc kỹ ảnh bảng số liệu đính kèm và trích xuất toàn bộ các dòng nhân sự cùng giá trị sản lượng lũy kế (hoặc tổng sản lượng của từng người).",
    "Quy tắc bắt buộc:",
    "1. Giữ chính xác dấu tiếng Việt và các ký hiệu phân biệt trong ngoặc đơn như 'Nguyễn Văn Quang (B)'.",
    "2. Chuyển sản lượng sang số chuẩn (ví dụ '1.250' hoặc '1,250' thành 1250).",
    "3. Bỏ qua các dòng tiêu đề cột, dòng STT, hoặc dòng Tổng cộng toàn bảng.",
    "4. Nếu tiêu đề ảnh có ghi tháng/năm (ví dụ Tháng 12/2026), hãy điền detected_month (1-12) và detected_year (4 chữ số).",
    "5. Trả về đúng cấu trúc JSON theo schema.",
    knownStaffHint,
  ].join("\n");
}

function formatReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  if (/API_KEY_INVALID|API key not valid|401|403/i.test(raw)) {
    return "GEMINI_API_KEY không hợp lệ hoặc chưa được kích hoạt. Vui lòng kiểm tra lại khóa tại aistudio.google.com/apikey.";
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return "Gemini API đang chạm giới hạn lượt gọi (Quota 429). Vui lòng thử lại sau ít phút.";
  }
  if (/Failed to fetch|NetworkError/i.test(raw)) {
    return "Không thể kết nối tới máy chủ Gemini API (kiểm tra kết nối mạng).";
  }
  return raw || "Không thể đọc số liệu từ hình ảnh này.";
}

/**
 * Extracts RTG productivity rows from an uploaded/captured image using Google Gemini Vision.
 * Automatically tries Interactions API first and falls back to generateContent & backup model if needed.
 */
export async function extractProductivityFromImage(
  imageFile: File,
  knownStaffNames: string[],
  apiKeyOverride?: string
): Promise<OcrApiResponse> {
  const apiKey = resolveGeminiApiKey(apiKeyOverride);
  if (!apiKey) {
    throw new Error(
      "Chưa có GEMINI_API_KEY. Hãy nhập khóa API của bạn (lấy miễn phí tại aistudio.google.com/apikey) ở ô bên dưới hoặc cấu hình biến GEMINI_API_KEY trên Google AI Studio."
    );
  }

  const { data: base64Image, mimeType } = await normalizeImageForOcr(imageFile);
  const promptText = buildOcrPrompt(knownStaffNames);
  const ai = new GoogleGenAI({ apiKey });

  const modelsToTry = Array.from(new Set([PRIMARY_OCR_MODEL, ...FALLBACK_OCR_MODELS]));
  let lastError: unknown = null;

  for (const model of modelsToTry) {
    // 1. Primary path: Interactions API (modern @google/genai v3+)
    try {
      const interaction = await ai.interactions.create({
        model,
        input: [
          { type: "text", text: promptText },
          { type: "image", data: base64Image, mime_type: mimeType },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: INTERACTIONS_OCR_JSON_SCHEMA,
        },
      });
      const text = extractTextFromInteraction(
        interaction as {
          output_text?: string | null;
          steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
        }
      );
      if (text) {
        return parseOcrPayload(text, model);
      }
    } catch (err) {
      lastError = err;
    }

    // 2. Fallback path: generateContent (compatible with all API proxies & browser setups)
    try {
      const response = await ai.models.generateContent({
        model,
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
          responseMimeType: "application/json",
          responseSchema: GENERATE_CONTENT_OCR_SCHEMA,
        },
      });
      const text = response.text?.trim();
      if (text) {
        return parseOcrPayload(text, model);
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(`Lỗi đọc ảnh AI OCR: ${formatReadableError(lastError)}`);
}

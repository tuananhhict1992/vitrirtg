import { GoogleGenAI } from "@google/genai";
import type { OcrApiResponse, OcrExtractedRow } from "@/types/rtg";

const DEFAULT_OCR_MODEL = process.env.GEMINI_OCR_MODEL || "gemini-4-hydrogen";

const OCR_JSON_SCHEMA = {
  type: "object",
  properties: {
    detected_year: {
      type: ["integer", "null"],
      description: "Năm 4 chữ số nhận diện từ tiêu đề bảng sản lượng (nếu có), ngược lại null.",
    },
    detected_month: {
      type: ["integer", "null"],
      description: "Tháng (1-12) nhận diện từ tiêu đề bảng sản lượng (nếu có), ngược lại null.",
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
            description: "Giá trị sản lượng dạng số (không gồm dấu phẩy/chấm ngăn cách hàng nghìn).",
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
        required: ["employee_name", "productivity_value", "confidence"],
      },
    },
  },
  required: ["detected_year", "detected_month", "rows"],
};

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh."));
    reader.readAsDataURL(file);
  });
}

/**
 * Calls Google Gemini Vision Structured Output directly from the browser
 * using Google AI Studio's injected GEMINI_API_KEY (or local .env.local key).
 */
export async function extractProductivityFromImage(
  imageFile: File,
  knownStaffNames: string[]
): Promise<OcrApiResponse> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error(
      "Chưa có GEMINI_API_KEY. Khi mở trên Google AI Studio khóa sẽ được tự động cấp; nếu chạy cục bộ hãy thêm GEMINI_API_KEY vào .env.local hoặc dùng nút Giả lập OCR để thử nghiệm Keep-MAX."
    );
  }

  const base64Image = await fileToBase64(imageFile);
  const mimeType = imageFile.type || "image/png";

  const knownStaffHint =
    knownStaffNames.length > 0
      ? `\nDanh sách họ tên nhân sự chuẩn trong hệ thống (ưu tiên đối chiếu chính tả và giữ đúng ký hiệu phân biệt như "(B)"): ${knownStaffNames.join(", ")}.`
      : "";

  const promptText = [
    "Bạn là hệ thống OCR chuyên dụng đọc bảng sản lượng bốc xếp Tổ RTG tại cảng biển Việt Nam.",
    "Hãy trích xuất toàn bộ các dòng nhân sự và số liệu sản lượng lũy kế trong ảnh.",
    "Quy tắc bắt buộc:",
    "1. Giữ chính xác dấu tiếng Việt và các ký hiệu phân biệt trong ngoặc đơn như 'Nguyễn Văn Quang (B)'.",
    "2. Chuyển sản lượng sang số thực/số nguyên chuẩn (ví dụ '1.250' hoặc '1,250' thành 1250).",
    "3. Bỏ qua các dòng tiêu đề cột hoặc dòng Tổng cộng toàn bảng.",
    "4. Nếu tiêu đề ảnh có ghi tháng/năm (ví dụ Tháng 12/2026), hãy điền detected_month và detected_year.",
    knownStaffHint,
  ].join("\n");

  const ai = new GoogleGenAI({ apiKey });

  const interaction = await ai.interactions.create({
    model: DEFAULT_OCR_MODEL,
    input: [
      {
        type: "text",
        text: promptText,
      },
      {
        type: "image",
        data: base64Image,
        mime_type: mimeType,
      },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: OCR_JSON_SCHEMA,
    },
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error("Gemini không trả về dữ liệu trích xuất từ hình ảnh này.");
  }

  const parsed = JSON.parse(rawText) as Partial<OcrApiResponse>;
  const cleanRows: OcrExtractedRow[] = (Array.isArray(parsed.rows) ? parsed.rows : [])
    .map((r) => ({
      employee_name: String(r.employee_name ?? "").trim(),
      productivity_value: Number(r.productivity_value) || 0,
      raw_note: r.raw_note ? String(r.raw_note) : undefined,
      confidence: typeof r.confidence === "number" ? Math.max(0, Math.min(1, r.confidence)) : 0.85,
    }))
    .filter((r) => r.employee_name.length > 0);

  return {
    detected_year:
      typeof parsed.detected_year === "number" && parsed.detected_year >= 2020 && parsed.detected_year <= 2100
        ? parsed.detected_year
        : null,
    detected_month:
      typeof parsed.detected_month === "number" && parsed.detected_month >= 1 && parsed.detected_month <= 12
        ? parsed.detected_month
        : null,
    source_title: parsed.source_title ? String(parsed.source_title) : undefined,
    model_used: DEFAULT_OCR_MODEL,
    rows: cleanRows,
  };
}

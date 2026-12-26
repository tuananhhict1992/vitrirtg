import * as XLSX from "xlsx";
import { ALL_LINE_CODES } from "@/lib/domain";
import type {
  VesselSlot,
  YardContainerItem,
  YardUploadSlotData,
  YardUploadsState,
  YardViewFilter,
} from "@/types/rtg";

const STANDARD_LINE_SET = new Set(ALL_LINE_CODES);

/**
 * Chuẩn hóa mã Line (Cột S - BLOCK):
 * - Bỏ khoảng trắng thừa, viết hoa toàn bộ
 * - Padding 2 chữ số cho phần số: A1 -> A01, A9 -> A09, B2 -> B02, a04 -> A04
 */
export function normalizeYardBlock(raw: unknown): string {
  const cleaned = String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return "";
  const match = cleaned.match(/^([A-Z]+)0*(\d+)$/);
  if (match) {
    const [, letters, digits] = match;
    return `${letters}${digits.padStart(2, "0")}`;
  }
  return cleaned;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateTimeDisplay(year: number, month: number, day: number, hours: number, minutes: number): string {
  return `${pad2(day)}/${pad2(month)}/${year} ${pad2(hours)}:${pad2(minutes)}`;
}

/**
 * Parse định dạng thời gian ARR_TS (Cột U):
 * - Chuỗi kiểu Mỹ: M/D/YYYY h:mm:ss AM/PM hoặc M/D/YYYY h:mm AM/PM hoặc M/D/YYYY HH:mm:ss
 * - Excel serial date (số thực)
 * - ISO / DD/MM/YYYY HH:mm
 */
export function parseYardTimestamp(
  rawText: unknown,
  excelSerial?: number | null
): { ms: number | null; display: string; raw: string } {
  const raw = String(rawText ?? "").trim();

  // 1. Prefer exact Excel serial number if cell was numeric date
  if (typeof excelSerial === "number" && Number.isFinite(excelSerial) && excelSerial > 20000 && excelSerial < 90000) {
    const parsed = XLSX.SSF.parse_date_code(excelSerial);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const dt = new Date(parsed.y, parsed.m - 1, parsed.d, parsed.H || 0, parsed.M || 0, Math.floor(parsed.S || 0));
      if (!Number.isNaN(dt.getTime())) {
        return {
          ms: dt.getTime(),
          display: formatDateTimeDisplay(parsed.y, parsed.m, parsed.d, parsed.H || 0, parsed.M || 0),
          raw: raw || formatDateTimeDisplay(parsed.y, parsed.m, parsed.d, parsed.H || 0, parsed.M || 0),
        };
      }
    }
  }

  if (!raw) {
    return { ms: null, display: "—", raw: "" };
  }

  // 2. Numeric string representing Excel serial date
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    const parsed = XLSX.SSF.parse_date_code(num);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const dt = new Date(parsed.y, parsed.m - 1, parsed.d, parsed.H || 0, parsed.M || 0, Math.floor(parsed.S || 0));
      if (!Number.isNaN(dt.getTime())) {
        return {
          ms: dt.getTime(),
          display: formatDateTimeDisplay(parsed.y, parsed.m, parsed.d, parsed.H || 0, parsed.M || 0),
          raw,
        };
      }
    }
  }

  // 3. US format: M/D/YYYY [h:mm[:ss] [AM|PM]] or M/D/YY ...
  const slashMatch = raw.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*(AM|PM))?)?$/i
  );
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    let hours = slashMatch[4] !== undefined ? Number(slashMatch[4]) : 0;
    const minutes = slashMatch[5] !== undefined ? Number(slashMatch[5]) : 0;
    const seconds = slashMatch[6] !== undefined ? Number(slashMatch[6]) : 0;
    const meridiem = slashMatch[7]?.toUpperCase();

    if (meridiem === "AM") {
      if (hours === 12) hours = 0;
    } else if (meridiem === "PM") {
      if (hours < 12) hours += 12;
    }

    // Default to US M/D/YYYY per TOS port export; flip to D/M/YYYY only when p1 > 12
    let month = p1;
    let day = p2;
    if (p1 > 12 && p2 <= 12) {
      day = p1;
      month = p2;
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dt = new Date(year, month - 1, day, hours, minutes, seconds);
      if (!Number.isNaN(dt.getTime())) {
        return {
          ms: dt.getTime(),
          display: formatDateTimeDisplay(year, month, day, hours, minutes),
          raw,
        };
      }
    }
  }

  // 4. ISO format: YYYY-MM-DD[ T]HH:mm[:ss]
  const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const hours = isoMatch[4] !== undefined ? Number(isoMatch[4]) : 0;
    const minutes = isoMatch[5] !== undefined ? Number(isoMatch[5]) : 0;
    const seconds = isoMatch[6] !== undefined ? Number(isoMatch[6]) : 0;
    const dt = new Date(year, month - 1, day, hours, minutes, seconds);
    if (!Number.isNaN(dt.getTime())) {
      return {
        ms: dt.getTime(),
        display: formatDateTimeDisplay(year, month, day, hours, minutes),
        raw,
      };
    }
  }

  // 5. Fallback native Date.parse
  const fallbackMs = Date.parse(raw);
  if (!Number.isNaN(fallbackMs)) {
    const dt = new Date(fallbackMs);
    return {
      ms: fallbackMs,
      display: formatDateTimeDisplay(dt.getFullYear(), dt.getMonth() + 1, dt.getDate(), dt.getHours(), dt.getMinutes()),
      raw,
    };
  }

  return { ms: null, display: raw, raw };
}

function getDefaultVesselNameFromFile(fileName: string, slot: VesselSlot): string {
  const withoutExt = fileName.replace(/\.(xlsx?|csv)$/i, "").trim();
  return withoutExt || `Tàu ${slot}`;
}

/**
 * Đọc & chuẩn hóa file Excel dữ liệu bãi (.xls / .xlsx kể cả .xls lõi OOXML).
 *
 * Quy tắc bắt buộc:
 * - Dùng `XLSX.read(arrayBuffer, { type: 'array', raw: false })`
 * - Sheet đầu tiên, dòng 1 là tiêu đề
 * - Cột AD (`NOTIN_LOADLIST_FLG`): nếu === 'Y' -> loại bỏ hoàn toàn
 * - Cột S (`BLOCK`): chuẩn hóa padding 2 chữ số (A1 -> A01, B2 -> B02)
 * - Cột T (`LOCATION`): giữ nguyên chuỗi có số 0 đầu (VD '0510203')
 * - Cột U (`ARR_TS`): parse ngày giờ chuẩn M/D/YYYY h:mm:ss AM/PM hoặc serial Excel
 * - Cột E (`CONTAINERNO`) & Cột O (`DISCH_PORT`): .trim()
 */
export function parseYardExcelBuffer(params: {
  arrayBuffer: ArrayBuffer;
  fileName: string;
  vesselSlot: VesselSlot;
  vesselName?: string;
}): YardUploadSlotData {
  const { arrayBuffer, fileName, vesselSlot, vesselName } = params;
  const wb = XLSX.read(arrayBuffer, { type: "array", raw: false });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error("File Excel không có dữ liệu sheet.");
  }
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });

  if (rows.length === 0) {
    throw new Error("Sheet đầu tiên đang trống.");
  }

  // Resolve columns by header name first, falling back to exact TOS column indexes:
  // E=4, O=14, S=18, T=19, U=20, AD=29
  const headerRow = (rows[0] ?? []).map((cell) => String(cell ?? "").trim().toUpperCase());
  const findCol = (names: string[], fallbackIdx: number): number => {
    for (const name of names) {
      const idx = headerRow.indexOf(name);
      if (idx !== -1) return idx;
    }
    return fallbackIdx;
  };

  const colContainer = findCol(["CONTAINERNO", "CONTAINER_NO", "CNTR_NO"], 4); // E
  const colDischPort = findCol(["DISCH_PORT", "POD", "DISCHPORT"], 14); // O
  const colBlock = findCol(["BLOCK", "LINE"], 18); // S
  const colLocation = findCol(["LOCATION", "YARD_LOCATION", "LOC"], 19); // T
  const colArrTs = findCol(["ARR_TS", "ARRIVAL_TS", "ARR_TIME"], 20); // U
  const colNotInLoadlist = findCol(["NOTIN_LOADLIST_FLG", "NOT_IN_LOADLIST_FLG"], 29); // AD

  const resolvedVesselName = (vesselName ?? "").trim() || getDefaultVesselNameFromFile(fileName, vesselSlot);
  const containers: YardContainerItem[] = [];
  let totalRawRows = 0;
  let filteredOutCount = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    const containerNo = String(row[colContainer] ?? "").trim();
    const rawBlock = String(row[colBlock] ?? "").trim();
    const location = String(row[colLocation] ?? "").trim();
    const dischPort = String(row[colDischPort] ?? "").trim();

    // Skip blank trailing rows
    if (!containerNo && !rawBlock && !location) continue;
    totalRawRows += 1;

    // Rule 1: Filter out NOTIN_LOADLIST_FLG === 'Y'
    const notInFlag = String(row[colNotInLoadlist] ?? "").trim().toUpperCase();
    if (notInFlag === "Y") {
      filteredOutCount += 1;
      continue;
    }

    // Rule 2: Normalize BLOCK (A1 -> A01, B2 -> B02)
    const block = normalizeYardBlock(rawBlock);

    // Inspect raw cell at ARR_TS for Excel numeric serial date accuracy
    const arrCellAddr = XLSX.utils.encode_cell({ r, c: colArrTs });
    const rawArrCell = sheet[arrCellAddr] as XLSX.CellObject | undefined;
    const excelSerial = rawArrCell && rawArrCell.t === "n" && typeof rawArrCell.v === "number" ? rawArrCell.v : null;
    const arrText = rawArrCell?.w ?? row[colArrTs] ?? "";
    const parsedTs = parseYardTimestamp(arrText, excelSerial);

    // Inspect raw cell at LOCATION to keep leading zeros intact
    const locCellAddr = XLSX.utils.encode_cell({ r, c: colLocation });
    const rawLocCell = sheet[locCellAddr] as XLSX.CellObject | undefined;
    const preservedLocation = String(rawLocCell?.w ?? location).trim();

    containers.push({
      id: `v${vesselSlot}-${r}-${containerNo || preservedLocation}`,
      vessel_slot: vesselSlot,
      vessel_name: resolvedVesselName,
      block,
      raw_block: rawBlock,
      location: preservedLocation,
      arr_ts_raw: parsedTs.raw,
      arr_ts_ms: parsedTs.ms,
      arr_ts_display: parsedTs.display,
      container_no: containerNo,
      disch_port: dischPort,
    });
  }

  return {
    vessel_slot: vesselSlot,
    vessel_name: resolvedVesselName,
    file_name: fileName,
    total_raw_rows: totalRawRows,
    filtered_out_count: filteredOutCount,
    containers,
    uploaded_at: new Date().toISOString(),
  };
}

export interface YardLineCountInfo {
  lineCode: string;
  vessel1Count: number;
  vessel2Count: number;
  totalCount: number;
}

export interface YardSummaryResult {
  vessel1Total: number;
  vessel2Total: number;
  combinedTotal: number;
  standardLines: Record<string, YardLineCountInfo>; // A01..B12
  otherBlocks: YardLineCountInfo[]; // A16, B13, B17, D01, ""...
  hasVessel1: boolean;
  hasVessel2: boolean;
  hasAnyData: boolean;
}

export function summarizeYardUploads(
  uploads: YardUploadsState,
  viewFilter: YardViewFilter = "combined"
): YardSummaryResult {
  const v1List = uploads.vessel1?.containers ?? [];
  const v2List = uploads.vessel2?.containers ?? [];

  const standardLines: Record<string, YardLineCountInfo> = {};
  for (const code of ALL_LINE_CODES) {
    standardLines[code] = { lineCode: code, vessel1Count: 0, vessel2Count: 0, totalCount: 0 };
  }

  const otherMap = new Map<string, YardLineCountInfo>();
  const getBucket = (block: string): YardLineCountInfo => {
    if (STANDARD_LINE_SET.has(block)) {
      return standardLines[block];
    }
    const key = block || "(Trống)";
    let item = otherMap.get(key);
    if (!item) {
      item = { lineCode: key, vessel1Count: 0, vessel2Count: 0, totalCount: 0 };
      otherMap.set(key, item);
    }
    return item;
  };

  if (viewFilter === "vessel_1" || viewFilter === "combined") {
    for (const c of v1List) {
      const b = getBucket(c.block);
      b.vessel1Count += 1;
      b.totalCount += 1;
    }
  }
  if (viewFilter === "vessel_2" || viewFilter === "combined") {
    for (const c of v2List) {
      const b = getBucket(c.block);
      b.vessel2Count += 1;
      b.totalCount += 1;
    }
  }

  const otherBlocks = Array.from(otherMap.values()).sort(
    (a, b) => b.totalCount - a.totalCount || a.lineCode.localeCompare(b.lineCode, "vi")
  );

  return {
    vessel1Total: v1List.length,
    vessel2Total: v2List.length,
    combinedTotal: v1List.length + v2List.length,
    standardLines,
    otherBlocks,
    hasVessel1: Boolean(uploads.vessel1),
    hasVessel2: Boolean(uploads.vessel2),
    hasAnyData: Boolean(uploads.vessel1 || uploads.vessel2),
  };
}

export function getContainersForLine(
  uploads: YardUploadsState,
  lineCode: string,
  viewFilter: YardViewFilter = "combined"
): YardContainerItem[] {
  const targetBlock = lineCode === "(Trống)" ? "" : lineCode;
  const result: YardContainerItem[] = [];

  if ((viewFilter === "vessel_1" || viewFilter === "combined") && uploads.vessel1) {
    for (const c of uploads.vessel1.containers) {
      if (c.block === targetBlock) result.push(c);
    }
  }
  if ((viewFilter === "vessel_2" || viewFilter === "combined") && uploads.vessel2) {
    for (const c of uploads.vessel2.containers) {
      if (c.block === targetBlock) result.push(c);
    }
  }
  return result;
}

export type YardSortField = "location" | "time";
export type YardSortDir = "asc" | "desc";

export function sortYardContainers(
  items: YardContainerItem[],
  field: YardSortField,
  dir: YardSortDir
): YardContainerItem[] {
  const factor = dir === "asc" ? 1 : -1;
  return [...items].sort((a, b) => {
    if (field === "location") {
      const cmp = a.location.localeCompare(b.location, "en", { numeric: false });
      if (cmp !== 0) return cmp * factor;
      return a.container_no.localeCompare(b.container_no);
    }
    const ta = a.arr_ts_ms ?? (dir === "asc" ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER);
    const tb = b.arr_ts_ms ?? (dir === "asc" ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER);
    if (ta !== tb) return (ta - tb) * factor;
    return a.location.localeCompare(b.location);
  });
}

export function getYardDensityTone(count: number): "low" | "medium" | "high" {
  if (count >= 80) return "high";
  if (count >= 30) return "medium";
  return "low";
}

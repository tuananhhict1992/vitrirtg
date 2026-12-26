import type {
  AttendanceStatus,
  FatigueWarning,
  LineVehicle,
  MonthlyProductivity,
  OcrExtractedRow,
  PeriodType,
  ProductivityMetric,
  ProductivityPreviewRow,
  ShiftAssignment,
  ShiftRecord,
  ShiftType,
  StaffMember,
  TeamCode,
} from "@/types/rtg";

export const TEAM_LABELS: Record<TeamCode, string> = {
  CA_1: "Ca 1",
  CA_2: "Ca 2",
  CA_3: "Ca 3",
};

export const TEAM_CODES: TeamCode[] = ["CA_1", "CA_2", "CA_3"];

export const PERIOD_LABELS: Record<PeriodType, { title: string; roleLabel: string; range: string; full: string }> = {
  first_half: {
    title: "15 ngày đầu tháng",
    roleLabel: "Trực Line Xuất",
    range: "Ngày 01 – 15",
    full: "15 ngày đầu tháng • Trực Line Xuất",
  },
  second_half: {
    title: "15 ngày cuối tháng",
    roleLabel: "Trực Line Nhập",
    range: "Ngày 16 – 31",
    full: "15 ngày cuối tháng • Trực Line Nhập",
  },
};

export const LINE_A_CODES = Array.from({ length: 12 }, (_, i) => `A${String(i + 1).padStart(2, "0")}`);
export const LINE_B_CODES = Array.from({ length: 12 }, (_, i) => `B${String(i + 1).padStart(2, "0")}`);
export const ALL_LINE_CODES = [...LINE_A_CODES, ...LINE_B_CODES];
export const ALL_VEHICLE_CODES = Array.from({ length: 24 }, (_, i) => `G${String(i + 1).padStart(2, "0")}`);

/**
 * 10 cặp cùng dãy (chập dọc): A02-A03, A04-A05, A06-A07, A08-A09, A10-A11, B02-B03, B04-B05, B06-B07, B08-B09, B10-B11
 */
export const ALLOWED_VERTICAL_DUAL_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["A02", "A03"],
  ["A04", "A05"],
  ["A06", "A07"],
  ["A08", "A09"],
  ["A10", "A11"],
  ["B02", "B03"],
  ["B04", "B05"],
  ["B06", "B07"],
  ["B08", "B09"],
  ["B10", "B11"],
];

/**
 * 12 cặp chéo A-B trùng số (chập ngang): A01-B01, A02-B02, ..., A12-B12
 */
export const ALLOWED_CROSS_DUAL_PAIRS: ReadonlyArray<readonly [string, string]> = Array.from(
  { length: 12 },
  (_, i) => {
    const num = String(i + 1).padStart(2, "0");
    return [`A${num}`, `B${num}`] as const;
  }
);

export const ALLOWED_DUAL_LINE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ...ALLOWED_VERTICAL_DUAL_PAIRS,
  ...ALLOWED_CROSS_DUAL_PAIRS,
];

export function getDualLinePartners(lineCode: string): string[] {
  const partners: string[] = [];
  for (const [first, second] of ALLOWED_DUAL_LINE_PAIRS) {
    if (lineCode === first) partners.push(second);
    else if (lineCode === second) partners.push(first);
  }
  return partners;
}

export function getDualLinePartner(lineCode: string): string | null {
  return getDualLinePartners(lineCode)[0] ?? null;
}

export function isAllowedVerticalDualPair(lineA: string, lineB: string): boolean {
  return ALLOWED_VERTICAL_DUAL_PAIRS.some(
    ([first, second]) => (lineA === first && lineB === second) || (lineA === second && lineB === first)
  );
}

export function isAllowedCrossDualPair(lineA: string, lineB: string): boolean {
  return ALLOWED_CROSS_DUAL_PAIRS.some(
    ([first, second]) => (lineA === first && lineB === second) || (lineA === second && lineB === first)
  );
}

export function isAllowedDualLinePair(lineA: string, lineB: string): boolean {
  return isAllowedVerticalDualPair(lineA, lineB) || isAllowedCrossDualPair(lineA, lineB);
}

export function getActiveMergedPartner(
  assignments: ShiftAssignment[],
  lineCode: string
): { partner: ShiftAssignment; orientation: "vertical" | "horizontal" } | null {
  const current = assignments.find((a) => a.line_code === lineCode);
  if (!current?.staff_id || current.vehicle_status === "maintenance") return null;

  for (const partnerCode of getDualLinePartners(lineCode)) {
    const partner = assignments.find((a) => a.line_code === partnerCode);
    if (
      partner &&
      partner.staff_id === current.staff_id &&
      partner.vehicle_status !== "maintenance"
    ) {
      return {
        partner,
        orientation: isAllowedCrossDualPair(lineCode, partnerCode) ? "horizontal" : "vertical",
      };
    }
  }
  return null;
}

export type AssignmentRenderBlock =
  | { type: "single"; row: ShiftAssignment }
  | { type: "merged"; first: ShiftAssignment; second: ShiftAssignment };

export type BoardGridBlock =
  | {
      type: "single";
      row: ShiftAssignment;
      colStart: 1 | 2;
      colSpan: 1;
      rowStart: number; // 1..12
      rowSpan: 1;
    }
  | {
      type: "merged_vertical";
      first: ShiftAssignment;
      second: ShiftAssignment;
      colStart: 1 | 2;
      colSpan: 1;
      rowStart: number; // 1..11
      rowSpan: 2;
    }
  | {
      type: "merged_horizontal";
      left: ShiftAssignment; // A0k
      right: ShiftAssignment; // B0k
      colStart: 1;
      colSpan: 2;
      rowStart: number; // 1..12
      rowSpan: 1;
    };

/**
 * Builds a 2-column × 12-row grid layout supporting BOTH:
 * - Cross-column horizontal merges (A01-B01 .. A12-B12) spanning both columns on row k
 * - Same-column vertical merges (A02-A03 .. B10-B11) spanning 2 rows within LINE A or LINE B
 */
export function buildBoardGridBlocks(assignments: ShiftAssignment[]): BoardGridBlock[] {
  const map = new Map(assignments.map((a) => [a.line_code, a]));
  const consumed = new Set<string>();
  const blocks: BoardGridBlock[] = [];

  // 1. Detect horizontal cross-column pairs (A0k === B0k) first
  for (let rowIdx = 0; rowIdx < 12; rowIdx++) {
    const aCode = LINE_A_CODES[rowIdx];
    const bCode = LINE_B_CODES[rowIdx];
    const aRow = map.get(aCode);
    const bRow = map.get(bCode);

    if (
      aRow &&
      bRow &&
      Boolean(aRow.staff_id) &&
      aRow.staff_id === bRow.staff_id &&
      aRow.vehicle_status !== "maintenance" &&
      bRow.vehicle_status !== "maintenance"
    ) {
      // Ensure this staff isn't on a 3rd line (only merge clean pairs)
      const totalForStaff = assignments.filter(
        (x) => x.staff_id === aRow.staff_id && x.vehicle_status !== "maintenance"
      ).length;
      if (totalForStaff === 2) {
        blocks.push({
          type: "merged_horizontal",
          left: aRow,
          right: bRow,
          colStart: 1,
          colSpan: 2,
          rowStart: rowIdx + 1,
          rowSpan: 1,
        });
        consumed.add(aCode);
        consumed.add(bCode);
      }
    }
  }

  // 2. Process LINE A (col 1) and LINE B (col 2) for vertical pairs & single rows
  const columns: Array<{ codes: string[]; colStart: 1 | 2 }> = [
    { codes: LINE_A_CODES, colStart: 1 },
    { codes: LINE_B_CODES, colStart: 2 },
  ];

  for (const { codes, colStart } of columns) {
    for (let rowIdx = 0; rowIdx < codes.length; rowIdx++) {
      const code = codes[rowIdx];
      if (consumed.has(code)) continue;
      const current = map.get(code);
      if (!current) continue;

      const nextCode = codes[rowIdx + 1];
      const nextRow = nextCode && !consumed.has(nextCode) ? map.get(nextCode) : undefined;

      const canMergeVertically =
        Boolean(nextRow) &&
        isAllowedVerticalDualPair(code, nextCode!) &&
        Boolean(current.staff_id) &&
        current.staff_id === nextRow!.staff_id &&
        current.vehicle_status !== "maintenance" &&
        nextRow!.vehicle_status !== "maintenance";

      if (canMergeVertically && nextRow) {
        blocks.push({
          type: "merged_vertical",
          first: current,
          second: nextRow,
          colStart,
          colSpan: 1,
          rowStart: rowIdx + 1,
          rowSpan: 2,
        });
        consumed.add(code);
        consumed.add(nextCode!);
      } else {
        blocks.push({
          type: "single",
          row: current,
          colStart,
          colSpan: 1,
          rowStart: rowIdx + 1,
          rowSpan: 1,
        });
        consumed.add(code);
      }
    }
  }

  return blocks.sort((a, b) => a.rowStart - b.rowStart || a.colStart - b.colStart);
}

/**
 * Groups a single column's 12 line codes into visual blocks (vertical pairs only).
 */
export function groupColumnAssignmentsForRender(
  columnCodes: string[],
  assignments: ShiftAssignment[]
): AssignmentRenderBlock[] {
  const map = new Map(assignments.map((a) => [a.line_code, a]));
  const blocks: AssignmentRenderBlock[] = [];

  for (let i = 0; i < columnCodes.length; i++) {
    const code = columnCodes[i];
    const current = map.get(code);
    if (!current) continue;

    const nextCode = columnCodes[i + 1];
    const nextRow = nextCode ? map.get(nextCode) : undefined;

    const canMergeWithNext =
      Boolean(nextRow) &&
      isAllowedVerticalDualPair(code, nextCode!) &&
      Boolean(current.staff_id) &&
      current.staff_id === nextRow!.staff_id &&
      current.vehicle_status !== "maintenance" &&
      nextRow!.vehicle_status !== "maintenance";

    if (canMergeWithNext && nextRow) {
      blocks.push({ type: "merged", first: current, second: nextRow });
      i++;
    } else {
      blocks.push({ type: "single", row: current });
    }
  }

  return blocks;
}

export const QUICK_SHIFT_NOTES = [
  "Tình hình sản xuất điều chỉnh lúc sau",
  "Đổi ca bàn giao đúng giờ, kiểm tra an toàn trước vận hành",
  "Có phương tiện đang bảo dưỡng định kỳ, điều phối linh hoạt",
  "Tăng cường xếp dỡ tàu trọng điểm, ưu tiên Line A",
];

// ============================================================================
// DATE & PERIOD HELPERS
// ============================================================================

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDateDDMMYYYY(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function getVietnameseWeekday(dateStr: string): string {
  const day = parseLocalDate(dateStr).getDay();
  const names = ["Chủ Nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
  return names[day] ?? "";
}

export function formatVietnameseFullDate(dateStr: string): string {
  return `${getVietnameseWeekday(dateStr)}, ${formatDateDDMMYYYY(dateStr)}`;
}

export function isWeekendDate(dateStr: string): boolean {
  const day = parseLocalDate(dateStr).getDay();
  return day === 0 || day === 6;
}

export function getDefaultPeriodType(dateStr: string): PeriodType {
  const dayNum = Number(dateStr.split("-")[2] || "1");
  return dayNum <= 15 ? "first_half" : "second_half";
}

// ============================================================================
// SPECIAL STAFF RULES (e.g. Lê Ngọc Cường -> Day shift only, off Sat/Sun, B12)
// ============================================================================

export interface EligibilityResult {
  eligible: boolean;
  reason?: string;
}

export function checkStaffShiftEligibility(
  staff: StaffMember,
  shiftDate: string,
  shiftType: ShiftType
): EligibilityResult {
  if (!staff.is_active) {
    return { eligible: false, reason: "Đã tạm ẩn / ngừng hoạt động" };
  }
  if (staff.day_shift_only && shiftType === "night") {
    return { eligible: false, reason: "Chỉ trực Ca Ngày" };
  }
  if (staff.off_weekends && isWeekendDate(shiftDate)) {
    return { eligible: false, reason: "Nghỉ Thứ 7 & Chủ Nhật" };
  }
  return { eligible: true };
}

export function getLockedDefaultLine(
  staff: StaffMember,
  shiftDate: string,
  shiftType: ShiftType,
  absentStaffIds: Set<string>
): string | null {
  if (!staff.default_line_code) return null;
  if (absentStaffIds.has(staff.id)) return null;
  const { eligible } = checkStaffShiftEligibility(staff, shiftDate, shiftType);
  if (!eligible) return null;
  return staff.default_line_code;
}

export function getActiveDutyRoster(params: {
  allStaff: StaffMember[];
  presetStaffIds: string[];
  presetLineAssignments?: Record<string, string>;
  teamCode: TeamCode;
  shiftDate: string;
  shiftType: ShiftType;
  absentStaffIds: Set<string>;
  swappedStaffIds?: Set<string>;
  forcedDutyStaffIds?: Set<string>;
  transferredStaffIds: Set<string>;
}): {
  teamRoster: Array<{
    staff: StaffMember;
    eligibility: EligibilityResult;
    attendanceStatus: AttendanceStatus;
    isAbsent: boolean;
    isSwapped: boolean;
    isCountedWorkday: boolean;
    lockedLine: string | null;
    periodLine: string | null;
    includedInDuty: boolean;
  }>;
  transferredRoster: StaffMember[];
  dutyStaff: Array<{
    staff: StaffMember;
    isTransferred: boolean;
    lockedLine: string | null;
    preferredLine: string | null;
  }>;
} {
  const {
    allStaff,
    presetStaffIds,
    presetLineAssignments = {},
    teamCode,
    shiftDate,
    shiftType,
    absentStaffIds,
    swappedStaffIds = new Set<string>(),
    forcedDutyStaffIds = new Set<string>(),
    transferredStaffIds,
  } = params;
  const activeTeamStaff = allStaff.filter((s) => s.team_code === teamCode && s.is_active);
  const presetSet = new Set(presetStaffIds);

  // Include ALL active staff of this team (even those without a default Line/vehicle assigned!)
  // so unassigned/reserve staff still join duty unless explicitly marked "Nghỉ", "Đổi ca", or ineligible.
  // Order: staff with fixed/configured Line first (sorted by Line A01..B12), then unassigned staff alphabetically.
  const lineOrderIndex = new Map(ALL_LINE_CODES.map((code, idx) => [code, idx]));
  const baseTeamList = [...activeTeamStaff].sort((a, b) => {
    const lineA = a.default_line_code ?? presetLineAssignments[a.id] ?? null;
    const lineB = b.default_line_code ?? presetLineAssignments[b.id] ?? null;
    const rankA = lineA !== null ? (lineOrderIndex.get(lineA) ?? 99) : presetSet.has(a.id) ? 100 : 200;
    const rankB = lineB !== null ? (lineOrderIndex.get(lineB) ?? 99) : presetSet.has(b.id) ? 100 : 200;
    if (rankA !== rankB) return rankA - rankB;
    return a.full_name.localeCompare(b.full_name, "vi");
  });

  const teamRoster = baseTeamList.map((staff) => {
    const eligibility = checkStaffShiftEligibility(staff, shiftDate, shiftType);
    const isForcedDuty = forcedDutyStaffIds.has(staff.id);
    const isSwapped = swappedStaffIds.has(staff.id);
    const isAbsent = !isSwapped && (absentStaffIds.has(staff.id) || (!eligibility.eligible && !isForcedDuty));
    const attendanceStatus: AttendanceStatus = isSwapped
      ? "swapped"
      : isAbsent
      ? "absent"
      : "working";
    const includedInDuty = attendanceStatus === "working";
    // Trực ("working") và Đổi ca ("swapped") đều được TÍNH CÔNG; Nghỉ ("absent") KHÔNG tính công.
    const isCountedWorkday = attendanceStatus === "working" || attendanceStatus === "swapped";
    const lockedLine = includedInDuty && staff.default_line_code ? staff.default_line_code : null;
    const configuredLine = presetLineAssignments[staff.id] ?? null;
    const periodLine = lockedLine ?? (includedInDuty ? configuredLine : null);
    return {
      staff,
      eligibility,
      attendanceStatus,
      isAbsent,
      isSwapped,
      isCountedWorkday,
      lockedLine,
      periodLine,
      includedInDuty,
    };
  });

  const transferredRoster = allStaff.filter(
    (s) => s.is_active && s.team_code !== teamCode && transferredStaffIds.has(s.id) && !absentStaffIds.has(s.id)
  );

  const dutyStaff: Array<{
    staff: StaffMember;
    isTransferred: boolean;
    lockedLine: string | null;
    preferredLine: string | null;
  }> = [
    ...teamRoster
      .filter((r) => r.includedInDuty)
      .map((r) => ({
        staff: r.staff,
        isTransferred: false,
        lockedLine: r.lockedLine,
        preferredLine: r.periodLine,
      })),
    ...transferredRoster.map((s) => ({
      staff: s,
      isTransferred: true,
      lockedLine: null,
      preferredLine: null,
    })),
  ];

  return { teamRoster, transferredRoster, dutyStaff };
}

// ============================================================================
// FAIR AUTO-ASSIGNMENT & FATIGUE DETECTION
// ============================================================================

function shiftChronologyKey(dateStr: string, shiftType: ShiftType): number {
  const t = parseLocalDate(dateStr).getTime();
  return t + (shiftType === "night" ? 12 * 3600 * 1000 : 0);
}

export function detectFatigueWarnings(
  dutyStaff: Array<{ staff: StaffMember }>,
  shiftDate: string,
  shiftType: ShiftType,
  history: ShiftRecord[]
): FatigueWarning[] {
  const warnings: FatigueWarning[] = [];
  const currentKey = shiftChronologyKey(shiftDate, shiftType);
  const priorShifts = history
    .filter((s) => shiftChronologyKey(s.shift_date, s.shift_type) < currentKey)
    .sort((a, b) => shiftChronologyKey(b.shift_date, b.shift_type) - shiftChronologyKey(a.shift_date, a.shift_type));

  if (priorShifts.length === 0) return warnings;

  const prevDate = new Date(parseLocalDate(shiftDate));
  prevDate.setDate(prevDate.getDate() - 1);
  const prevDateStr = formatDateISO(prevDate);

  const prev2Date = new Date(parseLocalDate(shiftDate));
  prev2Date.setDate(prev2Date.getDate() - 2);
  const prev2DateStr = formatDateISO(prev2Date);

  for (const { staff } of dutyStaff) {
    // Check >24h continuous work risk: worked immediately preceding shift (within 12h)
    const workedImmediatePrev = priorShifts.some((sh) => {
      const assigned = sh.assignments_snapshot.some((a) => a.staff_id === staff.id);
      if (!assigned) return false;
      if (shiftType === "night") {
        // Worked day shift same date
        return sh.shift_date === shiftDate && sh.shift_type === "day";
      }
      // Current is day shift: worked night shift previous date
      return sh.shift_date === prevDateStr && sh.shift_type === "night";
    });

    if (workedImmediatePrev) {
      warnings.push({
        staff_id: staff.id,
        staff_name: staff.full_name,
        type: "over_24h",
        message: `${staff.full_name} vừa trực ca liền kề trước đó (nguy cơ làm thông >24h).`,
      });
    }

    // Check >2 consecutive night shifts
    if (shiftType === "night") {
      const workedPrevNight = priorShifts.some(
        (sh) =>
          sh.shift_date === prevDateStr &&
          sh.shift_type === "night" &&
          sh.assignments_snapshot.some((a) => a.staff_id === staff.id)
      );
      const workedPrev2Night = priorShifts.some(
        (sh) =>
          sh.shift_date === prev2DateStr &&
          sh.shift_type === "night" &&
          sh.assignments_snapshot.some((a) => a.staff_id === staff.id)
      );
      if (workedPrevNight && workedPrev2Night) {
        warnings.push({
          staff_id: staff.id,
          staff_name: staff.full_name,
          type: "consecutive_nights",
          message: `${staff.full_name} chuẩn bị trực đêm ca thứ 3 liên tiếp.`,
        });
      }
    }
  }

  return warnings;
}

export function generateFairAssignments(params: {
  lineVehicles: LineVehicle[];
  dutyStaff: Array<{
    staff: StaffMember;
    isTransferred: boolean;
    lockedLine: string | null;
    preferredLine?: string | null;
  }>;
  history: ShiftRecord[];
  shiftDate: string;
  shiftType: ShiftType;
  seedOffset?: number;
  respectPeriodLines?: boolean;
}): {
  assignments: ShiftAssignment[];
  unassignedStaff: StaffMember[];
  warnings: FatigueWarning[];
} {
  const {
    lineVehicles,
    dutyStaff,
    history,
    shiftDate,
    shiftType,
    seedOffset = 0,
    respectPeriodLines = true,
  } = params;

  const sortedLines = ALL_LINE_CODES.map((code) => {
    const found = lineVehicles.find((lv) => lv.line_code === code);
    return (
      found ?? {
        line_code: code,
        vehicle_code: ALL_VEHICLE_CODES[ALL_LINE_CODES.indexOf(code)] ?? "G01",
        is_highlighted: code === "B11" || code === "B12",
        vehicle_status: "active" as const,
      }
    );
  });

  // Build map of most recent line & vehicle per staff from history
  const currentKey = shiftChronologyKey(shiftDate, shiftType);
  const recentShifts = history
    .filter((s) => shiftChronologyKey(s.shift_date, s.shift_type) < currentKey)
    .sort((a, b) => shiftChronologyKey(b.shift_date, b.shift_type) - shiftChronologyKey(a.shift_date, a.shift_type))
    .slice(0, 6);

  const lastLineByStaff = new Map<string, string>();
  const lastVehicleByStaff = new Map<string, string>();
  const recentLinesCount = new Map<string, Map<string, number>>();

  for (const sh of recentShifts) {
    for (const a of sh.assignments_snapshot) {
      if (!a.staff_id) continue;
      if (!lastLineByStaff.has(a.staff_id)) lastLineByStaff.set(a.staff_id, a.line_code);
      if (!lastVehicleByStaff.has(a.staff_id)) lastVehicleByStaff.set(a.staff_id, a.vehicle_code);
      if (!recentLinesCount.has(a.staff_id)) recentLinesCount.set(a.staff_id, new Map());
      const m = recentLinesCount.get(a.staff_id)!;
      m.set(a.line_code, (m.get(a.line_code) ?? 0) + 1);
    }
  }

  const assignmentMap = new Map<string, ShiftAssignment>();
  const usedStaffIds = new Set<string>();

  for (const lv of sortedLines) {
    assignmentMap.set(lv.line_code, {
      line_code: lv.line_code,
      vehicle_code: lv.vehicle_code,
      staff_id: null,
      staff_name: "",
      is_transferred: false,
      is_highlighted: lv.is_highlighted,
      is_locked_default: false,
      vehicle_status: lv.vehicle_status,
    });
  }

  // Step 1: Place locked default-line staff first (e.g., Lê Ngọc Cường -> B12)
  for (const item of dutyStaff) {
    if (!item.lockedLine) continue;
    const slot = assignmentMap.get(item.lockedLine);
    if (slot && slot.vehicle_status !== "maintenance" && !slot.staff_id) {
      slot.staff_id = item.staff.id;
      slot.staff_name = item.staff.full_name;
      slot.is_transferred = item.isTransferred;
      slot.transfer_team_code = item.isTransferred ? item.staff.team_code : null;
      slot.is_locked_default = true;
      usedStaffIds.add(item.staff.id);
    }
  }

  // Step 1b: Place staff into their configured 15-day period default Line (Line Xuất / Line Nhập)
  if (respectPeriodLines) {
    for (const item of dutyStaff) {
      if (usedStaffIds.has(item.staff.id) || !item.preferredLine) continue;
      const slot = assignmentMap.get(item.preferredLine);
      if (slot && slot.vehicle_status !== "maintenance" && !slot.staff_id) {
        slot.staff_id = item.staff.id;
        slot.staff_name = item.staff.full_name;
        slot.is_transferred = item.isTransferred;
        slot.transfer_team_code = item.isTransferred ? item.staff.team_code : null;
        slot.is_locked_default = false;
        usedStaffIds.add(item.staff.id);
      }
    }
  }

  // Step 2: Assign remaining duty staff fairly to remaining active lines
  const openSlots = sortedLines.filter((lv) => {
    const slot = assignmentMap.get(lv.line_code)!;
    return lv.vehicle_status !== "maintenance" && !slot.staff_id;
  });

  const remainingStaff = dutyStaff
    .filter((item) => !usedStaffIds.has(item.staff.id))
    // Prioritize explicitly added transferred/reinforced staff (Ca 2 / Ca 3) ahead of surplus reserve staff
    .sort((a, b) => Number(b.isTransferred) - Number(a.isTransferred));

  // Deterministic rotation mixed with seedOffset so pressing "Gợi ý tự động" again offers fresh fair permutations
  const rotatedStaff = [...remainingStaff];
  if (rotatedStaff.length > 0 && seedOffset > 0) {
    const shift = seedOffset % rotatedStaff.length;
    rotatedStaff.push(...rotatedStaff.splice(0, shift));
  }

  const availablePool = [...rotatedStaff];

  for (const lv of openSlots) {
    if (availablePool.length === 0) break;

    let bestIdx = 0;
    let bestPenalty = Number.POSITIVE_INFINITY;

    for (let i = 0; i < availablePool.length; i++) {
      const candidate = availablePool[i];
      let penalty = 0;
      if (lastLineByStaff.get(candidate.staff.id) === lv.line_code) penalty += 100;
      if (lastVehicleByStaff.get(candidate.staff.id) === lv.vehicle_code) penalty += 80;
      const lineFreq = recentLinesCount.get(candidate.staff.id)?.get(lv.line_code) ?? 0;
      penalty += lineFreq * 15;
      // Slight tie-breaker by index to keep stable rotation
      penalty += i * 0.01;

      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestIdx = i;
      }
    }

    const chosen = availablePool.splice(bestIdx, 1)[0];
    const slot = assignmentMap.get(lv.line_code)!;
    slot.staff_id = chosen.staff.id;
    slot.staff_name = chosen.staff.full_name;
    slot.is_transferred = chosen.isTransferred;
    slot.transfer_team_code = chosen.isTransferred ? chosen.staff.team_code : null;
    slot.is_locked_default = false;
    usedStaffIds.add(chosen.staff.id);
  }

  const assignments = ALL_LINE_CODES.map((code) => assignmentMap.get(code)!);
  const unassignedStaff = availablePool.map((x) => x.staff);
  const warnings = detectFatigueWarnings(dutyStaff, shiftDate, shiftType, history);

  return { assignments, unassignedStaff, warnings };
}

export function swapAssignmentStaff(
  assignments: ShiftAssignment[],
  lineCodeA: string,
  lineCodeB: string
): ShiftAssignment[] {
  if (lineCodeA === lineCodeB) return assignments;
  const idxA = assignments.findIndex((a) => a.line_code === lineCodeA);
  const idxB = assignments.findIndex((a) => a.line_code === lineCodeB);
  if (idxA === -1 || idxB === -1) return assignments;

  const next = assignments.map((a) => ({ ...a }));
  const a = next[idxA];
  const b = next[idxB];

  // If swapping a merged dual-line pair (vertical OR horizontal) with another line, move the whole merged group cleanly
  const activeMergeA = getActiveMergedPartner(next, lineCodeA);
  const activeMergeB = getActiveMergedPartner(next, lineCodeB);
  const partnerAIdx =
    activeMergeA && activeMergeA.partner.line_code !== lineCodeB
      ? next.findIndex((x) => x.line_code === activeMergeA.partner.line_code)
      : -1;
  const partnerBIdx =
    activeMergeB && activeMergeB.partner.line_code !== lineCodeA
      ? next.findIndex((x) => x.line_code === activeMergeB.partner.line_code)
      : -1;

  const aIsMerged = partnerAIdx !== -1;
  const bIsMerged = partnerBIdx !== -1;

  const payloadFromB = {
    staff_id: b.staff_id,
    staff_name: b.staff_name,
    is_transferred: b.is_transferred,
    transfer_team_code: b.transfer_team_code ?? null,
    is_locked_default: false,
  };
  const payloadFromA = {
    staff_id: a.staff_id,
    staff_name: a.staff_name,
    is_transferred: a.is_transferred,
    transfer_team_code: a.transfer_team_code ?? null,
    is_locked_default: false,
  };

  next[idxA] = { ...a, ...payloadFromB };
  if (aIsMerged) {
    next[partnerAIdx] = { ...next[partnerAIdx], ...payloadFromB };
  }

  next[idxB] = { ...b, ...payloadFromA };
  if (bIsMerged) {
    next[partnerBIdx] = { ...next[partnerBIdx], ...payloadFromA };
  }

  return next;
}

export function validateAssignments(assignments: ShiftAssignment[]): {
  valid: boolean;
  duplicateStaffIds: Set<string>;
  duplicateVehicles: Set<string>;
  mergedPairs: Array<[string, string]>;
  errors: string[];
} {
  const staffLines = new Map<string, string[]>();
  const vehicleCounts = new Map<string, number>();

  for (const a of assignments) {
    if (a.staff_id && a.vehicle_status !== "maintenance") {
      const list = staffLines.get(a.staff_id) ?? [];
      list.push(a.line_code);
      staffLines.set(a.staff_id, list);
    }
    if (a.vehicle_code) {
      vehicleCounts.set(a.vehicle_code, (vehicleCounts.get(a.vehicle_code) ?? 0) + 1);
    }
  }

  const duplicateStaffIds = new Set<string>();
  const duplicateVehicles = new Set<string>();
  const mergedPairs: Array<[string, string]> = [];
  const errors: string[] = [];

  for (const [sid, lines] of staffLines.entries()) {
    if (lines.length === 2 && isAllowedDualLinePair(lines[0], lines[1])) {
      mergedPairs.push([lines[0], lines[1]]);
      continue;
    }
    if (lines.length > 1) {
      duplicateStaffIds.add(sid);
      const name = assignments.find((a) => a.staff_id === sid)?.staff_name ?? sid;
      errors.push(
        `Trùng nhân sự: ${name} đang xếp ở ${lines.join(", ")} (chỉ cho phép chập cặp dọc A02–A03..B10–B11 hoặc cặp ngang A–B trùng số như A01–B01..A12–B12).`
      );
    }
  }

  for (const [vc, count] of vehicleCounts.entries()) {
    if (count > 1) {
      duplicateVehicles.add(vc);
      errors.push(`Trùng mã phương tiện: ${vc} xuất hiện ${count} lần.`);
    }
  }

  return {
    valid: errors.length === 0,
    duplicateStaffIds,
    duplicateVehicles,
    mergedPairs,
    errors,
  };
}

// ============================================================================
// PRODUCTIVITY: NAME NORMALIZATION, MATCHING & KEEP-MAX MERGE
// ============================================================================

export function normalizeVietnameseName(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function extractParenTag(name: string): string {
  const match = name.match(/\(([^)]+)\)\s*$/);
  return match ? normalizeVietnameseName(match[1]) : "";
}

function stripParenTag(name: string): string {
  return normalizeVietnameseName(name.replace(/\([^)]+\)\s*$/, ""));
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function matchStaffByName(
  ocrName: string,
  staffList: StaffMember[]
): { staff: StaffMember | null; score: number } {
  const normInput = normalizeVietnameseName(ocrName);
  if (!normInput) return { staff: null, score: 0 };

  const inputTag = extractParenTag(ocrName);
  const inputBase = stripParenTag(ocrName);

  // 1. Exact normalized match (including distinguishing suffix like "(B)")
  for (const s of staffList) {
    if (normalizeVietnameseName(s.full_name) === normInput) {
      return { staff: s, score: 1 };
    }
  }

  // 2. Fuzzy match that strictly respects distinguishing suffix tags like (B), (A), etc.
  let bestStaff: StaffMember | null = null;
  let bestScore = 0;

  for (const s of staffList) {
    const sTag = extractParenTag(s.full_name);
    const sBase = stripParenTag(s.full_name);

    // Never cross-match a tagged person like "Nguyễn Văn Quang (B)" with untagged "Nguyễn Văn Quang"
    if (inputTag !== sTag) continue;

    const maxLen = Math.max(inputBase.length, sBase.length);
    if (maxLen === 0) continue;
    const dist = levenshtein(inputBase, sBase);
    const similarity = 1 - dist / maxLen;

    if (similarity > bestScore) {
      bestScore = similarity;
      bestStaff = s;
    }
  }

  if (bestStaff && bestScore >= 0.78) {
    return { staff: bestStaff, score: bestScore };
  }
  return { staff: null, score: bestScore };
}

export const PRODUCTIVITY_METRIC_LABELS: Record<ProductivityMetric, string> = {
  total: "Sản lượng Tổng",
  lift: "Sản lượng Nâng hạ",
  shifting: "Sản lượng Đảo chuyển",
};

export function getProductivityMetricValue(
  rec: MonthlyProductivity | undefined,
  metric: ProductivityMetric = "total"
): number {
  if (!rec) return 0;
  if (metric === "lift") return Number(rec.lift_value) || 0;
  if (metric === "shifting") return Number(rec.shifting_value) || 0;
  return Number(rec.productivity_value) || 0;
}

export function buildProductivityMergePreview(params: {
  ocrRows: OcrExtractedRow[];
  staffList: StaffMember[];
  existingRecords: MonthlyProductivity[];
  year: number;
  month: number;
}): ProductivityPreviewRow[] {
  const { ocrRows, staffList, existingRecords, year, month } = params;
  const existingMap = new Map<string, MonthlyProductivity>();

  for (const rec of existingRecords) {
    if (rec.year === year && rec.month === month) {
      existingMap.set(rec.staff_id, rec);
    }
  }

  const rawPreviewRows: ProductivityPreviewRow[] = ocrRows.map((row, idx) => {
    const cleanLift = Math.max(0, Number(row.lift_value) || 0);
    const cleanShift = Math.max(0, Number(row.shifting_value) || 0);
    const rawTotal = Math.max(0, Number(row.productivity_value) || 0);
    const cleanTotal = rawTotal > 0 ? rawTotal : cleanLift + cleanShift;

    const { staff, score } = matchStaffByName(row.employee_name, staffList);

    if (!staff) {
      return {
        rowKey: `ocr-${idx}-${row.employee_name}`,
        ocr_name: row.employee_name,
        ocr_value: cleanTotal,
        ocr_lift_value: cleanLift,
        ocr_shifting_value: cleanShift,
        raw_note: row.raw_note,
        confidence: Math.min(row.confidence ?? 0.5, score),
        matched_staff_id: null,
        matched_staff_name: null,
        matched_team_code: null,
        existing_value: 0,
        existing_lift_value: 0,
        existing_shifting_value: 0,
        final_value: cleanTotal,
        final_lift_value: cleanLift,
        final_shifting_value: cleanShift,
        status: "unmatched",
        manual_override: false,
        include: false,
      };
    }

    const existing = existingMap.get(staff.id);
    const existingTotal = Number(existing?.productivity_value) || 0;
    const existingLift = Number(existing?.lift_value) || 0;
    const existingShift = Number(existing?.shifting_value) || 0;

    const finalTotal = Math.max(existingTotal, cleanTotal);
    const finalLift = Math.max(existingLift, cleanLift);
    const finalShift = Math.max(existingShift, cleanShift);

    const anyIncreased =
      cleanTotal > existingTotal || cleanLift > existingLift || cleanShift > existingShift;

    return {
      rowKey: `ocr-${idx}-${staff.id}`,
      ocr_name: row.employee_name,
      ocr_value: cleanTotal,
      ocr_lift_value: cleanLift,
      ocr_shifting_value: cleanShift,
      raw_note: row.raw_note,
      confidence: Math.min(row.confidence ?? 0.95, score),
      matched_staff_id: staff.id,
      matched_staff_name: staff.full_name,
      matched_team_code: staff.team_code,
      existing_value: existingTotal,
      existing_lift_value: existingLift,
      existing_shifting_value: existingShift,
      final_value: finalTotal,
      final_lift_value: finalLift,
      final_shifting_value: finalShift,
      status: anyIncreased ? "increased" : "kept_max",
      manual_override: false,
      include: true,
    };
  });

  // Consolidate duplicate matched staff across multiple uploaded images using Keep-MAX
  const consolidated: ProductivityPreviewRow[] = [];
  const matchedIndexByStaffId = new Map<string, number>();

  for (const row of rawPreviewRows) {
    if (!row.matched_staff_id) {
      consolidated.push(row);
      continue;
    }
    const existingIdx = matchedIndexByStaffId.get(row.matched_staff_id);
    if (existingIdx === undefined) {
      matchedIndexByStaffId.set(row.matched_staff_id, consolidated.length);
      consolidated.push(row);
    } else {
      const prev = consolidated[existingIdx];
      const mergedOcrTotal = Math.max(prev.ocr_value, row.ocr_value);
      const mergedOcrLift = Math.max(prev.ocr_lift_value, row.ocr_lift_value);
      const mergedOcrShift = Math.max(prev.ocr_shifting_value, row.ocr_shifting_value);
      const finalTotal = Math.max(prev.existing_value, mergedOcrTotal);
      const finalLift = Math.max(prev.existing_lift_value, mergedOcrLift);
      const finalShift = Math.max(prev.existing_shifting_value, mergedOcrShift);
      const anyIncreased =
        mergedOcrTotal > prev.existing_value ||
        mergedOcrLift > prev.existing_lift_value ||
        mergedOcrShift > prev.existing_shifting_value;

      consolidated[existingIdx] = {
        ...prev,
        ocr_value: mergedOcrTotal,
        ocr_lift_value: mergedOcrLift,
        ocr_shifting_value: mergedOcrShift,
        final_value: finalTotal,
        final_lift_value: finalLift,
        final_shifting_value: finalShift,
        status: anyIncreased ? "increased" : "kept_max",
      };
    }
  }

  return consolidated;
}

export function applyProductivityMerge(
  existingRecords: MonthlyProductivity[],
  previewRows: ProductivityPreviewRow[],
  year: number,
  month: number,
  batchId: string
): MonthlyProductivity[] {
  const map = new Map<string, MonthlyProductivity>();
  for (const rec of existingRecords) {
    map.set(`${rec.year}-${rec.month}-${rec.staff_id}`, { ...rec });
  }

  for (const row of previewRows) {
    if (!row.include || !row.matched_staff_id) continue;
    const key = `${year}-${month}-${row.matched_staff_id}`;
    const current = map.get(key);
    const existingTotal = Number(current?.productivity_value) || 0;
    const existingLift = Number(current?.lift_value) || 0;
    const existingShift = Number(current?.shifting_value) || 0;

    // Enforce Keep-MAX on each metric independently unless explicit manual_override is enabled
    const nextLift = row.manual_override
      ? Math.max(0, Number(row.ocr_lift_value) || 0)
      : Math.max(existingLift, Number(row.ocr_lift_value) || 0);
    const nextShift = row.manual_override
      ? Math.max(0, Number(row.ocr_shifting_value) || 0)
      : Math.max(existingShift, Number(row.ocr_shifting_value) || 0);
    const nextTotal = row.manual_override
      ? Math.max(0, Number(row.ocr_value) || 0)
      : Math.max(existingTotal, Number(row.ocr_value) || 0, nextLift + nextShift > existingTotal && row.ocr_value === 0 ? nextLift + nextShift : 0);

    map.set(key, {
      id: current?.id ?? `prod-${year}-${month}-${row.matched_staff_id}`,
      year,
      month,
      staff_id: row.matched_staff_id,
      productivity_value: nextTotal,
      lift_value: nextLift,
      shifting_value: nextShift,
      last_batch_id: batchId,
      updated_at: new Date().toISOString(),
    });
  }

  return Array.from(map.values());
}

// ============================================================================
// FISCAL OPERATING YEAR CYCLE (T10 năm ngoái -> hết T9 năm nay)
// ============================================================================

export interface YearMonth {
  year: number;
  month: number;
  label: string; // e.g. "T10/25"
  fullLabel: string; // e.g. "Tháng 10/2025"
}

export type StatsPeriodMode = "month" | "quarter" | "half" | "year";
export type FiscalQuarter = "Q1" | "Q2" | "Q3" | "Q4";
export type FiscalHalf = "H1" | "H2";

/**
 * Fiscal operating year `fy` spans Oct (fy - 1) through Sep (fy).
 * Example: fy = 2026 => 10/2025 -> 09/2026.
 */
export function getCurrentFiscalYear(referenceDate = new Date()): number {
  const m = referenceDate.getMonth() + 1;
  const y = referenceDate.getFullYear();
  return m >= 10 ? y + 1 : y;
}

export function formatFiscalYearLabel(fy: number): string {
  return `T10/${fy - 1} – T9/${fy}`;
}

export function getFiscalMonthsForPeriod(params: {
  fiscalYear: number;
  mode: StatsPeriodMode;
  selectedMonth?: { year: number; month: number };
  quarter?: FiscalQuarter;
  half?: FiscalHalf;
}): YearMonth[] {
  const { fiscalYear, mode, selectedMonth, quarter = "Q1", half = "H1" } = params;

  const makeYM = (year: number, month: number): YearMonth => ({
    year,
    month,
    label: `T${String(month).padStart(2, "0")}/${String(year).slice(-2)}`,
    fullLabel: `Tháng ${month}/${year}`,
  });

  const allFiscalMonths: YearMonth[] = [
    makeYM(fiscalYear - 1, 10),
    makeYM(fiscalYear - 1, 11),
    makeYM(fiscalYear - 1, 12),
    makeYM(fiscalYear, 1),
    makeYM(fiscalYear, 2),
    makeYM(fiscalYear, 3),
    makeYM(fiscalYear, 4),
    makeYM(fiscalYear, 5),
    makeYM(fiscalYear, 6),
    makeYM(fiscalYear, 7),
    makeYM(fiscalYear, 8),
    makeYM(fiscalYear, 9),
  ];

  if (mode === "year") return allFiscalMonths;
  if (mode === "half") return half === "H1" ? allFiscalMonths.slice(0, 6) : allFiscalMonths.slice(6, 12);
  if (mode === "quarter") {
    const startIdx = quarter === "Q1" ? 0 : quarter === "Q2" ? 3 : quarter === "Q3" ? 6 : 9;
    return allFiscalMonths.slice(startIdx, startIdx + 3);
  }
  if (selectedMonth) {
    return [makeYM(selectedMonth.year, selectedMonth.month)];
  }
  return [allFiscalMonths[0]];
}

export interface StaffWorkdayBreakdown {
  totalWorkdays: number; // workingDays + swappedDays (Trực + Đổi ca đều tính công)
  workingDays: number;   // số ca Trực
  swappedDays: number;   // số ca Đổi ca (vẫn tính công)
  absentDays: number;    // số ca Nghỉ (không tính công)
}

/**
 * Tính số ngày công của từng nhân sự từ lịch sử các ca đã cắt trong các tháng thuộc kỳ thống kê:
 * - Trực ("working"): +1 công
 * - Đổi ca ("swapped"): +1 công (vẫn tính công)
 * - Nghỉ ("absent"): 0 công (không tính công)
 * - Ca cũ chưa có `attendance_records`: tự động đếm theo nhân sự chính ca có mặt trên bảng phân công (không nhân đôi nếu trực 2 line).
 */
export function computeStaffWorkdaysForMonths(
  shifts: ShiftRecord[],
  months: YearMonth[]
): Record<string, StaffWorkdayBreakdown> {
  const monthKeys = new Set(months.map((m) => `${m.year}-${String(m.month).padStart(2, "0")}`));
  const result: Record<string, StaffWorkdayBreakdown> = {};

  const ensure = (staffId: string): StaffWorkdayBreakdown => {
    if (!result[staffId]) {
      result[staffId] = { totalWorkdays: 0, workingDays: 0, swappedDays: 0, absentDays: 0 };
    }
    return result[staffId];
  };

  for (const sh of shifts) {
    const ymKey = sh.shift_date.slice(0, 7);
    if (!monthKeys.has(ymKey)) continue;

    if (Array.isArray(sh.attendance_records) && sh.attendance_records.length > 0) {
      const seenInShift = new Set<string>();
      for (const rec of sh.attendance_records) {
        if (!rec.staff_id || seenInShift.has(rec.staff_id)) continue;
        seenInShift.add(rec.staff_id);
        const item = ensure(rec.staff_id);
        if (rec.status === "working") {
          item.workingDays += 1;
          item.totalWorkdays += 1;
        } else if (rec.status === "swapped") {
          item.swappedDays += 1;
          item.totalWorkdays += 1;
        } else {
          item.absentDays += 1;
        }
      }
    } else {
      // Legacy shifts without attendance_records: count unique own-team operators assigned to active lines
      const seenOwnStaff = new Set<string>();
      for (const a of sh.assignments_snapshot) {
        if (!a.staff_id || a.is_transferred || a.vehicle_status === "maintenance") continue;
        if (seenOwnStaff.has(a.staff_id)) continue;
        seenOwnStaff.add(a.staff_id);
        const item = ensure(a.staff_id);
        item.workingDays += 1;
        item.totalWorkdays += 1;
      }
    }
  }

  return result;
}

export interface StaffProductivitySummary {
  staff: StaffMember;
  monthlyValues: Record<string, number>; // key: "YYYY-MM"
  total: number;
  workdays: number;       // tổng ngày công (Trực + Đổi ca)
  workingDays: number;    // số ca Trực
  swappedDays: number;    // số ca Đổi ca
  absentDays: number;     // số ca Nghỉ
  dailyAverage: number | null; // sản lượng trung bình / ngày công (null nếu chưa có ngày công)
}

export function aggregateProductivityForMonths(
  staffList: StaffMember[],
  records: MonthlyProductivity[],
  months: YearMonth[],
  teamFilter: TeamCode | "ALL" = "ALL",
  metric: ProductivityMetric = "total",
  shifts: ShiftRecord[] = []
): {
  rows: StaffProductivitySummary[];
  totalValue: number;
  averagePerStaff: number;
  averageDailyPerStaff: number | null;
  topStaff: StaffProductivitySummary | null;
  teamTotals: Record<TeamCode, number>;
  monthlyTotals: Array<{ key: string; label: string; total: number; CA_1: number; CA_2: number; CA_3: number }>;
  latestMonthWithData: YearMonth | null;
} {
  const monthKeys = new Set(months.map((m) => `${m.year}-${String(m.month).padStart(2, "0")}`));
  const staffMap = new Map(staffList.map((s) => [s.id, s]));
  const workdaysByStaff = computeStaffWorkdaysForMonths(shifts, months);

  const perStaffMonth = new Map<string, Record<string, number>>();
  const teamTotals: Record<TeamCode, number> = { CA_1: 0, CA_2: 0, CA_3: 0 };
  const monthlyBucket = new Map<string, { total: number; CA_1: number; CA_2: number; CA_3: number }>();

  for (const m of months) {
    monthlyBucket.set(`${m.year}-${String(m.month).padStart(2, "0")}`, {
      total: 0,
      CA_1: 0,
      CA_2: 0,
      CA_3: 0,
    });
  }

  for (const rec of records) {
    const key = `${rec.year}-${String(rec.month).padStart(2, "0")}`;
    if (!monthKeys.has(key)) continue;
    const staff = staffMap.get(rec.staff_id);
    if (!staff) continue;

    const val = getProductivityMetricValue(rec, metric);
    teamTotals[staff.team_code] += val;

    const mb = monthlyBucket.get(key);
    if (mb) {
      mb.total += val;
      mb[staff.team_code] += val;
    }

    if (!perStaffMonth.has(staff.id)) perStaffMonth.set(staff.id, {});
    const sm = perStaffMonth.get(staff.id)!;
    sm[key] = (sm[key] ?? 0) + val;
  }

  const filteredStaff = staffList.filter((s) => s.is_active && (teamFilter === "ALL" || s.team_code === teamFilter));

  const rows: StaffProductivitySummary[] = filteredStaff
    .map((staff) => {
      const mv = perStaffMonth.get(staff.id) ?? {};
      const total = months.reduce((acc, m) => acc + (mv[`${m.year}-${String(m.month).padStart(2, "0")}`] ?? 0), 0);
      const wd = workdaysByStaff[staff.id] ?? { totalWorkdays: 0, workingDays: 0, swappedDays: 0, absentDays: 0 };
      const dailyAverage = wd.totalWorkdays > 0 ? Math.round((total / wd.totalWorkdays) * 10) / 10 : null;
      return {
        staff,
        monthlyValues: mv,
        total,
        workdays: wd.totalWorkdays,
        workingDays: wd.workingDays,
        swappedDays: wd.swappedDays,
        absentDays: wd.absentDays,
        dailyAverage,
      };
    })
    .sort((a, b) => b.total - a.total || a.staff.full_name.localeCompare(b.staff.full_name, "vi"));

  const totalValue = rows.reduce((sum, r) => sum + r.total, 0);
  const activeCount = rows.filter((r) => r.total > 0).length || rows.length || 1;
  const averagePerStaff = Math.round(totalValue / activeCount);
  const totalWorkdaysAll = rows.reduce((sum, r) => sum + r.workdays, 0);
  const totalProdWithWorkdays = rows.reduce((sum, r) => (r.workdays > 0 ? sum + r.total : sum), 0);
  const averageDailyPerStaff =
    totalWorkdaysAll > 0 ? Math.round((totalProdWithWorkdays / totalWorkdaysAll) * 10) / 10 : null;
  const topStaff = rows.length > 0 && rows[0].total > 0 ? rows[0] : null;

  const monthlyTotals = months.map((m) => {
    const key = `${m.year}-${String(m.month).padStart(2, "0")}`;
    const b = monthlyBucket.get(key) ?? { total: 0, CA_1: 0, CA_2: 0, CA_3: 0 };
    return { key, label: m.label, ...b };
  });

  let latestMonthWithData: YearMonth | null = null;
  for (let i = months.length - 1; i >= 0; i--) {
    const key = `${months[i].year}-${String(months[i].month).padStart(2, "0")}`;
    if ((monthlyBucket.get(key)?.total ?? 0) > 0) {
      latestMonthWithData = months[i];
      break;
    }
  }

  return {
    rows,
    totalValue,
    averagePerStaff,
    averageDailyPerStaff,
    topStaff,
    teamTotals,
    monthlyTotals,
    latestMonthWithData,
  };
}

// ============================================================================
// SHIFT HISTORY STATISTICS (DUAL-LINE & B11/B12 COUNTS PER STAFF)
// ============================================================================

export interface DualLineHistoryEntry {
  shift_id: string;
  shift_date: string;
  shift_type: ShiftType;
  team_code: TeamCode;
  pair_label: string;
  orientation: "vertical" | "horizontal";
}

export interface StaffDualLineStat {
  staff_id: string;
  full_name: string;
  team_code: TeamCode | null;
  total_count: number;
  vertical_count: number; // Trực 2 line (dọc)
  horizontal_count: number; // Phương tiện chạy 2 line (ngang)
  entries: DualLineHistoryEntry[];
}

export interface B11B12HistoryEntry {
  shift_id: string;
  shift_date: string;
  shift_type: ShiftType;
  team_code: TeamCode;
  line_code: "B11" | "B12";
}

export interface StaffB11B12Stat {
  staff_id: string;
  full_name: string;
  team_code: TeamCode | null;
  total_count: number;
  b11_count: number;
  b12_count: number;
  entries: B11B12HistoryEntry[];
}

export function computeShiftHistoryStats(params: {
  shifts: ShiftRecord[];
  allStaff: StaffMember[];
  teamFilter?: TeamCode | "ALL";
  monthFilter?: string; // "ALL" or "YYYY-MM"
  includeZeroStaff?: boolean;
}): {
  filteredShiftCount: number;
  dualLineStats: StaffDualLineStat[];
  totalDualLineOccurrences: number;
  totalVerticalOccurrences: number;
  totalHorizontalOccurrences: number;
  b11B12Stats: StaffB11B12Stat[];
  totalB11Occurrences: number;
  totalB12Occurrences: number;
} {
  const {
    shifts,
    allStaff,
    teamFilter = "ALL",
    monthFilter = "ALL",
    includeZeroStaff = false,
  } = params;

  const staffMap = new Map(allStaff.map((s) => [s.id, s]));

  const filteredShifts = shifts.filter((sh) => {
    if (teamFilter !== "ALL" && sh.team_code !== teamFilter) return false;
    if (monthFilter !== "ALL" && !sh.shift_date.startsWith(monthFilter)) return false;
    return true;
  });

  const dualMap = new Map<string, StaffDualLineStat>();
  const b11B12Map = new Map<string, StaffB11B12Stat>();

  const ensureDual = (staffId: string, fallbackName: string, fallbackTeam: TeamCode | null): StaffDualLineStat => {
    const existing = dualMap.get(staffId);
    if (existing) return existing;
    const known = staffMap.get(staffId);
    const created: StaffDualLineStat = {
      staff_id: staffId,
      full_name: known?.full_name ?? fallbackName,
      team_code: known?.team_code ?? fallbackTeam,
      total_count: 0,
      vertical_count: 0,
      horizontal_count: 0,
      entries: [],
    };
    dualMap.set(staffId, created);
    return created;
  };

  const ensureB11B12 = (staffId: string, fallbackName: string, fallbackTeam: TeamCode | null): StaffB11B12Stat => {
    const existing = b11B12Map.get(staffId);
    if (existing) return existing;
    const known = staffMap.get(staffId);
    const created: StaffB11B12Stat = {
      staff_id: staffId,
      full_name: known?.full_name ?? fallbackName,
      team_code: known?.team_code ?? fallbackTeam,
      total_count: 0,
      b11_count: 0,
      b12_count: 0,
      entries: [],
    };
    b11B12Map.set(staffId, created);
    return created;
  };

  if (includeZeroStaff) {
    for (const s of allStaff) {
      if (!s.is_active) continue;
      if (teamFilter !== "ALL" && s.team_code !== teamFilter) continue;
      ensureDual(s.id, s.full_name, s.team_code);
      ensureB11B12(s.id, s.full_name, s.team_code);
    }
  }

  let totalVerticalOccurrences = 0;
  let totalHorizontalOccurrences = 0;
  let totalB11Occurrences = 0;
  let totalB12Occurrences = 0;

  for (const sh of filteredShifts) {
    // 1. Dual-line shifts (both vertical "Trực 2 line" and horizontal "Phương tiện chạy 2 line")
    const blocks = buildBoardGridBlocks(sh.assignments_snapshot);
    const countedDualStaffInShift = new Set<string>();

    for (const block of blocks) {
      if (block.type === "merged_vertical" && block.first.staff_id) {
        const stat = ensureDual(
          block.first.staff_id,
          block.first.staff_name ?? "",
          block.first.transfer_team_code ?? sh.team_code
        );
        stat.total_count += 1;
        stat.vertical_count += 1;
        stat.entries.push({
          shift_id: sh.id,
          shift_date: sh.shift_date,
          shift_type: sh.shift_type,
          team_code: sh.team_code,
          pair_label: `${block.first.line_code}–${block.second.line_code}`,
          orientation: "vertical",
        });
        totalVerticalOccurrences += 1;
        countedDualStaffInShift.add(block.first.staff_id);
      } else if (block.type === "merged_horizontal" && block.left.staff_id) {
        const stat = ensureDual(
          block.left.staff_id,
          block.left.staff_name ?? "",
          block.left.transfer_team_code ?? sh.team_code
        );
        stat.total_count += 1;
        stat.horizontal_count += 1;
        stat.entries.push({
          shift_id: sh.id,
          shift_date: sh.shift_date,
          shift_type: sh.shift_type,
          team_code: sh.team_code,
          pair_label: `${block.left.line_code}–${block.right.line_code}`,
          orientation: "horizontal",
        });
        totalHorizontalOccurrences += 1;
        countedDualStaffInShift.add(block.left.staff_id);
      }
    }

    // Fallback check in case any historical shift had a staff on >= 2 active lines outside standard blocks
    const linesByStaff = new Map<string, { name: string; team: TeamCode | null; lines: string[] }>();
    for (const a of sh.assignments_snapshot) {
      if (!a.staff_id || a.vehicle_status === "maintenance") continue;
      if (countedDualStaffInShift.has(a.staff_id)) continue;
      const cur: { name: string; team: TeamCode | null; lines: string[] } = linesByStaff.get(a.staff_id) ?? {
        name: a.staff_name ?? "",
        team: a.transfer_team_code ?? sh.team_code,
        lines: [],
      };
      cur.lines.push(a.line_code);
      linesByStaff.set(a.staff_id, cur);
    }
    for (const [staffId, info] of linesByStaff.entries()) {
      if (info.lines.length >= 2) {
        const stat = ensureDual(staffId, info.name, info.team);
        const isHorizontal = info.lines.length === 2 && isAllowedCrossDualPair(info.lines[0], info.lines[1]);
        stat.total_count += 1;
        if (isHorizontal) {
          stat.horizontal_count += 1;
          totalHorizontalOccurrences += 1;
        } else {
          stat.vertical_count += 1;
          totalVerticalOccurrences += 1;
        }
        stat.entries.push({
          shift_id: sh.id,
          shift_date: sh.shift_date,
          shift_type: sh.shift_type,
          team_code: sh.team_code,
          pair_label: info.lines.join("–"),
          orientation: isHorizontal ? "horizontal" : "vertical",
        });
      }
    }

    // 2. B11 & B12 assignments
    for (const a of sh.assignments_snapshot) {
      if (!a.staff_id || a.vehicle_status === "maintenance") continue;
      if (a.line_code !== "B11" && a.line_code !== "B12") continue;
      const stat = ensureB11B12(a.staff_id, a.staff_name ?? "", a.transfer_team_code ?? sh.team_code);
      stat.total_count += 1;
      if (a.line_code === "B11") {
        stat.b11_count += 1;
        totalB11Occurrences += 1;
      } else {
        stat.b12_count += 1;
        totalB12Occurrences += 1;
      }
      stat.entries.push({
        shift_id: sh.id,
        shift_date: sh.shift_date,
        shift_type: sh.shift_type,
        team_code: sh.team_code,
        line_code: a.line_code,
      });
    }
  }

  const sortEntriesDesc = <T extends { shift_date: string; shift_type: ShiftType }>(arr: T[]) =>
    arr.sort((a, b) => shiftChronologyKey(b.shift_date, b.shift_type) - shiftChronologyKey(a.shift_date, a.shift_type));

  const dualLineStats = Array.from(dualMap.values())
    .map((s) => ({ ...s, entries: sortEntriesDesc(s.entries) }))
    .sort((a, b) => b.total_count - a.total_count || a.full_name.localeCompare(b.full_name, "vi"));

  const b11B12Stats = Array.from(b11B12Map.values())
    .map((s) => ({ ...s, entries: sortEntriesDesc(s.entries) }))
    .sort(
      (a, b) =>
        b.total_count - a.total_count ||
        b.b11_count - a.b11_count ||
        a.full_name.localeCompare(b.full_name, "vi")
    );

  return {
    filteredShiftCount: filteredShifts.length,
    dualLineStats,
    totalDualLineOccurrences: totalVerticalOccurrences + totalHorizontalOccurrences,
    totalVerticalOccurrences,
    totalHorizontalOccurrences,
    b11B12Stats,
    totalB11Occurrences,
    totalB12Occurrences,
  };
}

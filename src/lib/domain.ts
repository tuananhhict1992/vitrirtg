import type {
  FatigueWarning,
  LineVehicle,
  MonthlyProductivity,
  OcrExtractedRow,
  PeriodType,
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
 * 10 cặp vị trí cho phép 1 nhân viên trực cùng lúc 2 Line (và tự chập ô hiển thị khi trùng nhân viên):
 * A02-A03, A04-A05, A06-A07, A08-A09, A10-A11, B02-B03, B04-B05, B06-B07, B08-B09, B10-B11
 */
export const ALLOWED_DUAL_LINE_PAIRS: ReadonlyArray<readonly [string, string]> = [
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

export function getDualLinePartner(lineCode: string): string | null {
  for (const [first, second] of ALLOWED_DUAL_LINE_PAIRS) {
    if (lineCode === first) return second;
    if (lineCode === second) return first;
  }
  return null;
}

export function isAllowedDualLinePair(lineA: string, lineB: string): boolean {
  return ALLOWED_DUAL_LINE_PAIRS.some(
    ([first, second]) => (lineA === first && lineB === second) || (lineA === second && lineB === first)
  );
}

export type AssignmentRenderBlock =
  | { type: "single"; row: ShiftAssignment }
  | { type: "merged"; first: ShiftAssignment; second: ShiftAssignment };

/**
 * Groups a column's 12 line codes into visual blocks, merging any allowed pair
 * (e.g. A02-A03) whenever both lines are assigned to the same active staff member.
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
      isAllowedDualLinePair(code, nextCode!) &&
      Boolean(current.staff_id) &&
      current.staff_id === nextRow!.staff_id &&
      current.vehicle_status !== "maintenance" &&
      nextRow!.vehicle_status !== "maintenance";

    if (canMergeWithNext && nextRow) {
      blocks.push({ type: "merged", first: current, second: nextRow });
      i++; // Consume partner line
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
  transferredStaffIds: Set<string>;
}): {
  teamRoster: Array<{
    staff: StaffMember;
    eligibility: EligibilityResult;
    isAbsent: boolean;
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
    transferredStaffIds,
  } = params;
  const activeTeamStaff = allStaff.filter((s) => s.team_code === teamCode && s.is_active);
  const presetSet = new Set(presetStaffIds);
  const assignedIds = new Set(Object.keys(presetLineAssignments));

  // Order staff who have a configured period line or are in the preset first; always surface special default-line staff
  const hasExplicitPreset = presetSet.size > 0 || assignedIds.size > 0;
  const baseTeamList = hasExplicitPreset
    ? [
        ...activeTeamStaff.filter(
          (s) => assignedIds.has(s.id) || presetSet.has(s.id) || Boolean(s.default_line_code)
        ),
      ]
    : activeTeamStaff;

  const teamRoster = baseTeamList.map((staff) => {
    const eligibility = checkStaffShiftEligibility(staff, shiftDate, shiftType);
    const isAbsent = absentStaffIds.has(staff.id);
    const lockedLine = getLockedDefaultLine(staff, shiftDate, shiftType, absentStaffIds);
    const configuredLine = presetLineAssignments[staff.id] ?? null;
    const periodLine = lockedLine ?? (eligibility.eligible && !isAbsent ? configuredLine : null);
    const includedInDuty = eligibility.eligible && !isAbsent;
    return { staff, eligibility, isAbsent, lockedLine, periodLine, includedInDuty };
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

  const remainingStaff = dutyStaff.filter((item) => !usedStaffIds.has(item.staff.id));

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

  // If swapping a merged dual-line pair with another line, move the whole merged group cleanly
  const partnerA = getDualLinePartner(lineCodeA);
  const partnerB = getDualLinePartner(lineCodeB);
  const partnerAIdx = partnerA ? next.findIndex((x) => x.line_code === partnerA) : -1;
  const partnerBIdx = partnerB ? next.findIndex((x) => x.line_code === partnerB) : -1;

  const aIsMerged =
    partnerAIdx !== -1 &&
    partnerA !== lineCodeB &&
    Boolean(a.staff_id) &&
    next[partnerAIdx].staff_id === a.staff_id;
  const bIsMerged =
    partnerBIdx !== -1 &&
    partnerB !== lineCodeA &&
    Boolean(b.staff_id) &&
    next[partnerBIdx].staff_id === b.staff_id;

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
        `Trùng nhân sự: ${name} đang xếp ở ${lines.join(", ")} (chỉ cho phép chập 2 line cùng cặp A02–A03, A04–A05, A06–A07, A08–A09, A10–A11, B02–B03, B04–B05, B06–B07, B08–B09, B10–B11).`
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

export function buildProductivityMergePreview(params: {
  ocrRows: OcrExtractedRow[];
  staffList: StaffMember[];
  existingRecords: MonthlyProductivity[];
  year: number;
  month: number;
}): ProductivityPreviewRow[] {
  const { ocrRows, staffList, existingRecords, year, month } = params;
  const existingMap = new Map<string, number>();

  for (const rec of existingRecords) {
    if (rec.year === year && rec.month === month) {
      existingMap.set(rec.staff_id, Number(rec.productivity_value) || 0);
    }
  }

  return ocrRows.map((row, idx) => {
    const cleanValue = Math.max(0, Number(row.productivity_value) || 0);
    const { staff, score } = matchStaffByName(row.employee_name, staffList);

    if (!staff) {
      return {
        rowKey: `ocr-${idx}-${row.employee_name}`,
        ocr_name: row.employee_name,
        ocr_value: cleanValue,
        raw_note: row.raw_note,
        confidence: Math.min(row.confidence ?? 0.5, score),
        matched_staff_id: null,
        matched_staff_name: null,
        matched_team_code: null,
        existing_value: 0,
        final_value: cleanValue,
        status: "unmatched",
        manual_override: false,
        include: false,
      };
    }

    const existingVal = existingMap.get(staff.id) ?? 0;
    const isIncreased = cleanValue > existingVal;
    const finalVal = Math.max(existingVal, cleanValue);

    return {
      rowKey: `ocr-${idx}-${staff.id}`,
      ocr_name: row.employee_name,
      ocr_value: cleanValue,
      raw_note: row.raw_note,
      confidence: Math.min(row.confidence ?? 0.95, score),
      matched_staff_id: staff.id,
      matched_staff_name: staff.full_name,
      matched_team_code: staff.team_code,
      existing_value: existingVal,
      final_value: finalVal,
      status: isIncreased ? "increased" : "kept_max",
      manual_override: false,
      include: true,
    };
  });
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
    const existingVal = current ? Number(current.productivity_value) || 0 : 0;

    // Enforce Keep-MAX unless explicit manual_override is enabled
    const nextValue = row.manual_override
      ? Math.max(0, Number(row.ocr_value) || 0)
      : Math.max(existingVal, Number(row.ocr_value) || 0);

    map.set(key, {
      id: current?.id ?? `prod-${year}-${month}-${row.matched_staff_id}`,
      year,
      month,
      staff_id: row.matched_staff_id,
      productivity_value: nextValue,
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

export interface StaffProductivitySummary {
  staff: StaffMember;
  monthlyValues: Record<string, number>; // key: "YYYY-MM"
  total: number;
}

export function aggregateProductivityForMonths(
  staffList: StaffMember[],
  records: MonthlyProductivity[],
  months: YearMonth[],
  teamFilter: TeamCode | "ALL" = "ALL"
): {
  rows: StaffProductivitySummary[];
  totalValue: number;
  averagePerStaff: number;
  topStaff: StaffProductivitySummary | null;
  teamTotals: Record<TeamCode, number>;
  monthlyTotals: Array<{ key: string; label: string; total: number; CA_1: number; CA_2: number; CA_3: number }>;
  latestMonthWithData: YearMonth | null;
} {
  const monthKeys = new Set(months.map((m) => `${m.year}-${String(m.month).padStart(2, "0")}`));
  const staffMap = new Map(staffList.map((s) => [s.id, s]));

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

    const val = Number(rec.productivity_value) || 0;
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
      return { staff, monthlyValues: mv, total };
    })
    .sort((a, b) => b.total - a.total || a.staff.full_name.localeCompare(b.staff.full_name, "vi"));

  const totalValue = rows.reduce((sum, r) => sum + r.total, 0);
  const activeCount = rows.filter((r) => r.total > 0).length || rows.length || 1;
  const averagePerStaff = Math.round(totalValue / activeCount);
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
    topStaff,
    teamTotals,
    monthlyTotals,
    latestMonthWithData,
  };
}

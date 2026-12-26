import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as XLSX from "xlsx";
import {
  aggregateProductivityForMonths,
  ALLOWED_CROSS_DUAL_PAIRS,
  ALLOWED_DUAL_LINE_PAIRS,
  ALLOWED_VERTICAL_DUAL_PAIRS,
  applyProductivityMerge,
  buildBoardGridBlocks,
  buildProductivityMergePreview,
  computeShiftHistoryStats,
  computeStaffWorkdaysForMonths,
  generateFairAssignments,
  getActiveDutyRoster,
  getDefaultPeriodType,
  getFiscalMonthsForPeriod,
  groupColumnAssignmentsForRender,
  isAllowedDualLinePair,
  LINE_A_CODES,
  LINE_B_CODES,
  matchStaffByName,
  swapAssignmentStaff,
  validateAssignments,
} from "../domain";
import { SEED_ACCOUNTS, SEED_LINE_VEHICLES, SEED_PERIOD_PRESETS, SEED_STAFF } from "../seed-data";
import { hashAccountPassword } from "../auth-crypto";
import { extractPlainTextFromNote, sanitizeShiftNoteHtml } from "../note-format";
import {
  getContainersForLine,
  getYardDensityTone,
  normalizeYardBlock,
  parseYardExcelBuffer,
  parseYardTimestamp,
  sortYardContainers,
  summarizeYardUploads,
} from "../yard-parser";
import type { MonthlyProductivity } from "@/types/rtg";

describe("1. Quy tắc nhân sự đặc thù (Lê Ngọc Cường -> Ca Ngày, T2–T6, mặc định B12)", () => {
  const ca1Preset = SEED_PERIOD_PRESETS.find((p) => p.team_code === "CA_1" && p.period_type === "second_half")!.staff_ids;
  const cuong = SEED_STAFF.find((s) => s.full_name === "Lê Ngọc Cường")!;

  it("Thứ 2 + Ca Ngày + đi làm -> tự vào quân số trực và khóa cứng B12", () => {
    const roster = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: ca1Preset,
      teamCode: "CA_1",
      shiftDate: "2026-12-21", // Thứ 2
      shiftType: "day",
      absentStaffIds: new Set(),
      transferredStaffIds: new Set(),
    });

    const cuongDuty = roster.dutyStaff.find((d) => d.staff.id === cuong.id);
    assert.ok(cuongDuty, "Lê Ngọc Cường phải có mặt trong quân số trực Ca Ngày Thứ 2");
    assert.equal(cuongDuty.lockedLine, "B12");

    const { assignments } = generateFairAssignments({
      lineVehicles: SEED_LINE_VEHICLES,
      dutyStaff: roster.dutyStaff,
      history: [],
      shiftDate: "2026-12-21",
      shiftType: "day",
    });

    const b12 = assignments.find((a) => a.line_code === "B12")!;
    assert.equal(b12.staff_id, cuong.id);
    assert.equal(b12.is_locked_default, true);
  });

  it("Chuyển sang Ca Đêm -> tự động loại khỏi quân số trực và mở khóa B12 cho người khác", () => {
    const roster = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: ca1Preset,
      teamCode: "CA_1",
      shiftDate: "2026-12-21", // Thứ 2
      shiftType: "night",
      absentStaffIds: new Set(),
      transferredStaffIds: new Set(),
    });

    assert.equal(
      roster.dutyStaff.some((d) => d.staff.id === cuong.id),
      false
    );

    const { assignments } = generateFairAssignments({
      lineVehicles: SEED_LINE_VEHICLES,
      dutyStaff: roster.dutyStaff,
      history: [],
      shiftDate: "2026-12-21",
      shiftType: "night",
    });

    const b12 = assignments.find((a) => a.line_code === "B12")!;
    assert.notEqual(b12.staff_id, cuong.id);
    assert.equal(b12.is_locked_default, false);
  });

  it("Thứ 7 hoặc Chủ Nhật -> tự động loại khỏi quân số trực và mở khóa B12", () => {
    for (const weekendDate of ["2026-12-26", "2026-12-27"]) {
      const roster = getActiveDutyRoster({
        allStaff: SEED_STAFF,
        presetStaffIds: ca1Preset,
        teamCode: "CA_1",
        shiftDate: weekendDate,
        shiftType: "day",
        absentStaffIds: new Set(),
        transferredStaffIds: new Set(),
      });

      assert.equal(
        roster.dutyStaff.some((d) => d.staff.id === cuong.id),
        false,
        `Phải tự loại Lê Ngọc Cường vào ${weekendDate}`
      );
    }
  });

  it("Tích Nghỉ vào Thứ 2 Ca Ngày -> tự loại và mở khóa B12", () => {
    const roster = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: ca1Preset,
      teamCode: "CA_1",
      shiftDate: "2026-12-21",
      shiftType: "day",
      absentStaffIds: new Set([cuong.id]),
      transferredStaffIds: new Set(),
    });

    assert.equal(
      roster.dutyStaff.some((d) => d.staff.id === cuong.id),
      false
    );
  });

  it("Tự chọn đúng 15 ngày đầu tháng (01–15) và 15 ngày cuối tháng (16–31)", () => {
    assert.equal(getDefaultPeriodType("2026-12-01"), "first_half");
    assert.equal(getDefaultPeriodType("2026-12-15"), "first_half");
    assert.equal(getDefaultPeriodType("2026-12-16"), "second_half");
    assert.equal(getDefaultPeriodType("2026-12-31"), "second_half");
  });

  it("Xếp đúng Line mặc định của từng nhân viên theo 15 ngày đầu (Xuất) và 15 ngày cuối (Nhập)", () => {
    const firstPreset = SEED_PERIOD_PRESETS.find((p) => p.team_code === "CA_1" && p.period_type === "first_half")!;
    const secondPreset = SEED_PERIOD_PRESETS.find((p) => p.team_code === "CA_1" && p.period_type === "second_half")!;
    const tuan = SEED_STAFF.find((s) => s.full_name === "Phạm Như Tuấn")!;

    // 15 ngày đầu (Line Xuất): Phạm Như Tuấn được gán mặc định A01
    const firstRoster = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: firstPreset.staff_ids,
      presetLineAssignments: firstPreset.line_assignments,
      teamCode: "CA_1",
      shiftDate: "2026-12-07",
      shiftType: "day",
      absentStaffIds: new Set(),
      transferredStaffIds: new Set(),
    });
    const firstAssign = generateFairAssignments({
      lineVehicles: SEED_LINE_VEHICLES,
      dutyStaff: firstRoster.dutyStaff,
      history: [],
      shiftDate: "2026-12-07",
      shiftType: "day",
      respectPeriodLines: true,
    }).assignments;
    assert.equal(
      firstAssign.find((a) => a.staff_id === tuan.id)?.line_code,
      firstPreset.line_assignments![tuan.id]
    );

    // 15 ngày cuối (Line Nhập): Phạm Như Tuấn tự động chuyển sang Line Nhập (B01)
    const secondRoster = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: secondPreset.staff_ids,
      presetLineAssignments: secondPreset.line_assignments,
      teamCode: "CA_1",
      shiftDate: "2026-12-21",
      shiftType: "day",
      absentStaffIds: new Set(),
      transferredStaffIds: new Set(),
    });
    const secondAssign = generateFairAssignments({
      lineVehicles: SEED_LINE_VEHICLES,
      dutyStaff: secondRoster.dutyStaff,
      history: [],
      shiftDate: "2026-12-21",
      shiftType: "day",
      respectPeriodLines: true,
    }).assignments;
    assert.equal(
      secondAssign.find((a) => a.staff_id === tuan.id)?.line_code,
      secondPreset.line_assignments![tuan.id]
    );
    assert.notEqual(firstPreset.line_assignments![tuan.id], secondPreset.line_assignments![tuan.id]);
  });
});

describe("2. Tap-to-Swap & kiểm tra ràng buộc chống trùng", () => {
  it("Hoán đổi 2 nhân sự giữ nguyên Line, mã phương tiện và màu highlight", () => {
    const ca1Preset = SEED_PERIOD_PRESETS.find((p) => p.team_code === "CA_1" && p.period_type === "second_half")!.staff_ids;
    const roster = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: ca1Preset,
      teamCode: "CA_1",
      shiftDate: "2026-12-21",
      shiftType: "day",
      absentStaffIds: new Set(["c1-01"]),
      transferredStaffIds: new Set(["c2-01"]), // Lê Văn Tài (ĐC)
    });

    const { assignments } = generateFairAssignments({
      lineVehicles: SEED_LINE_VEHICLES,
      dutyStaff: roster.dutyStaff,
      history: [],
      shiftDate: "2026-12-21",
      shiftType: "day",
    });

    // Kiểm tra nhân sự Ca 2 tăng cường (Lê Văn Tài) tự gắn huy hiệu theo Ca tương ứng (CA_2 -> "Ca 2")
    const taiSlot = assignments.find((a) => a.staff_id === "c2-01")!;
    assert.ok(taiSlot, "Lê Văn Tài (Ca 2) phải được xếp vào 1 Line");
    assert.equal(taiSlot.is_transferred, true);
    assert.equal(taiSlot.transfer_team_code, "CA_2");

    const beforeA01 = assignments.find((a) => a.line_code === "A01")!;
    const beforeB11 = assignments.find((a) => a.line_code === "B11")!;
    const swapped = swapAssignmentStaff(assignments, "A01", "B11");
    const afterA01 = swapped.find((a) => a.line_code === "A01")!;
    const afterB11 = swapped.find((a) => a.line_code === "B11")!;

    assert.equal(afterA01.staff_id, beforeB11.staff_id);
    assert.equal(afterB11.staff_id, beforeA01.staff_id);
    assert.equal(afterA01.transfer_team_code ?? null, beforeB11.transfer_team_code ?? null);
    assert.equal(afterB11.transfer_team_code ?? null, beforeA01.transfer_team_code ?? null);
    assert.equal(afterA01.vehicle_code, beforeA01.vehicle_code);
    assert.equal(afterB11.vehicle_code, beforeB11.vehicle_code);
    assert.equal(afterB11.is_highlighted, true);

    assert.equal(validateAssignments(swapped).valid, true);

    // Duplicate staff must fail validation
    const broken = swapped.map((a) => (a.line_code === "A02" ? { ...a, staff_id: afterA01.staff_id } : a));
    const check = validateAssignments(broken);
    assert.equal(check.valid, false);
    assert.equal(check.duplicateStaffIds.has(afterA01.staff_id!), true);
  });
});

describe("3. AI OCR khớp tên & quy tắc Keep-MAX trong cùng 1 tháng", () => {
  it("Phân biệt chính xác Nguyễn Văn Quang vs Nguyễn Văn Quang (B)", () => {
    const m1 = matchStaffByName("Nguyễn Văn Quang", SEED_STAFF);
    const m2 = matchStaffByName("Nguyễn Văn Quang (B)", SEED_STAFF);
    assert.equal(m1.staff?.full_name, "Nguyễn Văn Quang");
    assert.equal(m1.staff?.team_code, "CA_1");
    assert.equal(m2.staff?.full_name, "Nguyễn Văn Quang (B)");
    assert.equal(m2.staff?.team_code, "CA_2");
  });

  it("Upload 2 ảnh cùng 1 tháng (ảnh 2 có dòng nhỏ hơn ảnh 1) -> luôn giữ giá trị MAX", () => {
    const tuan = SEED_STAFF.find((s) => s.full_name === "Phạm Như Tuấn")!;
    const quangB = SEED_STAFF.find((s) => s.full_name === "Nguyễn Văn Quang (B)")!;

    // Ảnh 1 (tuần 2): Phạm Như Tuấn = 500, Nguyễn Văn Quang (B) = 420
    const batch1Preview = buildProductivityMergePreview({
      ocrRows: [
        { employee_name: "Phạm Như Tuấn", productivity_value: 500, confidence: 0.99 },
        { employee_name: "Nguyễn Văn Quang (B)", productivity_value: 420, confidence: 0.98 },
      ],
      staffList: SEED_STAFF,
      existingRecords: [],
      year: 2026,
      month: 12,
    });
    const afterBatch1 = applyProductivityMerge([], batch1Preview, 2026, 12, "batch-1");

    // Ảnh 2 (lỡ up nhầm số nhỏ hơn cho Phạm Như Tuấn = 310, nhưng tăng mới cho Nguyễn Văn Quang (B) = 615)
    const batch2Preview = buildProductivityMergePreview({
      ocrRows: [
        { employee_name: "Phạm Như Tuấn", productivity_value: 310, confidence: 0.99 },
        { employee_name: "Nguyễn Văn Quang (B)", productivity_value: 615, confidence: 0.98 },
      ],
      staffList: SEED_STAFF,
      existingRecords: afterBatch1,
      year: 2026,
      month: 12,
    });

    assert.equal(batch2Preview[0].status, "kept_max");
    assert.equal(batch2Preview[0].final_value, 500);
    assert.equal(batch2Preview[1].status, "increased");
    assert.equal(batch2Preview[1].final_value, 615);

    const afterBatch2 = applyProductivityMerge(afterBatch1, batch2Preview, 2026, 12, "batch-2");
    const recTuan = afterBatch2.find((r) => r.staff_id === tuan.id && r.year === 2026 && r.month === 12)!;
    const recQuangB = afterBatch2.find((r) => r.staff_id === quangB.id && r.year === 2026 && r.month === 12)!;

    assert.equal(recTuan.productivity_value, 500, "Phải giữ MAX = 500, không được giảm xuống 310");
    assert.equal(recQuangB.productivity_value, 615, "Phải cập nhật tăng lên 615");
  });

  it("Hỗ trợ Keep-MAX độc lập và lọc riêng cho 3 chỉ số: Tổng, Nâng hạ, Đảo chuyển", () => {
    const tuan = SEED_STAFF.find((s) => s.full_name === "Phạm Như Tuấn")!;
    const p1 = buildProductivityMergePreview({
      ocrRows: [
        {
          employee_name: "Phạm Như Tuấn",
          productivity_value: 500,
          lift_value: 360,
          shifting_value: 140,
          confidence: 0.98,
        },
      ],
      staffList: SEED_STAFF,
      existingRecords: [],
      year: 2026,
      month: 12,
    });
    const r1 = applyProductivityMerge([], p1, 2026, 12, "b1");

    // Đợt 2: Nâng hạ tăng (400 > 360), nhưng Đảo chuyển nhỏ hơn (100 < 140) -> giữ MAX từng cột
    const p2 = buildProductivityMergePreview({
      ocrRows: [
        {
          employee_name: "Phạm Như Tuấn",
          productivity_value: 480,
          lift_value: 400,
          shifting_value: 100,
          confidence: 0.98,
        },
      ],
      staffList: SEED_STAFF,
      existingRecords: r1,
      year: 2026,
      month: 12,
    });
    const r2 = applyProductivityMerge(r1, p2, 2026, 12, "b2");
    const rec = r2.find((x) => x.staff_id === tuan.id)!;
    assert.equal(rec.productivity_value, 500);
    assert.equal(rec.lift_value, 400);
    assert.equal(rec.shifting_value, 140);

    const decMonths = getFiscalMonthsForPeriod({
      fiscalYear: 2027,
      mode: "month",
      selectedMonth: { year: 2026, month: 12 },
    });
    assert.equal(aggregateProductivityForMonths(SEED_STAFF, r2, decMonths, "ALL", "total").totalValue, 500);
    assert.equal(aggregateProductivityForMonths(SEED_STAFF, r2, decMonths, "ALL", "lift").totalValue, 400);
    assert.equal(aggregateProductivityForMonths(SEED_STAFF, r2, decMonths, "ALL", "shifting").totalValue, 140);
  });

  it("Chọn nhiều ảnh cùng lúc có dòng trùng nhau -> tự gộp thành 1 dòng theo giá trị MAX", () => {
    const preview = buildProductivityMergePreview({
      ocrRows: [
        // Ảnh 1
        { employee_name: "Phạm Như Tuấn", productivity_value: 410, lift_value: 300, shifting_value: 110, confidence: 0.95 },
        // Ảnh 2 (bị trùng dòng Phạm Như Tuấn với số lớn hơn + thêm Lê Tuấn Anh)
        { employee_name: "Phạm Như Tuấn", productivity_value: 525, lift_value: 380, shifting_value: 145, confidence: 0.96 },
        { employee_name: "Lê Tuấn Anh", productivity_value: 460, lift_value: 330, shifting_value: 130, confidence: 0.96 },
      ],
      staffList: SEED_STAFF,
      existingRecords: [],
      year: 2026,
      month: 12,
    });

    assert.equal(preview.length, 2, "Phải tự gộp dòng trùng nhân sự từ nhiều ảnh còn 2 dòng duy nhất");
    const tuanRow = preview.find((r) => r.matched_staff_name === "Phạm Như Tuấn")!;
    assert.equal(tuanRow.ocr_value, 525);
    assert.equal(tuanRow.ocr_lift_value, 380);
    assert.equal(tuanRow.ocr_shifting_value, 145);
  });
});

describe("4. Chu kỳ năm vận hành (Tháng 10 năm trước -> hết Tháng 9 năm nay)", () => {
  it("Chia đúng 4 Quý, 2 kỳ 6 Tháng và Tổng năm 12 tháng T10->T9", () => {
    const q1 = getFiscalMonthsForPeriod({ fiscalYear: 2026, mode: "quarter", quarter: "Q1" });
    const q2 = getFiscalMonthsForPeriod({ fiscalYear: 2026, mode: "quarter", quarter: "Q2" });
    const q3 = getFiscalMonthsForPeriod({ fiscalYear: 2026, mode: "quarter", quarter: "Q3" });
    const q4 = getFiscalMonthsForPeriod({ fiscalYear: 2026, mode: "quarter", quarter: "Q4" });
    const h1 = getFiscalMonthsForPeriod({ fiscalYear: 2026, mode: "half", half: "H1" });
    const h2 = getFiscalMonthsForPeriod({ fiscalYear: 2026, mode: "half", half: "H2" });
    const fullYear = getFiscalMonthsForPeriod({ fiscalYear: 2026, mode: "year" });

    assert.deepEqual(
      q1.map((m) => `${m.year}-${m.month}`),
      ["2025-10", "2025-11", "2025-12"]
    );
    assert.deepEqual(
      q2.map((m) => `${m.year}-${m.month}`),
      ["2026-1", "2026-2", "2026-3"]
    );
    assert.deepEqual(
      q3.map((m) => `${m.year}-${m.month}`),
      ["2026-4", "2026-5", "2026-6"]
    );
    assert.deepEqual(
      q4.map((m) => `${m.year}-${m.month}`),
      ["2026-7", "2026-8", "2026-9"]
    );
    assert.equal(h1.length, 6);
    assert.equal(h1[0].year, 2025);
    assert.equal(h1[0].month, 10);
    assert.equal(h1[5].year, 2026);
    assert.equal(h1[5].month, 3);
    assert.equal(h2.length, 6);
    assert.equal(h2[0].month, 4);
    assert.equal(h2[5].month, 9);
    assert.equal(fullYear.length, 12);

    // Verify exact cumulative summation excludes months outside T10/2025 -> T9/2026
    const staffId = SEED_STAFF[0].id;
    const records: MonthlyProductivity[] = [
      { year: 2025, month: 9, staff_id: staffId, productivity_value: 999 }, // Outside (previous FY)
      { year: 2025, month: 10, staff_id: staffId, productivity_value: 100 },
      { year: 2026, month: 3, staff_id: staffId, productivity_value: 200 },
      { year: 2026, month: 9, staff_id: staffId, productivity_value: 300 },
      { year: 2026, month: 10, staff_id: staffId, productivity_value: 888 }, // Outside (next FY)
    ];

    const agg = aggregateProductivityForMonths(SEED_STAFF, records, fullYear);
    assert.equal(agg.totalValue, 600);
    assert.equal(agg.latestMonthWithData?.year, 2026);
    assert.equal(agg.latestMonthWithData?.month, 9);
  });
});

describe("5. Định dạng Ghi chú Ca (giữ xuống dòng, đậm/nhạt & chống XSS)", () => {
  it("Giữ nguyên xuống dòng từ văn bản thường và định dạng đậm/nhạt, loại bỏ script", () => {
    const multilinePlain = "Dòng 1: Ưu tiên Line A\nDòng 2: Kiểm tra an toàn";
    assert.equal(
      sanitizeShiftNoteHtml(multilinePlain),
      "Dòng 1: Ưu tiên Line A<br>Dòng 2: Kiểm tra an toàn"
    );

    const richHtml =
      '<b>Lưu ý:</b> Dòng 1<br><span style="font-weight: 400; color: #64748B">Chữ nhạt dòng 2</span><script>alert(1)</script>';
    const cleaned = sanitizeShiftNoteHtml(richHtml);
    assert.equal(cleaned.includes("<b>Lưu ý:</b>"), true);
    assert.equal(cleaned.includes("<br>"), true);
    assert.equal(cleaned.includes("<script>"), false);
    assert.equal(extractPlainTextFromNote(cleaned), "Lưu ý: Dòng 1\nChữ nhạt dòng 2");
  });
});

describe("6. Chập cặp 2 line cho 1 nhân viên (10 cặp dọc + 12 cặp ngang A–B trùng số)", () => {
  it("Cho phép đúng 10 cặp dọc + 12 cặp ngang A–B trùng số và chặn cặp sai (A01-A02, A03-A04, A01-B02)", () => {
    assert.equal(ALLOWED_VERTICAL_DUAL_PAIRS.length, 10);
    assert.equal(ALLOWED_CROSS_DUAL_PAIRS.length, 12);
    assert.equal(ALLOWED_DUAL_LINE_PAIRS.length, 22);
    for (const [first, second] of ALLOWED_DUAL_LINE_PAIRS) {
      assert.equal(isAllowedDualLinePair(first, second), true);
      assert.equal(isAllowedDualLinePair(second, first), true);
    }

    assert.equal(isAllowedDualLinePair("A01", "B01"), true);
    assert.equal(isAllowedDualLinePair("A12", "B12"), true);
    assert.equal(isAllowedDualLinePair("A01", "A02"), false);
    assert.equal(isAllowedDualLinePair("A03", "A04"), false);
    assert.equal(isAllowedDualLinePair("A11", "A12"), false);
    assert.equal(isAllowedDualLinePair("B01", "B02"), false);
    assert.equal(isAllowedDualLinePair("B11", "B12"), false);
    assert.equal(isAllowedDualLinePair("A01", "B02"), false);
    assert.equal(isAllowedDualLinePair("A02", "B03"), false);
  });

  it("Chập đồng thời cặp ngang A01-B01 và cặp dọc A02-A03, B10-B11 -> hợp lệ và sinh đúng khối lưới", () => {
    const ca1Preset = SEED_PERIOD_PRESETS.find((p) => p.team_code === "CA_1" && p.period_type === "first_half")!;
    const roster = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: ca1Preset.staff_ids,
      presetLineAssignments: ca1Preset.line_assignments,
      teamCode: "CA_1",
      shiftDate: "2026-12-07",
      shiftType: "day",
      absentStaffIds: new Set(),
      transferredStaffIds: new Set(),
    });
    const base = generateFairAssignments({
      lineVehicles: SEED_LINE_VEHICLES,
      dutyStaff: roster.dutyStaff,
      history: [],
      shiftDate: "2026-12-07",
      shiftType: "day",
    }).assignments;

    const a01Staff = base.find((a) => a.line_code === "A01")!;
    const a02Staff = base.find((a) => a.line_code === "A02")!;
    const b10Staff = base.find((a) => a.line_code === "B10")!;

    const merged = base.map((a) => {
      if (a.line_code === "B01") {
        return { ...a, staff_id: a01Staff.staff_id, staff_name: a01Staff.staff_name };
      }
      if (a.line_code === "A03") {
        return { ...a, staff_id: a02Staff.staff_id, staff_name: a02Staff.staff_name };
      }
      if (a.line_code === "B11") {
        return { ...a, staff_id: b10Staff.staff_id, staff_name: b10Staff.staff_name };
      }
      return a;
    });

    const check = validateAssignments(merged);
    assert.equal(check.valid, true, "Cặp ngang A01-B01 và cặp dọc A02-A03, B10-B11 phải hợp lệ");
    assert.equal(check.mergedPairs.length, 3);

    const gridBlocks = buildBoardGridBlocks(merged);
    const horizontalBlock = gridBlocks.find((b) => b.type === "merged_horizontal");
    assert.ok(horizontalBlock && horizontalBlock.type === "merged_horizontal");
    assert.equal(horizontalBlock.left.line_code, "A01");
    assert.equal(horizontalBlock.right.line_code, "B01");
    assert.equal(horizontalBlock.colSpan, 2);
    assert.equal(horizontalBlock.rowStart, 1);

    const verticalBlocks = gridBlocks.filter((b) => b.type === "merged_vertical");
    assert.equal(verticalBlocks.length, 2);

    const blocksA = groupColumnAssignmentsForRender(LINE_A_CODES, merged);
    const blocksB = groupColumnAssignmentsForRender(LINE_B_CODES, merged);
    assert.equal(blocksA.length, 11);
    assert.equal(blocksB.length, 11);

    // Xếp thêm người đó vào line thứ 3 (A04) phải bị báo lỗi trùng
    const invalidThree = merged.map((a) =>
      a.line_code === "A04" ? { ...a, staff_id: a02Staff.staff_id, staff_name: a02Staff.staff_name } : a
    );
    assert.equal(validateAssignments(invalidThree).valid, false);
  });
});

describe("7. Nhân sự chưa gán phương tiện mặc định & Băm mật khẩu tài khoản", () => {
  it("Nhân sự chưa được gán Line mặc định vẫn tham gia trực nếu không tích Nghỉ, và bị loại khi tích Nghỉ", () => {
    const firstPreset = SEED_PERIOD_PRESETS.find((p) => p.team_code === "CA_1" && p.period_type === "first_half")!;
    // c1-25 (Bùi Minh Chiến) không nằm trong 24 vị trí mặc định của first_half (chưa gán phương tiện mặc định)
    const unassignedStaff = SEED_STAFF.find((s) => s.id === "c1-25")!;
    assert.equal(firstPreset.line_assignments?.[unassignedStaff.id], undefined);

    const rosterActive = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: firstPreset.staff_ids,
      presetLineAssignments: firstPreset.line_assignments,
      teamCode: "CA_1",
      shiftDate: "2026-12-07",
      shiftType: "day",
      absentStaffIds: new Set(),
      transferredStaffIds: new Set(),
    });
    assert.equal(
      rosterActive.dutyStaff.some((d) => d.staff.id === unassignedStaff.id),
      true,
      "Nhân sự chưa gán xe mặc định vẫn phải có mặt trong quân số trực khi chưa tích Nghỉ"
    );

    // Nếu tích Nghỉ -> không còn trong quân số trực
    const rosterAbsent = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: firstPreset.staff_ids,
      presetLineAssignments: firstPreset.line_assignments,
      teamCode: "CA_1",
      shiftDate: "2026-12-07",
      shiftType: "day",
      absentStaffIds: new Set([unassignedStaff.id]),
      transferredStaffIds: new Set(),
    });
    assert.equal(
      rosterAbsent.dutyStaff.some((d) => d.staff.id === unassignedStaff.id),
      false
    );
  });

  it("Xác thực hash mật khẩu Admin & Người dùng mặc định nhất quán", () => {
    const adminAcc = SEED_ACCOUNTS.find((a) => a.username === "admin")!;
    const ca1Acc = SEED_ACCOUNTS.find((a) => a.username === "ca1")!;
    assert.equal(adminAcc.role, "admin");
    assert.equal(ca1Acc.role, "user");
    assert.equal(adminAcc.password_hash, hashAccountPassword("ADMIN", "admin123"));
    assert.notEqual(adminAcc.password_hash, hashAccountPassword("admin", "wrongpass"));
    assert.equal(ca1Acc.password_hash, hashAccountPassword("ca1", "123456"));
  });
});

describe("8. Thống kê lịch sử ca: Trực 2 line & Trực B11/B12", () => {
  it("Đếm chính xác số lần từng nhân sự trực 2 line (dọc + ngang) và số lần trực B11 hoặc B12", () => {
    const tuan = SEED_STAFF.find((s) => s.full_name === "Phạm Như Tuấn")!;
    const cuong = SEED_STAFF.find((s) => s.full_name === "Lê Ngọc Cường")!;
    const the = SEED_STAFF.find((s) => s.full_name === "Trần Đình Thế")!;

    const makeBaseAssignments = () =>
      SEED_LINE_VEHICLES.map((lv) => ({
        line_code: lv.line_code,
        vehicle_code: lv.vehicle_code,
        staff_id: null as string | null,
        staff_name: "",
        is_transferred: false,
        is_highlighted: lv.is_highlighted,
        vehicle_status: "active" as const,
      }));

    // Shift 1 (CA_1, 2026-12-20, day):
    // - Phạm Như Tuấn trực 2 line dọc A02-A03
    // - Trần Đình Thế trực B11
    // - Lê Ngọc Cường trực B12
    const s1Assign = makeBaseAssignments().map((a) => {
      if (a.line_code === "A02" || a.line_code === "A03") {
        return { ...a, staff_id: tuan.id, staff_name: tuan.full_name };
      }
      if (a.line_code === "B11") {
        return { ...a, staff_id: the.id, staff_name: the.full_name };
      }
      if (a.line_code === "B12") {
        return { ...a, staff_id: cuong.id, staff_name: cuong.full_name };
      }
      return a;
    });

    // Shift 2 (CA_1, 2026-12-21, night):
    // - Phạm Như Tuấn chạy 2 line ngang A01-B01
    // - Trần Đình Thế trực 2 line dọc B10-B11 (tính cả 1 lần trực 2 line dọc VÀ 1 lần trực B11!)
    // - Phạm Như Tuấn KHÔNG ở B12; Trần Đình Thế KHÔNG ở B12; giả sử B12 do Lê Tuấn Anh trực
    const tuanAnh = SEED_STAFF.find((s) => s.full_name === "Lê Tuấn Anh")!;
    const s2Assign = makeBaseAssignments().map((a) => {
      if (a.line_code === "A01" || a.line_code === "B01") {
        return { ...a, staff_id: tuan.id, staff_name: tuan.full_name };
      }
      if (a.line_code === "B10" || a.line_code === "B11") {
        return { ...a, staff_id: the.id, staff_name: the.full_name };
      }
      if (a.line_code === "B12") {
        return { ...a, staff_id: tuanAnh.id, staff_name: tuanAnh.full_name };
      }
      return a;
    });

    const history = [
      {
        id: "sh-1",
        shift_date: "2026-12-20",
        team_code: "CA_1" as const,
        shift_type: "day" as const,
        period_type: "second_half" as const,
        note: "",
        assignments_snapshot: s1Assign,
        created_at: "2026-12-20T06:00:00Z",
      },
      {
        id: "sh-2",
        shift_date: "2026-12-21",
        team_code: "CA_1" as const,
        shift_type: "night" as const,
        period_type: "second_half" as const,
        note: "",
        assignments_snapshot: s2Assign,
        created_at: "2026-12-21T18:00:00Z",
      },
    ];

    const res = computeShiftHistoryStats({
      shifts: history,
      allStaff: SEED_STAFF,
      teamFilter: "CA_1",
      monthFilter: "2026-12",
      includeZeroStaff: false,
    });

    assert.equal(res.filteredShiftCount, 2);
    assert.equal(res.totalDualLineOccurrences, 3);
    assert.equal(res.totalVerticalOccurrences, 2);
    assert.equal(res.totalHorizontalOccurrences, 1);

    const tuanDual = res.dualLineStats.find((x) => x.staff_id === tuan.id)!;
    assert.equal(tuanDual.total_count, 2);
    assert.equal(tuanDual.vertical_count, 1);
    assert.equal(tuanDual.horizontal_count, 1);
    assert.equal(tuanDual.entries[0].pair_label, "A01–B01");

    const theDual = res.dualLineStats.find((x) => x.staff_id === the.id)!;
    assert.equal(theDual.total_count, 1);
    assert.equal(theDual.vertical_count, 1);
    assert.equal(theDual.entries[0].pair_label, "B10–B11");

    // B11 / B12 checks
    assert.equal(res.totalB11Occurrences, 2);
    assert.equal(res.totalB12Occurrences, 2);

    const theB11 = res.b11B12Stats.find((x) => x.staff_id === the.id)!;
    assert.equal(theB11.total_count, 2);
    assert.equal(theB11.b11_count, 2);
    assert.equal(theB11.b12_count, 0);

    const cuongB12 = res.b11B12Stats.find((x) => x.staff_id === cuong.id)!;
    assert.equal(cuongB12.total_count, 1);
    assert.equal(cuongB12.b11_count, 0);
    assert.equal(cuongB12.b12_count, 1);
  });
});

describe("9. Dữ liệu Bãi (2 Tàu): Đọc Excel, lọc AD=Y, chuẩn hóa BLOCK & sắp xếp 5 cột", () => {
  it("Chuẩn hóa mã Line (BLOCK) đúng padding 2 chữ số và parse đúng ARR_TS kiểu Mỹ + Excel serial", () => {
    assert.equal(normalizeYardBlock("A1"), "A01");
    assert.equal(normalizeYardBlock("A9"), "A09");
    assert.equal(normalizeYardBlock("B2"), "B02");
    assert.equal(normalizeYardBlock(" a04 "), "A04");
    assert.equal(normalizeYardBlock("A16"), "A16");
    assert.equal(normalizeYardBlock("d1"), "D01");
    assert.equal(normalizeYardBlock(""), "");

    const tsAm = parseYardTimestamp("12/26/2026 1:51:20 AM");
    assert.equal(tsAm.display, "26/12/2026 01:51");
    assert.ok(tsAm.ms !== null);

    const tsMidnight = parseYardTimestamp("12/26/2026 12:15:00 AM");
    assert.equal(tsMidnight.display, "26/12/2026 00:15");
    assert.ok(tsMidnight.ms! < tsAm.ms!);

    const tsNoon = parseYardTimestamp("12/26/2026 12:05:00 PM");
    assert.equal(tsNoon.display, "26/12/2026 12:05");
    assert.ok(tsNoon.ms! > tsAm.ms!);

    assert.equal(getYardDensityTone(15), "low");
    assert.equal(getYardDensityTone(55), "medium");
    assert.equal(getYardDensityTone(80), "high");
  });

  it("Đọc workbook Excel (cột E, O, S, T, U, AD): lọc AD='Y', giữ số 0 đầu LOCATION, tách 24 Line & Khu vực khác, sort Vị trí/Thời gian", () => {
    const buildHeader = () => {
      const row = new Array<string>(30).fill("");
      row[4] = "CONTAINERNO"; // E
      row[14] = "DISCH_PORT"; // O
      row[18] = "BLOCK"; // S
      row[19] = "LOCATION"; // T
      row[20] = "ARR_TS"; // U
      row[29] = "NOTIN_LOADLIST_FLG"; // AD
      return row;
    };

    const makeRow = (
      cntr: string,
      pod: string,
      block: string,
      loc: string,
      arrTs: string,
      notInLoadlist: string
    ) => {
      const row = new Array<string>(30).fill("");
      row[4] = cntr;
      row[14] = pod;
      row[18] = block;
      row[19] = loc;
      row[20] = arrTs;
      row[29] = notInLoadlist;
      return row;
    };

    const sheet1Rows = [
      buildHeader(),
      // Hợp lệ: A1 -> A01, LOCATION giữ số 0 đầu '0510203', CONTAINERNO có space cuối
      makeRow("BEAU2061996 ", " VNHPH ", "A1", "0510203", "12/26/2026 1:51:20 AM", "N"),
      // Hợp lệ: a01 -> A01, thời gian sớm hơn nhưng LOCATION lớn hơn
      makeRow("MSCU1234567", "SGSIN", " a01 ", "0610101", "12/25/2026 11:20:00 PM", ""),
      // BỊ LOẠI BỎ vì AD = 'Y'
      makeRow("EXCL9999999", "HKHKG", "A1", "0110101", "12/26/2026 2:00:00 AM", "Y"),
      // Block ngoài A01–B12: A16 -> đưa vào otherBlocks
      makeRow("OOLU5555555", "CNSHA", "A16", "0210302", "12/26/2026 3:10:00 AM", "N"),
    ];

    const wb1 = XLSX.utils.book_new();
    const ws1 = XLSX.utils.aoa_to_sheet(sheet1Rows);
    // Force string cell type on LOCATION so leading zeros stay string in test workbook
    ws1["T2"].t = "s";
    ws1["T3"].t = "s";
    ws1["T4"].t = "s";
    ws1["T5"].t = "s";
    XLSX.utils.book_append_sheet(wb1, ws1, "Sheet1");
    const buf1 = XLSX.write(wb1, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

    const v1 = parseYardExcelBuffer({
      arrayBuffer: buf1,
      fileName: "SITC_HAI_PHONG.xls",
      vesselSlot: 1,
    });

    assert.equal(v1.vessel_name, "SITC_HAI_PHONG");
    assert.equal(v1.total_raw_rows, 4);
    assert.equal(v1.filtered_out_count, 1);
    assert.equal(v1.containers.length, 3);
    assert.equal(v1.containers[0].container_no, "BEAU2061996");
    assert.equal(v1.containers[0].disch_port, "VNHPH");
    assert.equal(v1.containers[0].block, "A01");
    assert.equal(v1.containers[0].location, "0510203");

    // Tàu 2 có 1 cont ở A01
    const sheet2Rows = [
      buildHeader(),
      makeRow("TGHU8888888", "KRPUS", "A01", "0310102", "12/26/2026 4:00:00 AM", "N"),
    ];
    const wb2 = XLSX.utils.book_new();
    const ws2 = XLSX.utils.aoa_to_sheet(sheet2Rows);
    ws2["T2"].t = "s";
    XLSX.utils.book_append_sheet(wb2, ws2, "Sheet1");
    const buf2 = XLSX.write(wb2, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

    const v2 = parseYardExcelBuffer({
      arrayBuffer: buf2,
      fileName: "COSCO_STAR.xlsx",
      vesselSlot: 2,
      vesselName: "COSCO STAR",
    });

    const uploads = { vessel1: v1, vessel2: v2 };
    const summaryCombined = summarizeYardUploads(uploads, "combined");
    assert.equal(summaryCombined.vessel1Total, 3);
    assert.equal(summaryCombined.vessel2Total, 1);
    assert.equal(summaryCombined.combinedTotal, 4);
    assert.equal(summaryCombined.standardLines["A01"].vessel1Count, 2);
    assert.equal(summaryCombined.standardLines["A01"].vessel2Count, 1);
    assert.equal(summaryCombined.standardLines["A01"].totalCount, 3);
    assert.equal(summaryCombined.otherBlocks.length, 1);
    assert.equal(summaryCombined.otherBlocks[0].lineCode, "A16");

    // Kiểm tra sort Vị trí (T) & Thời gian (U) cho Line A01
    const a01Items = getContainersForLine(uploads, "A01", "combined");
    const byLocAsc = sortYardContainers(a01Items, "location", "asc");
    assert.deepEqual(
      byLocAsc.map((x) => x.location),
      ["0310102", "0510203", "0610101"]
    );

    const byTimeAsc = sortYardContainers(a01Items, "time", "asc");
    assert.deepEqual(
      byTimeAsc.map((x) => x.container_no),
      ["MSCU1234567", "BEAU2061996", "TGHU8888888"]
    );
  });
});

describe("10. Điểm danh Trực / Đổi ca / Nghỉ & Sản lượng trung bình theo ngày công", () => {
  it("Chọn Đổi ca vẫn tính công (nhưng không xếp vào Line Bước 3), chọn Nghỉ không tính công, và tính đúng TB/ngày công", () => {
    const tuan = SEED_STAFF.find((s) => s.full_name === "Phạm Như Tuấn")!;
    const tuanAnh = SEED_STAFF.find((s) => s.full_name === "Lê Tuấn Anh")!;
    const cuong = SEED_STAFF.find((s) => s.full_name === "Lê Ngọc Cường")!;

    // Kiểm tra Bước 2 roster: Cường chọn Đổi ca -> không vào Step 3, mở khóa B12, nhưng isCountedWorkday = true
    const roster = getActiveDutyRoster({
      allStaff: SEED_STAFF,
      presetStaffIds: [],
      teamCode: "CA_1",
      shiftDate: "2026-12-21",
      shiftType: "day",
      absentStaffIds: new Set([tuanAnh.id]),
      swappedStaffIds: new Set([cuong.id]),
      transferredStaffIds: new Set(),
    });

    const cuongItem = roster.teamRoster.find((r) => r.staff.id === cuong.id)!;
    assert.equal(cuongItem.attendanceStatus, "swapped");
    assert.equal(cuongItem.includedInDuty, false);
    assert.equal(cuongItem.lockedLine, null);
    assert.equal(cuongItem.isCountedWorkday, true);

    const tuanAnhItem = roster.teamRoster.find((r) => r.staff.id === tuanAnh.id)!;
    assert.equal(tuanAnhItem.attendanceStatus, "absent");
    assert.equal(tuanAnhItem.isCountedWorkday, false);

    // 2 ca trong tháng 12/2026:
    // - Tuấn: Ca 1 Trực, Ca 2 Đổi ca -> 2 công (1 trực + 1 đổi ca)
    // - Tuấn Anh: Ca 1 Trực, Ca 2 Nghỉ -> 1 công (1 trực + 1 nghỉ)
    const shifts = [
      {
        id: "sh-w1",
        shift_date: "2026-12-20",
        team_code: "CA_1" as const,
        shift_type: "day" as const,
        period_type: "second_half" as const,
        note: "",
        assignments_snapshot: [],
        attendance_records: [
          { staff_id: tuan.id, staff_name: tuan.full_name, status: "working" as const },
          { staff_id: tuanAnh.id, staff_name: tuanAnh.full_name, status: "working" as const },
        ],
        created_at: "2026-12-20T06:00:00Z",
      },
      {
        id: "sh-w2",
        shift_date: "2026-12-21",
        team_code: "CA_1" as const,
        shift_type: "day" as const,
        period_type: "second_half" as const,
        note: "",
        assignments_snapshot: [],
        attendance_records: [
          { staff_id: tuan.id, staff_name: tuan.full_name, status: "swapped" as const },
          { staff_id: tuanAnh.id, staff_name: tuanAnh.full_name, status: "absent" as const },
        ],
        created_at: "2026-12-21T06:00:00Z",
      },
    ];

    const decMonths = getFiscalMonthsForPeriod({
      fiscalYear: 2027,
      mode: "month",
      selectedMonth: { year: 2026, month: 12 },
    });

    const workdays = computeStaffWorkdaysForMonths(shifts, decMonths);
    assert.equal(workdays[tuan.id].totalWorkdays, 2);
    assert.equal(workdays[tuan.id].workingDays, 1);
    assert.equal(workdays[tuan.id].swappedDays, 1);
    assert.equal(workdays[tuanAnh.id].totalWorkdays, 1);
    assert.equal(workdays[tuanAnh.id].absentDays, 1);

    const prodRecords: MonthlyProductivity[] = [
      { year: 2026, month: 12, staff_id: tuan.id, productivity_value: 600, lift_value: 450, shifting_value: 150 },
      { year: 2026, month: 12, staff_id: tuanAnh.id, productivity_value: 250, lift_value: 200, shifting_value: 50 },
    ];

    const agg = aggregateProductivityForMonths(SEED_STAFF, prodRecords, decMonths, "CA_1", "total", shifts);
    const tuanRow = agg.rows.find((r) => r.staff.id === tuan.id)!;
    const tuanAnhRow = agg.rows.find((r) => r.staff.id === tuanAnh.id)!;

    assert.equal(tuanRow.workdays, 2);
    assert.equal(tuanRow.dailyAverage, 300); // 600 / 2 công
    assert.equal(tuanAnhRow.workdays, 1);
    assert.equal(tuanAnhRow.dailyAverage, 250); // 250 / 1 công
  });
});

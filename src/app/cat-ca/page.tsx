"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AppLink as Link, useAppSearchParams as useSearchParams } from "@/lib/router";
import { toBlob, toPng } from "html-to-image";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  History,
  Layers,
  Link2,
  Lock,
  Moon,
  Sparkles,
  Sun,
  Unlink2,
  UserCheck,
  UserPlus,
  UserX,
  Wrench,
} from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import {
  buildBoardGridBlocks,
  formatDateISO,
  formatVietnameseFullDate,
  generateFairAssignments,
  getActiveDutyRoster,
  getActiveMergedPartner,
  getDefaultPeriodType,
  getDualLinePartners,
  isAllowedCrossDualPair,
  PERIOD_LABELS,
  swapAssignmentStaff,
  TEAM_CODES,
  TEAM_LABELS,
  validateAssignments,
} from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModalDialog } from "@/components/ui/dialog";
import { ScaledBoardPreview } from "@/components/scaled-board-preview";
import { RichNoteEditor } from "@/components/rich-note-editor";
import { YardLineDetailModal } from "@/components/yard-line-detail-modal";
import { YardVesselUploaderGrid } from "@/components/yard-vessel-uploader";
import { extractPlainTextFromNote } from "@/lib/note-format";
import { summarizeYardUploads } from "@/lib/yard-parser";
import type { BoardGridBlock } from "@/lib/domain";
import type { AttendanceStatus, FatigueWarning, PeriodType, ShiftAssignment, ShiftType, TeamCode } from "@/types/rtg";

type WizardStep = 1 | 2 | 3 | 4;

const LG_ROW_START_CLASS: Record<number, string> = {
  1: "lg:row-start-1",
  2: "lg:row-start-2",
  3: "lg:row-start-3",
  4: "lg:row-start-4",
  5: "lg:row-start-5",
  6: "lg:row-start-6",
  7: "lg:row-start-7",
  8: "lg:row-start-8",
  9: "lg:row-start-9",
  10: "lg:row-start-10",
  11: "lg:row-start-11",
  12: "lg:row-start-12",
};

function ShiftWizardContent() {
  const searchParams = useSearchParams();
  const editShiftId = searchParams.get("edit");

  const {
    defaultTeam,
    setDefaultTeam,
    staff,
    periodPresets,
    lineVehicles,
    shifts,
    monthlyProductivity,
    shiftNoteSettings,
    yardUploads,
    saveShift,
  } = useRtgStore();

  const [step, setStep] = useState<WizardStep>(1);
  const [editingRecordId, setEditingRecordId] = useState<string | undefined>(undefined);

  // Step 1 state
  const [shiftDate, setShiftDate] = useState<string>(() => formatDateISO(new Date()));
  const [teamCode, setTeamCode] = useState<TeamCode>(defaultTeam);
  const [shiftType, setShiftType] = useState<ShiftType>("day");
  const [periodType, setPeriodType] = useState<PeriodType>(() => getDefaultPeriodType(formatDateISO(new Date())));

  // Step 2 state
  const [absentStaffIds, setAbsentStaffIds] = useState<Set<string>>(() => new Set());
  const [swappedStaffIds, setSwappedStaffIds] = useState<Set<string>>(() => new Set());
  const [forcedDutyStaffIds, setForcedDutyStaffIds] = useState<Set<string>>(() => new Set());
  const [transferredStaffIds, setTransferredStaffIds] = useState<Set<string>>(() => new Set());
  const [attendanceSearch, setAttendanceSearch] = useState("");
  const [reinforceModalOpen, setReinforceModalOpen] = useState(false);
  const [reinforceSearch, setReinforceSearch] = useState("");
  const [reinforceTeamFilter, setReinforceTeamFilter] = useState<TeamCode | "ALL">("ALL");

  // Step 3 state
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [yardUploadModalOpen, setYardUploadModalOpen] = useState(false);
  const [yardDetailLineCode, setYardDetailLineCode] = useState<string | null>(null);

  const yardSummary = useMemo(
    () => summarizeYardUploads(yardUploads, "combined"),
    [yardUploads]
  );

  function renderYardCountBadge(lineCode: string) {
    if (!yardSummary.hasAnyData) return null;
    const info = yardSummary.standardLines[lineCode];
    const total = info?.totalCount ?? 0;
    const v1 = info?.vessel1Count ?? 0;
    const v2 = info?.vessel2Count ?? 0;
    const hasBoth = yardSummary.hasVessel1 && yardSummary.hasVessel2;

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setYardDetailLineCode(lineCode);
        }}
        title={`Xem bảng chi tiết 5 cột của Line ${lineCode}`}
        className={cn(
          "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-extrabold whitespace-nowrap transition-colors cursor-pointer tabular-nums",
          total === 0
            ? "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
            : "bg-slate-100 border-slate-300 text-slate-950 hover:bg-blue-100 hover:border-blue-400"
        )}
      >
        {hasBoth ? (
          <span>
            T1:{v1} · T2:{v2}
          </span>
        ) : (
          <span>{total} cont</span>
        )}
      </button>
    );
  }
  const [autoSeed, setAutoSeed] = useState(0);
  const [fatigueWarnings, setFatigueWarnings] = useState<FatigueWarning[]>([]);
  const [selectedSwapLine, setSelectedSwapLine] = useState<string | null>(null);
  const [editingLineModal, setEditingLineModal] = useState<string | null>(null);
  const [note, setNote] = useState<string>(shiftNoteSettings.default_note);
  const [noteTouched, setNoteTouched] = useState(false);

  // Step 4 state
  const exportRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  }

  // Sync defaultTeam on initial mount if not editing an existing record
  useEffect(() => {
    if (!editShiftId) {
      setTeamCode(defaultTeam);
    }
  }, [defaultTeam, editShiftId]);

  // Sync default note from Settings when not editing an existing shift and user hasn't typed custom text
  useEffect(() => {
    if (!editShiftId && !noteTouched) {
      setNote(shiftNoteSettings.default_note);
    }
  }, [editShiftId, noteTouched, shiftNoteSettings.default_note]);

  // Load existing shift from History if `?edit=<id>` is present
  useEffect(() => {
    if (!editShiftId) return;
    const found = shifts.find((s) => s.id === editShiftId);
    if (!found) return;
    setEditingRecordId(found.id);
    setShiftDate(found.shift_date);
    setTeamCode(found.team_code);
    setShiftType(found.shift_type);
    setPeriodType(found.period_type);
    setNote(found.note);
    setNoteTouched(true);
    setAssignments(found.assignments_snapshot);
    const dcIds = new Set(
      found.assignments_snapshot.filter((a) => a.is_transferred && a.staff_id).map((a) => a.staff_id!)
    );
    const assignedOwnIds = new Set(
      found.assignments_snapshot.filter((a) => !a.is_transferred && a.staff_id).map((a) => a.staff_id!)
    );
    setTransferredStaffIds(dcIds);
    if (Array.isArray(found.attendance_records) && found.attendance_records.length > 0) {
      const savedAbsent = new Set(
        found.attendance_records.filter((r) => r.status === "absent").map((r) => r.staff_id)
      );
      const savedSwapped = new Set(
        found.attendance_records.filter((r) => r.status === "swapped").map((r) => r.staff_id)
      );
      const savedWorking = new Set(
        found.attendance_records.filter((r) => r.status === "working").map((r) => r.staff_id)
      );
      setAbsentStaffIds(savedAbsent);
      setSwappedStaffIds(savedSwapped);
      setForcedDutyStaffIds(new Set([...savedWorking, ...assignedOwnIds]));
    } else {
      setAbsentStaffIds(new Set());
      setSwappedStaffIds(new Set());
      setForcedDutyStaffIds(assignedOwnIds);
    }
    setStep(3);
  }, [editShiftId, shifts]);

  // Update default period when date changes
  function handleDateChange(nextDate: string) {
    setShiftDate(nextDate);
    if (nextDate) {
      setPeriodType(getDefaultPeriodType(nextDate));
    }
  }

  function handleSelectTeam(nextTeam: TeamCode) {
    setTeamCode(nextTeam);
    setDefaultTeam(nextTeam);
    setAbsentStaffIds(new Set());
    setSwappedStaffIds(new Set());
    setForcedDutyStaffIds(new Set());
    setTransferredStaffIds(new Set());
    setReinforceTeamFilter("ALL");
  }

  // Active vehicle target count (24 minus vehicles in maintenance)
  const activeVehicleCount = useMemo(
    () => lineVehicles.filter((lv) => lv.vehicle_status === "active").length,
    [lineVehicles]
  );

  // Selected period preset (staff IDs + per-staff default Line Xuất / Line Nhập)
  const currentPeriodPreset = useMemo(
    () => periodPresets.find((p) => p.team_code === teamCode && p.period_type === periodType),
    [periodPresets, teamCode, periodType]
  );

  const presetStaffIds = useMemo(() => currentPeriodPreset?.staff_ids ?? [], [currentPeriodPreset]);
  const presetLineAssignments = useMemo(
    () => currentPeriodPreset?.line_assignments ?? {},
    [currentPeriodPreset]
  );

  // Compute Step 2 active duty roster (full team list; user can toggle Trực / Đổi ca / Nghỉ for anyone)
  const rosterInfo = useMemo(
    () =>
      getActiveDutyRoster({
        allStaff: staff,
        presetStaffIds,
        presetLineAssignments,
        teamCode,
        shiftDate,
        shiftType,
        absentStaffIds,
        swappedStaffIds,
        forcedDutyStaffIds,
        transferredStaffIds,
      }),
    [
      staff,
      presetStaffIds,
      presetLineAssignments,
      teamCode,
      shiftDate,
      shiftType,
      absentStaffIds,
      swappedStaffIds,
      forcedDutyStaffIds,
      transferredStaffIds,
    ]
  );

  // The other 2 teams available for quick selection (e.g., Ca 1 reporting -> Ca 2, Ca 3)
  const otherTeamCodes = useMemo(
    () => TEAM_CODES.filter((tc) => tc !== teamCode),
    [teamCode]
  );

  // Other 2 teams' staff for Reinforcement / Shift Exchange
  const otherTeamStaff = useMemo(() => {
    const q = reinforceSearch.trim().toLowerCase();
    return staff
      .filter((s) => s.is_active && s.team_code !== teamCode)
      .filter((s) => (reinforceTeamFilter === "ALL" ? true : s.team_code === reinforceTeamFilter))
      .filter((s) => (!q ? true : s.full_name.toLowerCase().includes(q)))
      .sort((a, b) => a.team_code.localeCompare(b.team_code) || a.full_name.localeCompare(b.full_name, "vi"));
  }, [staff, teamCode, reinforceTeamFilter, reinforceSearch]);

  // Validation for Step 3
  const validation = useMemo(() => validateAssignments(assignments), [assignments]);

  function setStaffAttendanceStatus(staffId: string, status: AttendanceStatus) {
    if (status === "working") {
      setAbsentStaffIds((prev) => {
        const next = new Set(prev);
        next.delete(staffId);
        return next;
      });
      setSwappedStaffIds((prev) => {
        const next = new Set(prev);
        next.delete(staffId);
        return next;
      });
      setForcedDutyStaffIds((prev) => {
        const next = new Set(prev);
        next.add(staffId);
        return next;
      });
    } else if (status === "swapped") {
      setAbsentStaffIds((prev) => {
        const next = new Set(prev);
        next.delete(staffId);
        return next;
      });
      setForcedDutyStaffIds((prev) => {
        const next = new Set(prev);
        next.delete(staffId);
        return next;
      });
      setSwappedStaffIds((prev) => {
        const next = new Set(prev);
        next.add(staffId);
        return next;
      });
    } else {
      setAbsentStaffIds((prev) => {
        const next = new Set(prev);
        next.add(staffId);
        return next;
      });
      setSwappedStaffIds((prev) => {
        const next = new Set(prev);
        next.delete(staffId);
        return next;
      });
      setForcedDutyStaffIds((prev) => {
        const next = new Set(prev);
        next.delete(staffId);
        return next;
      });
    }
  }

  function handleSetAllTeamDuty(onDuty: boolean) {
    const teamIds = rosterInfo.teamRoster.map((r) => r.staff.id);
    setSwappedStaffIds(new Set());
    if (onDuty) {
      setAbsentStaffIds(new Set());
      setForcedDutyStaffIds(new Set(teamIds));
    } else {
      setAbsentStaffIds(new Set(teamIds));
      setForcedDutyStaffIds(new Set());
    }
  }

  function toggleTransferred(staffId: string) {
    setTransferredStaffIds((prev) => {
      const next = new Set(prev);
      if (next.has(staffId)) next.delete(staffId);
      else next.add(staffId);
      return next;
    });
  }

  function runFairAutoAssign(seedBump = 0, respectPeriodLines = true) {
    const nextSeed = autoSeed + seedBump;
    setAutoSeed(nextSeed);
    const result = generateFairAssignments({
      lineVehicles,
      dutyStaff: rosterInfo.dutyStaff,
      history: shifts.filter((s) => s.id !== editingRecordId),
      shiftDate,
      shiftType,
      seedOffset: nextSeed,
      respectPeriodLines,
    });
    setAssignments(result.assignments);
    setFatigueWarnings(result.warnings);
    setSelectedSwapLine(null);
  }

  function goToStep3() {
    runFairAutoAssign(0, true);
    setStep(3);
  }

  function handleTapRowForSwap(lineCode: string) {
    if (!selectedSwapLine) {
      setSelectedSwapLine(lineCode);
      return;
    }
    if (selectedSwapLine === lineCode) {
      setSelectedSwapLine(null);
      return;
    }
    setAssignments((prev) => swapAssignmentStaff(prev, selectedSwapLine, lineCode));
    showToast(`Đã đổi chỗ nhân sự giữa ${selectedSwapLine} và ${lineCode}.`);
    setSelectedSwapLine(null);
  }

  function handleToggleLineHighlight(lineCode: string, e: React.MouseEvent) {
    e.stopPropagation();
    setAssignments((prev) =>
      prev.map((a) => (a.line_code === lineCode ? { ...a, is_highlighted: !a.is_highlighted } : a))
    );
  }

  function handleChangeLineStaff(lineCode: string, newStaffId: string | null) {
    const foundStaff = staff.find((s) => s.id === newStaffId) ?? null;
    setAssignments((prev) => {
      const activeMerge = getActiveMergedPartner(prev, lineCode);
      const partnerCode = activeMerge?.partner.line_code ?? null;

      return prev.map((a) => {
        if (a.line_code !== lineCode && a.line_code !== partnerCode) {
          return a;
        }
        if (!foundStaff) {
          return {
            ...a,
            staff_id: null,
            staff_name: "",
            is_transferred: false,
            transfer_team_code: null,
            is_locked_default: false,
          };
        }
        const isOtherTeam = foundStaff.team_code !== teamCode;
        return {
          ...a,
          staff_id: foundStaff.id,
          staff_name: foundStaff.full_name,
          is_transferred: isOtherTeam,
          transfer_team_code: isOtherTeam ? foundStaff.team_code : null,
          is_locked_default: false,
        };
      });
    });
  }

  function handleSetTransferTeamBadge(lineCode: string, badgeTeam: TeamCode | null) {
    setAssignments((prev) => {
      const activeMerge = getActiveMergedPartner(prev, lineCode);
      const partnerCode = activeMerge?.partner.line_code ?? null;

      return prev.map((a) => {
        if (a.line_code === lineCode || a.line_code === partnerCode) {
          return {
            ...a,
            is_transferred: Boolean(badgeTeam),
            transfer_team_code: badgeTeam,
          };
        }
        return a;
      });
    });
  }

  function handleMergeDualLinePair(sourceLineCode: string, partnerLineCode: string) {
    const source = assignments.find((a) => a.line_code === sourceLineCode);
    if (!source?.staff_id) return;
    setAssignments((prev) =>
      prev.map((a) =>
        a.line_code === partnerLineCode
          ? {
              ...a,
              staff_id: source.staff_id,
              staff_name: source.staff_name,
              is_transferred: source.is_transferred,
              transfer_team_code: source.transfer_team_code ?? null,
              is_locked_default: false,
            }
          : a
      )
    );
    showToast(`Đã chập cặp ${sourceLineCode} – ${partnerLineCode} cho ${source.staff_name}.`);
  }

  function handleSplitDualLinePair(firstLineCode: string, secondLineCode: string) {
    setAssignments((prev) =>
      prev.map((a) =>
        a.line_code === secondLineCode
          ? {
              ...a,
              staff_id: null,
              staff_name: "",
              is_transferred: false,
              transfer_team_code: null,
              is_locked_default: false,
            }
          : a
      )
    );
    showToast(`Đã tách cặp ${firstLineCode} – ${secondLineCode} (để trống ${secondLineCode}).`);
  }

  function handleTogglePairHighlight(firstCode: string, secondCode: string, e: React.MouseEvent) {
    e.stopPropagation();
    const first = assignments.find((a) => a.line_code === firstCode);
    const second = assignments.find((a) => a.line_code === secondCode);
    const nextVal = !(first?.is_highlighted || second?.is_highlighted);
    setAssignments((prev) =>
      prev.map((a) =>
        a.line_code === firstCode || a.line_code === secondCode ? { ...a, is_highlighted: nextVal } : a
      )
    );
  }

  async function persistCurrentShift() {
    const attendanceRecords = rosterInfo.teamRoster.map((r) => ({
      staff_id: r.staff.id,
      staff_name: r.staff.full_name,
      status: r.attendanceStatus,
    }));
    const saved = await saveShift({
      id: editingRecordId,
      shift_date: shiftDate,
      team_code: teamCode,
      shift_type: shiftType,
      period_type: periodType,
      note,
      assignments_snapshot: assignments,
      attendance_records: attendanceRecords,
    });
    setEditingRecordId(saved.id);
    return saved;
  }

  async function handleExportPng() {
    if (!exportRef.current) return;
    setExporting(true);
    try {
      await persistCurrentShift();
      const dataUrl = await toPng(exportRef.current, {
        cacheBust: true,
        pixelRatio: 3,
        backgroundColor: "#EEF3FA",
      });
      const link = document.createElement("a");
      const shiftTag = shiftType === "day" ? "CaNgay" : "CaDem";
      link.download = `ViTriTruc_RTG_${teamCode}_${shiftTag}_${shiftDate}.png`;
      link.href = dataUrl;
      link.click();
      showToast("Đã xuất ảnh PNG sắc nét (3x) và tự động lưu vào Lịch sử các ca đã cắt!");
    } catch {
      showToast("Không thể xuất ảnh PNG. Vui lòng thử lại.");
    } finally {
      setExporting(false);
    }
  }

  async function handleCopyImage() {
    if (!exportRef.current) return;
    setExporting(true);
    try {
      await persistCurrentShift();
      const blob = await toBlob(exportRef.current, {
        cacheBust: true,
        pixelRatio: 2.5,
        backgroundColor: "#EEF3FA",
      });
      if (!blob) throw new Error("Empty blob");
      if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        showToast("Đã copy ảnh vào khay nhớ tạm (sẵn sàng dán thẳng vào Zalo)!");
      } else {
        showToast("Trình duyệt không hỗ trợ copy ảnh trực tiếp — hãy dùng nút Xuất file PNG.");
      }
    } catch {
      showToast("Không thể copy ảnh trên trình duyệt này — hãy dùng nút Xuất file PNG.");
    } finally {
      setExporting(false);
    }
  }

  const dutyCount = rosterInfo.dutyStaff.length;
  const diffCount = dutyCount - activeVehicleCount;
  const editingSlot = editingLineModal ? assignments.find((a) => a.line_code === editingLineModal) ?? null : null;
  const editingActiveMerge = editingSlot ? getActiveMergedPartner(assignments, editingSlot.line_code) : null;
  const editingAvailablePartners = useMemo(() => {
    if (!editingSlot) return [];
    return getDualLinePartners(editingSlot.line_code)
      .map((code) => assignments.find((a) => a.line_code === code))
      .filter((slot): slot is ShiftAssignment => Boolean(slot && slot.vehicle_status !== "maintenance"));
  }, [assignments, editingSlot]);

  const boardBlocks = useMemo(() => buildBoardGridBlocks(assignments), [assignments]);

  // Reference-only latest monthly total productivity per staff for Step 3 (NEVER exported to PNG!)
  const latestMonthProductivity = useMemo(() => {
    const [shiftY, shiftM] = shiftDate.split("-").map(Number);
    const hasShiftMonth = monthlyProductivity.some(
      (r) => r.year === shiftY && r.month === shiftM && Number(r.productivity_value) > 0
    );

    let targetYear = shiftY || new Date().getFullYear();
    let targetMonth = shiftM || new Date().getMonth() + 1;

    if (!hasShiftMonth && monthlyProductivity.length > 0) {
      let bestKey = -1;
      for (const rec of monthlyProductivity) {
        if (Number(rec.productivity_value) <= 0) continue;
        const k = rec.year * 100 + rec.month;
        if (k > bestKey) {
          bestKey = k;
          targetYear = rec.year;
          targetMonth = rec.month;
        }
      }
    }

    const byStaffId = new Map<string, number>();
    for (const rec of monthlyProductivity) {
      if (rec.year === targetYear && rec.month === targetMonth) {
        byStaffId.set(rec.staff_id, Math.round(Number(rec.productivity_value) || 0));
      }
    }

    return {
      monthLabel: `T${targetMonth}/${String(targetYear).slice(-2)}`,
      byStaffId,
    };
  }, [monthlyProductivity, shiftDate]);

  function formatRefProductivity(staffId: string | null | undefined): string | null {
    if (!staffId) return null;
    const val = latestMonthProductivity.byStaffId.get(staffId);
    if (val === undefined) return `SL ${latestMonthProductivity.monthLabel}: 0`;
    return `SL ${latestMonthProductivity.monthLabel}: ${new Intl.NumberFormat("vi-VN").format(val)}`;
  }

  // Ordered lists for mobile/portrait so LINE A always appears completely before LINE B
  const mobileLineABlocks = useMemo(
    () =>
      boardBlocks
        .filter((b) => b.type === "merged_horizontal" || b.colStart === 1)
        .sort((a, b) => a.rowStart - b.rowStart),
    [boardBlocks]
  );

  const mobileLineBBlocks = useMemo(
    () =>
      boardBlocks
        .filter((b) => b.type !== "merged_horizontal" && b.colStart === 2)
        .sort((a, b) => a.rowStart - b.rowStart),
    [boardBlocks]
  );

  // Track which Lines each scheduled-today staff member currently occupies on Step 3
  const assignedLinesByStaffId = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const a of assignments) {
      if (a.staff_id && a.vehicle_status !== "maintenance") {
        const list = map.get(a.staff_id) ?? [];
        list.push(a.line_code);
        map.set(a.staff_id, list);
      }
    }
    return map;
  }, [assignments]);

  // Scheduled staff from Step 2 (Trực + Đổi ca/Tăng cường) who have NOT yet been placed on any Line
  const unassignedDutyStaff = useMemo(
    () =>
      rosterInfo.dutyStaff
        .filter((item) => !assignedLinesByStaffId.has(item.staff.id))
        .sort((a, b) => a.staff.full_name.localeCompare(b.staff.full_name, "vi")),
    [rosterInfo.dutyStaff, assignedLinesByStaffId]
  );

  // Scheduled staff from Step 2 who ARE currently placed on a Line
  const assignedDutyStaff = useMemo(
    () =>
      rosterInfo.dutyStaff
        .filter((item) => assignedLinesByStaffId.has(item.staff.id))
        .sort((a, b) => a.staff.full_name.localeCompare(b.staff.full_name, "vi")),
    [rosterInfo.dutyStaff, assignedLinesByStaffId]
  );

  function renderStep3Block(block: BoardGridBlock, isDesktopGrid: boolean) {
    /* 1. CROSS-COLUMN HORIZONTAL MERGE (A01-B01 .. A12-B12) */
    if (block.type === "merged_horizontal") {
      const { left, right } = block;
      const isSelected = selectedSwapLine === left.line_code || selectedSwapLine === right.line_code;
      const isDupStaff = Boolean(left.staff_id && validation.duplicateStaffIds.has(left.staff_id));
      const highlighted = Boolean(left.is_highlighted || right.is_highlighted);
      const isTransferred = Boolean(left.is_transferred || right.is_transferred);
      const transferTeam = left.transfer_team_code ?? right.transfer_team_code;
      const refProd = formatRefProductivity(left.staff_id);

      return (
        <div
          key={`${isDesktopGrid ? "d" : "m"}-${left.line_code}-${right.line_code}`}
          onClick={() => handleTapRowForSwap(left.line_code)}
          className={cn(
            isDesktopGrid && "lg:col-span-2",
            isDesktopGrid && LG_ROW_START_CLASS[block.rowStart],
            "rounded-xl border-2 p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 transition-all cursor-pointer select-none text-slate-950",
            isSelected
              ? "border-blue-600 ring-2 ring-blue-500/40 bg-blue-50"
              : isDupStaff
              ? "border-red-500 bg-red-50"
              : highlighted
              ? "border-blue-500 bg-sky-100/90 shadow-xs"
              : "border-blue-300 bg-gradient-to-r from-blue-50 via-white to-blue-50 hover:from-blue-100/70 hover:to-blue-100/70"
          )}
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => handleTogglePairHighlight(left.line_code, right.line_code, e)}
              title="Chạm để bật/tắt màu xanh nổi bật trên ảnh PNG"
              className={cn(
                "h-9 w-11 rounded-lg text-xs font-extrabold cursor-pointer transition-colors",
                highlighted
                  ? "bg-blue-600 text-white hover:bg-blue-700"
                  : "bg-blue-100 text-slate-950 hover:bg-blue-200"
              )}
            >
              {left.line_code}
            </button>
            <span className="h-9 w-11 rounded-lg bg-amber-100 border border-amber-200 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center">
              {left.vehicle_code}
            </span>
            {renderYardCountBadge(left.line_code)}
          </div>

          <div className="min-w-0 flex-1 flex flex-wrap items-center justify-center gap-1.5 px-1">
            <span className="text-sm sm:text-base font-extrabold leading-snug break-words text-slate-950">
              {left.staff_name}
            </span>
            {refProd && (
              <span className="rounded-md px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap bg-emerald-50 text-slate-950 border border-emerald-300">
                {refProd}
              </span>
            )}
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold bg-blue-100 text-slate-950 border border-blue-200">
              <Link2 className="h-3 w-3 shrink-0 text-blue-700" aria-hidden="true" />
              Phương tiện chạy 2 line
            </span>
            {isTransferred && (
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold border whitespace-nowrap bg-purple-100 text-slate-950 border-purple-300">
                {transferTeam ? TEAM_LABELS[transferTeam] : "Ca khác"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto sm:ml-0">
            {renderYardCountBadge(right.line_code)}
            <button
              type="button"
              onClick={(e) => handleTogglePairHighlight(left.line_code, right.line_code, e)}
              className={cn(
                "h-9 w-11 rounded-lg text-xs font-extrabold cursor-pointer transition-colors",
                highlighted
                  ? "bg-blue-600 text-white hover:bg-blue-700"
                  : "bg-blue-100 text-slate-950 hover:bg-blue-200"
              )}
            >
              {right.line_code}
            </button>
            <span className="h-9 w-11 rounded-lg bg-amber-100 border border-amber-200 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center">
              {right.vehicle_code}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSplitDualLinePair(left.line_code, right.line_code);
              }}
              title={`Tách cặp ${left.line_code} – ${right.line_code}`}
              className="h-9 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer bg-white border border-slate-300 text-slate-950 hover:bg-red-50 hover:text-red-700"
            >
              <Unlink2 className="h-3.5 w-3.5" aria-hidden="true" />
              Tách
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditingLineModal(left.line_code);
              }}
              aria-label={`Đổi nhân sự cặp ${left.line_code} – ${right.line_code}`}
              className="h-9 w-9 rounded-lg inline-flex items-center justify-center cursor-pointer bg-white border border-slate-300 text-slate-950 hover:bg-slate-100"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      );
    }

    /* 2. SAME-COLUMN VERTICAL MERGE (A02-A03 .. B10-B11) */
    if (block.type === "merged_vertical") {
      const { first, second } = block;
      const isSelected = selectedSwapLine === first.line_code || selectedSwapLine === second.line_code;
      const isDupStaff = Boolean(first.staff_id && validation.duplicateStaffIds.has(first.staff_id));
      const highlighted = Boolean(first.is_highlighted || second.is_highlighted);
      const isTransferred = Boolean(first.is_transferred || second.is_transferred);
      const transferTeam = first.transfer_team_code ?? second.transfer_team_code;
      const refProd = formatRefProductivity(first.staff_id);

      return (
        <div
          key={`${isDesktopGrid ? "d" : "m"}-${first.line_code}-${second.line_code}`}
          onClick={() => handleTapRowForSwap(first.line_code)}
          className={cn(
            isDesktopGrid && (block.colStart === 1 ? "lg:col-start-1" : "lg:col-start-2"),
            isDesktopGrid && LG_ROW_START_CLASS[block.rowStart],
            isDesktopGrid && "lg:row-span-2",
            "rounded-xl border-2 p-2.5 flex items-center justify-between gap-2.5 transition-all cursor-pointer select-none text-slate-950",
            isSelected
              ? "border-blue-600 ring-2 ring-blue-500/40 bg-blue-50"
              : isDupStaff
              ? "border-red-500 bg-red-50"
              : highlighted
              ? "border-blue-500 bg-sky-100/90 shadow-xs"
              : "border-blue-300 bg-blue-50/70 hover:bg-blue-100/70"
          )}
        >
          <div className="flex flex-col gap-1.5 shrink-0">
            {[first, second].map((item) => (
              <div key={item.line_code} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => handleTogglePairHighlight(first.line_code, second.line_code, e)}
                  className={cn(
                    "h-8 w-11 shrink-0 rounded-lg text-xs font-extrabold cursor-pointer transition-colors",
                    highlighted
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : "bg-blue-100 text-slate-950 hover:bg-blue-200"
                  )}
                >
                  {item.line_code}
                </button>
                <span className="h-8 w-11 shrink-0 rounded-lg bg-amber-100 border border-amber-200 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center">
                  {item.vehicle_code}
                </span>
                {renderYardCountBadge(item.line_code)}
              </div>
            ))}
          </div>

          <div className="min-w-0 flex-1 pl-2.5 border-l-2 border-blue-300 space-y-1">
            <span className="block text-sm font-extrabold leading-snug break-words text-slate-950">
              {first.staff_name}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {refProd && (
                <span className="rounded-md px-1.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap bg-emerald-50 text-slate-950 border border-emerald-300">
                  {refProd}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-950">
                <Link2 className="h-3 w-3 shrink-0 text-blue-700" aria-hidden="true" />
                Trực 2 line
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isTransferred && (
              <span className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold border whitespace-nowrap bg-purple-100 text-slate-950 border-purple-300">
                {transferTeam ? TEAM_LABELS[transferTeam] : "Ca khác"}
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSplitDualLinePair(first.line_code, second.line_code);
              }}
              title={`Tách cặp ${first.line_code} – ${second.line_code}`}
              className="h-9 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer bg-white border border-slate-300 text-slate-950 hover:bg-red-50 hover:text-red-700"
            >
              <Unlink2 className="h-3.5 w-3.5" aria-hidden="true" />
              Tách
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditingLineModal(first.line_code);
              }}
              aria-label={`Đổi nhân sự tại ${first.line_code} – ${second.line_code}`}
              className="h-9 w-9 rounded-lg inline-flex items-center justify-center cursor-pointer bg-white border border-slate-300 text-slate-950 hover:bg-slate-100"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      );
    }

    /* 3. SINGLE LINE ROW (Uniform solid black text even when highlighted) */
    const row = block.row;
    const code = row.line_code;
    const isSelected = selectedSwapLine === code;
    const isDupStaff = Boolean(row.staff_id && validation.duplicateStaffIds.has(row.staff_id));
    const isMaint = row.vehicle_status === "maintenance";
    const refProd = !isMaint ? formatRefProductivity(row.staff_id) : null;

    return (
      <div
        key={`${isDesktopGrid ? "d" : "m"}-${code}`}
        onClick={() => handleTapRowForSwap(code)}
        className={cn(
          isDesktopGrid && (block.colStart === 1 ? "lg:col-start-1" : "lg:col-start-2"),
          isDesktopGrid && LG_ROW_START_CLASS[block.rowStart],
          "rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-all cursor-pointer select-none text-slate-950",
          isSelected
            ? "border-blue-600 ring-2 ring-blue-500/40 bg-blue-50"
            : isDupStaff
            ? "border-red-500 bg-red-50"
            : row.is_highlighted
            ? "border-blue-500 bg-sky-100/90 shadow-xs"
            : isMaint
            ? "border-dashed border-red-300 bg-red-50/50"
            : "border-slate-200 bg-slate-50/80 hover:bg-blue-50/50"
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={(e) => handleToggleLineHighlight(code, e)}
            title="Chạm để bật/tắt nền xanh nổi bật trên ảnh PNG"
            className={cn(
              "h-9 w-11 shrink-0 rounded-lg text-xs font-extrabold transition-colors cursor-pointer",
              row.is_highlighted
                ? "bg-blue-600 text-white hover:bg-blue-700"
                : "bg-blue-100 text-slate-950 hover:bg-blue-200"
            )}
          >
            {code}
          </button>

          <span className="h-9 w-11 shrink-0 rounded-lg bg-amber-100 border border-amber-200 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center">
            {row.vehicle_code}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-1.5">
              <span
                className={cn(
                  "text-sm font-bold leading-snug break-words",
                  isMaint
                    ? "text-red-700"
                    : row.staff_id
                    ? "text-slate-950"
                    : "text-slate-500 italic"
                )}
              >
                {isMaint ? "Đang bảo dưỡng" : row.staff_name || "Chưa bố trí"}
              </span>
              {row.is_locked_default && (
                <Lock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-blue-700" aria-label="Vị trí mặc định đã khóa" />
              )}
            </div>
            {isMaint ? (
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700">
                  <Wrench className="h-3 w-3" aria-hidden="true" /> Xe bảo dưỡng
                </span>
                {renderYardCountBadge(code)}
              </div>
            ) : refProd || yardSummary.hasAnyData ? (
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                {refProd && (
                  <span className="inline-block rounded px-1.5 py-0.5 text-[10.5px] font-bold bg-emerald-50 text-slate-950 border border-emerald-300/80">
                    {refProd}
                  </span>
                )}
                {renderYardCountBadge(code)}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {row.is_transferred && !isMaint && (
            <span className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold border whitespace-nowrap bg-purple-100 text-slate-950 border-purple-300">
              {row.transfer_team_code ? TEAM_LABELS[row.transfer_team_code] : "Ca khác"}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEditingLineModal(code);
            }}
            aria-label={`Đổi nhân sự tại ${code}`}
            className="h-9 w-9 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer bg-white border border-slate-300 text-slate-950 hover:bg-slate-100"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header + Stepper */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F295C] tracking-tight">
            CẮT CA TRỰC PHƯƠNG TIỆN RTG
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {TEAM_LABELS[teamCode]} • {shiftType === "day" ? "Ca Ngày" : "Ca Đêm"} •{" "}
            {formatVietnameseFullDate(shiftDate)}
          </p>
        </div>

        <Link
          href="/lich-su"
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <History className="h-4 w-4 text-blue-600" aria-hidden="true" />
          Lịch sử ({shifts.length})
        </Link>
      </div>

      {/* 4-Step Progress Indicator (Zero truncation on narrow portrait mobile) */}
      <ol className="grid grid-cols-4 gap-1 sm:gap-2 rounded-2xl bg-white p-1.5 sm:p-2 border border-slate-200 shadow-2xs">
        {[
          { num: 1 as const, label: "Thiết lập", desktopLabel: "Thiết lập ca" },
          { num: 2 as const, label: "Điểm danh", desktopLabel: "Điểm danh" },
          { num: 3 as const, label: "Bố trí", desktopLabel: "Bố trí vị trí" },
          { num: 4 as const, label: "Xuất PNG", desktopLabel: "Xem & Xuất PNG" },
        ].map((item) => {
          const isCurrent = step === item.num;
          const isDone = step > item.num;
          const canJump = item.num < step || (item.num === 2 && step >= 1);
          return (
            <li key={item.num}>
              <button
                type="button"
                disabled={!canJump && !isCurrent}
                onClick={() => {
                  if (item.num < step) setStep(item.num);
                }}
                className={cn(
                  "w-full rounded-xl px-1 sm:px-2 py-2 text-center transition-all cursor-pointer disabled:cursor-default leading-tight",
                  isCurrent
                    ? "bg-[#0F295C] text-white shadow-xs"
                    : isDone
                    ? "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "bg-slate-50 text-slate-400"
                )}
              >
                <div className="text-[10.5px] sm:text-[11px] font-extrabold">Bước {item.num}</div>
                <div className="text-[11px] sm:hidden font-bold mt-0.5">{item.label}</div>
                <div className="hidden sm:block text-xs font-bold mt-0.5">{item.desktopLabel}</div>
              </button>
            </li>
          );
        })}
      </ol>

      {toast && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-600 text-white px-4 py-3 text-sm font-semibold shadow-md flex items-center gap-2"
        >
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* BƯỚC 1: THIẾT LẬP THÔNG TIN CA TRỰC                               */}
      {/* ================================================================= */}
      {step === 1 && (
        <Card className="max-w-2xl mx-auto">
          <CardHeader className="border-b border-slate-100">
            <CardTitle>Bước 1: Thiết lập thông tin ca trực</CardTitle>
            <CardDescription>
              Chọn ngày trực, ca vận hành, khung giờ Ngày/Đêm và chế độ định biên nửa tháng.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-5">
            {/* Date Picker */}
            <div>
              <label htmlFor="shift-date" className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                Ngày / Tháng / Năm
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="relative flex-1">
                  <CalendarDays
                    className="h-4 w-4 text-blue-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="shift-date"
                    type="date"
                    value={shiftDate}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="w-full min-h-12 rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-base font-bold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-2.5 text-sm font-bold text-[#0F295C]">
                  {formatVietnameseFullDate(shiftDate)}
                </div>
              </div>
            </div>

            {/* Team Selector */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                Chọn Ca vận hành (tự ghi nhớ cho lần sau)
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {TEAM_CODES.map((tc) => (
                  <button
                    key={tc}
                    type="button"
                    onClick={() => handleSelectTeam(tc)}
                    className={cn(
                      "min-h-13 rounded-2xl border-2 text-base font-extrabold transition-all cursor-pointer",
                      teamCode === tc
                        ? "bg-[#0F295C] text-white border-[#0F295C] shadow-md"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    )}
                  >
                    {TEAM_LABELS[tc]}
                  </button>
                ))}
              </div>
            </div>

            {/* Day vs Night Shift */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                Loại Ca trực
              </span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShiftType("day")}
                  className={cn(
                    "min-h-14 rounded-2xl border-2 flex items-center justify-center gap-2.5 text-base font-extrabold transition-all cursor-pointer",
                    shiftType === "day"
                      ? "bg-blue-600 text-white border-blue-600 shadow-md"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  <Sun className="h-5 w-5" aria-hidden="true" />
                  Ca Ngày
                </button>
                <button
                  type="button"
                  onClick={() => setShiftType("night")}
                  className={cn(
                    "min-h-14 rounded-2xl border-2 flex items-center justify-center gap-2.5 text-base font-extrabold transition-all cursor-pointer",
                    shiftType === "night"
                      ? "bg-[#0F295C] text-white border-[#0F295C] shadow-md"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  <Moon className="h-5 w-5" aria-hidden="true" />
                  Ca Đêm
                </button>
              </div>
            </div>

            {/* 15 Days First Half (Line Xuất) vs Second Half (Line Nhập) */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                Chế độ trực Line theo giai đoạn tháng (tự chọn theo ngày 01–15 / 16–31)
              </span>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    {
                      id: "first_half",
                      title: PERIOD_LABELS.first_half.title,
                      role: PERIOD_LABELS.first_half.roleLabel,
                      sub: PERIOD_LABELS.first_half.range,
                    },
                    {
                      id: "second_half",
                      title: PERIOD_LABELS.second_half.title,
                      role: PERIOD_LABELS.second_half.roleLabel,
                      sub: PERIOD_LABELS.second_half.range,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPeriodType(item.id)}
                    className={cn(
                      "min-h-16 rounded-2xl border-2 px-3 py-2.5 text-center transition-all cursor-pointer",
                      periodType === item.id
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    )}
                  >
                    <div className="text-sm sm:text-base font-extrabold">{item.title}</div>
                    <div
                      className={cn(
                        "text-xs font-bold mt-0.5",
                        periodType === item.id ? "text-amber-200" : "text-blue-700"
                      )}
                    >
                      {item.role}
                    </div>
                    <div
                      className={cn(
                        "text-[11px] font-medium",
                        periodType === item.id ? "text-blue-100" : "text-slate-500"
                      )}
                    >
                      {item.sub}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2">
              <Button size="lg" className="w-full" onClick={() => setStep(2)}>
                Tiếp tục: Điểm danh quân số
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ================================================================= */}
      {/* BƯỚC 2: ĐIỂM DANH NHÂN SỰ NGHỈ, ĐỔI CA & TĂNG CƯỜNG               */}
      {/* ================================================================= */}
      {step === 2 && (
        <div className="space-y-4">
          {/* Sticky Counter Bar */}
          <div
            className={cn(
              "sticky top-2 lg:top-16 z-20 rounded-2xl border-2 px-4 py-3.5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors",
              diffCount === 0
                ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                : diffCount < 0
                ? "bg-red-50 border-red-400 text-red-950"
                : "bg-amber-50 border-amber-400 text-amber-950"
            )}
          >
            <div className="flex items-center gap-2.5">
              {diffCount === 0 ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle
                  className={cn("h-6 w-6 shrink-0", diffCount < 0 ? "text-red-600" : "text-amber-600")}
                  aria-hidden="true"
                />
              )}
              <div>
                <div className="text-base font-extrabold">
                  Quân số trực: {dutyCount}/{activeVehicleCount} —{" "}
                  {diffCount === 0
                    ? "Đủ quân số"
                    : diffCount < 0
                    ? `Thiếu ${Math.abs(diffCount)} người`
                    : `Dư ${diffCount} người`}
                </div>
                <div className="text-xs font-medium opacity-80">
                  {TEAM_LABELS[teamCode]} • {shiftType === "day" ? "Ca Ngày" : "Ca Đêm"} •{" "}
                  {PERIOD_LABELS[periodType].full} • {rosterInfo.transferredRoster.length} đổi ca/tăng cường
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setReinforceTeamFilter("ALL");
                  setReinforceModalOpen(true);
                }}
              >
                <UserPlus className="h-4 w-4 text-purple-700" aria-hidden="true" />
                Thêm Đổi ca / Tăng cường
              </Button>
            </div>
          </div>

          {/* Transferred / Reinforced Staff Pills */}
          {rosterInfo.transferredRoster.length > 0 && (
            <Card className="border-purple-200 bg-purple-50/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-purple-950 flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-purple-700" aria-hidden="true" />
                  Nhân sự Đổi ca / Tăng cường ({rosterInfo.transferredRoster.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {rosterInfo.transferredRoster.map((s) => (
                  <div
                    key={s.id}
                    className="inline-flex items-center gap-2 rounded-xl bg-white border border-purple-200 px-3 py-1.5 text-sm font-bold text-slate-900 shadow-2xs"
                  >
                    <span>{s.full_name}</span>
                    <Badge variant="dc">{TEAM_LABELS[s.team_code]}</Badge>
                    <button
                      type="button"
                      onClick={() => toggleTransferred(s.id)}
                      aria-label={`Gỡ ${s.full_name}`}
                      className="text-slate-400 hover:text-red-600 text-xs font-extrabold px-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Main Team Attendance List (FULL roster of selected Ca — user sets Trực / Nghỉ for everyone) */}
          <Card>
            <CardHeader className="border-b border-slate-100 pb-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Toàn bộ nhân sự {TEAM_LABELS[teamCode]} ({rosterInfo.teamRoster.length} người)
                  </CardTitle>
                  <CardDescription>
                    Trực: <strong>{rosterInfo.teamRoster.filter((r) => r.attendanceStatus === "working").length}</strong> •{" "}
                    Đ.C/T.C (vẫn tính công):{" "}
                    <strong>{rosterInfo.teamRoster.filter((r) => r.attendanceStatus === "swapped").length}</strong> • Nghỉ (không tính công):{" "}
                    <strong>{rosterInfo.teamRoster.filter((r) => r.attendanceStatus === "absent").length}</strong>
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => handleSetAllTeamDuty(true)}>
                    Tất cả Trực
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleSetAllTeamDuty(false)}>
                    Tất cả Nghỉ
                  </Button>
                </div>
              </div>
              <input
                type="search"
                value={attendanceSearch}
                onChange={(e) => setAttendanceSearch(e.target.value)}
                placeholder={`Tìm nhanh nhân sự trong ${TEAM_LABELS[teamCode]}...`}
                className="w-full sm:max-w-sm min-h-10 rounded-xl border border-slate-300 px-3.5 text-sm"
              />
            </CardHeader>
            <CardContent className="pt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {rosterInfo.teamRoster
                .filter((r) => {
                  const q = attendanceSearch.trim().toLowerCase();
                  return !q || r.staff.full_name.toLowerCase().includes(q);
                })
                .map(({ staff: s, eligibility, attendanceStatus, isAbsent, isSwapped, lockedLine, periodLine, includedInDuty }) => (
                  <div
                    key={s.id}
                    className={cn(
                      "rounded-2xl border p-3 flex flex-col gap-2.5 transition-all",
                      isAbsent
                        ? "bg-red-50/70 border-red-200"
                        : isSwapped
                        ? "bg-indigo-50/70 border-indigo-300"
                        : lockedLine
                        ? "bg-blue-50/70 border-blue-300"
                        : "bg-white border-slate-200"
                    )}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={cn(
                            "text-sm font-bold leading-snug break-words",
                            isAbsent ? "text-slate-500 line-through" : "text-slate-950"
                          )}
                        >
                          {s.full_name}
                        </span>
                        {lockedLine ? (
                          <Badge variant="navy">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            {lockedLine} (Mặc định)
                          </Badge>
                        ) : periodLine ? (
                          <Badge variant="default">
                            {periodLine} • {periodType === "first_half" ? "Xuất" : "Nhập"}
                          </Badge>
                        ) : includedInDuty ? (
                          <Badge variant="muted">Chưa gán xe • Vẫn trực</Badge>
                        ) : null}
                      </div>

                      {!eligibility.eligible && isAbsent ? (
                        <p className="text-[11px] font-bold text-amber-800">
                          Gợi ý nghỉ ({eligibility.reason}) — không tính công
                        </p>
                      ) : isSwapped ? (
                        <p className="text-[11px] font-bold text-indigo-800">
                          Đ.C/T.C — <strong>vẫn tính công</strong>{s.default_line_code ? ` • mở khóa ${s.default_line_code}` : ""}
                        </p>
                      ) : isAbsent ? (
                        <p className="text-[11px] font-bold text-red-700">
                          Nghỉ — <strong>không tính công</strong>{s.default_line_code ? ` • mở khóa ${s.default_line_code}` : ""}
                        </p>
                      ) : (
                        <p className="text-[11px] font-semibold text-emerald-700">Đang chọn Trực — tính công</p>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-0.5 w-full">
                      <button
                        type="button"
                        onClick={() => setStaffAttendanceStatus(s.id, "working")}
                        className={cn(
                          "min-h-10 rounded-lg px-1.5 text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer",
                          attendanceStatus === "working"
                            ? "bg-emerald-600 text-white shadow-2xs"
                            : "text-slate-700 hover:text-slate-950"
                        )}
                      >
                        <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Trực</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStaffAttendanceStatus(s.id, "swapped")}
                        className={cn(
                          "min-h-10 rounded-lg px-1.5 text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer",
                          attendanceStatus === "swapped"
                            ? "bg-indigo-600 text-white shadow-2xs"
                            : "text-slate-700 hover:text-slate-950"
                        )}
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Đ.C/T.C</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStaffAttendanceStatus(s.id, "absent")}
                        className={cn(
                          "min-h-10 rounded-lg px-1.5 text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer",
                          attendanceStatus === "absent"
                            ? "bg-red-600 text-white shadow-2xs"
                            : "text-slate-700 hover:text-slate-950"
                        )}
                      >
                        <UserX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Nghỉ</span>
                      </button>
                    </div>
                  </div>
                ))}
            </CardContent>
          </Card>

          {/* Bottom Step Navigation */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <Button variant="outline" size="lg" onClick={() => setStep(1)}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Quay lại
            </Button>
            <Button size="lg" onClick={goToStep3}>
              Tiếp tục: Bố trí vị trí
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* BƯỚC 3: BỐ TRÍ VỊ TRÍ TRỰC PHƯƠNG TIỆN (LINE A & LINE B)          */}
      {/* ================================================================= */}
      {step === 3 && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl bg-white border border-slate-200 p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="default" size="sm" onClick={() => runFairAutoAssign(0, true)}>
                <Check className="h-4 w-4" aria-hidden="true" />
                Theo Line mặc định ({periodType === "first_half" ? "Xuất" : "Nhập"})
              </Button>
              <Button variant="amber" size="sm" onClick={() => runFairAutoAssign(1, false)}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Gợi ý xoay vòng công bằng
              </Button>
              <Button variant="outline" size="sm" onClick={() => setYardUploadModalOpen(true)}>
                <Layers className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                Nạp/Xem Dữ liệu Bãi
                {yardSummary.hasAnyData && (
                  <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-extrabold text-indigo-900">
                    {yardSummary.combinedTotal}
                  </span>
                )}
              </Button>
              {selectedSwapLine && (
                <div className="inline-flex items-center gap-2 rounded-xl bg-blue-600 text-white px-3 py-2 text-xs font-bold">
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  Đang chọn {selectedSwapLine} — Chạm dòng thứ 2 để đổi chỗ
                  <button
                    type="button"
                    onClick={() => setSelectedSwapLine(null)}
                    className="ml-1 underline cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Mẹo: Chạm 2 dòng để <strong>đổi chỗ</strong> • Số <strong>SL {latestMonthProductivity.monthLabel}</strong> &amp; <strong>số cont bãi</strong> chỉ để tham khảo ở Bước 3 (<strong>ẩn hoàn toàn khi xuất ảnh PNG</strong>).
            </p>
          </div>

          {/* Unassigned On-Duty Staff Banner (scheduled today at Step 2, not yet placed on a Line) */}
          {unassignedDutyStaff.length > 0 && (
            <div className="rounded-2xl border border-blue-300 bg-blue-50/90 p-3.5 space-y-1.5">
              <div className="text-xs font-extrabold text-slate-950">
                Nhân sự có lịch trực hôm nay chưa được cắt vị trí ({unassignedDutyStaff.length}):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {unassignedDutyStaff.map((item) => (
                  <span
                    key={item.staff.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-blue-200 px-2.5 py-1 text-xs font-bold text-slate-950"
                  >
                    <span>{item.staff.full_name}</span>
                    {item.isTransferred && (
                      <Badge variant="dc">{TEAM_LABELS[item.staff.team_code]}</Badge>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Fatigue & Validation Alerts */}
          {!validation.valid && (
            <div className="rounded-2xl border-2 border-red-400 bg-red-50 p-3.5 text-sm text-red-900 space-y-1">
              <div className="font-extrabold flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-red-600 shrink-0" aria-hidden="true" />
                Phát hiện xung đột cần xử lý trước khi xuất:
              </div>
              <ul className="list-disc pl-6 text-xs font-semibold space-y-0.5">
                {validation.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {fatigueWarnings.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
              <div className="font-extrabold flex items-center gap-1.5 text-sm">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                Cảnh báo sức khỏe & xoay vòng ca trực ({fatigueWarnings.length})
              </div>
              <ul className="list-disc pl-5 space-y-0.5 font-medium">
                {fatigueWarnings.map((w, i) => (
                  <li key={`${w.staff_id}-${i}`}>{w.message}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Mobile / Portrait Layout: LINE A (A01–A12) first, then LINE B (B01–B12) */}
          <div className="lg:hidden space-y-4">
            <Card className="overflow-hidden">
              <div className="bg-gradient-to-r from-[#0D2C6B] to-[#1649A3] text-white px-4 py-2.5 flex items-center justify-between">
                <span className="text-sm font-extrabold tracking-wide">LINE A (A01 – A12)</span>
                <span className="text-[11px] font-semibold text-blue-100">Chạm dòng để đổi chỗ</span>
              </div>
              <div className="p-2.5 space-y-2">
                {mobileLineABlocks.map((block) => renderStep3Block(block, false))}
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="bg-gradient-to-r from-[#0D2C6B] to-[#1649A3] text-white px-4 py-2.5 flex items-center justify-between">
                <span className="text-sm font-extrabold tracking-wide">LINE B (B01 – B12)</span>
                <span className="text-[11px] font-semibold text-blue-100">Chạm dòng để đổi chỗ</span>
              </div>
              <div className="p-2.5 space-y-2">
                {mobileLineBBlocks.map((block) => renderStep3Block(block, false))}
              </div>
            </Card>
          </div>

          {/* Desktop / Landscape Layout: Unified 2-Column × 12-Row Grid (LINE A left, LINE B right) */}
          <Card className="hidden lg:block overflow-hidden">
            <div className="grid grid-cols-2 bg-gradient-to-r from-[#0D2C6B] to-[#1649A3] text-white divide-x divide-white/15">
              <div className="px-4 py-2.5 flex items-center justify-between">
                <span className="text-sm font-extrabold tracking-wide">LINE A (A01 – A12)</span>
                <span className="text-[11px] font-semibold text-blue-100">Chạm dòng để Tap-to-Swap</span>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between">
                <span className="text-sm font-extrabold tracking-wide">LINE B (B01 – B12)</span>
                <span className="text-[11px] font-semibold text-blue-100">Hỗ trợ chập dọc & chập ngang A–B</span>
              </div>
            </div>

            <div className="p-3 grid grid-cols-2 gap-x-3 gap-y-2">
              {boardBlocks.map((block) => renderStep3Block(block, true))}
            </div>
          </Card>

          {/* Shift Note Box + Quick Suggestions from System Settings */}
          <Card>
            <CardContent className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="shift-note" className="block text-xs font-extrabold uppercase tracking-wide text-amber-800">
                  GHI CHÚ CA (hiển thị dưới chân ảnh xuất PNG)
                </label>
                <Link
                  href="/cai-dat?tab=notes"
                  className="text-xs font-bold text-blue-600 hover:text-blue-800 underline underline-offset-2"
                >
                  Cấu hình ghi chú mặc định
                </Link>
              </div>
              <RichNoteEditor
                id="shift-note"
                value={note}
                onChange={(nextHtml) => {
                  setNoteTouched(true);
                  setNote(nextHtml);
                }}
                placeholder="Nhập ghi chú ca (giữ nguyên xuống dòng, in đậm, chữ nhạt như Cài đặt)..."
                minHeightClass="min-h-24"
              />
              {shiftNoteSettings.quick_notes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {shiftNoteSettings.quick_notes.map((presetNote, idx) => {
                    const label = extractPlainTextFromNote(presetNote);
                    return (
                      <button
                        key={`${idx}-${label.slice(0, 24)}`}
                        type="button"
                        onClick={() => {
                          setNoteTouched(true);
                          setNote(presetNote);
                        }}
                        className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer text-left"
                      >
                        + {label.length > 70 ? `${label.slice(0, 70)}…` : label}
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Navigation */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <Button variant="outline" size="lg" onClick={() => setStep(2)}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Điểm danh lại
            </Button>
            <Button
              size="lg"
              disabled={!validation.valid}
              onClick={() => setStep(4)}
            >
              Xác nhận & Xem trước
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* BƯỚC 4: XEM TRƯỚC HÌNH ẢNH & XUẤT FILE PNG                        */}
      {/* ================================================================= */}
      {step === 4 && (
        <div className="space-y-4">
          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
            <Button variant="outline" size="lg" onClick={() => setStep(3)}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Chỉnh sửa lại
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="lg" disabled={exporting} onClick={() => void handleCopyImage()}>
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy ảnh
              </Button>
              <Button size="lg" disabled={exporting} onClick={() => void handleExportPng()}>
                <Download className="h-5 w-5" aria-hidden="true" />
                {exporting ? "Đang xuất PNG..." : "Xuất file PNG"}
              </Button>
            </div>
          </div>

          {/* Responsive Auto-Scaled PNG Preview (fits mobile portrait/landscape & PC) */}
          <Card className="p-2.5 sm:p-5 bg-slate-200/70">
            <ScaledBoardPreview
              boardRef={exportRef}
              teamCode={teamCode}
              shiftType={shiftType}
              shiftDate={shiftDate}
              assignments={assignments}
              note={note}
            />
          </Card>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CHỌN NHÂN SỰ ĐỔI CA / TĂNG CƯỜNG (TỪ 2 CA CÒN LẠI)         */}
      {/* ================================================================= */}
      <ModalDialog
        open={reinforceModalOpen}
        onClose={() => setReinforceModalOpen(false)}
        title="Thêm nhân sự Đổi ca / Tăng cường"
        description={`Chọn nhân sự từ ${otherTeamCodes.map((tc) => TEAM_LABELS[tc]).join(" hoặc ")} sang hỗ trợ ${TEAM_LABELS[teamCode]}. Hệ thống tự gắn huy hiệu theo Ca tương ứng (VD: ${TEAM_LABELS[otherTeamCodes[0]]}, ${TEAM_LABELS[otherTeamCodes[1]]}).`}
      >
        <div className="space-y-3">
          {/* Quick Team Filter Buttons (e.g., Ca 1 reporting -> buttons Ca 2 & Ca 3) */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setReinforceTeamFilter("ALL")}
              className={cn(
                "min-h-11 rounded-xl border text-xs sm:text-sm font-extrabold transition-all cursor-pointer",
                reinforceTeamFilter === "ALL"
                  ? "bg-[#0F295C] text-white border-[#0F295C] shadow-xs"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              )}
            >
              Tất cả ({otherTeamCodes.map((c) => TEAM_LABELS[c]).join(" & ")})
            </button>
            {otherTeamCodes.map((tc) => {
              const countSelected = staff.filter(
                (s) => s.is_active && s.team_code === tc && transferredStaffIds.has(s.id)
              ).length;
              return (
                <button
                  key={tc}
                  type="button"
                  onClick={() => setReinforceTeamFilter(tc)}
                  className={cn(
                    "min-h-11 rounded-xl border text-sm font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5",
                    reinforceTeamFilter === tc
                      ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                      : "bg-purple-50/70 text-purple-900 border-purple-200 hover:bg-purple-100"
                  )}
                >
                  <span>{TEAM_LABELS[tc]}</span>
                  {countSelected > 0 && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold",
                        reinforceTeamFilter === tc ? "bg-white text-purple-700" : "bg-purple-600 text-white"
                      )}
                    >
                      {countSelected}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <input
            type="search"
            value={reinforceSearch}
            onChange={(e) => setReinforceSearch(e.target.value)}
            placeholder="Tìm theo họ tên..."
            className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm"
          />
          <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
            {otherTeamStaff.map((s) => {
              const selected = transferredStaffIds.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleTransferred(s.id)}
                  className={cn(
                    "w-full rounded-xl border p-3 flex items-center justify-between text-left transition-all cursor-pointer",
                    selected
                      ? "bg-purple-50 border-purple-400"
                      : "bg-white border-slate-200 hover:bg-slate-50"
                  )}
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">{s.full_name}</div>
                    <div className="text-xs text-slate-500">Thuộc {TEAM_LABELS[s.team_code]}</div>
                  </div>
                  <Badge variant={selected ? "dc" : "muted"}>
                    {selected ? `Đã chọn (${TEAM_LABELS[s.team_code]})` : `+ Chọn (${TEAM_LABELS[s.team_code]})`}
                  </Badge>
                </button>
              );
            })}
          </div>
          <div className="flex justify-end pt-2">
            <Button onClick={() => setReinforceModalOpen(false)}>Xong</Button>
          </div>
        </div>
      </ModalDialog>

      {/* ================================================================= */}
      {/* MODAL: CHỈNH SỬA NHANH 1 LINE (ĐỔI NGƯỜI / HUY HIỆU CA)           */}
      {/* ================================================================= */}
      <ModalDialog
        open={Boolean(editingSlot)}
        onClose={() => setEditingLineModal(null)}
        title={editingSlot ? `Chỉnh sửa vị trí ${editingSlot.line_code} (${editingSlot.vehicle_code})` : ""}
        description="Chọn nhanh nhân sự trực tại Line này hoặc điều chỉnh huy hiệu Ca tăng cường và màu nền nổi bật."
      >
        {editingSlot && (
          <div className="space-y-4">
            {/* Quick-pick chips for Scheduled-Today Staff NOT YET assigned to any Line */}
            {unassignedDutyStaff.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
                <div className="text-xs font-extrabold text-slate-950">
                  Chọn nhanh nhân sự trực hôm nay chưa cắt vị trí ({unassignedDutyStaff.length}):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unassignedDutyStaff.map((item) => {
                    const prodText = formatRefProductivity(item.staff.id);
                    return (
                      <button
                        key={item.staff.id}
                        type="button"
                        onClick={() => {
                          handleChangeLineStaff(editingSlot.line_code, item.staff.id);
                          setEditingLineModal(null);
                        }}
                        className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-100 transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <span>{item.staff.full_name}</span>
                        {item.isTransferred && (
                          <span className="rounded-full bg-purple-100 px-1.5 py-0.5 text-[10px] font-extrabold text-purple-800">
                            {TEAM_LABELS[item.staff.team_code]}
                          </span>
                        )}
                        {prodText && <span className="text-[10px] text-slate-600">({prodText})</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="quick-staff-select" className="block text-xs font-bold uppercase text-slate-600 mb-1.5">
                Nhân viên vận hành (chỉ hiển thị nhân sự có lịch trực / tăng cường hôm nay ở Bước 2)
              </label>
              <select
                id="quick-staff-select"
                value={editingSlot.staff_id ?? ""}
                onChange={(e) => handleChangeLineStaff(editingSlot.line_code, e.target.value || null)}
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold text-slate-950"
              >
                <option value="">— Để trống —</option>

                {unassignedDutyStaff.length > 0 && (
                  <optgroup label={`Chưa được cắt vị trí hôm nay (${unassignedDutyStaff.length})`}>
                    {unassignedDutyStaff.map((item) => {
                      const prodText = formatRefProductivity(item.staff.id);
                      return (
                        <option key={item.staff.id} value={item.staff.id}>
                          {item.staff.full_name}
                          {item.isTransferred ? ` (${TEAM_LABELS[item.staff.team_code]})` : ""}
                          {prodText ? ` — ${prodText}` : ""}
                        </option>
                      );
                    })}
                  </optgroup>
                )}

                {editingSlot.staff_id &&
                  !rosterInfo.dutyStaff.some((d) => d.staff.id === editingSlot.staff_id) && (
                    <optgroup label="Đang ở vị trí này">
                      <option value={editingSlot.staff_id}>{editingSlot.staff_name}</option>
                    </optgroup>
                  )}

                {assignedDutyStaff.length > 0 && (
                  <optgroup label={`Đã xếp ở vị trí khác hôm nay (${assignedDutyStaff.length})`}>
                    {assignedDutyStaff.map((item) => {
                      const lines = assignedLinesByStaffId.get(item.staff.id) ?? [];
                      const prodText = formatRefProductivity(item.staff.id);
                      return (
                        <option key={item.staff.id} value={item.staff.id}>
                          {item.staff.full_name}
                          {lines.length > 0 ? ` [${lines.join(", ")}]` : ""}
                          {item.isTransferred ? ` (${TEAM_LABELS[item.staff.team_code]})` : ""}
                          {prodText ? ` — ${prodText}` : ""}
                        </option>
                      );
                    })}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase text-slate-500">
                Huy hiệu Ca đổi ca / tăng cường
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleSetTransferTeamBadge(editingSlot.line_code, null)}
                  className={cn(
                    "min-h-10 rounded-xl border px-2 text-xs font-bold cursor-pointer",
                    !editingSlot.is_transferred
                      ? "bg-[#0F295C] text-white border-[#0F295C]"
                      : "bg-slate-50 text-slate-700 border-slate-300"
                  )}
                >
                  Không gắn
                </button>
                {otherTeamCodes.map((tc) => (
                  <button
                    key={tc}
                    type="button"
                    onClick={() => handleSetTransferTeamBadge(editingSlot.line_code, tc)}
                    className={cn(
                      "min-h-10 rounded-xl border px-2 text-xs font-bold cursor-pointer",
                      editingSlot.is_transferred && editingSlot.transfer_team_code === tc
                        ? "bg-purple-600 text-white border-purple-600"
                        : "bg-purple-50 text-purple-900 border-purple-200 hover:bg-purple-100"
                    )}
                  >
                    Gắn {TEAM_LABELS[tc]}
                  </button>
                ))}
              </div>
            </div>

            {/* Dual-Line Pair Merge / Split Actions (Vertical pairs + Cross A-B matching-number pairs) */}
            {editingAvailablePartners.length > 0 && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 space-y-2">
                <div className="text-xs font-bold text-[#0F295C]">
                  Chập 2 line cho 1 nhân viên (dọc hoặc ngang A–B trùng số)
                </div>
                {editingActiveMerge ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full border-red-300 text-red-700 hover:bg-red-50"
                    onClick={() => {
                      const partnerCode = editingActiveMerge.partner.line_code;
                      const [first, second] =
                        editingSlot.line_code < partnerCode
                          ? [editingSlot.line_code, partnerCode]
                          : [partnerCode, editingSlot.line_code];
                      handleSplitDualLinePair(first, second);
                      setEditingLineModal(null);
                    }}
                  >
                    <Unlink2 className="h-4 w-4" aria-hidden="true" />
                    Tách cặp {editingSlot.line_code} – {editingActiveMerge.partner.line_code}
                  </Button>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {editingAvailablePartners.map((partner) => {
                      const isCross = isAllowedCrossDualPair(editingSlot.line_code, partner.line_code);
                      return (
                        <Button
                          key={partner.line_code}
                          variant="default"
                          size="sm"
                          disabled={!editingSlot.staff_id}
                          className="w-full"
                          onClick={() => {
                            handleMergeDualLinePair(editingSlot.line_code, partner.line_code);
                            setEditingLineModal(null);
                          }}
                        >
                          <Link2 className="h-4 w-4" aria-hidden="true" />
                          {isCross ? "Chập ngang" : "Chập dọc"} {editingSlot.line_code} – {partner.line_code}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={(e) => handleToggleLineHighlight(editingSlot.line_code, e)}
              className={cn(
                "w-full min-h-11 rounded-xl border px-3 text-sm font-bold cursor-pointer",
                editingSlot.is_highlighted
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-slate-50 text-slate-700 border-slate-300"
              )}
            >
              {editingSlot.is_highlighted ? "Nền xanh nổi bật ✓" : "Bật nền xanh nổi bật"}
            </button>

            <div className="flex justify-end pt-2">
              <Button onClick={() => setEditingLineModal(null)}>Đóng</Button>
            </div>
          </div>
        )}
      </ModalDialog>
      {/* MODAL: NẠP / XEM NHANH DỮ LIỆU BÃI NGAY TẠI BƯỚC 3 (KHÔNG MẤT TRẠNG THÁI CẮT CA) */}
      <ModalDialog
        open={yardUploadModalOpen}
        onClose={() => setYardUploadModalOpen(false)}
        title="Nạp / Xem Dữ liệu Bãi (2 Tàu)"
        description="Tải file Excel Tàu 1 & Tàu 2 trực tiếp tại đây mà không làm mất lịch đang cắt. Bấm vào badge số lượng trên từng Line để xem bảng chi tiết 5 cột."
        className="w-[min(96vw,56rem)]"
      >
        <div className="space-y-4">
          <YardVesselUploaderGrid
            compact
            onUploaded={(data) =>
              showToast(
                `Đã nạp Tàu ${data.vessel_slot} (${data.vessel_name}): ${data.containers.length} cont hợp lệ.`
              )
            }
            onCleared={(slot) => showToast(`Đã xóa dữ liệu Tàu ${slot}.`)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <Link
              href="/du-lieu-bai"
              className="text-xs font-bold text-indigo-700 hover:text-indigo-900 underline underline-offset-2"
            >
              Mở trang thống kê đầy đủ Dữ liệu Bãi (2 Tàu) →
            </Link>
            <Button onClick={() => setYardUploadModalOpen(false)}>Đóng & Quay lại Bước 3</Button>
          </div>
        </div>
      </ModalDialog>

      {/* MODAL: BẢNG CHI TIẾT 5 CỘT KHI BẤM VÀO BADGE SỐ LƯỢNG CONTAINER TRÊN LINE */}
      <YardLineDetailModal
        open={Boolean(yardDetailLineCode)}
        lineCode={yardDetailLineCode}
        uploads={yardUploads}
        initialViewFilter="combined"
        onClose={() => setYardDetailLineCode(null)}
      />
    </div>
  );
}

export default function CatCaPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm font-semibold text-slate-500">
          Đang mở trình cắt ca RTG...
        </div>
      }
    >
      <ShiftWizardContent />
    </Suspense>
  );
}

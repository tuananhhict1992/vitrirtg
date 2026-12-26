"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useAppSearchParams as useSearchParams } from "@/lib/router";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarRange,
  Check,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  Star,
  Trash2,
  Truck,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import {
  ALL_LINE_CODES,
  ALL_VEHICLE_CODES,
  LINE_A_CODES,
  LINE_B_CODES,
  PERIOD_LABELS,
  TEAM_CODES,
  TEAM_LABELS,
} from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModalDialog } from "@/components/ui/dialog";
import { RichNoteEditor, ShiftNoteDisplay } from "@/components/rich-note-editor";
import { extractPlainTextFromNote } from "@/lib/note-format";
import type { AppAccount, PeriodType, StaffMember, TeamCode, UserRole } from "@/types/rtg";

type SettingsTab = "staff" | "presets" | "vehicles" | "notes" | "accounts";

function parseTeamCell(raw: unknown): TeamCode {
  const s = String(raw ?? "").trim().toUpperCase();
  if (s.includes("2") || s === "CA_2") return "CA_2";
  if (s.includes("3") || s === "CA_3") return "CA_3";
  return "CA_1";
}

function parseBoolCell(raw: unknown): boolean {
  const s = String(raw ?? "").trim().toLowerCase();
  return ["1", "true", "yes", "x", "có", "co"].includes(s);
}

function SettingsPageContent() {
  const searchParams = useSearchParams();
  const {
    isAdmin,
    accounts,
    staff,
    periodPresets,
    lineVehicles,
    shiftNoteSettings,
    addStaff,
    updateStaff,
    deleteStaff,
    bulkImportStaff,
    savePeriodPreset,
    swapLineVehicles,
    updateLineVehicle,
    assignVehicleToLine,
    saveShiftNoteSettings,
    createAccount,
    updateAccount,
    deleteAccount,
    session,
    resetDemoData,
  } = useRtgStore();

  const [activeTab, setActiveTab] = useState<SettingsTab>("staff");
  const [toast, setToast] = useState<string | null>(null);

  // --- Section 4: Shift PNG Note state ---
  const [defaultPngNote, setDefaultPngNote] = useState(shiftNoteSettings.default_note);
  const [quickNotes, setQuickNotes] = useState<string[]>(shiftNoteSettings.quick_notes);
  const [newQuickNote, setNewQuickNote] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  // --- Section 5: Admin Account Management state ---
  const [newAccOpen, setNewAccOpen] = useState(false);
  const [newAccUsername, setNewAccUsername] = useState("");
  const [newAccPassword, setNewAccPassword] = useState("");
  const [newAccDisplayName, setNewAccDisplayName] = useState("");
  const [newAccRole, setNewAccRole] = useState<UserRole>("user");
  const [newAccTeam, setNewAccTeam] = useState<TeamCode>("CA_1");
  const [accountFormError, setAccountFormError] = useState<string | null>(null);
  const [editingAccount, setEditingAccount] = useState<(AppAccount & { new_password: string }) | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<AppAccount | null>(null);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (
      tabParam === "staff" ||
      tabParam === "presets" ||
      tabParam === "vehicles" ||
      tabParam === "notes" ||
      (tabParam === "accounts" && isAdmin)
    ) {
      setActiveTab(tabParam);
    }
  }, [searchParams, isAdmin]);

  useEffect(() => {
    setDefaultPngNote(shiftNoteSettings.default_note);
    setQuickNotes(shiftNoteSettings.quick_notes);
  }, [shiftNoteSettings]);

  // --- Section 1: Staff state ---
  const [staffTeamFilter, setStaffTeamFilter] = useState<TeamCode | "ALL">("ALL");
  const [staffSearch, setStaffSearch] = useState("");
  const [showHiddenStaff, setShowHiddenStaff] = useState(false);
  const [selectedStaffIds, setSelectedStaffIds] = useState<Set<string>>(() => new Set());
  const [deleteConfirm, setDeleteConfirm] = useState<{
    title: string;
    description: string;
    ids: string[];
  } | null>(null);
  const [deletingStaff, setDeletingStaff] = useState(false);
  const [bulkDeleteMenuOpen, setBulkDeleteMenuOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [newStaffOpen, setNewStaffOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTeam, setNewTeam] = useState<TeamCode>("CA_1");
  const [newDayOnly, setNewDayOnly] = useState(false);
  const [newOffWeekends, setNewOffWeekends] = useState(false);
  const [newDefaultLine, setNewDefaultLine] = useState<string>("");

  // Excel import preview modal
  const excelInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<Array<Omit<StaffMember, "id">> | null>(null);
  const [importing, setImporting] = useState(false);

  // --- Section 2: Period presets state (15 ngày đầu = Line Xuất, 15 ngày cuối = Line Nhập) ---
  const [presetTeam, setPresetTeam] = useState<TeamCode>("CA_1");
  const [presetSearch, setPresetSearch] = useState("");

  // --- Section 3: Vehicles state ---
  const [selectedLineForSwap, setSelectedLineForSwap] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staff
      .filter((s) => (showHiddenStaff ? true : s.is_active))
      .filter((s) => (staffTeamFilter === "ALL" ? true : s.team_code === staffTeamFilter))
      .filter((s) => (!q ? true : s.full_name.toLowerCase().includes(q)))
      .sort((a, b) => a.team_code.localeCompare(b.team_code) || a.full_name.localeCompare(b.full_name, "vi"));
  }, [staff, showHiddenStaff, staffTeamFilter, staffSearch]);

  const specialRuleStaff = useMemo(
    () => staff.filter((s) => s.is_active && (s.day_shift_only || s.off_weekends || s.default_line_code)),
    [staff]
  );

  // Per-staff line assignments for first_half (Line Xuất) and second_half (Line Nhập)
  const firstHalfPreset = useMemo(
    () => periodPresets.find((p) => p.team_code === presetTeam && p.period_type === "first_half"),
    [periodPresets, presetTeam]
  );
  const secondHalfPreset = useMemo(
    () => periodPresets.find((p) => p.team_code === presetTeam && p.period_type === "second_half"),
    [periodPresets, presetTeam]
  );

  const firstHalfLines = useMemo(() => firstHalfPreset?.line_assignments ?? {}, [firstHalfPreset]);
  const secondHalfLines = useMemo(() => secondHalfPreset?.line_assignments ?? {}, [secondHalfPreset]);

  const teamActiveStaff = useMemo(() => {
    const q = presetSearch.trim().toLowerCase();
    return staff
      .filter((s) => s.team_code === presetTeam && s.is_active)
      .filter((s) => (!q ? true : s.full_name.toLowerCase().includes(q)))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"));
  }, [staff, presetTeam, presetSearch]);

  const allTeamActiveStaff = useMemo(
    () =>
      staff
        .filter((s) => s.team_code === presetTeam && s.is_active)
        .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi")),
    [staff, presetTeam]
  );

  // Handle Excel upload
  async function handleExcelFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

      const parsed: Array<Omit<StaffMember, "id">> = [];
      for (const row of rawRows) {
        const nameVal =
          row["Họ và tên"] ??
          row["Họ tên"] ??
          row["Ho ten"] ??
          row["full_name"] ??
          row["Ten"] ??
          Object.values(row)[0];
        const cleanName = String(nameVal ?? "").trim();
        if (!cleanName) continue;

        const teamVal = row["Ca"] ?? row["Tổ/Ca"] ?? row["team_code"] ?? row["Team"] ?? "CA_1";
        const dayOnlyVal = row["Chỉ trực Ca Ngày"] ?? row["day_shift_only"] ?? "";
        const offWeekendVal = row["Nghỉ T7-CN"] ?? row["off_weekends"] ?? "";
        const lineVal = String(row["Line mặc định"] ?? row["default_line_code"] ?? "").trim().toUpperCase();

        parsed.push({
          full_name: cleanName,
          team_code: parseTeamCell(teamVal),
          is_active: true,
          day_shift_only: parseBoolCell(dayOnlyVal),
          off_weekends: parseBoolCell(offWeekendVal),
          default_line_code: ALL_LINE_CODES.includes(lineVal) ? lineVal : null,
        });
      }

      if (parsed.length === 0) {
        showToast("Không tìm thấy dữ liệu nhân sự hợp lệ trong file Excel.");
      } else {
        setImportPreview(parsed);
      }
    } catch {
      showToast("Lỗi đọc file Excel. Vui lòng dùng định dạng .xlsx hoặc .csv chuẩn.");
    } finally {
      e.target.value = "";
    }
  }

  function handleDownloadSampleExcel() {
    const sampleData = [
      { "Họ và tên": "Phạm Như Tuấn", Ca: "Ca 1", "Chỉ trực Ca Ngày": "", "Nghỉ T7-CN": "", "Line mặc định": "" },
      { "Họ và tên": "Lê Ngọc Cường", Ca: "Ca 1", "Chỉ trực Ca Ngày": "Có", "Nghỉ T7-CN": "Có", "Line mặc định": "B12" },
      { "Họ và tên": "Nguyễn Văn Quang (B)", Ca: "Ca 2", "Chỉ trực Ca Ngày": "", "Nghỉ T7-CN": "", "Line mặc định": "" },
      { "Họ và tên": "Đỗ Văn Hưng", Ca: "Ca 3", "Chỉ trực Ca Ngày": "", "Nghỉ T7-CN": "", "Line mặc định": "" },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "NhanSu3Ca");
    XLSX.writeFile(wb, "Mau_Import_NhanSu_RTG_3Ca.xlsx");
  }

  async function handleConfirmImport() {
    if (!importPreview) return;
    setImporting(true);
    const res = await bulkImportStaff(importPreview);
    setImporting(false);
    setImportPreview(null);
    showToast(`Đã đồng bộ Excel: thêm mới ${res.added}, cập nhật ${res.updated} nhân sự.`);
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    await addStaff({
      full_name: newName.trim(),
      team_code: newTeam,
      is_active: true,
      day_shift_only: newDayOnly,
      off_weekends: newOffWeekends,
      default_line_code: newDefaultLine || null,
    });
    setNewName("");
    setNewDayOnly(false);
    setNewOffWeekends(false);
    setNewDefaultLine("");
    setNewStaffOpen(false);
    showToast("Đã thêm nhân sự mới vào danh sách.");
  }

  async function handleSaveEditedStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStaff) return;
    await updateStaff(editingStaff.id, {
      full_name: editingStaff.full_name.trim(),
      team_code: editingStaff.team_code,
      day_shift_only: editingStaff.day_shift_only,
      off_weekends: editingStaff.off_weekends,
      default_line_code: editingStaff.default_line_code || null,
      is_active: editingStaff.is_active,
    });
    setEditingStaff(null);
    showToast("Đã lưu thông tin & quy tắc nhân sự.");
  }

  async function handleAssignStaffPeriodLine(
    staffId: string,
    period: PeriodType,
    newLineCode: string
  ) {
    const currentMap = { ...(period === "first_half" ? firstHalfLines : secondHalfLines) };
    const previousLineOfStaff = currentMap[staffId] ?? "";

    if (!newLineCode) {
      delete currentMap[staffId];
    } else {
      // Auto-swap if another staff member in the same team & period already owns this Line
      const existingOwnerId = Object.keys(currentMap).find(
        (sid) => sid !== staffId && currentMap[sid] === newLineCode
      );
      if (existingOwnerId) {
        if (previousLineOfStaff) {
          currentMap[existingOwnerId] = previousLineOfStaff;
        } else {
          delete currentMap[existingOwnerId];
        }
      }
      currentMap[staffId] = newLineCode;
    }

    const activeIds = Object.keys(currentMap);
    await savePeriodPreset(presetTeam, period, activeIds, currentMap);
  }

  async function handleAutoAssignPeriodLines(period: PeriodType) {
    const orderedLines =
      period === "first_half" ? [...LINE_A_CODES, ...LINE_B_CODES] : [...LINE_B_CODES, ...LINE_A_CODES];
    const nextMap: Record<string, string> = {};
    const usedLines = new Set<string>();

    // Keep fixed-line special staff (e.g. Lê Ngọc Cường -> B12)
    for (const s of allTeamActiveStaff) {
      if (s.default_line_code) {
        nextMap[s.id] = s.default_line_code;
        usedLines.add(s.default_line_code);
      }
    }

    const freeLines = orderedLines.filter((code) => !usedLines.has(code));
    const remaining = allTeamActiveStaff.filter((s) => !nextMap[s.id]);
    remaining.slice(0, freeLines.length).forEach((s, idx) => {
      nextMap[s.id] = freeLines[idx];
    });

    await savePeriodPreset(presetTeam, period, Object.keys(nextMap), nextMap);
    showToast(
      `Đã tự động gán ${Object.keys(nextMap).length} vị trí Line cho ${TEAM_LABELS[presetTeam]} (${PERIOD_LABELS[period].full}).`
    );
  }

  async function handleMirrorFirstToSecondHalf() {
    const nextSecond: Record<string, string> = {};
    const usedLines = new Set<string>();

    // Preserve special fixed-line staff first
    for (const s of allTeamActiveStaff) {
      if (s.default_line_code) {
        nextSecond[s.id] = s.default_line_code;
        usedLines.add(s.default_line_code);
      }
    }

    for (const [sid, lineCode] of Object.entries(firstHalfLines)) {
      if (nextSecond[sid]) continue;
      // Swap Axx <-> Bxx
      const mirrored = lineCode.startsWith("A")
        ? `B${lineCode.slice(1)}`
        : lineCode.startsWith("B")
        ? `A${lineCode.slice(1)}`
        : lineCode;
      if (!usedLines.has(mirrored)) {
        nextSecond[sid] = mirrored;
        usedLines.add(mirrored);
      }
    }

    // Fill any unplaced staff from firstHalfLines into remaining open lines
    const remainingLines = ALL_LINE_CODES.filter((c) => !usedLines.has(c));
    for (const sid of Object.keys(firstHalfLines)) {
      if (nextSecond[sid]) continue;
      const nextFree = remainingLines.shift();
      if (nextFree) {
        nextSecond[sid] = nextFree;
        usedLines.add(nextFree);
      }
    }

    await savePeriodPreset(presetTeam, "second_half", Object.keys(nextSecond), nextSecond);
    showToast(
      `Đã đảo Line A ↔ Line B từ 15 ngày đầu (Xuất) sang 15 ngày cuối (Nhập) cho ${TEAM_LABELS[presetTeam]}!`
    );
  }

  async function handleClearTeamPeriodLines() {
    await savePeriodPreset(presetTeam, "first_half", [], {});
    await savePeriodPreset(presetTeam, "second_half", [], {});
    showToast(`Đã xóa trắng cấu hình Line 15 ngày đầu & cuối của ${TEAM_LABELS[presetTeam]}.`);
  }

  async function handleTapLineForSwap(lineCode: string) {
    if (!selectedLineForSwap) {
      setSelectedLineForSwap(lineCode);
      return;
    }
    if (selectedLineForSwap === lineCode) {
      setSelectedLineForSwap(null);
      return;
    }
    await swapLineVehicles(selectedLineForSwap, lineCode);
    showToast(`Đã hoán đổi phương tiện giữa Line ${selectedLineForSwap} và ${lineCode}.`);
    setSelectedLineForSwap(null);
  }

  function toggleSelectStaffRow(staffId: string) {
    setSelectedStaffIds((prev) => {
      const next = new Set(prev);
      if (next.has(staffId)) next.delete(staffId);
      else next.add(staffId);
      return next;
    });
  }

  const allFilteredSelected =
    filteredStaff.length > 0 && filteredStaff.every((s) => selectedStaffIds.has(s.id));

  function toggleSelectAllFiltered() {
    setSelectedStaffIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredStaff.forEach((s) => next.delete(s.id));
      } else {
        filteredStaff.forEach((s) => next.add(s.id));
      }
      return next;
    });
  }

  function requestDeleteSingle(member: StaffMember) {
    setDeleteConfirm({
      title: `Xóa nhân sự "${member.full_name}"?`,
      description: `Nhân sự thuộc ${TEAM_LABELS[member.team_code]} sẽ bị xóa khỏi danh sách 3 ca và khỏi cấu hình 15 ngày đầu/cuối tháng.`,
      ids: [member.id],
    });
  }

  function requestDeleteSelected() {
    const ids = Array.from(selectedStaffIds).filter((id) => staff.some((s) => s.id === id));
    if (ids.length === 0) return;
    setDeleteConfirm({
      title: `Xóa đồng loạt ${ids.length} nhân sự đã chọn?`,
      description: `Toàn bộ ${ids.length} nhân sự được tích chọn sẽ bị xóa khỏi danh sách nhân sự và các cấu hình 15 ngày.`,
      ids,
    });
  }

  function requestDeleteByTeam(team: TeamCode) {
    const teamMembers = staff.filter((s) => s.team_code === team);
    if (teamMembers.length === 0) {
      showToast(`${TEAM_LABELS[team]} hiện không có nhân sự nào để xóa.`);
      return;
    }
    setBulkDeleteMenuOpen(false);
    setDeleteConfirm({
      title: `Xóa toàn bộ ${teamMembers.length} nhân sự thuộc ${TEAM_LABELS[team]}?`,
      description: `Toàn bộ danh sách nhân sự của ${TEAM_LABELS[team]} sẽ bị xóa (nhân sự của 2 ca còn lại vẫn được giữ nguyên).`,
      ids: teamMembers.map((s) => s.id),
    });
  }

  function requestDeleteAllStaff() {
    if (staff.length === 0) {
      showToast("Danh sách nhân sự hiện đang trống.");
      return;
    }
    setBulkDeleteMenuOpen(false);
    setDeleteConfirm({
      title: `Xóa đồng loạt toàn bộ ${staff.length} nhân sự của cả 3 ca?`,
      description:
        "Thao tác này sẽ làm trống toàn bộ danh sách nhân sự Ca 1, Ca 2, Ca 3 (hữu ích trước khi Import lại file Excel mới hoàn toàn).",
      ids: staff.map((s) => s.id),
    });
  }

  async function handleConfirmDeleteStaff() {
    if (!deleteConfirm) return;
    setDeletingStaff(true);
    try {
      const deletedCount = await deleteStaff(deleteConfirm.ids);
      setSelectedStaffIds((prev) => {
        const next = new Set(prev);
        deleteConfirm.ids.forEach((id) => next.delete(id));
        return next;
      });
      setDeleteConfirm(null);
      showToast(`Đã xóa ${deletedCount} nhân sự khỏi hệ thống.`);
    } finally {
      setDeletingStaff(false);
    }
  }

  async function handleSavePngNotes(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setSavingNotes(true);
    try {
      await saveShiftNoteSettings({
        default_note: defaultPngNote,
        quick_notes: quickNotes,
      });
      showToast("Đã lưu Ghi chú mặc định & danh sách mẫu ghi chú hiển thị trên file PNG!");
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleAddQuickNote() {
    const clean = newQuickNote.trim();
    if (!clean) return;
    if (quickNotes.includes(clean)) {
      setNewQuickNote("");
      return;
    }
    const nextList = [...quickNotes, clean];
    setQuickNotes(nextList);
    setNewQuickNote("");
    await saveShiftNoteSettings({
      default_note: defaultPngNote,
      quick_notes: nextList,
    });
    showToast("Đã thêm mẫu ghi chú nhanh.");
  }

  async function handleRemoveQuickNote(noteToDelete: string) {
    const nextList = quickNotes.filter((n) => n !== noteToDelete);
    setQuickNotes(nextList);
    await saveShiftNoteSettings({
      default_note: defaultPngNote,
      quick_notes: nextList,
    });
    showToast("Đã xóa mẫu ghi chú.");
  }

  async function handleCreateAccountSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAccountFormError(null);
    const res = await createAccount({
      username: newAccUsername,
      password: newAccPassword,
      display_name: newAccDisplayName,
      role: newAccRole,
      default_team: newAccTeam,
    });
    if (res.error) {
      setAccountFormError(res.error);
      return;
    }
    setNewAccUsername("");
    setNewAccPassword("");
    setNewAccDisplayName("");
    setNewAccRole("user");
    setNewAccTeam("CA_1");
    setNewAccOpen(false);
    showToast(`Đã tạo tài khoản "${res.account?.username}" thành công.`);
  }

  async function handleSaveEditedAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAccount) return;
    setAccountFormError(null);
    const res = await updateAccount(editingAccount.id, {
      display_name: editingAccount.display_name,
      role: editingAccount.role,
      default_team: editingAccount.default_team,
      is_active: editingAccount.is_active,
      new_password: editingAccount.new_password || undefined,
    });
    if (res.error) {
      setAccountFormError(res.error);
      return;
    }
    setEditingAccount(null);
    showToast("Đã cập nhật thông tin tài khoản.");
  }

  async function handleConfirmDeleteAccount() {
    if (!deletingAccount) return;
    const res = await deleteAccount(deletingAccount.id);
    if (res.error) {
      showToast(res.error);
      setDeletingAccount(null);
      return;
    }
    showToast(`Đã xóa tài khoản "${deletingAccount.username}".`);
    setDeletingAccount(null);
  }

  const lineVehicleMap = useMemo(
    () => new Map(lineVehicles.map((lv) => [lv.line_code, lv])),
    [lineVehicles]
  );

  return (
    <div className="space-y-5">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F295C] tracking-tight flex items-center gap-2">
            <Settings className="h-6 w-6 text-blue-600" aria-hidden="true" />
            CÀI ĐẶT HỆ THỐNG
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Quản trị nhân sự 3 ca, định biên 15 ngày đầu/cuối tháng, sơ đồ 24 xe RTG và ghi chú xuất file PNG.
          </p>
        </div>

        {session?.mode === "demo" && isAdmin && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              resetDemoData();
              showToast("Đã khôi phục toàn bộ dữ liệu mẫu mặc định.");
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Khôi phục dữ liệu mẫu
          </Button>
        )}
      </div>

      {toast && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-600 text-white px-4 py-3 text-sm font-semibold shadow-md flex items-center gap-2"
        >
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {/* Single-row Accessible Tabs */}
      <div
        role="tablist"
        aria-label="Các mục cài đặt hệ thống"
        className="flex overflow-x-auto gap-1 rounded-2xl bg-white p-1.5 border border-slate-200 shadow-xs"
      >
        {[
          { id: "staff" as const, label: "1. Nhân sự 3 ca", icon: Users },
          { id: "presets" as const, label: "2. 15 ngày đầu & cuối", icon: CalendarRange },
          { id: "vehicles" as const, label: "3. Vị trí Phương tiện", icon: Truck },
          { id: "notes" as const, label: "4. Ghi chú xuất PNG", icon: FileText },
          ...(isAdmin ? [{ id: "accounts" as const, label: "5. Tài khoản (Admin)", icon: Shield }] : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "rtg-tab flex-none sm:flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap",
                selected
                  ? "bg-blue-50 text-[#0F295C]"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: CẬP NHẬT NHÂN SỰ (EXCEL 3 CA + CHUYỂN CA + QUY TẮC ĐẶC BIỆT) */}
      {/* =================================================================== */}
      {activeTab === "staff" && (
        <div className="space-y-4">
          {/* Special Rules Callout Banner (Lê Ngọc Cường & others) */}
          <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-amber-950">
                  Quy tắc nhân sự đặc thù đang áp dụng tự động khi Cắt Ca:
                </p>
                <div className="flex flex-wrap gap-2">
                  {specialRuleStaff.length === 0 ? (
                    <span className="text-xs text-amber-800">Chưa có quy tắc đặc biệt nào.</span>
                  ) : (
                    specialRuleStaff.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setEditingStaff({ ...s })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-300 px-3 py-1 text-xs font-bold text-amber-950 hover:bg-amber-100 transition-colors cursor-pointer"
                      >
                        <span>{s.full_name}:</span>
                        <span className="font-semibold text-amber-800">
                          {[
                            s.day_shift_only && "Chỉ Ca Ngày",
                            s.off_weekends && "Nghỉ T7-CN",
                            s.default_line_code && `Mặc định ${s.default_line_code}`,
                          ]
                            .filter(Boolean)
                            .join(" • ")}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          <Card>
            <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
              <div>
                <CardTitle>Danh sách nhân sự 3 ca ({filteredStaff.length})</CardTitle>
                <CardDescription>
                  Import Excel 3 ca, chuyển ca trực tiếp (Ca 1 ↔ Ca 2 ↔ Ca 3) hoặc cấu hình quy tắc đặc biệt.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={excelInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleExcelFileChange}
                />
                <Button variant="outline" size="sm" onClick={handleDownloadSampleExcel}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Tải file mẫu
                </Button>
                <Button
                  variant="teal"
                  size="sm"
                  onClick={() => excelInputRef.current?.click()}
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  Import Excel 3 ca
                </Button>
                <Button variant="default" size="sm" onClick={() => setNewStaffOpen(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Thêm nhân sự
                </Button>
                {isAdmin && (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={staff.length === 0}
                    onClick={() => setBulkDeleteMenuOpen(true)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Xóa theo Ca / Đồng loạt
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {/* Bulk Selection Bar */}
              {selectedStaffIds.size > 0 && (
                <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-red-900">
                    Đang tích chọn <strong className="text-red-700">{selectedStaffIds.size}</strong> nhân sự
                  </span>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setSelectedStaffIds(new Set())}>
                      Bỏ chọn
                    </Button>
                    <Button variant="destructive" size="sm" onClick={requestDeleteSelected}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Xóa đã chọn ({selectedStaffIds.size})
                    </Button>
                  </div>
                </div>
              )}

              {/* Filter toolbar */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    placeholder="Tìm nhanh theo họ và tên..."
                    className="w-full min-h-11 rounded-xl border border-slate-300 pl-10 pr-3.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["ALL", ...TEAM_CODES] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setStaffTeamFilter(code)}
                      className={cn(
                        "min-h-11 rounded-xl px-3.5 text-xs font-bold border transition-colors cursor-pointer",
                        staffTeamFilter === code
                          ? "bg-[#0F295C] text-white border-[#0F295C]"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                      )}
                    >
                      {code === "ALL" ? "Tất cả 3 ca" : TEAM_LABELS[code]}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowHiddenStaff((v) => !v)}
                    className={cn(
                      "min-h-11 rounded-xl px-3 text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer",
                      showHiddenStaff
                        ? "bg-slate-800 text-white border-slate-800"
                        : "bg-white text-slate-600 border-slate-200"
                    )}
                  >
                    {showHiddenStaff ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {showHiddenStaff ? "Đang hiện cả đã ẩn" : "Hiện nhân sự ẩn"}
                  </button>
                </div>
              </div>

              {/* Staff Portrait Mobile Cards (< md): Zero horizontal swipe, full text */}
              <div className="md:hidden space-y-2">
                {filteredStaff.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white py-8 text-center text-sm font-medium text-slate-500">
                    Không có nhân sự nào phù hợp bộ lọc hiện tại.
                  </div>
                ) : (
                  filteredStaff.map((s, idx) => {
                    const isChecked = selectedStaffIds.has(s.id);
                    return (
                      <div
                        key={s.id}
                        className={cn(
                          "rounded-2xl border p-3 space-y-2.5 bg-white",
                          isChecked ? "border-red-300 bg-red-50/40" : "border-slate-200",
                          !s.is_active && "opacity-60 bg-slate-50"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              aria-label={`Chọn ${s.full_name}`}
                              checked={isChecked}
                              onChange={() => toggleSelectStaffRow(s.id)}
                              className="h-4 w-4 mt-1 rounded border-slate-300 text-red-600 focus:ring-red-600 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold text-slate-950 leading-snug break-words">
                                {idx + 1}. {s.full_name}
                              </div>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {!s.is_active && <Badge variant="muted">Đã ẩn</Badge>}
                                {s.day_shift_only && <Badge variant="warning">Chỉ Ca Ngày</Badge>}
                                {s.off_weekends && <Badge variant="warning">Nghỉ T7-CN</Badge>}
                                {s.default_line_code && <Badge variant="navy">Line {s.default_line_code}</Badge>}
                              </div>
                            </div>
                          </label>

                          <select
                            aria-label={`Đổi ca cho ${s.full_name}`}
                            value={s.team_code}
                            onChange={async (e) => {
                              const nextTeam = e.target.value as TeamCode;
                              await updateStaff(s.id, { team_code: nextTeam });
                              showToast(`Đã chuyển ${s.full_name} sang ${TEAM_LABELS[nextTeam]}.`);
                            }}
                            className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-[#0F295C] shrink-0"
                          >
                            {TEAM_CODES.map((tc) => (
                              <option key={tc} value={tc}>
                                {TEAM_LABELS[tc]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingStaff({ ...s })}
                            className="px-2 text-xs"
                          >
                            Sửa
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              await updateStaff(s.id, { is_active: !s.is_active });
                              showToast(
                                s.is_active ? `Đã ẩn nhân sự ${s.full_name}.` : `Đã kích hoạt lại ${s.full_name}.`
                              );
                            }}
                            className="px-2 text-xs"
                          >
                            {s.is_active ? "Ẩn" : "Hiện"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            aria-label={`Xóa nhân sự ${s.full_name}`}
                            className="px-2 text-xs border-red-200 text-red-700 hover:bg-red-50"
                            onClick={() => requestDeleteSingle(s)}
                          >
                            Xóa
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Staff Table (Tablet / PC md+) */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Bảng quản lý nhân sự 3 ca"
                className="hidden md:block rtg-table-wrapper rounded-2xl border border-slate-200 max-h-[540px]"
              >
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                      <th className="py-3 px-3 border-b border-slate-200 w-10">
                        <input
                          type="checkbox"
                          aria-label="Chọn tất cả nhân sự đang hiển thị"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-3 border-b border-slate-200 w-12">STT</th>
                      <th className="py-3 px-3 border-b border-slate-200 min-w-44">Họ và tên</th>
                      <th className="py-3 px-3 border-b border-slate-200 min-w-36">Chuyển Ca nhanh</th>
                      <th className="py-3 px-3 border-b border-slate-200 min-w-48">Quy tắc đặc biệt</th>
                      <th className="py-3 px-3 border-b border-slate-200 text-right min-w-48">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStaff.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm font-medium text-slate-500">
                          Không có nhân sự nào phù hợp bộ lọc hiện tại.
                        </td>
                      </tr>
                    ) : (
                      filteredStaff.map((s, idx) => {
                        const isChecked = selectedStaffIds.has(s.id);
                        return (
                          <tr
                            key={s.id}
                            className={cn(
                              "hover:bg-blue-50/40",
                              isChecked && "bg-red-50/40",
                              !s.is_active && "opacity-55 bg-slate-50"
                            )}
                          >
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                aria-label={`Chọn ${s.full_name}`}
                                checked={isChecked}
                                onChange={() => toggleSelectStaffRow(s.id)}
                                className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-600 cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-xs font-semibold text-slate-500">{idx + 1}</td>
                            <th className="py-2.5 px-3 font-bold text-slate-900 bg-white">
                              <div className="flex items-center gap-2">
                                <span>{s.full_name}</span>
                                {!s.is_active && <Badge variant="muted">Đã ẩn</Badge>}
                              </div>
                            </th>
                            <td className="py-2.5 px-3">
                              <select
                                aria-label={`Đổi ca cho ${s.full_name}`}
                                value={s.team_code}
                                onChange={async (e) => {
                                  const nextTeam = e.target.value as TeamCode;
                                  await updateStaff(s.id, { team_code: nextTeam });
                                  showToast(`Đã chuyển ${s.full_name} sang ${TEAM_LABELS[nextTeam]}.`);
                                }}
                                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-[#0F295C] focus:border-blue-600 focus:outline-none"
                              >
                                {TEAM_CODES.map((tc) => (
                                  <option key={tc} value={tc}>
                                    {TEAM_LABELS[tc]}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                {s.day_shift_only && <Badge variant="warning">Chỉ Ca Ngày</Badge>}
                                {s.off_weekends && <Badge variant="warning">Nghỉ T7-CN</Badge>}
                                {s.default_line_code && <Badge variant="navy">Line {s.default_line_code}</Badge>}
                                {!s.day_shift_only && !s.off_weekends && !s.default_line_code && (
                                  <span className="text-xs text-slate-400">Thông thường</span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setEditingStaff({ ...s })}
                                >
                                  Sửa / Quy tắc
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={async () => {
                                    await updateStaff(s.id, { is_active: !s.is_active });
                                    showToast(
                                      s.is_active ? `Đã ẩn nhân sự ${s.full_name}.` : `Đã kích hoạt lại ${s.full_name}.`
                                    );
                                  }}
                                >
                                  {s.is_active ? "Ẩn" : "Hiện"}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Xóa nhân sự ${s.full_name}`}
                                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                  onClick={() => requestDeleteSingle(s)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Xóa
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: CÀI ĐẶT LINE MẶC ĐỊNH TỪNG NHÂN VIÊN THEO 15 NGÀY ĐẦU / CUỐI */}
      {/* =================================================================== */}
      {activeTab === "presets" && (
        <Card>
          <CardHeader className="border-b border-slate-100">
            <CardTitle>Cài đặt Line mặc định cho từng nhân viên theo 15 ngày đầu & cuối tháng</CardTitle>
            <CardDescription>
              <strong>15 ngày đầu tháng (01–15): Trực Line Xuất</strong> •{" "}
              <strong>15 ngày cuối tháng (16–31): Trực Line Nhập</strong>. Khi cắt ca, hệ thống sẽ tự động xếp từng nhân viên vào đúng Line mặc định của giai đoạn đang chọn (tự động hoán đổi nếu chọn trùng Line).
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4 space-y-4">
            {/* Team Selector & Search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="grid grid-cols-3 gap-2 sm:w-80">
                {TEAM_CODES.map((tc) => (
                  <button
                    key={tc}
                    type="button"
                    onClick={() => setPresetTeam(tc)}
                    className={cn(
                      "min-h-11 rounded-xl border text-sm font-bold transition-all cursor-pointer",
                      presetTeam === tc
                        ? "bg-[#0F295C] text-white border-[#0F295C] shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    )}
                  >
                    {TEAM_LABELS[tc]}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 max-w-sm">
                <Search
                  className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={presetSearch}
                  onChange={(e) => setPresetSearch(e.target.value)}
                  placeholder={`Tìm nhân sự trong ${TEAM_LABELS[presetTeam]}...`}
                  className="w-full min-h-11 rounded-xl border border-slate-300 pl-10 pr-3.5 text-sm"
                />
              </div>
            </div>

            {/* Summary & Quick Automation Buttons */}
            <div className="rounded-2xl bg-blue-50 border border-blue-200 p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-[#0F295C]">
                <Badge variant="default">
                  15 ngày đầu (Line Xuất): {Object.keys(firstHalfLines).length}/24 Line
                </Badge>
                <Badge variant="navy">
                  15 ngày cuối (Line Nhập): {Object.keys(secondHalfLines).length}/24 Line
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleAutoAssignPeriodLines("first_half")}
                >
                  Tự gán 15 ngày đầu (Xuất)
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => void handleMirrorFirstToSecondHalf()}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  Đảo Line A ↔ B sang 15 ngày cuối (Nhập)
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => void handleClearTeamPeriodLines()}
                >
                  Xóa gán Line
                </Button>
              </div>
            </div>

            {/* Per-Staff Line Assignment Table */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Bảng cài đặt Line mặc định 15 ngày đầu và cuối tháng"
              className="rtg-table-wrapper rounded-2xl border border-slate-200 max-h-[560px]"
            >
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                    <th className="py-3 px-3 border-b border-slate-200 w-12">STT</th>
                    <th className="py-3 px-3 border-b border-slate-200 min-w-48">Nhân viên ({TEAM_LABELS[presetTeam]})</th>
                    <th className="py-3 px-3 border-b border-slate-200 min-w-52 bg-blue-50/70 text-[#0F295C]">
                      15 ngày đầu (01–15) • Line Xuất
                    </th>
                    <th className="py-3 px-3 border-b border-slate-200 min-w-52 bg-teal-50/70 text-teal-900">
                      15 ngày cuối (16–31) • Line Nhập
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teamActiveStaff.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                        Không có nhân sự nào trong {TEAM_LABELS[presetTeam]}.
                      </td>
                    </tr>
                  ) : (
                    teamActiveStaff.map((s, idx) => {
                      const firstLine = firstHalfLines[s.id] ?? "";
                      const secondLine = secondHalfLines[s.id] ?? "";
                      return (
                        <tr key={s.id} className="hover:bg-blue-50/30">
                          <td className="py-2.5 px-3 text-xs font-semibold text-slate-500">{idx + 1}</td>
                          <th className="py-2.5 px-3 font-bold text-slate-900 bg-white">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{s.full_name}</span>
                              {s.default_line_code && (
                                <Badge variant="warning">
                                  Khóa {s.default_line_code}
                                  {s.day_shift_only ? " • Ca Ngày" : ""}
                                </Badge>
                              )}
                            </div>
                          </th>
                          <td className="py-2.5 px-3 bg-blue-50/20">
                            <select
                              aria-label={`Line 15 ngày đầu (Xuất) cho ${s.full_name}`}
                              value={firstLine}
                              onChange={(e) =>
                                void handleAssignStaffPeriodLine(s.id, "first_half", e.target.value)
                              }
                              className={cn(
                                "w-full min-h-10 rounded-xl border px-3 text-xs sm:text-sm font-bold focus:border-blue-600 focus:outline-none",
                                firstLine
                                  ? "border-blue-400 bg-white text-[#0F295C]"
                                  : "border-slate-200 bg-slate-50 text-slate-500"
                              )}
                            >
                              <option value="">— Dự bị / Không gán —</option>
                              <optgroup label="LINE A (A01 – A12)">
                                {LINE_A_CODES.map((code) => (
                                  <option key={code} value={code}>
                                    {code} ({lineVehicleMap.get(code)?.vehicle_code ?? ""})
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label="LINE B (B01 – B12)">
                                {LINE_B_CODES.map((code) => (
                                  <option key={code} value={code}>
                                    {code} ({lineVehicleMap.get(code)?.vehicle_code ?? ""})
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          </td>
                          <td className="py-2.5 px-3 bg-teal-50/20">
                            <select
                              aria-label={`Line 15 ngày cuối (Nhập) cho ${s.full_name}`}
                              value={secondLine}
                              onChange={(e) =>
                                void handleAssignStaffPeriodLine(s.id, "second_half", e.target.value)
                              }
                              className={cn(
                                "w-full min-h-10 rounded-xl border px-3 text-xs sm:text-sm font-bold focus:border-teal-600 focus:outline-none",
                                secondLine
                                  ? "border-teal-400 bg-white text-teal-900"
                                  : "border-slate-200 bg-slate-50 text-slate-500"
                              )}
                            >
                              <option value="">— Dự bị / Không gán —</option>
                              <optgroup label="LINE A (A01 – A12)">
                                {LINE_A_CODES.map((code) => (
                                  <option key={code} value={code}>
                                    {code} ({lineVehicleMap.get(code)?.vehicle_code ?? ""})
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label="LINE B (B01 – B12)">
                                {LINE_B_CODES.map((code) => (
                                  <option key={code} value={code}>
                                    {code} ({lineVehicleMap.get(code)?.vehicle_code ?? ""})
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* =================================================================== */}
      {/* TAB 3: THAY ĐỔI VỊ TRÍ PHƯƠNG TIỆN (24 LINE A01-A12 & B01-B12)      */}
      {/* =================================================================== */}
      {activeTab === "vehicles" && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-blue-50 border border-blue-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F295C]">
              <ArrowLeftRight className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />
              {selectedLineForSwap ? (
                <span>
                  Đang chọn Line <strong className="text-blue-700">{selectedLineForSwap}</strong> (
                  {lineVehicleMap.get(selectedLineForSwap)?.vehicle_code}) — Chạm vào Line thứ 2 để hoán đổi phương tiện!
                </span>
              ) : (
                <span>
                  Chạm nút <strong>Đổi vị trí</strong> ở 2 Line bất kỳ để hoán đổi nhanh mã xe (tự động chống trùng G01–G24).
                </span>
              )}
            </div>
            {selectedLineForSwap && (
              <Button variant="outline" size="sm" onClick={() => setSelectedLineForSwap(null)}>
                Hủy chọn
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[
              { title: "LINE A (A01 – A12)", codes: LINE_A_CODES },
              { title: "LINE B (B01 – B12)", codes: LINE_B_CODES },
            ].map((group) => (
              <Card key={group.title}>
                <CardHeader className="pb-3 border-b border-slate-100">
                  <CardTitle className="text-base text-[#0F295C]">{group.title}</CardTitle>
                </CardHeader>
                <CardContent className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {group.codes.map((lineCode) => {
                    const lv = lineVehicleMap.get(lineCode);
                    if (!lv) return null;
                    const isSelected = selectedLineForSwap === lineCode;
                    const isMaint = lv.vehicle_status === "maintenance";
                    return (
                      <div
                        key={lineCode}
                        className={cn(
                          "rounded-2xl border p-3 transition-all space-y-2.5",
                          isSelected
                            ? "border-blue-600 ring-2 ring-blue-500/30 bg-blue-50/70"
                            : isMaint
                            ? "border-red-200 bg-red-50/50"
                            : lv.is_highlighted
                            ? "border-blue-300 bg-blue-50/30"
                            : "border-slate-200 bg-white"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-xs font-extrabold",
                                lv.is_highlighted
                                  ? "bg-[#1967D2] text-white"
                                  : "bg-slate-100 text-[#0F295C]"
                              )}
                            >
                              {lineCode}
                            </span>
                            <select
                              aria-label={`Phương tiện tại ${lineCode}`}
                              value={lv.vehicle_code}
                              onChange={async (e) => {
                                const code = e.target.value;
                                await assignVehicleToLine(lineCode, code);
                                showToast(`Đã gán ${code} vào Line ${lineCode} (tự động hoán đổi nếu trùng).`);
                              }}
                              className="min-h-8 rounded-lg border border-amber-300 bg-amber-50 px-2 text-xs font-extrabold text-amber-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              {ALL_VEHICLE_CODES.map((vc) => (
                                <option key={vc} value={vc}>
                                  {vc}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleTapLineForSwap(lineCode)}
                            className={cn(
                              "min-h-8 rounded-lg px-2.5 text-xs font-bold border transition-colors cursor-pointer",
                              isSelected
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                            )}
                          >
                            {isSelected ? "Đang chọn" : "Đổi xe"}
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={async () => {
                              await updateLineVehicle(lineCode, {
                                vehicle_status: isMaint ? "active" : "maintenance",
                              });
                              showToast(
                                `${lv.vehicle_code} (${lineCode}): ${isMaint ? "Đã sẵn sàng hoạt động" : "Chuyển sang Bảo dưỡng"}`
                              );
                            }}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer",
                              isMaint
                                ? "bg-red-100 text-red-800"
                                : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            )}
                          >
                            <Wrench className="h-3 w-3" aria-hidden="true" />
                            {isMaint ? "Đang bảo dưỡng" : "Hoạt động"}
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              await updateLineVehicle(lineCode, { is_highlighted: !lv.is_highlighted });
                            }}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer",
                              lv.is_highlighted
                                ? "bg-blue-600 text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            )}
                          >
                            <Star className="h-3 w-3" aria-hidden="true" />
                            {lv.is_highlighted ? "Nổi bật" : "Thường"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: CÀI ĐẶT GHI CHÚ HIỂN THỊ TRÊN FILE PNG KHI XUẤT CẮT CA       */}
      {/* =================================================================== */}
      {activeTab === "notes" && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="border-b border-slate-100">
              <CardTitle>Ghi chú hiển thị trên file PNG khi xuất Cắt Ca</CardTitle>
              <CardDescription>
                Định dạng bạn soạn tại đây (xuống dòng, in đậm, in nghiêng, gạch chân, chữ nhạt, cỡ chữ, màu chữ, gạch đầu dòng) sẽ hiển thị y hệt trên file PNG khi xuất cắt ca.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <form onSubmit={handleSavePngNotes} className="space-y-4">
                <div>
                  <label
                    htmlFor="default-png-note"
                    className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5"
                  >
                    Nội dung GHI CHÚ CA mặc định (WYSIWYG)
                  </label>
                  <RichNoteEditor
                    id="default-png-note"
                    value={defaultPngNote}
                    onChange={setDefaultPngNote}
                    placeholder="Nhập ghi chú ca... Bấm Enter để xuống dòng, chọn chữ rồi bấm In đậm / Chữ nhạt / Đổi màu"
                    minHeightClass="min-h-32"
                  />
                </div>

                {/* Live Footer Preview matching PNG Export 100% */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Xem trước chính xác như khi xuất ra file PNG:
                  </span>
                  <div className="rounded-xl bg-[#EEF3FA] p-3">
                    <div className="rounded-xl bg-white border border-[#D7E2F0] px-3.5 py-3 flex items-start gap-3">
                      <span className="shrink-0 mt-0.5 rounded-lg bg-[#FEF08A] border border-[#FDE047] px-3 py-1 text-[11.5px] font-extrabold text-[#854D0E] tracking-wide">
                        GHI CHÚ CA
                      </span>
                      <div className="flex-1 min-w-0">
                        <ShiftNoteDisplay html={defaultPngNote} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={async () => {
                      if (!extractPlainTextFromNote(defaultPngNote)) return;
                      if (quickNotes.includes(defaultPngNote)) {
                        showToast("Mẫu ghi chú này đã tồn tại trong danh sách mẫu.");
                        return;
                      }
                      const nextList = [...quickNotes, defaultPngNote];
                      setQuickNotes(nextList);
                      await saveShiftNoteSettings({
                        default_note: defaultPngNote,
                        quick_notes: nextList,
                      });
                      showToast("Đã lưu nội dung (kèm định dạng) vào danh sách mẫu nhanh!");
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Lưu làm mẫu gợi ý nhanh
                  </Button>
                  <Button type="submit" disabled={savingNotes}>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    {savingNotes ? "Đang lưu..." : "Lưu ghi chú mặc định"}
                  </Button>
                </div>
              </form>

              {/* Manage Quick Note Templates */}
              <div className="pt-5 border-t border-slate-200 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Danh sách mẫu ghi chú gợi ý nhanh (hiển thị ở Bước 3 Cắt Ca)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thêm các câu ghi chú hay dùng để bấm chọn 1 chạm khi cắt ca hoặc đặt làm mặc định.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newQuickNote}
                    onChange={(e) => setNewQuickNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleAddQuickNote();
                      }
                    }}
                    placeholder="Nhập nhanh thêm 1 dòng mẫu ghi chú..."
                    className="flex-1 min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm"
                  />
                  <Button variant="default" onClick={() => void handleAddQuickNote()}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Thêm mẫu
                  </Button>
                </div>

                <div className="space-y-2">
                  {quickNotes.length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-2">Chưa có mẫu ghi chú nào.</p>
                  ) : (
                    quickNotes.map((item, idx) => {
                      const isCurrentDefault = defaultPngNote.trim() === item.trim();
                      return (
                        <div
                          key={`${idx}-${extractPlainTextFromNote(item).slice(0, 24)}`}
                          className={cn(
                            "rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2",
                            isCurrentDefault
                              ? "border-amber-400 bg-amber-50/70"
                              : "border-slate-200 bg-white"
                          )}
                        >
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <ShiftNoteDisplay html={item} className="text-sm" />
                            {isCurrentDefault && (
                              <Badge variant="warning" className="shrink-0">
                                Mặc định
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!isCurrentDefault && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={async () => {
                                  setDefaultPngNote(item);
                                  await saveShiftNoteSettings({
                                    default_note: item,
                                    quick_notes: quickNotes,
                                  });
                                  showToast("Đã đặt mẫu này làm ghi chú mặc định xuất PNG.");
                                }}
                              >
                                Đặt mặc định
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label="Xóa mẫu ghi chú"
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              onClick={() => void handleRemoveQuickNote(item)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: QUẢN LÝ TÀI KHOẢN & PHÂN QUYỀN (CHỈ DÀNH CHO ADMIN)          */}
      {/* =================================================================== */}
      {activeTab === "accounts" && isAdmin && (
        <Card>
          <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-amber-600" aria-hidden="true" />
                Quản lý Tài khoản đăng nhập ({accounts.length})
              </CardTitle>
              <CardDescription>
                Chỉ tài khoản <strong>Admin</strong> mới có quyền tạo nick mới, phân quyền Admin / Người dùng, đặt lại mật khẩu hoặc xóa tài khoản.
              </CardDescription>
            </div>
            <Button
              variant="default"
              size="sm"
              onClick={() => {
                setAccountFormError(null);
                setNewAccOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Tạo nick mới
            </Button>
          </CardHeader>

          <CardContent className="pt-4">
            <div
              tabIndex={0}
              role="region"
              aria-label="Danh sách tài khoản đăng nhập hệ thống"
              className="rtg-table-wrapper rounded-2xl border border-slate-200"
            >
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                    <th className="py-3 px-3 border-b border-slate-200">Tên đăng nhập</th>
                    <th className="py-3 px-3 border-b border-slate-200">Tên hiển thị</th>
                    <th className="py-3 px-3 border-b border-slate-200">Quyền</th>
                    <th className="py-3 px-3 border-b border-slate-200">Ca mặc định</th>
                    <th className="py-3 px-3 border-b border-slate-200">Trạng thái</th>
                    <th className="py-3 px-3 border-b border-slate-200 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.map((acc) => {
                    const isSelf = session?.id === acc.id;
                    return (
                      <tr key={acc.id} className={cn("hover:bg-blue-50/30", !acc.is_active && "opacity-60")}>
                        <th className="py-3 px-3 font-mono font-bold text-[#0F295C] bg-white">
                          @{acc.username}
                          {isSelf && (
                            <Badge variant="default" className="ml-2">
                              Bạn
                            </Badge>
                          )}
                        </th>
                        <td className="py-3 px-3 font-semibold text-slate-900">{acc.display_name}</td>
                        <td className="py-3 px-3">
                          <Badge variant={acc.role === "admin" ? "warning" : "muted"}>
                            {acc.role === "admin" ? "Admin" : "Người dùng"}
                          </Badge>
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant="navy">{TEAM_LABELS[acc.default_team]}</Badge>
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant={acc.is_active ? "success" : "danger"}>
                            {acc.is_active ? "Đang hoạt động" : "Đã khóa"}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setAccountFormError(null);
                                setEditingAccount({ ...acc, new_password: "" });
                              }}
                            >
                              Sửa / Đổi MK
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isSelf}
                              className="text-red-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-35"
                              onClick={() => setDeletingAccount(acc)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Xóa
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* =================================================================== */}
      {/* MODAL: TẠO TÀI KHOẢN (NICK) MỚI (ADMIN)                             */}
      {/* =================================================================== */}
      <ModalDialog
        open={newAccOpen}
        onClose={() => setNewAccOpen(false)}
        title="Tạo tài khoản (nick) mới"
        description="Cấp tài khoản đăng nhập cho điều độ viên hoặc quản trị viên Tổ RTG."
      >
        <form onSubmit={handleCreateAccountSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-acc-user" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Tên đăng nhập (không dấu)
              </label>
              <input
                id="new-acc-user"
                type="text"
                required
                autoFocus
                value={newAccUsername}
                onChange={(e) => setNewAccUsername(e.target.value)}
                placeholder="VD: dieudo_ca1"
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="new-acc-pass" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Mật khẩu (tối thiểu 4 ký tự)
              </label>
              <input
                id="new-acc-pass"
                type="text"
                required
                minLength={4}
                value={newAccPassword}
                onChange={(e) => setNewAccPassword(e.target.value)}
                placeholder="VD: 123456"
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="new-acc-name" className="block text-xs font-bold uppercase text-slate-600 mb-1">
              Tên hiển thị
            </label>
            <input
              id="new-acc-name"
              type="text"
              required
              value={newAccDisplayName}
              onChange={(e) => setNewAccDisplayName(e.target.value)}
              placeholder="VD: Nguyễn Văn A (Tổ trưởng Ca 1)"
              className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-acc-role" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Phân quyền
              </label>
              <select
                id="new-acc-role"
                value={newAccRole}
                onChange={(e) => setNewAccRole(e.target.value as UserRole)}
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold"
              >
                <option value="user">Người dùng (Vận hành)</option>
                <option value="admin">Admin (Quản trị toàn quyền)</option>
              </select>
            </div>
            <div>
              <label htmlFor="new-acc-team" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Ca mặc định
              </label>
              <select
                id="new-acc-team"
                value={newAccTeam}
                onChange={(e) => setNewAccTeam(e.target.value as TeamCode)}
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold"
              >
                {TEAM_CODES.map((tc) => (
                  <option key={tc} value={tc}>
                    {TEAM_LABELS[tc]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {accountFormError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
              {accountFormError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNewAccOpen(false)}>
              Hủy
            </Button>
            <Button type="submit">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Tạo tài khoản
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* =================================================================== */}
      {/* MODAL: SỬA TÀI KHOẢN & ĐỔI MẬT KHẨU (ADMIN)                         */}
      {/* =================================================================== */}
      <ModalDialog
        open={Boolean(editingAccount)}
        onClose={() => setEditingAccount(null)}
        title={editingAccount ? `Chỉnh sửa tài khoản @${editingAccount.username}` : ""}
        description="Cập nhật tên hiển thị, phân quyền, ca mặc định hoặc đặt lại mật khẩu mới."
      >
        {editingAccount && (
          <form onSubmit={handleSaveEditedAccount} className="space-y-4">
            <div>
              <label htmlFor="edit-acc-name" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Tên hiển thị
              </label>
              <input
                id="edit-acc-name"
                type="text"
                required
                value={editingAccount.display_name}
                onChange={(e) => setEditingAccount({ ...editingAccount, display_name: e.target.value })}
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-acc-role" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Phân quyền
                </label>
                <select
                  id="edit-acc-role"
                  value={editingAccount.role}
                  onChange={(e) => setEditingAccount({ ...editingAccount, role: e.target.value as UserRole })}
                  className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold"
                >
                  <option value="user">Người dùng</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-acc-team" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Ca mặc định
                </label>
                <select
                  id="edit-acc-team"
                  value={editingAccount.default_team}
                  onChange={(e) =>
                    setEditingAccount({ ...editingAccount, default_team: e.target.value as TeamCode })
                  }
                  className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold"
                >
                  {TEAM_CODES.map((tc) => (
                    <option key={tc} value={tc}>
                      {TEAM_LABELS[tc]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="edit-acc-pass" className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Mật khẩu mới (để trống nếu giữ nguyên)
              </label>
              <input
                id="edit-acc-pass"
                type="text"
                value={editingAccount.new_password}
                onChange={(e) => setEditingAccount({ ...editingAccount, new_password: e.target.value })}
                placeholder="Nhập mật khẩu mới..."
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-mono"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={editingAccount.is_active}
                onChange={(e) => setEditingAccount({ ...editingAccount, is_active: e.target.checked })}
                className="h-4 w-4 rounded text-blue-600"
              />
              Cho phép tài khoản này đăng nhập
            </label>

            {accountFormError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                {accountFormError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditingAccount(null)}>
                Hủy
              </Button>
              <Button type="submit">
                <Save className="h-4 w-4" aria-hidden="true" />
                Lưu thay đổi
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* =================================================================== */}
      {/* MODAL: XÁC NHẬN XÓA TÀI KHOẢN (ADMIN)                               */}
      {/* =================================================================== */}
      <ModalDialog
        open={Boolean(deletingAccount)}
        onClose={() => setDeletingAccount(null)}
        title={deletingAccount ? `Xóa tài khoản @${deletingAccount.username}?` : "Xác nhận xóa tài khoản"}
        description="Tài khoản bị xóa sẽ không thể đăng nhập vào hệ thống nữa."
      >
        {deletingAccount && (
          <div className="space-y-4">
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-800">
              Bạn đang xóa nick <strong>@{deletingAccount.username}</strong> ({deletingAccount.display_name}).
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" autoFocus onClick={() => setDeletingAccount(null)}>
                Hủy
              </Button>
              <Button variant="destructive" onClick={() => void handleConfirmDeleteAccount()}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Xác nhận xóa nick
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* =================================================================== */}
      {/* MODAL: CHỌN XÓA THEO CA HOẶC XÓA ĐỒNG LOẠT TOÀN BỘ                  */}
      {/* =================================================================== */}
      <ModalDialog
        open={bulkDeleteMenuOpen}
        onClose={() => setBulkDeleteMenuOpen(false)}
        title="Xóa nhân sự theo Ca hoặc Đồng loạt"
        description="Chọn phạm vi nhân sự cần xóa. Hệ thống sẽ yêu cầu xác nhận thêm một bước trước khi xóa."
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">
              Xóa toàn bộ nhân sự của từng Ca
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {TEAM_CODES.map((tc) => {
                const count = staff.filter((s) => s.team_code === tc).length;
                return (
                  <button
                    key={tc}
                    type="button"
                    disabled={count === 0}
                    onClick={() => requestDeleteByTeam(tc)}
                    className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-left hover:bg-red-100/80 transition-colors disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <div className="text-sm font-extrabold text-red-900">Xóa {TEAM_LABELS[tc]}</div>
                    <div className="text-xs font-semibold text-red-700 mt-0.5">{count} nhân sự</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">
              Xóa đồng loạt nhiều nhân sự
            </span>
            <div className="flex flex-col sm:flex-row gap-2.5">
              {selectedStaffIds.size > 0 && (
                <Button
                  variant="outline"
                  className="flex-1 border-red-300 text-red-700 hover:bg-red-50"
                  onClick={() => {
                    setBulkDeleteMenuOpen(false);
                    requestDeleteSelected();
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Xóa {selectedStaffIds.size} nhân sự đang tích chọn
                </Button>
              )}
              <Button
                variant="destructive"
                className="flex-1"
                disabled={staff.length === 0}
                onClick={requestDeleteAllStaff}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Xóa toàn bộ cả 3 ca ({staff.length} nhân sự)
              </Button>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button variant="outline" autoFocus onClick={() => setBulkDeleteMenuOpen(false)}>
              Đóng
            </Button>
          </div>
        </div>
      </ModalDialog>

      {/* =================================================================== */}
      {/* MODAL: XÁC NHẬN XÓA NHÂN SỰ (AN TOÀN CHỐNG BẤM NHẦM)               */}
      {/* =================================================================== */}
      <ModalDialog
        open={Boolean(deleteConfirm)}
        onClose={() => setDeleteConfirm(null)}
        title={deleteConfirm?.title ?? "Xác nhận xóa nhân sự"}
        description={deleteConfirm?.description}
      >
        {deleteConfirm && (
          <div className="space-y-4">
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs font-semibold text-red-800 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Hành động này sẽ xóa vĩnh viễn {deleteConfirm.ids.length} nhân sự khỏi danh sách quản lý và gỡ họ khỏi cấu hình 15 ngày đầu/cuối tháng.
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                autoFocus
                disabled={deletingStaff}
                onClick={() => setDeleteConfirm(null)}
              >
                Hủy
              </Button>
              <Button
                variant="destructive"
                disabled={deletingStaff}
                onClick={() => void handleConfirmDeleteStaff()}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {deletingStaff ? "Đang xóa..." : `Xác nhận xóa (${deleteConfirm.ids.length})`}
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* =================================================================== */}
      {/* MODAL: THÊM NHÂN SỰ MỚI                                             */}
      {/* =================================================================== */}
      <ModalDialog
        open={newStaffOpen}
        onClose={() => setNewStaffOpen(false)}
        title="Thêm nhân sự mới"
        description="Thêm nhân viên vận hành vào 1 trong 3 ca và thiết lập quy tắc trực đặc thù (nếu có)."
      >
        <form onSubmit={handleCreateStaff} className="space-y-4">
          <div>
            <label htmlFor="new-staff-name" className="block text-xs font-bold text-slate-600 uppercase mb-1">
              Họ và tên
            </label>
            <input
              id="new-staff-name"
              type="text"
              required
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="VD: Nguyễn Văn Quang (B)"
              className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-staff-team" className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Thuộc Ca
              </label>
              <select
                id="new-staff-team"
                value={newTeam}
                onChange={(e) => setNewTeam(e.target.value as TeamCode)}
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-semibold"
              >
                {TEAM_CODES.map((tc) => (
                  <option key={tc} value={tc}>
                    {TEAM_LABELS[tc]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-staff-line" className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Vị trí Line mặc định
              </label>
              <select
                id="new-staff-line"
                value={newDefaultLine}
                onChange={(e) => setNewDefaultLine(e.target.value)}
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-semibold"
              >
                <option value="">Không khóa mặc định</option>
                {ALL_LINE_CODES.map((code) => (
                  <option key={code} value={code}>
                    Line {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={newDayOnly}
                onChange={(e) => setNewDayOnly(e.target.checked)}
                className="h-4 w-4 rounded text-blue-600"
              />
              Chỉ trực Ca Ngày (tự loại khi cắt Ca Đêm)
            </label>
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={newOffWeekends}
                onChange={(e) => setNewOffWeekends(e.target.checked)}
                className="h-4 w-4 rounded text-blue-600"
              />
              Nghỉ Thứ 7 & Chủ Nhật (tự loại vào cuối tuần)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNewStaffOpen(false)}>
              Hủy
            </Button>
            <Button type="submit">
              <Save className="h-4 w-4" aria-hidden="true" />
              Lưu nhân sự
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* =================================================================== */}
      {/* MODAL: CHỈNH SỬA & CẤU HÌNH QUY TẮC NHÂN SỰ                         */}
      {/* =================================================================== */}
      <ModalDialog
        open={Boolean(editingStaff)}
        onClose={() => setEditingStaff(null)}
        title="Chỉnh sửa nhân sự & Quy tắc đặc thù"
        description="Thiết lập ca làm việc và điều kiện tự động phân công vị trí khi cắt ca."
      >
        {editingStaff && (
          <form onSubmit={handleSaveEditedStaff} className="space-y-4">
            <div>
              <label htmlFor="edit-staff-name" className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Họ và tên
              </label>
              <input
                id="edit-staff-name"
                type="text"
                required
                value={editingStaff.full_name}
                onChange={(e) => setEditingStaff({ ...editingStaff, full_name: e.target.value })}
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-staff-team" className="block text-xs font-bold text-slate-600 uppercase mb-1">
                  Ca vận hành
                </label>
                <select
                  id="edit-staff-team"
                  value={editingStaff.team_code}
                  onChange={(e) =>
                    setEditingStaff({ ...editingStaff, team_code: e.target.value as TeamCode })
                  }
                  className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-semibold"
                >
                  {TEAM_CODES.map((tc) => (
                    <option key={tc} value={tc}>
                      {TEAM_LABELS[tc]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="edit-staff-line" className="block text-xs font-bold text-slate-600 uppercase mb-1">
                  Vị trí Line mặc định
                </label>
                <select
                  id="edit-staff-line"
                  value={editingStaff.default_line_code ?? ""}
                  onChange={(e) =>
                    setEditingStaff({
                      ...editingStaff,
                      default_line_code: e.target.value || null,
                    })
                  }
                  className="w-full min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-semibold"
                >
                  <option value="">Không khóa mặc định</option>
                  {ALL_LINE_CODES.map((code) => (
                    <option key={code} value={code}>
                      Line {code}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl bg-amber-50/70 border border-amber-200 p-3.5">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingStaff.day_shift_only}
                  onChange={(e) =>
                    setEditingStaff({ ...editingStaff, day_shift_only: e.target.checked })
                  }
                  className="h-4 w-4 rounded text-blue-600"
                />
                Chỉ trực Ca Ngày
              </label>
              <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingStaff.off_weekends}
                  onChange={(e) =>
                    setEditingStaff({ ...editingStaff, off_weekends: e.target.checked })
                  }
                  className="h-4 w-4 rounded text-blue-600"
                />
                Nghỉ Thứ 7 & Chủ Nhật
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditingStaff(null)}>
                Hủy
              </Button>
              <Button type="submit">
                <Save className="h-4 w-4" aria-hidden="true" />
                Lưu thay đổi
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* =================================================================== */}
      {/* MODAL: XEM TRƯỚC IMPORT EXCEL 3 CA                                  */}
      {/* =================================================================== */}
      <ModalDialog
        open={Boolean(importPreview)}
        onClose={() => setImportPreview(null)}
        title={`Xem trước Import Excel (${importPreview?.length ?? 0} nhân sự)`}
        description="Kiểm tra danh sách nhân sự trước khi đồng bộ vào hệ thống."
      >
        {importPreview && (
          <div className="space-y-4">
            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-bold text-slate-600">
                  <tr>
                    <th className="p-2.5">Họ tên</th>
                    <th className="p-2.5">Ca</th>
                    <th className="p-2.5">Quy tắc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importPreview.map((r, i) => (
                    <tr key={`${r.full_name}-${i}`}>
                      <td className="p-2.5 font-semibold text-slate-900">{r.full_name}</td>
                      <td className="p-2.5">{TEAM_LABELS[r.team_code]}</td>
                      <td className="p-2.5 text-slate-600">
                        {[
                          r.day_shift_only && "Chỉ Ca Ngày",
                          r.off_weekends && "Nghỉ T7-CN",
                          r.default_line_code && `Line ${r.default_line_code}`,
                        ]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setImportPreview(null)}>
                Hủy
              </Button>
              <Button onClick={() => void handleConfirmImport()} disabled={importing}>
                {importing ? "Đang đồng bộ..." : "Xác nhận đồng bộ"}
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm font-semibold text-slate-500">
          Đang tải cài đặt hệ thống...
        </div>
      }
    >
      <SettingsPageContent />
    </Suspense>
  );
}

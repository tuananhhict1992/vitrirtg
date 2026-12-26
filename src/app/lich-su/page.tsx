"use client";

import React, { useMemo, useRef, useState } from "react";
import { AppLink as Link } from "@/lib/router";
import { toPng } from "html-to-image";
import * as XLSX from "xlsx";
import {
  ArrowDownUp,
  CalendarCheck2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  History,
  Link2,
  MapPin,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
} from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import {
  computeShiftHistoryStats,
  formatDateDDMMYYYY,
  formatVietnameseFullDate,
  PERIOD_LABELS,
  TEAM_CODES,
  TEAM_LABELS,
} from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModalDialog } from "@/components/ui/dialog";
import { ScaledBoardPreview } from "@/components/scaled-board-preview";
import { ShiftNoteDisplay } from "@/components/rich-note-editor";
import { isShiftNoteEmpty } from "@/lib/note-format";
import type { ShiftRecord, TeamCode } from "@/types/rtg";

type HistoryViewMode = "list" | "dual_line" | "b11_b12";

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-");
  if (!y || !m) return ym;
  return `Tháng ${Number(m)}/${y}`;
}

export default function LichSuPage() {
  const { shifts, staff, deleteShift } = useRtgStore();
  const [viewMode, setViewMode] = useState<HistoryViewMode>("list");
  const [previewShift, setPreviewShift] = useState<ShiftRecord | null>(null);
  const [exporting, setExporting] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);

  // Filters for history & statistics
  const [teamFilter, setTeamFilter] = useState<TeamCode | "ALL">("ALL");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [includeZeroStaff, setIncludeZeroStaff] = useState(false);
  const [sortAsc, setSortAsc] = useState(false);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const sh of shifts) {
      if (sh.shift_date && sh.shift_date.length >= 7) {
        set.add(sh.shift_date.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [shifts]);

  // Global badge totals (across all saved shifts) for the top buttons
  const overallTotals = useMemo(
    () => computeShiftHistoryStats({ shifts, allStaff: staff, includeZeroStaff: false }),
    [shifts, staff]
  );

  // Filtered statistics for active stats view
  const stats = useMemo(
    () =>
      computeShiftHistoryStats({
        shifts,
        allStaff: staff,
        teamFilter,
        monthFilter,
        includeZeroStaff,
      }),
    [shifts, staff, teamFilter, monthFilter, includeZeroStaff]
  );

  const filteredShiftCards = useMemo(
    () =>
      shifts.filter((sh) => {
        if (teamFilter !== "ALL" && sh.team_code !== teamFilter) return false;
        if (monthFilter !== "ALL" && !sh.shift_date.startsWith(monthFilter)) return false;
        return true;
      }),
    [shifts, teamFilter, monthFilter]
  );

  const displayedDualLineRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = stats.dualLineStats.filter((row) => !q || row.full_name.toLowerCase().includes(q));
    if (!sortAsc) return list;
    return [...list].sort(
      (a, b) => a.total_count - b.total_count || a.full_name.localeCompare(b.full_name, "vi")
    );
  }, [stats.dualLineStats, searchQuery, sortAsc]);

  const displayedB11B12Rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = stats.b11B12Stats.filter((row) => !q || row.full_name.toLowerCase().includes(q));
    if (!sortAsc) return list;
    return [...list].sort(
      (a, b) =>
        a.total_count - b.total_count ||
        a.b11_count - b.b11_count ||
        a.full_name.localeCompare(b.full_name, "vi")
    );
  }, [stats.b11B12Stats, searchQuery, sortAsc]);

  async function handleDownloadPreview() {
    if (!boardRef.current || !previewShift) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(boardRef.current, {
        cacheBust: true,
        pixelRatio: 3,
        backgroundColor: "#EEF3FA",
      });
      const link = document.createElement("a");
      const shiftTag = previewShift.shift_type === "day" ? "CaNgay" : "CaDem";
      link.download = `ViTriTruc_RTG_${previewShift.team_code}_${shiftTag}_${previewShift.shift_date}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setExporting(false);
    }
  }

  function handleExportDualLineExcel() {
    const rows = displayedDualLineRows.map((row, idx) => ({
      STT: idx + 1,
      "Họ và tên": row.full_name,
      Ca: row.team_code ? TEAM_LABELS[row.team_code] : "—",
      "Tổng lần trực 2 line": row.total_count,
      "Trực 2 line (dọc)": row.vertical_count,
      "Phương tiện chạy 2 line (ngang)": row.horizontal_count,
      "Lần gần nhất": row.entries[0]
        ? `${formatDateDDMMYYYY(row.entries[0].shift_date)} (${
            row.entries[0].shift_type === "day" ? "Ca Ngày" : "Ca Đêm"
          }) • ${row.entries[0].pair_label}`
        : "Chưa có",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ThongKe_Truc2Line");
    XLSX.writeFile(wb, `ThongKe_Truc2Line_${monthFilter === "ALL" ? "TatCa" : monthFilter}.xlsx`);
  }

  function handleExportB11B12Excel() {
    const rows = displayedB11B12Rows.map((row, idx) => ({
      STT: idx + 1,
      "Họ và tên": row.full_name,
      Ca: row.team_code ? TEAM_LABELS[row.team_code] : "—",
      "Tổng lần B11/B12": row.total_count,
      "Số lần B11": row.b11_count,
      "Số lần B12": row.b12_count,
      "Lần gần nhất": row.entries[0]
        ? `${formatDateDDMMYYYY(row.entries[0].shift_date)} (${
            row.entries[0].shift_type === "day" ? "Ca Ngày" : "Ca Đêm"
          }) • ${row.entries[0].line_code}`
        : "Chưa có",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ThongKe_B11_B12");
    XLSX.writeFile(wb, `ThongKe_B11_B12_${monthFilter === "ALL" ? "TatCa" : monthFilter}.xlsx`);
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F295C] tracking-tight flex items-center gap-2">
            <History className="h-6 w-6 text-blue-600 shrink-0" aria-hidden="true" />
            LỊCH SỬ CÁC CA ĐÃ CẮT
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Xem lại lịch trực, tải ảnh PNG và thống kê số lần trực 2 line hoặc trực B11 / B12 của từng nhân sự.
          </p>
        </div>

        <Link
          href="/cat-ca"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white shadow-xs hover:bg-blue-700 self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo ca mới
        </Link>
      </div>

      {/* Mode Switcher Buttons: Danh sách ca | Thống kê trực 2 line | Thống kê trực B11 / B12 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setViewMode("list")}
          className={cn(
            "min-h-13 rounded-2xl border-2 px-4 py-2.5 text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            viewMode === "list"
              ? "bg-[#0F295C] text-white border-[#0F295C] shadow-md"
              : "bg-white text-slate-900 border-slate-200 hover:border-blue-300 hover:bg-slate-50"
          )}
        >
          <span className="flex items-center gap-2.5 font-extrabold text-sm">
            <CalendarCheck2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Danh sách ca đã cắt</span>
          </span>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-extrabold",
              viewMode === "list" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
            )}
          >
            {shifts.length} ca
          </span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode("dual_line")}
          className={cn(
            "min-h-13 rounded-2xl border-2 px-4 py-2.5 text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            viewMode === "dual_line"
              ? "bg-blue-600 text-white border-blue-600 shadow-md"
              : "bg-white text-slate-900 border-blue-200 hover:border-blue-400 hover:bg-blue-50/50"
          )}
        >
          <span className="flex items-center gap-2.5 font-extrabold text-sm">
            <Link2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Thống kê trực 2 line</span>
          </span>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap",
              viewMode === "dual_line" ? "bg-white/20 text-white" : "bg-blue-100 text-blue-800"
            )}
          >
            {overallTotals.totalDualLineOccurrences} lượt
          </span>
        </button>

        <button
          type="button"
          onClick={() => setViewMode("b11_b12")}
          className={cn(
            "min-h-13 rounded-2xl border-2 px-4 py-2.5 text-left transition-all cursor-pointer flex items-center justify-between gap-2",
            viewMode === "b11_b12"
              ? "bg-emerald-600 text-white border-emerald-600 shadow-md"
              : "bg-white text-slate-900 border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50/50"
          )}
        >
          <span className="flex items-center gap-2.5 font-extrabold text-sm">
            <MapPin className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Thống kê trực B11 / B12</span>
          </span>
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap",
              viewMode === "b11_b12" ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800"
            )}
          >
            {overallTotals.totalB11Occurrences + overallTotals.totalB12Occurrences} lượt
          </span>
        </button>
      </div>

      {/* Shared Filter Bar (Team + Month + Search/Sort when in stats mode) */}
      {shifts.length > 0 && (
        <Card>
          <CardContent className="p-3.5 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              {/* Team Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-slate-500 mr-1">Lọc Ca:</span>
                <button
                  type="button"
                  onClick={() => setTeamFilter("ALL")}
                  className={cn(
                    "min-h-9 rounded-xl px-3 text-xs font-extrabold border transition-colors cursor-pointer",
                    teamFilter === "ALL"
                      ? "bg-[#0F295C] text-white border-[#0F295C]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  Tất cả
                </button>
                {TEAM_CODES.map((tc) => (
                  <button
                    key={tc}
                    type="button"
                    onClick={() => setTeamFilter(tc)}
                    className={cn(
                      "min-h-9 rounded-xl px-3 text-xs font-extrabold border transition-colors cursor-pointer",
                      teamFilter === tc
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    )}
                  >
                    {TEAM_LABELS[tc]}
                  </button>
                ))}
              </div>

              {/* Month Filter */}
              <div className="flex items-center gap-2">
                <label htmlFor="history-month-filter" className="text-xs font-bold text-slate-500 whitespace-nowrap">
                  Tháng:
                </label>
                <select
                  id="history-month-filter"
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="min-h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
                >
                  <option value="ALL">Tất cả thời gian ({shifts.length} ca)</option>
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatMonthLabel(ym)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Extra Controls for Statistics Views */}
            {viewMode !== "list" && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
                <div className="relative flex-1 sm:max-w-xs">
                  <Search
                    className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo tên nhân sự..."
                    className="w-full min-h-9 rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIncludeZeroStaff((v) => !v)}
                    className={cn(
                      "min-h-9 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer",
                      includeZeroStaff
                        ? "bg-blue-50 text-blue-800 border-blue-300"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    )}
                  >
                    {includeZeroStaff ? "✓ Đang hiện cả người 0 lần" : "Hiện cả người 0 lần"}
                  </button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSortAsc((v) => !v)}
                    title="Đổi chiều sắp xếp số lần"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                    {sortAsc ? "Ít → Nhiều" : "Nhiều → Ít"}
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={viewMode === "dual_line" ? handleExportDualLineExcel : handleExportB11B12Excel}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    Xuất Excel
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ================================================================= */}
      {/* VIEW 1: DANH SÁCH CA ĐÃ CẮT                                       */}
      {/* ================================================================= */}
      {viewMode === "list" && (
        <>
          {filteredShiftCards.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center space-y-3">
                <CalendarCheck2 className="h-12 w-12 text-slate-300 mx-auto" aria-hidden="true" />
                <p className="text-base font-bold text-slate-700">
                  {shifts.length === 0
                    ? "Chưa có ca trực nào trong lịch sử"
                    : "Không có ca trực nào khớp bộ lọc đang chọn"}
                </p>
                <p className="text-sm text-slate-500">
                  {shifts.length === 0
                    ? "Khi bạn bấm Xuất file PNG ở Bước 4 của phân hệ Cắt Ca, lịch trực sẽ tự động lưu tại đây."
                    : "Thử chọn lại bộ lọc Ca hoặc Tháng ở thanh phía trên."}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredShiftCards.map((sh) => {
                const assignedCount = sh.assignments_snapshot.filter((a) => Boolean(a.staff_id)).length;
                const dcCount = sh.assignments_snapshot.filter((a) => a.is_transferred).length;
                const shiftStat = computeShiftHistoryStats({
                  shifts: [sh],
                  allStaff: staff,
                  includeZeroStaff: false,
                });
                return (
                  <Card key={sh.id} className="hover:border-blue-300 transition-colors">
                    <CardContent className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="navy">{TEAM_LABELS[sh.team_code]}</Badge>
                            <Badge variant={sh.shift_type === "day" ? "default" : "muted"}>
                              {sh.shift_type === "day" ? (
                                <Sun className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Moon className="h-3 w-3" aria-hidden="true" />
                              )}
                              {sh.shift_type === "day" ? "Ca Ngày" : "Ca Đêm"}
                            </Badge>
                            {dcCount > 0 && <Badge variant="dc">{dcCount} tăng cường</Badge>}
                            {shiftStat.totalDualLineOccurrences > 0 && (
                              <Badge variant="default">
                                <Link2 className="h-3 w-3" aria-hidden="true" />
                                {shiftStat.totalDualLineOccurrences} trực 2 line
                              </Badge>
                            )}
                          </div>
                          <h2 className="mt-2 text-base font-extrabold text-slate-900">
                            {formatVietnameseFullDate(sh.shift_date)}
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Đã bố trí {assignedCount}/24 vị trí • {PERIOD_LABELS[sh.period_type].full}
                          </p>
                        </div>
                      </div>

                      {!isShiftNoteEmpty(sh.note) && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950 space-y-1">
                          <div className="font-extrabold uppercase tracking-wide text-amber-900">Ghi chú ca:</div>
                          <ShiftNoteDisplay html={sh.note} className="text-xs text-amber-950" />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                        <Button variant="outline" size="sm" onClick={() => setPreviewShift(sh)}>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Xem & Tải PNG
                        </Button>
                        <Link
                          href={`/cat-ca?edit=${sh.id}`}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-50 px-3 text-xs font-bold text-blue-700 hover:bg-blue-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          Mở chỉnh sửa
                        </Link>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="ml-auto text-red-600 hover:bg-red-50 hover:text-red-700"
                          onClick={() => void deleteShift(sh.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Xóa
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: THỐNG KÊ SỐ LẦN TỪNG NHÂN SỰ TRỰC 2 LINE                  */}
      {/* ================================================================= */}
      {viewMode === "dual_line" && (
        <div className="space-y-4">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-bold uppercase text-slate-500">Số ca đang thống kê</div>
                <div className="text-2xl font-extrabold text-[#0F295C] mt-1">{stats.filteredShiftCount}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-bold uppercase text-slate-500">Tổng lượt trực 2 line</div>
                <div className="text-2xl font-extrabold text-blue-700 mt-1">{stats.totalDualLineOccurrences}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-bold uppercase text-slate-500">Trực 2 line (dọc)</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalVerticalOccurrences}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-bold uppercase text-slate-500">PT chạy 2 line (ngang)</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalHorizontalOccurrences}</div>
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-slate-100">
              <CardTitle className="text-base flex items-center gap-2">
                <Link2 className="h-5 w-5 text-blue-600" aria-hidden="true" />
                Số lần từng nhân sự trực 2 line ({displayedDualLineRows.length} người)
              </CardTitle>
              <CardDescription>
                Bao gồm cả cặp dọc (Trực 2 line: A02–A03…B10–B11) và cặp ngang A–B trùng số (Phương tiện chạy 2 line: A01–B01…A12–B12).
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {displayedDualLineRows.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-700">
                    Chưa có lượt trực 2 line nào trong phạm vi lọc này.
                  </p>
                  <p className="text-xs text-slate-500">
                    Khi bạn chập 2 line cho 1 nhân viên ở Bước 3 và lưu ca, hệ thống sẽ tự động cộng dồn tại đây.
                  </p>
                  {!includeZeroStaff && shifts.length > 0 && (
                    <Button variant="outline" size="sm" onClick={() => setIncludeZeroStaff(true)}>
                      Hiện toàn bộ nhân sự (0 lần)
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  {/* Portrait Mobile View (< md): Zero horizontal swipe, full text */}
                  <div className="md:hidden divide-y divide-slate-200">
                    {displayedDualLineRows.map((row, idx) => (
                      <div key={row.staff_id} className="p-3 space-y-2 bg-white">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="text-xs font-bold text-slate-500">{idx + 1}.</span>
                            <span className="text-sm font-extrabold text-slate-950 break-words leading-snug">
                              {row.full_name}
                            </span>
                            {row.team_code && (
                              <Badge variant="muted">{TEAM_LABELS[row.team_code]}</Badge>
                            )}
                          </div>
                          <span
                            className={cn(
                              "inline-flex min-w-9 justify-center rounded-full px-2.5 py-0.5 text-xs font-extrabold shrink-0",
                              row.total_count > 0 ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500"
                            )}
                          >
                            {row.total_count} lần
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5">
                            Dọc: <strong className="text-slate-950">{row.vertical_count}</strong>
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5">
                            Ngang: <strong className="text-slate-950">{row.horizontal_count}</strong>
                          </span>
                        </div>
                        {row.entries.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {row.entries.slice(0, 4).map((e, eIdx) => (
                              <span
                                key={`${e.shift_id}-${e.pair_label}-${eIdx}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                              >
                                <span>{formatDateDDMMYYYY(e.shift_date)}</span>
                                <span className="text-slate-400">•</span>
                                <span>{e.shift_type === "day" ? "Ngày" : "Đêm"}</span>
                                <span className="font-extrabold text-blue-700">{e.pair_label}</span>
                              </span>
                            ))}
                            {row.entries.length > 4 && (
                              <span className="text-[11px] font-bold text-slate-500 self-center">
                                +{row.entries.length - 4} lần khác
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Tablet / PC Table (md+) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-3.5 py-3 font-extrabold w-12 text-center">STT</th>
                          <th className="px-3.5 py-3 font-extrabold">Họ và tên</th>
                          <th className="px-3.5 py-3 font-extrabold text-center">Tổng lần</th>
                        <th className="px-3.5 py-3 font-extrabold text-center">Trực 2 line (dọc)</th>
                        <th className="px-3.5 py-3 font-extrabold text-center">PT chạy 2 line (ngang)</th>
                        <th className="px-3.5 py-3 font-extrabold">Chi tiết các ca gần nhất</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedDualLineRows.map((row, idx) => (
                        <tr key={row.staff_id} className="hover:bg-blue-50/40">
                          <td className="px-3.5 py-3 text-center font-bold text-slate-500">{idx + 1}</td>
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-extrabold text-slate-950">{row.full_name}</span>
                              {row.team_code && (
                                <Badge variant="muted">{TEAM_LABELS[row.team_code]}</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <span
                              className={cn(
                                "inline-flex min-w-9 justify-center rounded-full px-2.5 py-1 text-xs font-extrabold",
                                row.total_count > 0
                                  ? "bg-blue-600 text-white"
                                  : "bg-slate-100 text-slate-500"
                              )}
                            >
                              {row.total_count}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-center font-bold text-slate-800">
                            {row.vertical_count}
                          </td>
                          <td className="px-3.5 py-3 text-center font-bold text-slate-800">
                            {row.horizontal_count}
                          </td>
                          <td className="px-3.5 py-3">
                            {row.entries.length === 0 ? (
                              <span className="text-xs text-slate-400 italic">Chưa trực 2 line</span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {row.entries.slice(0, 4).map((e, eIdx) => (
                                  <span
                                    key={`${e.shift_id}-${e.pair_label}-${eIdx}`}
                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                                  >
                                    <span>{formatDateDDMMYYYY(e.shift_date)}</span>
                                    <span className="text-slate-400">•</span>
                                    <span>{e.shift_type === "day" ? "Ngày" : "Đêm"}</span>
                                    <span className="font-extrabold text-blue-700">{e.pair_label}</span>
                                  </span>
                                ))}
                                {row.entries.length > 4 && (
                                  <span className="text-[11px] font-bold text-slate-500 self-center">
                                    +{row.entries.length - 4} lần khác
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 3: THỐNG KÊ SỐ LẦN TỪNG NHÂN SỰ ĐÃ TRỰC Ở B11 HOẶC B12       */}
      {/* ================================================================= */}
      {viewMode === "b11_b12" && (
        <div className="space-y-4">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-bold uppercase text-slate-500">Số ca đang thống kê</div>
                <div className="text-2xl font-extrabold text-[#0F295C] mt-1">{stats.filteredShiftCount}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-bold uppercase text-slate-500">Tổng lượt B11 + B12</div>
                <div className="text-2xl font-extrabold text-emerald-700 mt-1">
                  {stats.totalB11Occurrences + stats.totalB12Occurrences}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-bold uppercase text-slate-500">Tổng lượt tại B11</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalB11Occurrences}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs font-bold uppercase text-slate-500">Tổng lượt tại B12</div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.totalB12Occurrences}</div>
              </CardContent>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-slate-100">
              <CardTitle className="text-base flex items-center gap-2">
                <MapPin className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                Số lần từng nhân sự đã trực ở B11 hoặc B12 ({displayedB11B12Rows.length} người)
              </CardTitle>
              <CardDescription>
                Thống kê tổng số ca trực ở vị trí B11, B12 giúp xoay vòng phân công công bằng giữa các nhân sự.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {displayedB11B12Rows.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-700">
                    Chưa có dữ liệu trực tại B11 hoặc B12 trong phạm vi lọc này.
                  </p>
                  {!includeZeroStaff && shifts.length > 0 && (
                    <Button variant="outline" size="sm" onClick={() => setIncludeZeroStaff(true)}>
                      Hiện toàn bộ nhân sự (0 lần)
                    </Button>
                  )}
                </div>
              ) : (
                <>
                  {/* Portrait Mobile View (< md): Zero horizontal swipe, full text */}
                  <div className="md:hidden divide-y divide-slate-200">
                    {displayedB11B12Rows.map((row, idx) => (
                      <div key={row.staff_id} className="p-3 space-y-2 bg-white">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className="text-xs font-bold text-slate-500">{idx + 1}.</span>
                            <span className="text-sm font-extrabold text-slate-950 break-words leading-snug">
                              {row.full_name}
                            </span>
                            {row.team_code && (
                              <Badge variant="muted">{TEAM_LABELS[row.team_code]}</Badge>
                            )}
                          </div>
                          <span
                            className={cn(
                              "inline-flex min-w-9 justify-center rounded-full px-2.5 py-0.5 text-xs font-extrabold shrink-0",
                              row.total_count > 0 ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500"
                            )}
                          >
                            {row.total_count} lần
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                          <span className="rounded-md bg-blue-100 px-2 py-0.5 font-extrabold text-blue-900">
                            B11: {row.b11_count}
                          </span>
                          <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-extrabold text-indigo-900">
                            B12: {row.b12_count}
                          </span>
                        </div>
                        {row.entries.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {row.entries.slice(0, 4).map((e, eIdx) => (
                              <span
                                key={`${e.shift_id}-${e.line_code}-${eIdx}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                              >
                                <span>{formatDateDDMMYYYY(e.shift_date)}</span>
                                <span className="text-slate-400">•</span>
                                <span>{e.shift_type === "day" ? "Ngày" : "Đêm"}</span>
                                <span className="font-extrabold text-emerald-700">{e.line_code}</span>
                              </span>
                            ))}
                            {row.entries.length > 4 && (
                              <span className="text-[11px] font-bold text-slate-500 self-center">
                                +{row.entries.length - 4} lần khác
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Tablet / PC Table (md+) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-3.5 py-3 font-extrabold w-12 text-center">STT</th>
                          <th className="px-3.5 py-3 font-extrabold">Họ và tên</th>
                          <th className="px-3.5 py-3 font-extrabold text-center">Tổng B11/B12</th>
                        <th className="px-3.5 py-3 font-extrabold text-center">Số lần B11</th>
                        <th className="px-3.5 py-3 font-extrabold text-center">Số lần B12</th>
                        <th className="px-3.5 py-3 font-extrabold">Chi tiết các ca gần nhất</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedB11B12Rows.map((row, idx) => (
                        <tr key={row.staff_id} className="hover:bg-emerald-50/40">
                          <td className="px-3.5 py-3 text-center font-bold text-slate-500">{idx + 1}</td>
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-extrabold text-slate-950">{row.full_name}</span>
                              {row.team_code && (
                                <Badge variant="muted">{TEAM_LABELS[row.team_code]}</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <span
                              className={cn(
                                "inline-flex min-w-9 justify-center rounded-full px-2.5 py-1 text-xs font-extrabold",
                                row.total_count > 0
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-100 text-slate-500"
                              )}
                            >
                              {row.total_count}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <span className="inline-flex min-w-8 justify-center rounded-lg bg-blue-100 px-2 py-0.5 text-xs font-extrabold text-blue-900">
                              {row.b11_count}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <span className="inline-flex min-w-8 justify-center rounded-lg bg-indigo-100 px-2 py-0.5 text-xs font-extrabold text-indigo-900">
                              {row.b12_count}
                            </span>
                          </td>
                          <td className="px-3.5 py-3">
                            {row.entries.length === 0 ? (
                              <span className="text-xs text-slate-400 italic">Chưa trực B11/B12</span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {row.entries.slice(0, 4).map((e, eIdx) => (
                                  <span
                                    key={`${e.shift_id}-${e.line_code}-${eIdx}`}
                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                                  >
                                    <span>{formatDateDDMMYYYY(e.shift_date)}</span>
                                    <span className="text-slate-400">•</span>
                                    <span>{e.shift_type === "day" ? "Ngày" : "Đêm"}</span>
                                    <span className="font-extrabold text-emerald-700">{e.line_code}</span>
                                  </span>
                                ))}
                                {row.entries.length > 4 && (
                                  <span className="text-[11px] font-bold text-slate-500 self-center">
                                    +{row.entries.length - 4} lần khác
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal Preview & PNG Export */}
      <ModalDialog
        open={Boolean(previewShift)}
        onClose={() => setPreviewShift(null)}
        title={
          previewShift
            ? `${TEAM_LABELS[previewShift.team_code]} • ${
                previewShift.shift_type === "day" ? "Ca Ngày" : "Ca Đêm"
              } • ${formatDateDDMMYYYY(previewShift.shift_date)}`
            : ""
        }
        className="w-[min(96vw,58rem)]"
      >
        {previewShift && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <Button size="sm" disabled={exporting} onClick={() => void handleDownloadPreview()}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting ? "Đang xuất..." : "Tải file PNG"}
              </Button>
            </div>
            <ScaledBoardPreview
              boardRef={boardRef}
              teamCode={previewShift.team_code}
              shiftType={previewShift.shift_type}
              shiftDate={previewShift.shift_date}
              assignments={previewShift.assignments_snapshot}
              note={previewShift.note}
            />
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

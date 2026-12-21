"use client";

import React, { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowDownUp,
  Award,
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  Download,
  History,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
} from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import {
  aggregateProductivityForMonths,
  buildProductivityMergePreview,
  formatFiscalYearLabel,
  getCurrentFiscalYear,
  getFiscalMonthsForPeriod,
  TEAM_CODES,
  TEAM_LABELS,
  type FiscalHalf,
  type FiscalQuarter,
  type StatsPeriodMode,
} from "@/lib/domain";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { extractProductivityFromImage } from "@/lib/ocr-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModalDialog } from "@/components/ui/dialog";
import type { OcrExtractedRow, ProductivityPreviewRow, TeamCode } from "@/types/rtg";

function formatNumber(n: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(n));
}

export default function SanLuongPage() {
  const {
    staff,
    monthlyProductivity,
    productivityBatches,
    commitProductivityBatch,
    undoProductivityBatch,
    session,
  } = useRtgStore();

  const currentFY = useMemo(() => getCurrentFiscalYear(new Date()), []);
  // Default to full 2025-2026 or current FY (2026-2027) — both have rich data!
  const [fiscalYear, setFiscalYear] = useState<number>(currentFY);
  const [periodMode, setPeriodMode] = useState<StatsPeriodMode>("year");
  const [selectedQuarter, setSelectedQuarter] = useState<FiscalQuarter>("Q1");
  const [selectedHalf, setSelectedHalf] = useState<FiscalHalf>("H1");
  const [selectedMonthYM, setSelectedMonthYM] = useState<{ year: number; month: number }>({
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
  });

  // Table filter & sort
  const [teamFilter, setTeamFilter] = useState<TeamCode | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortDesc, setSortDesc] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // OCR Modal state
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrYear, setOcrYear] = useState<number>(new Date().getFullYear());
  const [ocrMonth, setOcrMonth] = useState<number>(new Date().getMonth() + 1);
  const [ocrImageFile, setOcrImageFile] = useState<File | null>(null);
  const [ocrImagePreviewUrl, setOcrImagePreviewUrl] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrSourceInfo, setOcrSourceInfo] = useState<string | null>(null);
  const [rawOcrRows, setRawOcrRows] = useState<OcrExtractedRow[]>([]);
  const [previewRows, setPreviewRows] = useState<ProductivityPreviewRow[]>([]);
  const [savingBatch, setSavingBatch] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3800);
  }

  // All 12 months in the chosen fiscal year (for Month picker dropdown)
  const fiscalYearAllMonths = useMemo(
    () => getFiscalMonthsForPeriod({ fiscalYear, mode: "year" }),
    [fiscalYear]
  );

  // Active months for current filter
  const activeMonths = useMemo(
    () =>
      getFiscalMonthsForPeriod({
        fiscalYear,
        mode: periodMode,
        selectedMonth: selectedMonthYM,
        quarter: selectedQuarter,
        half: selectedHalf,
      }),
    [fiscalYear, periodMode, selectedMonthYM, selectedQuarter, selectedHalf]
  );

  // Aggregate productivity metrics
  const stats = useMemo(
    () => aggregateProductivityForMonths(staff, monthlyProductivity, activeMonths, teamFilter),
    [staff, monthlyProductivity, activeMonths, teamFilter]
  );

  const filteredTableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = stats.rows.filter((r) => (!q ? true : r.staff.full_name.toLowerCase().includes(q)));
    return sortDesc ? list : [...list].reverse();
  }, [stats.rows, searchQuery, sortDesc]);

  const topRankingChartData = useMemo(
    () =>
      stats.rows.slice(0, 12).map((r) => ({
        name: r.staff.full_name,
        shortName: r.staff.full_name.split(" ").slice(-2).join(" "),
        total: r.total,
        team: TEAM_LABELS[r.staff.team_code],
      })),
    [stats.rows]
  );

  // Rebuild merge preview whenever ocrYear / ocrMonth changes while rawOcrRows exist
  function rebuildPreview(rows: OcrExtractedRow[], year: number, month: number) {
    setPreviewRows(
      buildProductivityMergePreview({
        ocrRows: rows,
        staffList: staff,
        existingRecords: monthlyProductivity,
        year,
        month,
      })
    );
  }

  function handleSelectOcrFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrImageFile(file);
    setOcrError(null);
    setPreviewRows([]);
    setRawOcrRows([]);
    const url = URL.createObjectURL(file);
    setOcrImagePreviewUrl(url);
  }

  async function handleRunGeminiOcr() {
    if (!ocrImageFile) return;
    setOcrLoading(true);
    setOcrError(null);
    try {
      const knownNames = staff.filter((s) => s.is_active).map((s) => s.full_name);
      const data = await extractProductivityFromImage(ocrImageFile, knownNames);

      const targetYear = data.detected_year ?? ocrYear;
      const targetMonth = data.detected_month ?? ocrMonth;
      setOcrYear(targetYear);
      setOcrMonth(targetMonth);
      setOcrSourceInfo(
        `${data.source_title ? `${data.source_title} • ` : ""}Model: ${data.model_used ?? "gemini-4-hydrogen"} • Đọc được ${data.rows.length} dòng`
      );
      setRawOcrRows(data.rows);
      rebuildPreview(data.rows, targetYear, targetMonth);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : "Không thể phân tích ảnh sản lượng.");
    } finally {
      setOcrLoading(false);
    }
  }

  // Built-in realistic test generator to verify Keep-MAX, (B) variant matching, and unmatched handling!
  function handleSimulateWeeklyOcr(variant: "week2_higher" | "week1_lower_mix") {
    setOcrError(null);
    const sampleRows: OcrExtractedRow[] =
      variant === "week2_higher"
        ? [
            { employee_name: "Phạm Như Tuấn", productivity_value: 620, raw_note: "Tuần 3 - Ca 1", confidence: 0.98 },
            { employee_name: "Nguyễn Văn Quang", productivity_value: 590, raw_note: "Tuần 3 - Ca 1", confidence: 0.97 },
            { employee_name: "Nguyễn Văn Quang (B)", productivity_value: 645, raw_note: "Tuần 3 - Ca 2", confidence: 0.96 },
            { employee_name: "Lê Ngọc Cường", productivity_value: 540, raw_note: "Tuần 3 - Ca 1", confidence: 0.99 },
            { employee_name: "Nguyễn Văn Hải", productivity_value: 680, raw_note: "Tuần 3 - Ca 2", confidence: 0.98 },
          ]
        : [
            // Deliberately includes lower values than existing to prove Keep-MAX holds, plus 1 higher & 1 unclear name
            { employee_name: "Phạm Như Tuấn", productivity_value: 290, raw_note: "Ảnh tuần cũ (nhỏ hơn)", confidence: 0.97 },
            { employee_name: "Nguyễn Văn Quang (B)", productivity_value: 710, raw_note: "Tăng mới", confidence: 0.98 },
            { employee_name: "Lê Ngọc Cường", productivity_value: 210, raw_note: "Ảnh tuần cũ (nhỏ hơn)", confidence: 0.96 },
            { employee_name: "Nguyễn Văn Xyz (Mờ)", productivity_value: 450, raw_note: "Tên bị mờ cần chọn lại", confidence: 0.52 },
          ];

    setOcrSourceInfo(
      variant === "week2_higher"
        ? "Dữ liệu giả lập Tuần 3 (số lũy kế mới tăng) — kiểm thử khớp tên kể cả Nguyễn Văn Quang (B)"
        : "Dữ liệu giả lập hỗn hợp (gồm dòng nhỏ hơn để kiểm thử Keep-MAX + 1 tên mờ chưa khớp)"
    );
    setRawOcrRows(sampleRows);
    rebuildPreview(sampleRows, ocrYear, ocrMonth);
  }

  function handlePreviewStaffRemap(rowKey: string, newStaffId: string) {
    const found = staff.find((s) => s.id === newStaffId) ?? null;
    const existingRec = monthlyProductivity.find(
      (r) => r.year === ocrYear && r.month === ocrMonth && r.staff_id === newStaffId
    );
    const existingVal = existingRec ? Number(existingRec.productivity_value) || 0 : 0;

    setPreviewRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        if (!found) {
          return {
            ...row,
            matched_staff_id: null,
            matched_staff_name: null,
            matched_team_code: null,
            existing_value: 0,
            final_value: row.ocr_value,
            status: "unmatched",
            include: false,
          };
        }
        const isInc = row.ocr_value > existingVal;
        return {
          ...row,
          matched_staff_id: found.id,
          matched_staff_name: found.full_name,
          matched_team_code: found.team_code,
          existing_value: existingVal,
          final_value: row.manual_override ? row.ocr_value : Math.max(existingVal, row.ocr_value),
          status: row.manual_override ? "manual_override" : isInc ? "increased" : "kept_max",
          include: true,
        };
      })
    );
  }

  function handleToggleManualOverride(rowKey: string) {
    setPreviewRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey || !row.matched_staff_id) return row;
        const nextOverride = !row.manual_override;
        const finalVal = nextOverride ? row.ocr_value : Math.max(row.existing_value, row.ocr_value);
        const status = nextOverride
          ? "manual_override"
          : row.ocr_value > row.existing_value
          ? "increased"
          : "kept_max";
        return { ...row, manual_override: nextOverride, final_value: finalVal, status };
      })
    );
  }

  function handleEditOcrValue(rowKey: string, nextVal: number) {
    const safeVal = Math.max(0, Number.isFinite(nextVal) ? nextVal : 0);
    setPreviewRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        if (!row.matched_staff_id) {
          return { ...row, ocr_value: safeVal, final_value: safeVal };
        }
        const finalVal = row.manual_override ? safeVal : Math.max(row.existing_value, safeVal);
        const status = row.manual_override
          ? "manual_override"
          : safeVal > row.existing_value
          ? "increased"
          : "kept_max";
        return { ...row, ocr_value: safeVal, final_value: finalVal, status };
      })
    );
  }

  async function handleCommitOcrBatch() {
    const validToSave = previewRows.filter((r) => r.include && r.matched_staff_id);
    if (validToSave.length === 0) {
      setOcrError("Chưa có dòng nhân sự nào hợp lệ để lưu.");
      return;
    }

    setSavingBatch(true);
    try {
      let storagePath: string | null = null;
      if (ocrImageFile && session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const path = `${ocrYear}/${String(ocrMonth).padStart(2, "0")}/${Date.now()}_${ocrImageFile.name}`;
          const { error } = await supabase.storage.from("rtg-ops-ocr").upload(path, ocrImageFile);
          if (!error) storagePath = path;
        }
      }

      await commitProductivityBatch({
        year: ocrYear,
        month: ocrMonth,
        previewRows,
        rawOcrRows,
        imageStoragePath: storagePath,
      });

      setOcrOpen(false);
      setPreviewRows([]);
      setRawOcrRows([]);
      setOcrImageFile(null);
      setOcrImagePreviewUrl(null);
      showToast(
        `Đã lưu sản lượng Tháng ${ocrMonth}/${ocrYear} (${validToSave.length} nhân sự) theo quy tắc Keep-MAX!`
      );
    } finally {
      setSavingBatch(false);
    }
  }

  function handleExportExcel() {
    const exportData = filteredTableRows.map((row, idx) => {
      const obj: Record<string, string | number> = {
        STT: idx + 1,
        "Họ và tên": row.staff.full_name,
        Ca: TEAM_LABELS[row.staff.team_code],
      };
      for (const m of activeMonths) {
        const key = `${m.year}-${String(m.month).padStart(2, "0")}`;
        obj[m.label] = row.monthlyValues[key] ?? 0;
      }
      obj["Tổng sản lượng kỳ"] = row.total;
      return obj;
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SanLuongRTG");
    XLSX.writeFile(wb, `ThongKe_SanLuong_RTG_FY${fiscalYear}_${periodMode}.xlsx`);
  }

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F295C] tracking-tight flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-teal-600" aria-hidden="true" />
            THỐNG KÊ SẢN LƯỢNG
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Badge variant="success">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Giữ số liệu lớn nhất trong tháng (Keep MAX)
            </Badge>
            {stats.latestMonthWithData && (
              <span className="text-xs font-semibold text-slate-500">
                Dữ liệu kỳ này đã cập nhật đến{" "}
                <strong className="text-[#0F295C]">{stats.latestMonthWithData.fullLabel}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="default" onClick={() => setOcrOpen(true)}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            Tải ảnh sản lượng tuần (AI OCR)
          </Button>
          <Button variant="outline" onClick={() => setHistoryModalOpen(true)}>
            <History className="h-4 w-4" aria-hidden="true" />
            Lịch sử nhập ({productivityBatches.length})
          </Button>
          <Button variant="outline" onClick={handleExportExcel}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Xuất Excel
          </Button>
        </div>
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

      {/* Fiscal Operating Year Filter Panel (T10 năm trước -> hết T9 năm nay) */}
      <Card>
        <CardContent className="p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Chu kỳ năm vận hành:
              </span>
              <select
                aria-label="Chọn chu kỳ năm vận hành"
                value={fiscalYear}
                onChange={(e) => {
                  const nextFY = Number(e.target.value);
                  setFiscalYear(nextFY);
                  setSelectedMonthYM({ year: nextFY - 1, month: 10 });
                }}
                className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-[#0F295C]"
              >
                {[currentFY, currentFY - 1, currentFY - 2].map((fy) => (
                  <option key={fy} value={fy}>
                    Năm {fy - 1}–{fy} ({formatFiscalYearLabel(fy)})
                  </option>
                ))}
              </select>
            </div>

            {/* 4 Period Mode Tabs */}
            <div
              role="tablist"
              aria-label="Chế độ lọc kỳ thống kê"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl"
            >
              {(
                [
                  { id: "month", label: "Theo Tháng" },
                  { id: "quarter", label: "Theo Quý" },
                  { id: "half", label: "Theo 6 Tháng" },
                  { id: "year", label: "Tổng năm (T10–T9)" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={periodMode === tab.id}
                  onClick={() => setPeriodMode(tab.id)}
                  className={cn(
                    "rtg-tab min-h-9 rounded-lg px-3 text-xs font-bold transition-all cursor-pointer",
                    periodMode === tab.id
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-slate-700 hover:bg-white/80"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sub-selectors for Month / Quarter / 6-Month */}
          {periodMode === "month" && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {fiscalYearAllMonths.map((ym) => {
                const active = selectedMonthYM.year === ym.year && selectedMonthYM.month === ym.month;
                return (
                  <button
                    key={`${ym.year}-${ym.month}`}
                    type="button"
                    onClick={() => setSelectedMonthYM({ year: ym.year, month: ym.month })}
                    className={cn(
                      "min-h-9 rounded-lg px-3 text-xs font-bold border transition-colors cursor-pointer",
                      active
                        ? "bg-[#0F295C] text-white border-[#0F295C]"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    )}
                  >
                    {ym.label}
                  </button>
                );
              })}
            </div>
          )}

          {periodMode === "quarter" && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
              {(
                [
                  { id: "Q1", title: "Quý 1", sub: `T10, T11, T12 / ${fiscalYear - 1}` },
                  { id: "Q2", title: "Quý 2", sub: `T1, T2, T3 / ${fiscalYear}` },
                  { id: "Q3", title: "Quý 3", sub: `T4, T5, T6 / ${fiscalYear}` },
                  { id: "Q4", title: "Quý 4", sub: `T7, T8, T9 / ${fiscalYear}` },
                ] as const
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedQuarter(q.id)}
                  className={cn(
                    "rounded-xl border p-2.5 text-left transition-all cursor-pointer",
                    selectedQuarter === q.id
                      ? "bg-blue-50 border-blue-600 text-[#0F295C]"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  )}
                >
                  <div className="text-sm font-extrabold">{q.title}</div>
                  <div className="text-xs font-medium text-slate-500">{q.sub}</div>
                </button>
              ))}
            </div>
          )}

          {periodMode === "half" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {(
                [
                  { id: "H1", title: "6 tháng đầu kỳ", sub: `Tháng 10/${fiscalYear - 1} → hết Tháng 3/${fiscalYear}` },
                  { id: "H2", title: "6 tháng cuối kỳ", sub: `Tháng 4/${fiscalYear} → hết Tháng 9/${fiscalYear}` },
                ] as const
              ).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setSelectedHalf(h.id)}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-all cursor-pointer",
                    selectedHalf === h.id
                      ? "bg-blue-50 border-blue-600 text-[#0F295C]"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  )}
                >
                  <div className="text-sm font-extrabold">{h.title}</div>
                  <div className="text-xs font-medium text-slate-500">{h.sub}</div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <Card className="bg-gradient-to-br from-[#0F295C] to-[#1A4B9C] text-white border-0">
          <CardContent className="p-4 sm:p-5">
            <div className="text-xs font-bold uppercase tracking-wide text-blue-200 flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
              Tổng sản lượng kỳ đang xem
            </div>
            <div className="mt-2 text-3xl font-extrabold tracking-tight">
              {formatNumber(stats.totalValue)}
            </div>
            <div className="mt-1 text-xs text-blue-100/80">
              {activeMonths.length === 1
                ? activeMonths[0].fullLabel
                : `${activeMonths[0].label} → ${activeMonths[activeMonths.length - 1].label} (${activeMonths.length} tháng)`}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Bình quân / nhân sự
            </div>
            <div className="mt-2 text-3xl font-extrabold text-[#0F295C]">
              {formatNumber(stats.averagePerStaff)}
            </div>
            <div className="mt-1 text-xs font-medium text-slate-500">
              Trên {stats.rows.length} nhân sự {teamFilter === "ALL" ? "toàn Tổ RTG" : TEAM_LABELS[teamFilter]}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="text-xs font-bold uppercase tracking-wide text-amber-700 flex items-center gap-1.5">
              <Award className="h-4 w-4" aria-hidden="true" />
              Dẫn đầu sản lượng (Top 1)
            </div>
            <div className="mt-2 text-lg font-extrabold text-slate-900 truncate">
              {stats.topStaff ? stats.topStaff.staff.full_name : "Chưa có dữ liệu"}
            </div>
            <div className="mt-1 flex items-center gap-2">
              {stats.topStaff && (
                <>
                  <Badge variant="success">{formatNumber(stats.topStaff.total)}</Badge>
                  <Badge variant="navy">{TEAM_LABELS[stats.topStaff.staff.team_code]}</Badge>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">
              Tổng sản lượng theo từng Ca
            </div>
            <div className="space-y-1.5">
              {TEAM_CODES.map((tc) => (
                <div key={tc} className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">{TEAM_LABELS[tc]}</span>
                  <span className="font-extrabold text-[#0F295C]">{formatNumber(stats.teamTotals[tc])}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top 12 nhân sự dẫn đầu sản lượng</CardTitle>
            <CardDescription>Xếp hạng từ cao xuống thấp theo kỳ đang lọc</CardDescription>
          </CardHeader>
          <CardContent className="h-80 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topRankingChartData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={135}
                  tick={{ fontSize: 11, fill: "#0F172A", fontWeight: 600 }}
                />
                <Tooltip
                  formatter={(value: number) => [formatNumber(value), "Sản lượng"]}
                  contentStyle={{ borderRadius: 12, borderColor: "#CBD5E1" }}
                />
                <Bar dataKey="total" fill="#1D63DC" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">So sánh sản lượng theo Tháng & Ca (Ca 1 / Ca 2 / Ca 3)</CardTitle>
            <CardDescription>Diễn biến tổng sản lượng các ca trong chu kỳ đang xem</CardDescription>
          </CardHeader>
          <CardContent className="h-80 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.monthlyTotals}
                margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
                <Tooltip
                  formatter={(value: number, name: string) => [formatNumber(value), name]}
                  contentStyle={{ borderRadius: 12, borderColor: "#CBD5E1" }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="CA_1" name="Ca 1" fill="#1D63DC" radius={[4, 4, 0, 0]} />
                <Bar dataKey="CA_2" name="Ca 2" fill="#0F8C8C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="CA_3" name="Ca 3" fill="#0F295C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Staff Productivity Table */}
      <Card>
        <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
          <div>
            <CardTitle>Bảng tổng hợp sản lượng nhân sự ({filteredTableRows.length})</CardTitle>
            <CardDescription>Chi tiết từng tháng trong kỳ và tổng sản lượng lũy kế</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm họ tên..."
                className="min-h-10 w-48 sm:w-56 rounded-xl border border-slate-300 pl-9 pr-3 text-xs font-medium"
              />
            </div>

            <div className="flex items-center gap-1">
              {(["ALL", ...TEAM_CODES] as const).map((tc) => (
                <button
                  key={tc}
                  type="button"
                  onClick={() => setTeamFilter(tc)}
                  className={cn(
                    "min-h-10 rounded-xl px-3 text-xs font-bold border cursor-pointer",
                    teamFilter === tc
                      ? "bg-[#0F295C] text-white border-[#0F295C]"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  )}
                >
                  {tc === "ALL" ? "Tất cả" : TEAM_LABELS[tc]}
                </button>
              ))}
            </div>

            <Button variant="outline" size="sm" onClick={() => setSortDesc((v) => !v)}>
              <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
              {sortDesc ? "Cao → Thấp" : "Thấp → Cao"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div
            tabIndex={0}
            role="region"
            aria-label="Bảng chi tiết sản lượng theo nhân sự"
            className="rtg-table-wrapper max-h-[540px]"
          >
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <th className="py-3 px-3 border-b border-slate-200 w-12">STT</th>
                  <th className="py-3 px-3 border-b border-slate-200 min-w-44">Họ và tên</th>
                  <th className="py-3 px-3 border-b border-slate-200 w-20">Ca</th>
                  {activeMonths.map((m) => (
                    <th key={`${m.year}-${m.month}`} className="py-3 px-3 border-b border-slate-200 text-right min-w-20">
                      {m.label}
                    </th>
                  ))}
                  <th className="py-3 px-3 border-b border-slate-200 text-right min-w-28 bg-blue-50/70 text-[#0F295C]">
                    Tổng kỳ
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTableRows.map((row, idx) => (
                  <tr key={row.staff.id} className="hover:bg-blue-50/40">
                    <td className="py-2.5 px-3 font-semibold text-slate-500">{idx + 1}</td>
                    <th className="py-2.5 px-3 font-bold text-slate-900 bg-white whitespace-nowrap">
                      {row.staff.full_name}
                    </th>
                    <td className="py-2.5 px-3">
                      <Badge variant="muted">{TEAM_LABELS[row.staff.team_code]}</Badge>
                    </td>
                    {activeMonths.map((m) => {
                      const key = `${m.year}-${String(m.month).padStart(2, "0")}`;
                      const v = row.monthlyValues[key] ?? 0;
                      return (
                        <td key={key} className="py-2.5 px-3 text-right tabular-nums text-slate-700">
                          {v > 0 ? formatNumber(v) : <span className="text-slate-300">—</span>}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-right font-extrabold tabular-nums text-[#0F295C] bg-blue-50/30">
                      {formatNumber(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* =================================================================== */}
      {/* MODAL: AI OCR UPLOAD & KEEP-MAX DIFF PREVIEW                        */}
      {/* =================================================================== */}
      <ModalDialog
        open={ocrOpen}
        onClose={() => setOcrOpen(false)}
        title="Cập nhật sản lượng từ ảnh bảng tuần (AI OCR)"
        description="Hệ thống tự động giữ giá trị lớn nhất MAX trong cùng 1 tháng — không bao giờ ghi đè giảm sản lượng nếu lỡ tải nhầm ảnh tuần cũ."
        className="w-[min(96vw,60rem)]"
      >
        <div className="space-y-4">
          {/* Month/Year Selector + Image Upload */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <div>
              <label htmlFor="ocr-month" className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Tháng áp dụng
              </label>
              <select
                id="ocr-month"
                value={ocrMonth}
                onChange={(e) => {
                  const m = Number(e.target.value);
                  setOcrMonth(m);
                  if (rawOcrRows.length > 0) rebuildPreview(rawOcrRows, ocrYear, m);
                }}
                className="w-full min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ocr-year" className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Năm áp dụng
              </label>
              <select
                id="ocr-year"
                value={ocrYear}
                onChange={(e) => {
                  const y = Number(e.target.value);
                  setOcrYear(y);
                  if (rawOcrRows.length > 0) rebuildPreview(rawOcrRows, y, ocrMonth);
                }}
                className="w-full min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold"
              >
                {[2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>
                    Năm {y}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleSelectOcrFile}
              />
              <Button
                variant="outline"
                className="w-full"
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {ocrImageFile ? "Đổi ảnh khác" : "Chọn / Chụp ảnh"}
              </Button>
            </div>
          </div>

          {/* Selected Image Preview + Action Buttons */}
          {ocrImagePreviewUrl && (
            <div className="flex flex-col sm:flex-row items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50/40 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ocrImagePreviewUrl}
                alt="Ảnh bảng sản lượng đã chọn"
                className="h-24 w-36 object-cover rounded-xl border border-slate-200 bg-white"
              />
              <div className="flex-1 text-center sm:text-left">
                <p className="text-sm font-bold text-slate-900 truncate">{ocrImageFile?.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bấm nút bên cạnh để Gemini Vision trích xuất tự động danh sách nhân sự & sản lượng.
                </p>
              </div>
              <Button onClick={() => void handleRunGeminiOcr()} disabled={ocrLoading}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {ocrLoading ? "AI đang đọc ảnh..." : "Trích xuất bằng AI OCR"}
              </Button>
            </div>
          )}

          {/* Quick Simulation Buttons for testing Keep-MAX without an API key */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">Kiểm thử nhanh Keep-MAX (không cần ảnh thật):</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSimulateWeeklyOcr("week2_higher")}
            >
              Giả lập ảnh Tuần mới (số tăng)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSimulateWeeklyOcr("week1_lower_mix")}
            >
              Giả lập ảnh hỗn hợp (có số nhỏ hơn + tên mờ)
            </Button>
          </div>

          {ocrError && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-800 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
              <span>{ocrError}</span>
            </div>
          )}

          {ocrSourceInfo && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-900">
              {ocrSourceInfo}
            </div>
          )}

          {/* Keep-MAX Comparison Preview Table */}
          {previewRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5">
                  ● Xanh lá: Tăng số liệu mới
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 text-slate-700 px-2.5 py-0.5">
                  ● Xám: Giữ MAX cũ (lớn hơn ảnh mới)
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5">
                  ● Vàng: Chưa khớp rõ (chọn lại nhân sự)
                </span>
              </div>

              <div className="max-h-80 overflow-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-bold text-slate-600 sticky top-0 z-10">
                    <tr>
                      <th className="p-2.5">Tên AI đọc được</th>
                      <th className="p-2.5 min-w-44">Khớp nhân sự hệ thống</th>
                      <th className="p-2.5 text-right">Đang lưu T{ocrMonth}</th>
                      <th className="p-2.5 text-right">Ảnh mới</th>
                      <th className="p-2.5 text-right">Giá trị sẽ lưu</th>
                      <th className="p-2.5 text-center">Trạng thái</th>
                      <th className="p-2.5 text-center">Ghi đè</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.map((row) => (
                      <tr
                        key={row.rowKey}
                        className={cn(
                          row.status === "increased" && "bg-emerald-50/70",
                          row.status === "kept_max" && "bg-slate-50/90",
                          row.status === "unmatched" && "bg-amber-50/80",
                          row.status === "manual_override" && "bg-blue-50/70"
                        )}
                      >
                        <td className="p-2.5 font-semibold text-slate-800">
                          <div>{row.ocr_name}</div>
                          {row.raw_note && <div className="text-[10px] text-slate-500">{row.raw_note}</div>}
                        </td>
                        <td className="p-2.5">
                          <select
                            aria-label={`Chọn nhân sự khớp cho ${row.ocr_name}`}
                            value={row.matched_staff_id ?? ""}
                            onChange={(e) => handlePreviewStaffRemap(row.rowKey, e.target.value)}
                            className={cn(
                              "w-full min-h-8 rounded-lg border px-2 text-xs font-bold",
                              row.matched_staff_id
                                ? "border-slate-300 bg-white text-slate-900"
                                : "border-amber-400 bg-amber-100/70 text-amber-950"
                            )}
                          >
                            <option value="">— Chưa khớp (chọn nhân sự) —</option>
                            {staff
                              .filter((s) => s.is_active)
                              .sort((a, b) => a.full_name.localeCompare(b.full_name, "vi"))
                              .map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.full_name} ({TEAM_LABELS[s.team_code]})
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="p-2.5 text-right tabular-nums font-semibold text-slate-600">
                          {formatNumber(row.existing_value)}
                        </td>
                        <td className="p-2.5 text-right">
                          <input
                            type="number"
                            min={0}
                            value={row.ocr_value}
                            onChange={(e) => handleEditOcrValue(row.rowKey, Number(e.target.value))}
                            className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs font-bold tabular-nums"
                          />
                        </td>
                        <td className="p-2.5 text-right tabular-nums font-extrabold text-[#0F295C]">
                          {formatNumber(row.final_value)}
                        </td>
                        <td className="p-2.5 text-center">
                          {row.status === "increased" && <Badge variant="success">Tăng mới</Badge>}
                          {row.status === "kept_max" && <Badge variant="muted">Giữ MAX cũ</Badge>}
                          {row.status === "unmatched" && <Badge variant="warning">Chưa khớp</Badge>}
                          {row.status === "manual_override" && <Badge variant="default">Ghi đè tay</Badge>}
                        </td>
                        <td className="p-2.5 text-center">
                          <input
                            type="checkbox"
                            disabled={!row.matched_staff_id}
                            checked={row.manual_override}
                            onChange={() => handleToggleManualOverride(row.rowKey)}
                            title="Cho phép ghi đè thủ công kể cả khi số mới nhỏ hơn số cũ"
                            className="h-4 w-4 rounded text-blue-600 cursor-pointer"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setOcrOpen(false)}>
                  Hủy
                </Button>
                <Button onClick={() => void handleCommitOcrBatch()} disabled={savingBatch}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {savingBatch
                    ? "Đang lưu..."
                    : `Lưu vào Tháng ${ocrMonth}/${ocrYear} (${
                        previewRows.filter((r) => r.include && r.matched_staff_id).length
                      } dòng)`}
                </Button>
              </div>
            </div>
          )}
        </div>
      </ModalDialog>

      {/* =================================================================== */}
      {/* MODAL: LỊCH SỬ UPLOAD & HOÀN TÁC (UNDO SNAPSHOT)                    */}
      {/* =================================================================== */}
      <ModalDialog
        open={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        title="Lịch sử cập nhật sản lượng & Hoàn tác"
        description="Mỗi lần lưu AI OCR đều chụp lại bản sao dữ liệu trước đó để có thể hoàn tác an toàn."
      >
        {productivityBatches.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            Chưa có đợt tải ảnh AI OCR nào được lưu.
          </p>
        ) : (
          <div className="space-y-2.5">
            {productivityBatches.map((batch) => (
              <div
                key={batch.id}
                className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Tháng {batch.month}/{batch.year} • {batch.raw_ocr_json.length} dòng OCR
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Lưu lúc: {new Date(batch.created_at).toLocaleString("vi-VN")}
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await undoProductivityBatch(batch.id);
                    showToast(`Đã hoàn tác đợt nhập Tháng ${batch.month}/${batch.year}.`);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Hoàn tác
                </Button>
              </div>
            ))}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

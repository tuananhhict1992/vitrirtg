"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  ArrowUpDown,
  Award,
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  Download,
  History,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import {
  aggregateProductivityForMonths,
  buildProductivityMergePreview,
  formatFiscalYearLabel,
  getCurrentFiscalYear,
  getFiscalMonthsForPeriod,
  PRODUCTIVITY_METRIC_LABELS,
  TEAM_CODES,
  TEAM_LABELS,
  type FiscalHalf,
  type FiscalQuarter,
  type StatsPeriodMode,
} from "@/lib/domain";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  extractProductivityFromImage,
  getSavedCustomGeminiKey,
  resolveGeminiApiKey,
  saveCustomGeminiKey,
  type OcrTargetMode,
} from "@/lib/ocr-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModalDialog } from "@/components/ui/dialog";
import type { OcrExtractedRow, ProductivityMetric, ProductivityPreviewRow, TeamCode } from "@/types/rtg";

function formatNumber(n: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(n));
}

function formatDecimal(n: number): string {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(n);
}

interface QueuedOcrImage {
  id: string;
  file: File;
  previewUrl: string;
  status: "pending" | "processing" | "done" | "error";
  rowCount?: number;
  errorMessage?: string;
}

const METRIC_BUTTONS: Array<{
  id: ProductivityMetric;
  label: string;
  shortLabel: string;
  icon: typeof Layers;
  activeClass: string;
}> = [
  {
    id: "total",
    label: "Sản lượng Tổng",
    shortLabel: "Tổng",
    icon: Layers,
    activeClass: "bg-[#0F295C] text-white border-[#0F295C] shadow-sm",
  },
  {
    id: "lift",
    label: "Sản lượng Nâng hạ",
    shortLabel: "Nâng hạ",
    icon: TrendingUp,
    activeClass: "bg-blue-600 text-white border-blue-600 shadow-sm",
  },
  {
    id: "shifting",
    label: "Sản lượng Đảo chuyển",
    shortLabel: "Đảo chuyển",
    icon: ArrowUpDown,
    activeClass: "bg-teal-600 text-white border-teal-600 shadow-sm",
  },
];

export default function SanLuongPage() {
  const {
    staff,
    shifts,
    monthlyProductivity,
    productivityBatches,
    commitProductivityBatch,
    undoProductivityBatch,
    session,
  } = useRtgStore();

  const currentFY = useMemo(() => getCurrentFiscalYear(new Date()), []);
  const [activeMetric, setActiveMetric] = useState<ProductivityMetric>("total");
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
  const [sortBy, setSortBy] = useState<"total" | "dailyAverage">("total");
  const [sortDesc, setSortDesc] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // OCR Modal state (supports multiple images at once!)
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrYear, setOcrYear] = useState<number>(new Date().getFullYear());
  const [ocrMonth, setOcrMonth] = useState<number>(new Date().getMonth() + 1);
  const [ocrTargetMode, setOcrTargetMode] = useState<OcrTargetMode>("auto");
  const [ocrImages, setOcrImages] = useState<QueuedOcrImage[]>([]);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrStage, setOcrStage] = useState<string>("");
  const [ocrSeconds, setOcrSeconds] = useState<number>(0);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrSourceInfo, setOcrSourceInfo] = useState<string | null>(null);
  const [customApiKey, setCustomApiKey] = useState<string>(() => getSavedCustomGeminiKey());
  const [showApiKeyConfig, setShowApiKeyConfig] = useState<boolean>(() => !resolveGeminiApiKey());
  const [rawOcrRows, setRawOcrRows] = useState<OcrExtractedRow[]>([]);
  const [previewRows, setPreviewRows] = useState<ProductivityPreviewRow[]>([]);
  const [savingBatch, setSavingBatch] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Elapsed timer while AI OCR is running
  useEffect(() => {
    if (!ocrLoading) {
      setOcrSeconds(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setOcrSeconds(Math.round((Date.now() - start) / 100) / 10);
    }, 100);
    return () => window.clearInterval(id);
  }, [ocrLoading]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3800);
  }

  const fiscalYearAllMonths = useMemo(
    () => getFiscalMonthsForPeriod({ fiscalYear, mode: "year" }),
    [fiscalYear]
  );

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

  const stats = useMemo(
    () => aggregateProductivityForMonths(staff, monthlyProductivity, activeMonths, teamFilter, activeMetric, shifts),
    [staff, monthlyProductivity, activeMonths, teamFilter, activeMetric, shifts]
  );

  const filteredTableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = stats.rows.filter((r) => (!q ? true : r.staff.full_name.toLowerCase().includes(q)));
    const factor = sortDesc ? -1 : 1;
    return [...list].sort((a, b) => {
      if (sortBy === "dailyAverage") {
        const av = a.dailyAverage ?? -1;
        const bv = b.dailyAverage ?? -1;
        if (av !== bv) return (av - bv) * factor;
      } else if (a.total !== b.total) {
        return (a.total - b.total) * factor;
      }
      return a.staff.full_name.localeCompare(b.staff.full_name, "vi");
    });
  }, [stats.rows, searchQuery, sortBy, sortDesc]);

  const topRankingChartData = useMemo(
    () =>
      stats.rows.slice(0, 12).map((r) => ({
        name: r.staff.full_name,
        total: r.total,
        team: TEAM_LABELS[r.staff.team_code],
      })),
    [stats.rows]
  );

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

  function handleSelectOcrFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const added: QueuedOcrImage[] = files.map((file, idx) => ({
      id: `img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      status: "pending",
    }));

    setOcrImages((prev) => [...prev, ...added]);
    setOcrError(null);
    e.target.value = "";
  }

  function handleRemoveOcrImage(id: string) {
    setOcrImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  function handleClearAllOcrImages() {
    setOcrImages((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
    setPreviewRows([]);
    setRawOcrRows([]);
    setOcrSourceInfo(null);
    setOcrError(null);
  }

  async function handleRunGeminiOcr() {
    if (ocrImages.length === 0) return;
    setOcrLoading(true);
    setOcrError(null);
    setOcrSourceInfo(null);

    const startedAt = Date.now();
    const totalCount = ocrImages.length;
    setOcrImages((prev) => prev.map((img) => ({ ...img, status: "processing", errorMessage: undefined })));
    setOcrStage(`Đang đọc song song ${totalCount} ảnh bằng Gemini Vision...`);

    const allExtractedRows: OcrExtractedRow[] = [];
    let detectedYear: number | null = null;
    let detectedMonth: number | null = null;
    let lastModelUsed = "gemini-3.5-flash-lite";
    let completedCount = 0;
    const failedMessages: string[] = [];

    // Run up to 3 images concurrently for high speed while avoiding rate-limit spikes
    const CONCURRENCY = 3;
    let cursor = 0;

    async function worker() {
      while (cursor < ocrImages.length) {
        const currentIndex = cursor++;
        const item = ocrImages[currentIndex];
        try {
          const data = await extractProductivityFromImage(
            item.file,
            ocrTargetMode,
            customApiKey
          );
          allExtractedRows.push(...data.rows);
          if (data.detected_year && !detectedYear) detectedYear = data.detected_year;
          if (data.detected_month && !detectedMonth) detectedMonth = data.detected_month;
          if (data.model_used) lastModelUsed = data.model_used;

          completedCount++;
          setOcrStage(`Đã xử lý ${completedCount}/${totalCount} ảnh...`);
          setOcrImages((prev) =>
            prev.map((x) =>
              x.id === item.id ? { ...x, status: "done", rowCount: data.rows.length } : x
            )
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Lỗi đọc ảnh";
          failedMessages.push(`Ảnh ${currentIndex + 1} (${item.file.name}): ${msg}`);
          completedCount++;
          setOcrStage(`Đã xử lý ${completedCount}/${totalCount} ảnh...`);
          setOcrImages((prev) =>
            prev.map((x) =>
              x.id === item.id ? { ...x, status: "error", errorMessage: msg } : x
            )
          );
        }
      }
    }

    try {
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, ocrImages.length) }, () => worker())
      );

      if (failedMessages.length > 0) {
        setOcrError(failedMessages.join(" • "));
        if (failedMessages.some((m) => /GEMINI_API_KEY|khóa API/i.test(m))) {
          setShowApiKeyConfig(true);
        }
      }

      if (allExtractedRows.length === 0) {
        if (failedMessages.length === 0) {
          setOcrError(
            "AI đã đọc ảnh nhưng không tìm thấy dòng họ tên & sản lượng nào. Hãy thử chụp rõ và thẳng hơn phần bảng số liệu."
          );
        }
        return;
      }

      const targetYear = detectedYear ?? ocrYear;
      const targetMonth = detectedMonth ?? ocrMonth;
      setOcrYear(targetYear);
      setOcrMonth(targetMonth);
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      setOcrSourceInfo(
        `Đã đọc ${totalCount - failedMessages.length}/${totalCount} ảnh (${allExtractedRows.length} dòng trích xuất, tự gộp trùng theo MAX) trong ${elapsedSec}s • Model: ${lastModelUsed}`
      );
      setRawOcrRows(allExtractedRows);
      rebuildPreview(allExtractedRows, targetYear, targetMonth);
    } finally {
      setOcrLoading(false);
      setOcrStage("");
    }
  }

  function recomputeRowStatus(row: ProductivityPreviewRow): ProductivityPreviewRow {
    if (!row.matched_staff_id) {
      return {
        ...row,
        final_value: row.ocr_value,
        final_lift_value: row.ocr_lift_value,
        final_shifting_value: row.ocr_shifting_value,
        status: "unmatched",
      };
    }
    const finalTotal = row.manual_override
      ? row.ocr_value
      : Math.max(row.existing_value, row.ocr_value);
    const finalLift = row.manual_override
      ? row.ocr_lift_value
      : Math.max(row.existing_lift_value, row.ocr_lift_value);
    const finalShift = row.manual_override
      ? row.ocr_shifting_value
      : Math.max(row.existing_shifting_value, row.ocr_shifting_value);

    const anyInc =
      row.ocr_value > row.existing_value ||
      row.ocr_lift_value > row.existing_lift_value ||
      row.ocr_shifting_value > row.existing_shifting_value;

    return {
      ...row,
      final_value: finalTotal,
      final_lift_value: finalLift,
      final_shifting_value: finalShift,
      status: row.manual_override ? "manual_override" : anyInc ? "increased" : "kept_max",
    };
  }

  function handlePreviewStaffRemap(rowKey: string, newStaffId: string) {
    const found = staff.find((s) => s.id === newStaffId) ?? null;
    const existingRec = monthlyProductivity.find(
      (r) => r.year === ocrYear && r.month === ocrMonth && r.staff_id === newStaffId
    );

    setPreviewRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        if (!found) {
          return recomputeRowStatus({
            ...row,
            matched_staff_id: null,
            matched_staff_name: null,
            matched_team_code: null,
            existing_value: 0,
            existing_lift_value: 0,
            existing_shifting_value: 0,
            include: false,
          });
        }
        return recomputeRowStatus({
          ...row,
          matched_staff_id: found.id,
          matched_staff_name: found.full_name,
          matched_team_code: found.team_code,
          existing_value: Number(existingRec?.productivity_value) || 0,
          existing_lift_value: Number(existingRec?.lift_value) || 0,
          existing_shifting_value: Number(existingRec?.shifting_value) || 0,
          include: true,
        });
      })
    );
  }

  function handleToggleManualOverride(rowKey: string) {
    setPreviewRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey || !row.matched_staff_id) return row;
        return recomputeRowStatus({ ...row, manual_override: !row.manual_override });
      })
    );
  }

  function handleEditOcrMetricValue(
    rowKey: string,
    field: "ocr_value" | "ocr_lift_value" | "ocr_shifting_value",
    nextVal: number
  ) {
    const safeVal = Math.max(0, Number.isFinite(nextVal) ? nextVal : 0);
    setPreviewRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        return recomputeRowStatus({ ...row, [field]: safeVal });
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
      if (ocrImages.length > 0 && session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const uploadedPaths: string[] = [];
          for (const item of ocrImages) {
            const path = `${ocrYear}/${String(ocrMonth).padStart(2, "0")}/${Date.now()}_${item.file.name}`;
            const { error } = await supabase.storage.from("rtg-ops-ocr").upload(path, item.file);
            if (!error) uploadedPaths.push(path);
          }
          if (uploadedPaths.length > 0) storagePath = uploadedPaths.join(",");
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
      handleClearAllOcrImages();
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
        "Loại sản lượng": PRODUCTIVITY_METRIC_LABELS[activeMetric],
      };
      for (const m of activeMonths) {
        const key = `${m.year}-${String(m.month).padStart(2, "0")}`;
        obj[m.label] = row.monthlyValues[key] ?? 0;
      }
      obj[`Tổng ${PRODUCTIVITY_METRIC_LABELS[activeMetric]}`] = row.total;
      obj["Số ngày công (Trực + Đ.C/T.C)"] = row.workdays;
      obj["Số ca Đ.C/T.C"] = row.swappedDays;
      obj["Số ca Nghỉ"] = row.absentDays;
      obj["TB sản lượng / ngày"] = row.dailyAverage ?? 0;
      return obj;
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "SanLuongRTG");
    XLSX.writeFile(wb, `SanLuong_${activeMetric}_RTG_FY${fiscalYear}_${periodMode}.xlsx`);
  }

  const activeBarColor =
    activeMetric === "lift" ? "#1D63DC" : activeMetric === "shifting" ? "#0F8C8C" : "#0F295C";

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F295C] tracking-tight flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-teal-600 shrink-0" aria-hidden="true" />
            THỐNG KÊ SẢN LƯỢNG
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Badge variant="success">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Giữ số liệu lớn nhất trong tháng (Keep MAX)
            </Badge>
            {stats.latestMonthWithData && (
              <span className="text-xs font-semibold text-slate-500">
                Cập nhật đến{" "}
                <strong className="text-[#0F295C]">{stats.latestMonthWithData.fullLabel}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="default" onClick={() => setOcrOpen(true)}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            Tải ảnh sản lượng (AI OCR)
          </Button>
          <Button variant="outline" size="sm" onClick={() => setHistoryModalOpen(true)}>
            <History className="h-4 w-4" aria-hidden="true" />
            Lịch sử ({productivityBatches.length})
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Xuất Excel
          </Button>
        </div>
      </div>

      {/* 3 Metric Switcher Buttons: Sản lượng Tổng / Sản lượng Nâng hạ / Sản lượng Đảo chuyển */}
      <div
        role="tablist"
        aria-label="Chọn loại sản lượng thống kê"
        className="grid grid-cols-3 gap-2 sm:gap-3"
      >
        {METRIC_BUTTONS.map((btn) => {
          const Icon = btn.icon;
          const selected = activeMetric === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveMetric(btn.id)}
              className={cn(
                "min-h-12 sm:min-h-13 rounded-2xl border-2 px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer",
                selected
                  ? btn.activeClass
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{btn.label}</span>
              <span className="sm:hidden">{btn.shortLabel}</span>
            </button>
          );
        })}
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
        <CardContent className="p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Chu kỳ năm:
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

            <div
              role="tablist"
              aria-label="Chế độ lọc kỳ thống kê"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl"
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
                    "rtg-tab min-h-9 rounded-lg px-2.5 text-xs font-bold transition-all cursor-pointer",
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
              {PRODUCTIVITY_METRIC_LABELS[activeMetric]}
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight">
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
              Bình quân / nhân sự &amp; ngày công
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#0F295C]">
              {formatNumber(stats.averagePerStaff)}
            </div>
            <div className="mt-1 text-xs font-semibold text-slate-600">
              TB / ngày công:{" "}
              <strong className="text-blue-700">
                {stats.averageDailyPerStaff !== null ? formatDecimal(stats.averageDailyPerStaff) : "Chưa có dữ liệu công"}
              </strong>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5">
            <div className="text-xs font-bold uppercase tracking-wide text-amber-700 flex items-center gap-1.5">
              <Award className="h-4 w-4" aria-hidden="true" />
              Dẫn đầu ({PRODUCTIVITY_METRIC_LABELS[activeMetric]})
            </div>
            <div className="mt-2 text-base sm:text-lg font-extrabold text-slate-900 leading-snug break-words">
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
              Theo từng Ca ({PRODUCTIVITY_METRIC_LABELS[activeMetric]})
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
            <CardTitle className="text-base">
              Top 12 nhân sự — {PRODUCTIVITY_METRIC_LABELS[activeMetric]}
            </CardTitle>
            <CardDescription>Xếp hạng từ cao xuống thấp theo kỳ đang lọc</CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            {topRankingChartData.length === 0 ? (
              <div className="py-10 text-center text-sm font-medium text-slate-500">
                Chưa có dữ liệu sản lượng trong kỳ này.
              </div>
            ) : (
              <>
                {/* Mobile Portrait View (< md): Full 12 names + proportional bars, ZERO skipped or clipped names */}
                <div className="md:hidden space-y-2.5">
                  {(() => {
                    const maxVal = Math.max(...topRankingChartData.map((d) => d.total), 1);
                    return topRankingChartData.map((item, idx) => {
                      const pct = Math.max(4, Math.round((item.total / maxVal) * 100));
                      return (
                        <div key={`${item.name}-${idx}`} className="space-y-1">
                          <div className="flex items-start justify-between gap-2 text-xs">
                            <div className="flex items-start gap-1.5 min-w-0">
                              <span
                                className={cn(
                                  "inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-[11px] font-extrabold shrink-0",
                                  idx === 0
                                    ? "bg-amber-400 text-slate-950"
                                    : idx < 3
                                    ? "bg-[#0F295C] text-white"
                                    : "bg-slate-100 text-slate-700"
                                )}
                              >
                                {idx + 1}
                              </span>
                              <span className="font-bold text-slate-950 leading-snug break-words">
                                {item.name}
                              </span>
                              <span className="text-[10.5px] font-semibold text-slate-500 shrink-0 mt-0.5">
                                ({item.team})
                              </span>
                            </div>
                            <span className="font-extrabold text-[#0F295C] tabular-nums shrink-0">
                              {formatNumber(item.total)}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: activeBarColor }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>

                {/* Tablet / PC View (md+): Recharts BarChart with interval={0} & wide YAxis so all 12 names show in full */}
                <div className="hidden md:block h-[400px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={topRankingChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" tick={{ fontSize: 11, fill: "#475569" }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        interval={0}
                        width={165}
                        tick={{ fontSize: 12, fill: "#0F172A", fontWeight: 600 }}
                      />
                      <Tooltip
                        formatter={(value: number) => [formatNumber(value), PRODUCTIVITY_METRIC_LABELS[activeMetric]]}
                        contentStyle={{ borderRadius: 12, borderColor: "#CBD5E1" }}
                      />
                      <Bar dataKey="total" fill={activeBarColor} radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              So sánh theo Tháng & Ca — {PRODUCTIVITY_METRIC_LABELS[activeMetric]}
            </CardTitle>
            <CardDescription>Diễn biến sản lượng 3 ca trong chu kỳ đang xem</CardDescription>
          </CardHeader>
          <CardContent className="h-72 sm:h-80 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.monthlyTotals} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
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
            <CardTitle>
              Bảng chi tiết {PRODUCTIVITY_METRIC_LABELS[activeMetric]} ({filteredTableRows.length})
            </CardTitle>
            <CardDescription>Số liệu từng tháng trong kỳ và tổng lũy kế</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm họ tên..."
                className="min-h-10 w-full sm:w-52 rounded-xl border border-slate-300 pl-9 pr-3 text-sm font-medium"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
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

            <Button
              variant={sortBy === "dailyAverage" ? "default" : "outline"}
              size="sm"
              onClick={() => setSortBy((prev) => (prev === "total" ? "dailyAverage" : "total"))}
            >
              {sortBy === "dailyAverage" ? "Xếp theo TB/ngày" : "Xếp theo Tổng kỳ"}
            </Button>

            <Button variant="outline" size="sm" onClick={() => setSortDesc((v) => !v)}>
              <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
              {sortDesc ? "Cao → Thấp" : "Thấp → Cao"}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {/* Portrait Mobile View (< md): Compact zero-horizontal-scroll cards, ZERO text truncation */}
          <div className="md:hidden divide-y divide-slate-200">
            {filteredTableRows.map((row, idx) => (
              <div key={row.staff.id} className="p-3 space-y-1.5 bg-white">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <span className="text-xs font-bold text-slate-400">{idx + 1}.</span>
                    <span className="text-sm font-extrabold text-slate-950 leading-snug break-words">
                      {row.staff.full_name}
                    </span>
                    <Badge variant="muted">{TEAM_LABELS[row.staff.team_code]}</Badge>
                  </div>
                  <span className="text-sm font-extrabold text-[#0F295C] tabular-nums shrink-0">
                    {formatNumber(row.total)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 font-semibold tabular-nums">
                    Công: <strong className="text-slate-950">{row.workdays}</strong>
                    {row.swappedDays > 0 && (
                      <span className="text-indigo-700"> ({row.swappedDays} Đ.C/T.C)</span>
                    )}
                    {row.absentDays > 0 && (
                      <span className="text-red-700"> • {row.absentDays} nghỉ</span>
                    )}
                  </span>
                  <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-extrabold text-[#0F295C] tabular-nums">
                    TB/ngày: {row.dailyAverage !== null ? formatDecimal(row.dailyAverage) : "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Tablet / PC Full Spreadsheet Table (md+) */}
          <div
            tabIndex={0}
            role="region"
            aria-label="Bảng chi tiết sản lượng theo nhân sự"
            className="hidden md:block rtg-table-wrapper max-h-[540px]"
          >
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <th className="py-3 px-3 border-b border-slate-200 w-12">STT</th>
                  <th className="py-3 px-3 border-b border-slate-200 min-w-40">Họ và tên</th>
                  <th className="py-3 px-3 border-b border-slate-200 w-20">Ca</th>
                  {activeMonths.map((m) => (
                    <th key={`${m.year}-${m.month}`} className="py-3 px-3 border-b border-slate-200 text-right min-w-20">
                      {m.label}
                    </th>
                  ))}
                  <th className="py-3 px-3 border-b border-slate-200 text-right min-w-24 bg-blue-50/70 text-[#0F295C]">
                    Tổng kỳ
                  </th>
                  <th className="py-3 px-3 border-b border-slate-200 text-right min-w-24 bg-slate-100/80 text-slate-800">
                    Số công
                  </th>
                  <th className="py-3 px-3 border-b border-slate-200 text-right min-w-28 bg-emerald-50/70 text-emerald-900">
                    TB / ngày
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
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-800 bg-slate-50/60">
                      <span className="font-extrabold">{row.workdays}</span>
                      {row.swappedDays > 0 && (
                        <span className="block text-[10px] font-semibold text-indigo-700">
                          ({row.swappedDays} Đ.C/T.C)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-extrabold tabular-nums text-emerald-800 bg-emerald-50/30">
                      {row.dailyAverage !== null ? formatDecimal(row.dailyAverage) : <span className="text-slate-300">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* =================================================================== */}
      {/* MODAL: AI OCR UPLOAD & KEEP-MAX DIFF PREVIEW (3 METRICS)            */}
      {/* =================================================================== */}
      <ModalDialog
        open={ocrOpen}
        onClose={() => setOcrOpen(false)}
        title="Cập nhật sản lượng từ ảnh bảng tuần (AI OCR)"
        description="Hệ thống tự động trích xuất nhanh và giữ giá trị lớn nhất MAX trong cùng 1 tháng cho từng chỉ số Tổng, Nâng hạ và Đảo chuyển."
        className="w-[min(96vw,64rem)]"
      >
        <div className="space-y-4">
          {/* Month/Year + Target Metric + Image Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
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

            <div>
              <label htmlFor="ocr-target" className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Loại bảng trong ảnh
              </label>
              <select
                id="ocr-target"
                value={ocrTargetMode}
                onChange={(e) => setOcrTargetMode(e.target.value as OcrTargetMode)}
                className="w-full min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-[#0F295C]"
              >
                <option value="auto">Tự đọc cả 3 cột (Tổng / Nâng hạ / Đảo)</option>
                <option value="total">Chỉ Sản lượng Tổng</option>
                <option value="lift">Chỉ Sản lượng Nâng hạ</option>
                <option value="shifting">Chỉ Sản lượng Đảo chuyển</option>
              </select>
            </div>

            <div className="flex items-end">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleSelectOcrFiles}
              />
              <Button variant="outline" className="w-full" onClick={() => fileInputRef.current?.click()}>
                <Camera className="h-4 w-4" aria-hidden="true" />
                {ocrImages.length > 0 ? `Thêm ảnh (${ocrImages.length})` : "Chọn nhiều ảnh"}
              </Button>
            </div>
          </div>

          {/* Gemini API Key Status / Override */}
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-600">
                Trạng thái khóa Gemini OCR:{" "}
                {resolveGeminiApiKey(customApiKey) ? (
                  <strong className="text-emerald-700">Đã sẵn sàng</strong>
                ) : (
                  <strong className="text-amber-700">Chưa có khóa GEMINI_API_KEY</strong>
                )}
              </span>
              <button
                type="button"
                onClick={() => setShowApiKeyConfig((v) => !v)}
                className="font-bold text-blue-600 hover:underline cursor-pointer"
              >
                {showApiKeyConfig ? "Ẩn cấu hình khóa" : "Nhập / Đổi API Key"}
              </button>
            </div>
            {showApiKeyConfig && (
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="password"
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                  placeholder="Dán GEMINI_API_KEY (lấy tại aistudio.google.com/apikey)..."
                  className="flex-1 min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    saveCustomGeminiKey(customApiKey);
                    setOcrError(null);
                    setShowApiKeyConfig(false);
                    showToast("Đã lưu GEMINI_API_KEY trên trình duyệt này.");
                  }}
                >
                  Lưu khóa
                </Button>
              </div>
            )}
          </div>

          {/* Selected Multi-Image Queue + Run OCR Button */}
          {ocrImages.length > 0 && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#0F295C]">
                  Đã chọn {ocrImages.length} ảnh bảng sản lượng
                  {ocrLoading && ` — ${ocrStage} (${ocrSeconds.toFixed(1)}s)`}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={ocrLoading}
                    onClick={handleClearAllOcrImages}
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  >
                    Xóa tất cả ảnh
                  </Button>
                  <Button onClick={() => void handleRunGeminiOcr()} disabled={ocrLoading}>
                    {ocrLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    )}
                    {ocrLoading
                      ? `Đang đọc ${ocrImages.length} ảnh (${ocrSeconds.toFixed(1)}s)...`
                      : `Trích xuất ${ocrImages.length} ảnh (AI OCR)`}
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {ocrImages.map((item, idx) => (
                  <div
                    key={item.id}
                    className={cn(
                      "relative rounded-xl border bg-white p-1.5 space-y-1.5",
                      item.status === "done"
                        ? "border-emerald-300"
                        : item.status === "error"
                        ? "border-red-300"
                        : item.status === "processing"
                        ? "border-blue-400"
                        : "border-slate-200"
                    )}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-slate-100">
                      <img
                        src={item.previewUrl}
                        alt={`Ảnh ${idx + 1}: ${item.file.name}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        disabled={ocrLoading}
                        onClick={() => handleRemoveOcrImage(item.id)}
                        aria-label={`Gỡ ảnh ${idx + 1}`}
                        className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-red-600 cursor-pointer disabled:opacity-40"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-1 px-0.5">
                      <span className="text-[11px] font-bold text-slate-700 truncate">
                        Ảnh {idx + 1}
                      </span>
                      {item.status === "pending" && <Badge variant="muted">Chờ đọc</Badge>}
                      {item.status === "processing" && <Badge variant="default">Đang đọc</Badge>}
                      {item.status === "done" && (
                        <Badge variant="success">{item.rowCount ?? 0} dòng</Badge>
                      )}
                      {item.status === "error" && <Badge variant="danger">Lỗi</Badge>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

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

          {/* Keep-MAX Comparison Preview Table (Tổng / Nâng hạ / Đảo chuyển) */}
          {previewRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5">
                  ● Xanh lá: Tăng số liệu mới
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 text-slate-700 px-2.5 py-0.5">
                  ● Xám: Giữ MAX cũ
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5">
                  ● Vàng: Chưa khớp tên
                </span>
              </div>

              <div className="max-h-80 overflow-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-bold text-slate-600 sticky top-0 z-10">
                    <tr>
                      <th className="p-2.5">Tên AI đọc</th>
                      <th className="p-2.5 min-w-40">Nhân sự khớp</th>
                      <th className="p-2.5 text-right">Tổng (Lưu)</th>
                      <th className="p-2.5 text-right">Nâng hạ (Lưu)</th>
                      <th className="p-2.5 text-right">Đảo chuyển (Lưu)</th>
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
                        <td className="p-2.5 font-semibold text-slate-800 whitespace-nowrap">
                          {row.ocr_name}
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
                            <option value="">— Chọn nhân sự —</option>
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
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <div className="flex flex-col items-end gap-0.5">
                            <input
                              type="number"
                              min={0}
                              value={row.ocr_value}
                              onChange={(e) =>
                                handleEditOcrMetricValue(row.rowKey, "ocr_value", Number(e.target.value))
                              }
                              className="w-18 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs font-bold tabular-nums"
                            />
                            <span className="text-[10px] font-bold text-[#0F295C]">
                              → {formatNumber(row.final_value)}
                            </span>
                          </div>
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <div className="flex flex-col items-end gap-0.5">
                            <input
                              type="number"
                              min={0}
                              value={row.ocr_lift_value}
                              onChange={(e) =>
                                handleEditOcrMetricValue(row.rowKey, "ocr_lift_value", Number(e.target.value))
                              }
                              className="w-18 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs font-bold tabular-nums"
                            />
                            <span className="text-[10px] font-bold text-blue-700">
                              → {formatNumber(row.final_lift_value)}
                            </span>
                          </div>
                        </td>
                        <td className="p-2.5 text-right whitespace-nowrap">
                          <div className="flex flex-col items-end gap-0.5">
                            <input
                              type="number"
                              min={0}
                              value={row.ocr_shifting_value}
                              onChange={(e) =>
                                handleEditOcrMetricValue(
                                  row.rowKey,
                                  "ocr_shifting_value",
                                  Number(e.target.value)
                                )
                              }
                              className="w-18 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs font-bold tabular-nums"
                            />
                            <span className="text-[10px] font-bold text-teal-700">
                              → {formatNumber(row.final_shifting_value)}
                            </span>
                          </div>
                        </td>
                        <td className="p-2.5 text-center">
                          {row.status === "increased" && <Badge variant="success">Tăng mới</Badge>}
                          {row.status === "kept_max" && <Badge variant="muted">Giữ MAX</Badge>}
                          {row.status === "unmatched" && <Badge variant="warning">Chưa khớp</Badge>}
                          {row.status === "manual_override" && <Badge variant="default">Ghi đè</Badge>}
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
                    : `Lưu Tháng ${ocrMonth}/${ocrYear} (${
                        previewRows.filter((r) => r.include && r.matched_staff_id).length
                      } dòng)`}
                </Button>
              </div>
            </div>
          )}
        </div>
      </ModalDialog>

      {/* MODAL: LỊCH SỬ UPLOAD & HOÀN TÁC */}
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

"use client";

import React, { useMemo, useState } from "react";
import { AppLink as Link } from "@/lib/router";
import { ArrowRight, CalendarCheck2, Check, Container, Layers, Package } from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import { LINE_A_CODES, LINE_B_CODES } from "@/lib/domain";
import { getYardDensityTone, summarizeYardUploads } from "@/lib/yard-parser";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { YardVesselUploaderGrid } from "@/components/yard-vessel-uploader";
import { YardLineDetailModal } from "@/components/yard-line-detail-modal";
import type { YardViewFilter } from "@/types/rtg";

export default function DuLieuBaiPage() {
  const { yardUploads } = useRtgStore();
  const [viewFilter, setViewFilter] = useState<YardViewFilter>("combined");
  const [selectedLineCode, setSelectedLineCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  const summary = useMemo(
    () => summarizeYardUploads(yardUploads, viewFilter),
    [yardUploads, viewFilter]
  );

  const showSplitBadges =
    viewFilter === "combined" && summary.hasVessel1 && summary.hasVessel2;

  function renderLineButton(lineCode: string) {
    const info = summary.standardLines[lineCode] ?? {
      lineCode,
      vessel1Count: 0,
      vessel2Count: 0,
      totalCount: 0,
    };
    const count = info.totalCount;
    const tone = getYardDensityTone(count);

    return (
      <button
        key={lineCode}
        type="button"
        onClick={() => setSelectedLineCode(lineCode)}
        className={cn(
          "rounded-2xl border-2 p-3 text-left transition-all cursor-pointer flex items-center justify-between gap-2 active:scale-[0.99]",
          count === 0
            ? "border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-900"
            : tone === "high"
            ? "border-red-400 bg-red-50/90 hover:bg-red-100 text-slate-950 shadow-2xs"
            : tone === "medium"
            ? "border-amber-400 bg-amber-50/90 hover:bg-amber-100 text-slate-950 shadow-2xs"
            : "border-emerald-300 bg-emerald-50/80 hover:bg-emerald-100 text-slate-950 shadow-2xs"
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              "h-9 w-12 shrink-0 rounded-xl text-xs font-extrabold inline-flex items-center justify-center",
              count === 0
                ? "bg-slate-200 text-slate-700"
                : tone === "high"
                ? "bg-red-600 text-white"
                : tone === "medium"
                ? "bg-amber-500 text-slate-950"
                : "bg-blue-600 text-white"
            )}
          >
            {lineCode}
          </span>
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-extrabold text-slate-950 tabular-nums">
              {count} <span className="text-xs font-bold text-slate-600">cont</span>
            </div>
            {showSplitBadges && count > 0 && (
              <div className="flex items-center gap-1 mt-0.5 text-[11px] font-bold">
                <span className="rounded bg-sky-100 border border-sky-300 px-1.5 py-0.2 text-sky-950">
                  T1: {info.vessel1Count}
                </span>
                <span className="rounded bg-purple-100 border border-purple-300 px-1.5 py-0.2 text-purple-950">
                  T2: {info.vessel2Count}
                </span>
              </div>
            )}
          </div>
        </div>

        <span className="text-[11px] font-bold text-blue-700 shrink-0">
          Chi tiết →
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F295C] tracking-tight flex items-center gap-2">
            <Layers className="h-6 w-6 text-blue-600 shrink-0" aria-hidden="true" />
            DỮ LIỆU BÃI (THỐNG KÊ 2 TÀU)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Tải độc lập file Excel Tàu 1 & Tàu 2, tự động lọc ngoài Loadlist (AD=Y), chuẩn hóa Line A01–B12 và đồng bộ sang Bước 3 Cắt Ca.
          </p>
        </div>

        <Link
          href="/cat-ca"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white shadow-xs hover:bg-blue-700 self-start sm:self-auto"
        >
          <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
          Sang Cắt Ca (Bước 3)
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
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

      {/* 2 Independent Vessel Upload Cards */}
      <YardVesselUploaderGrid
        onUploaded={(data) =>
          showToast(
            `Đã nạp Tàu ${data.vessel_slot} (${data.vessel_name}): ${data.containers.length} container hợp lệ (đã loại ${data.filtered_out_count} dòng ngoài Loadlist).`
          )
        }
        onCleared={(slot) => showToast(`Đã xóa dữ liệu Tàu ${slot}.`)}
      />

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <Card className="border-sky-200 bg-sky-50/40">
          <CardContent className="p-3.5 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold uppercase text-sky-900">Tàu 1 hợp lệ</div>
            <div className="text-xl sm:text-2xl font-extrabold text-[#0F295C] mt-1 tabular-nums">
              {summary.vessel1Total}
            </div>
            <div className="text-[11px] text-slate-600 truncate mt-0.5">
              {yardUploads.vessel1 ? yardUploads.vessel1.vessel_name : "Chưa nạp file"}
            </div>
          </CardContent>
        </Card>

        <Card className="border-purple-200 bg-purple-50/40">
          <CardContent className="p-3.5 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold uppercase text-purple-900">Tàu 2 hợp lệ</div>
            <div className="text-xl sm:text-2xl font-extrabold text-purple-900 mt-1 tabular-nums">
              {summary.vessel2Total}
            </div>
            <div className="text-[11px] text-slate-600 truncate mt-0.5">
              {yardUploads.vessel2 ? yardUploads.vessel2.vessel_name : "Chưa nạp file"}
            </div>
          </CardContent>
        </Card>

        <Card className="border-blue-300 bg-blue-50/60">
          <CardContent className="p-3.5 sm:p-4">
            <div className="text-[11px] sm:text-xs font-bold uppercase text-blue-900">Tổng 2 Tàu</div>
            <div className="text-xl sm:text-2xl font-extrabold text-blue-700 mt-1 tabular-nums">
              {summary.combinedTotal}
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">Container trong Loadlist</div>
          </CardContent>
        </Card>
      </div>

      {/* View Mode Switcher + Density Legend */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 p-3.5 shadow-2xs">
        <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
          {(
            [
              { id: "vessel_1", label: `Tàu 1 (${summary.vessel1Total})` },
              { id: "vessel_2", label: `Tàu 2 (${summary.vessel2Total})` },
              { id: "combined", label: `Gộp cả 2 Tàu (${summary.combinedTotal})` },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setViewFilter(mode.id)}
              className={cn(
                "min-h-10 rounded-xl border px-3 text-xs sm:text-sm font-extrabold transition-all cursor-pointer",
                viewFilter === mode.id
                  ? "bg-[#0F295C] text-white border-[#0F295C] shadow-xs"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              )}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-700">
          <span className="text-slate-500">Mật độ tải:</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-300 px-2.5 py-0.5">
            <span className="h-2 w-2 rounded-full bg-emerald-600" /> &lt; 30
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-400 px-2.5 py-0.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" /> 30 – 79
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-400 px-2.5 py-0.5">
            <span className="h-2 w-2 rounded-full bg-red-600" /> ≥ 80 (Tải nặng)
          </span>
        </div>
      </div>

      {/* 24 Standard Lines Grid (LINE A: A01–A12 & LINE B: B01–B12) */}
      {!summary.hasAnyData ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2.5">
            <Package className="h-12 w-12 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="text-base font-bold text-slate-700">Chưa có dữ liệu bãi nào được nạp</p>
            <p className="text-sm text-slate-500 max-w-lg mx-auto">
              Hãy bấm nút <strong>Tải file Tàu 1</strong> hoặc <strong>Tải file Tàu 2</strong> ở phía trên để chọn file <code>.xls</code> / <code>.xlsx</code> từ hệ thống cảng.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* LINE A */}
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-r from-[#0D2C6B] to-[#1649A3] text-white px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-extrabold tracking-wide">LINE A (A01 – A12)</span>
              <span className="text-xs font-bold text-blue-100 tabular-nums">
                Tổng:{" "}
                {LINE_A_CODES.reduce((sum, code) => sum + (summary.standardLines[code]?.totalCount ?? 0), 0)} cont
              </span>
            </div>
            <CardContent className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {LINE_A_CODES.map((code) => renderLineButton(code))}
            </CardContent>
          </Card>

          {/* LINE B */}
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-r from-[#0D2C6B] to-[#1649A3] text-white px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-extrabold tracking-wide">LINE B (B01 – B12)</span>
              <span className="text-xs font-bold text-blue-100 tabular-nums">
                Tổng:{" "}
                {LINE_B_CODES.reduce((sum, code) => sum + (summary.standardLines[code]?.totalCount ?? 0), 0)} cont
              </span>
            </div>
            <CardContent className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {LINE_B_CODES.map((code) => renderLineButton(code))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Secondary Section: Other Blocks outside A01–B12 */}
      {summary.otherBlocks.length > 0 && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Container className="h-5 w-5 text-slate-600" aria-hidden="true" />
              Các Line / Khu vực khác ngoài A01–B12 ({summary.otherBlocks.length} khu vực)
            </CardTitle>
            <CardDescription>
              Các block như A16, B13, B17, D01 hoặc dòng chưa có mã Block được gom gọn riêng tại đây — bấm vào để xem bảng chi tiết 5 cột.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-3 flex flex-wrap gap-2">
            {summary.otherBlocks.map((item) => (
              <button
                key={item.lineCode}
                type="button"
                onClick={() => setSelectedLineCode(item.lineCode)}
                className="min-h-11 rounded-xl border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-400 px-3.5 py-2 text-left transition-colors cursor-pointer inline-flex items-center gap-2.5"
              >
                <span className="rounded-lg bg-slate-200 px-2 py-0.5 text-xs font-extrabold text-slate-900">
                  {item.lineCode}
                </span>
                <span className="text-sm font-extrabold text-[#0F295C] tabular-nums">
                  {item.totalCount} cont
                </span>
                {showSplitBadges && (
                  <span className="text-[11px] font-bold text-slate-600">
                    (T1: {item.vessel1Count} | T2: {item.vessel2Count})
                  </span>
                )}
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 5-Column Line Detail Modal */}
      <YardLineDetailModal
        open={Boolean(selectedLineCode)}
        lineCode={selectedLineCode}
        uploads={yardUploads}
        initialViewFilter={viewFilter}
        onClose={() => setSelectedLineCode(null)}
      />
    </div>
  );
}

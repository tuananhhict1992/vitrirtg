"use client";

import React, { useMemo, useState } from "react";
import { AppLink as Link } from "@/lib/router";
import { ArrowRight, CalendarCheck2, Check, Container, Layers, Package } from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import { LINE_A_CODES, LINE_B_CODES } from "@/lib/domain";
import { summarizeYardUploads } from "@/lib/yard-parser";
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

    return (
      <button
        key={lineCode}
        type="button"
        onClick={() => setSelectedLineCode(lineCode)}
        className={cn(
          "rounded-xl border p-2.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 active:scale-[0.98]",
          count === 0
            ? "border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-slate-500"
            : "border-slate-200 bg-white hover:border-blue-500 hover:bg-blue-50/40 text-slate-950 shadow-2xs"
        )}
      >
        <div className="flex items-center justify-between gap-1.5 w-full">
          <span
            className={cn(
              "h-7 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center shrink-0",
              count === 0
                ? "bg-slate-200 text-slate-600"
                : "bg-[#0F295C] text-white"
            )}
          >
            {lineCode}
          </span>
          <span className="text-sm sm:text-base font-extrabold text-slate-950 tabular-nums">
            {count} <span className="text-[11px] font-semibold text-slate-500">cont</span>
          </span>
        </div>

        {showSplitBadges && count > 0 && (
          <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-700 pt-1 border-t border-slate-100 tabular-nums">
            <span>T1: {info.vessel1Count}</span>
            <span className="text-slate-300">|</span>
            <span>T2: {info.vessel2Count}</span>
          </div>
        )}
      </button>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F295C] tracking-tight flex items-center gap-2">
            <Layers className="h-6 w-6 text-blue-600 shrink-0" aria-hidden="true" />
            DỮ LIỆU BÃI (2 TÀU)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Nạp độc lập file Tàu 1 & Tàu 2, lọc bỏ ngoài Loadlist (AD=Y), bấm vào từng Line để xem chi tiết 5 cột.
          </p>
        </div>

        <Link
          href="/cat-ca"
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-blue-700 self-start sm:self-auto"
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
        compact
        onUploaded={(data) =>
          showToast(
            `Đã nạp Tàu ${data.vessel_slot} (${data.vessel_name}): ${data.containers.length} cont hợp lệ (loại ${data.filtered_out_count} dòng ngoài Loadlist).`
          )
        }
        onCleared={(slot) => showToast(`Đã xóa dữ liệu Tàu ${slot}.`)}
      />

      {/* Compact 3-Column KPI Overview (Zero overflow on portrait mobile) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Card className="border-slate-200 bg-white">
          <CardContent className="p-3 sm:p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Tàu 1</div>
            <div className="text-xl sm:text-2xl font-extrabold text-[#0F295C] mt-0.5 tabular-nums">
              {summary.vessel1Total}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {yardUploads.vessel1 ? yardUploads.vessel1.vessel_name : "Chưa nạp"}
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-3 sm:p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Tàu 2</div>
            <div className="text-xl sm:text-2xl font-extrabold text-[#0F295C] mt-0.5 tabular-nums">
              {summary.vessel2Total}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {yardUploads.vessel2 ? yardUploads.vessel2.vessel_name : "Chưa nạp"}
            </div>
          </CardContent>
        </Card>

        <Card className="border-blue-300 bg-blue-50/60">
          <CardContent className="p-3 sm:p-4">
            <div className="text-[11px] font-bold uppercase text-blue-900">Tổng 2 Tàu</div>
            <div className="text-xl sm:text-2xl font-extrabold text-blue-700 mt-0.5 tabular-nums">
              {summary.combinedTotal}
            </div>
            <div className="text-[11px] text-slate-600 truncate">Cont hợp lệ</div>
          </CardContent>
        </Card>
      </div>

      {/* View Mode Switcher: Tàu 1 | Tàu 2 | Gộp cả 2 Tàu */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white border border-slate-200 p-1.5 shadow-2xs">
        {(
          [
            { id: "vessel_1", label: `Tàu 1 (${summary.vessel1Total})` },
            { id: "vessel_2", label: `Tàu 2 (${summary.vessel2Total})` },
            { id: "combined", label: `Gộp 2 Tàu (${summary.combinedTotal})` },
          ] as const
        ).map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => setViewFilter(mode.id)}
            className={cn(
              "min-h-10 rounded-xl px-2 text-xs sm:text-sm font-extrabold transition-all cursor-pointer",
              viewFilter === mode.id
                ? "bg-[#0F295C] text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            )}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {/* 24 Standard Lines Grid (LINE A: A01–A12 & LINE B: B01–B12) */}
      {!summary.hasAnyData ? (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <Package className="h-11 w-11 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="text-base font-bold text-slate-700">Chưa có dữ liệu bãi nào được nạp</p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              Bấm <strong>Tải file Tàu 1</strong> hoặc <strong>Tải file Tàu 2</strong> ở trên để chọn file <code>.xls</code> / <code>.xlsx</code>.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* LINE A */}
          <Card className="overflow-hidden">
            <div className="bg-[#0F295C] text-white px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-sm font-extrabold tracking-wide">LINE A (A01 – A12)</span>
              <span className="text-xs font-bold text-blue-100 tabular-nums">
                {LINE_A_CODES.reduce((sum, code) => sum + (summary.standardLines[code]?.totalCount ?? 0), 0)} cont
              </span>
            </div>
            <CardContent className="p-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {LINE_A_CODES.map((code) => renderLineButton(code))}
            </CardContent>
          </Card>

          {/* LINE B */}
          <Card className="overflow-hidden">
            <div className="bg-[#0F295C] text-white px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-sm font-extrabold tracking-wide">LINE B (B01 – B12)</span>
              <span className="text-xs font-bold text-blue-100 tabular-nums">
                {LINE_B_CODES.reduce((sum, code) => sum + (summary.standardLines[code]?.totalCount ?? 0), 0)} cont
              </span>
            </div>
            <CardContent className="p-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {LINE_B_CODES.map((code) => renderLineButton(code))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Secondary Section: Other Blocks outside A01–B12 */}
      {summary.otherBlocks.length > 0 && (
        <Card>
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="text-sm sm:text-base flex items-center gap-2">
              <Container className="h-4 w-4 text-slate-600" aria-hidden="true" />
              Các Line / Khu vực khác ({summary.otherBlocks.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Các block ngoài A01–B12 (VD: A16, B13, B17, D01 hoặc trống) — chạm để xem chi tiết 5 cột.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {summary.otherBlocks.map((item) => (
              <button
                key={item.lineCode}
                type="button"
                onClick={() => setSelectedLineCode(item.lineCode)}
                className="rounded-xl border border-slate-200 bg-white hover:border-blue-500 hover:bg-blue-50/40 p-2.5 text-left transition-colors cursor-pointer flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="rounded-md bg-slate-200 px-2 py-0.5 text-xs font-extrabold text-slate-900">
                    {item.lineCode}
                  </span>
                  <span className="text-sm font-extrabold text-slate-950 tabular-nums">
                    {item.totalCount} cont
                  </span>
                </div>
                {showSplitBadges && (
                  <div className="text-[11px] font-bold text-slate-600 tabular-nums">
                    T1: {item.vessel1Count} | T2: {item.vessel2Count}
                  </div>
                )}
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 5-Column Line Detail Modal (Zero-scroll Portrait Mobile Cards + PC Table) */}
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

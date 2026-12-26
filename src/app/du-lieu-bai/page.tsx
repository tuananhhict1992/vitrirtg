"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppLink as Link } from "@/lib/router";
import { toBlob, toPng } from "html-to-image";
import { ArrowRight, CalendarCheck2, Check, Container, Copy, Download, Image as ImageIcon, Layers, Package } from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import { LINE_A_CODES, LINE_B_CODES } from "@/lib/domain";
import { summarizeYardUploads } from "@/lib/yard-parser";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/dialog";
import { YardVesselUploaderGrid } from "@/components/yard-vessel-uploader";
import { YardLineDetailModal } from "@/components/yard-line-detail-modal";
import { YardSummaryExportBoard } from "@/components/yard-export-board";
import type { YardViewFilter } from "@/types/rtg";

const BOARD_WIDTH = 860;

export default function DuLieuBaiPage() {
  const { yardUploads } = useRtgStore();
  const [viewFilter, setViewFilter] = useState<YardViewFilter>("combined");
  const [selectedLineCode, setSelectedLineCode] = useState<string | null>(null);
  const [exportPreviewOpen, setExportPreviewOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const exportBoardRef = useRef<HTMLDivElement>(null);
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(1);
  const [boardHeight, setBoardHeight] = useState(860);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  const summary = useMemo(
    () => summarizeYardUploads(yardUploads, viewFilter),
    [yardUploads, viewFilter]
  );

  // Measure preview container so the 860px export board scales smoothly to portrait mobile with ZERO horizontal scroll
  useEffect(() => {
    if (!exportPreviewOpen) return;
    const wrapEl = previewWrapRef.current;
    const boardEl = exportBoardRef.current;
    if (!wrapEl) return;

    const update = () => {
      const avail = wrapEl.clientWidth;
      if (avail > 0) {
        setPreviewScale(Math.min(1, avail / BOARD_WIDTH));
      }
      if (boardEl) {
        const h = boardEl.offsetHeight;
        if (h > 0) setBoardHeight(h);
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(wrapEl);
    if (boardEl) ro.observe(boardEl);
    return () => ro.disconnect();
  }, [exportPreviewOpen, viewFilter, yardUploads]);

  async function handleExportSummaryPng() {
    if (!exportBoardRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(exportBoardRef.current, {
        cacheBust: true,
        pixelRatio: 2.5,
        backgroundColor: "#EEF3FA",
      });
      const link = document.createElement("a");
      const todayTag = new Date().toISOString().slice(0, 10);
      link.download = `DuLieuBai_RTG_${viewFilter}_${todayTag}.png`;
      link.href = dataUrl;
      link.click();
      showToast("Đã xuất hình ảnh thống kê Dữ liệu Bãi (PNG) sắc nét!");
    } catch {
      showToast("Không thể xuất ảnh PNG. Vui lòng thử lại.");
    } finally {
      setExporting(false);
    }
  }

  async function handleCopySummaryPng() {
    if (!exportBoardRef.current) return;
    setExporting(true);
    try {
      const blob = await toBlob(exportBoardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#EEF3FA",
      });
      if (!blob) throw new Error("Empty blob");
      if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        showToast("Đã copy ảnh thống kê Dữ liệu Bãi vào khay nhớ tạm (sẵn sàng dán vào Zalo)!");
      } else {
        showToast("Trình duyệt không hỗ trợ copy ảnh trực tiếp — hãy bấm Tải file PNG.");
      }
    } catch {
      showToast("Không thể copy ảnh trên trình duyệt này — hãy bấm Tải file PNG.");
    } finally {
      setExporting(false);
    }
  }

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
            <span>DỮ LIỆU BÃI (2 TÀU)</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 leading-snug">
            Nạp độc lập file Tàu 1 &amp; Tàu 2, tự lọc bỏ ngoài Loadlist (AD=Y), chạm vào từng Line để xem đủ 5 cột.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          {summary.hasAnyData && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExportPreviewOpen(true)}
              className="min-h-10 border-blue-300 text-[#0F295C] hover:bg-blue-50"
            >
              <ImageIcon className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />
              <span>Xuất ảnh PNG</span>
            </Button>
          )}
          <Link
            href="/cat-ca"
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-blue-700",
              !summary.hasAnyData && "col-span-2 sm:col-span-1"
            )}
          >
            <CalendarCheck2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Sang Cắt Ca</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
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

      {/* Compact 3-Column KPI Overview (Zero text clipping on portrait mobile) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Card className="border-slate-200 bg-white">
          <CardContent className="p-2.5 sm:p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Tàu 1</div>
            <div className="text-lg sm:text-2xl font-extrabold text-[#0F295C] mt-0.5 tabular-nums">
              {summary.vessel1Total}
            </div>
            <div className="text-[11px] text-slate-600 leading-tight break-words mt-0.5">
              {yardUploads.vessel1 ? yardUploads.vessel1.vessel_name : "Chưa nạp"}
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardContent className="p-2.5 sm:p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Tàu 2</div>
            <div className="text-lg sm:text-2xl font-extrabold text-[#0F295C] mt-0.5 tabular-nums">
              {summary.vessel2Total}
            </div>
            <div className="text-[11px] text-slate-600 leading-tight break-words mt-0.5">
              {yardUploads.vessel2 ? yardUploads.vessel2.vessel_name : "Chưa nạp"}
            </div>
          </CardContent>
        </Card>

        <Card className="border-blue-300 bg-blue-50/60">
          <CardContent className="p-2.5 sm:p-4">
            <div className="text-[11px] font-bold uppercase text-blue-900">Tổng 2 Tàu</div>
            <div className="text-lg sm:text-2xl font-extrabold text-blue-700 mt-0.5 tabular-nums">
              {summary.combinedTotal}
            </div>
            <div className="text-[11px] text-slate-600 leading-tight mt-0.5">Cont hợp lệ</div>
          </CardContent>
        </Card>
      </div>

      {/* View Mode Switcher: Tàu 1 | Tàu 2 | Gộp 2 Tàu */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white border border-slate-200 p-1.5 shadow-2xs">
        {(
          [
            { id: "vessel_1", label: "Tàu 1", count: summary.vessel1Total },
            { id: "vessel_2", label: "Tàu 2", count: summary.vessel2Total },
            { id: "combined", label: "Gộp 2 Tàu", count: summary.combinedTotal },
          ] as const
        ).map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => setViewFilter(mode.id)}
            className={cn(
              "min-h-11 rounded-xl px-1.5 py-1.5 text-center transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-center sm:gap-1.5 leading-tight",
              viewFilter === mode.id
                ? "bg-[#0F295C] text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            )}
          >
            <span className="text-xs sm:text-sm font-extrabold">{mode.label}</span>
            <span
              className={cn(
                "text-[11px] font-bold tabular-nums",
                viewFilter === mode.id ? "text-blue-100" : "text-slate-500"
              )}
            >
              ({mode.count})
            </span>
          </button>
        ))}
      </div>

      {/* 24 Standard Lines Grid (LINE A: A01–A12 & LINE B: B01–B12) */}
      {!summary.hasAnyData ? (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <Package className="h-11 w-11 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="text-base font-bold text-slate-700">Chưa có dữ liệu bãi nào được nạp</p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Bấm <strong>Tải file Tàu 1</strong> hoặc <strong>Tải file Tàu 2</strong> ở trên để chọn file <code>.xls</code> / <code>.xlsx</code>.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* LINE A */}
          <Card className="overflow-hidden">
            <div className="bg-[#0F295C] text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold tracking-wide">LINE A (A01 – A12)</span>
              <span className="text-xs font-bold text-blue-100 tabular-nums shrink-0">
                {LINE_A_CODES.reduce((sum, code) => sum + (summary.standardLines[code]?.totalCount ?? 0), 0)} cont
              </span>
            </div>
            <CardContent className="p-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {LINE_A_CODES.map((code) => renderLineButton(code))}
            </CardContent>
          </Card>

          {/* LINE B */}
          <Card className="overflow-hidden">
            <div className="bg-[#0F295C] text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold tracking-wide">LINE B (B01 – B12)</span>
              <span className="text-xs font-bold text-blue-100 tabular-nums shrink-0">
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
              <Container className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
              <span>Các Line / Khu vực khác ({summary.otherBlocks.length})</span>
            </CardTitle>
            <CardDescription className="text-xs leading-snug">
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

      {/* 5-Column Line Detail Modal (Zero-scroll Portrait Mobile Cards + PC Table + PNG/Excel Export) */}
      <YardLineDetailModal
        open={Boolean(selectedLineCode)}
        lineCode={selectedLineCode}
        uploads={yardUploads}
        initialViewFilter={viewFilter}
        onClose={() => setSelectedLineCode(null)}
      />

      {/* Modal Preview & Export PNG for Yard Summary */}
      <ModalDialog
        open={exportPreviewOpen}
        onClose={() => setExportPreviewOpen(false)}
        title="Xem trước & Xuất ảnh Thống kê Dữ liệu Bãi"
        description="Bản ảnh PNG độ phân giải cao gọn đẹp, sẵn sàng gửi Zalo."
        className="w-[min(96vw,58rem)]"
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2">
            <Button variant="outline" size="sm" disabled={exporting} onClick={() => void handleCopySummaryPng()}>
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Copy ảnh</span>
            </Button>
            <Button size="sm" disabled={exporting} onClick={() => void handleExportSummaryPng()}>
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{exporting ? "Đang xuất..." : "Tải file PNG"}</span>
            </Button>
          </div>

          <div ref={previewWrapRef} className="w-full overflow-hidden rounded-2xl bg-slate-200/70 p-2">
            <div
              className="mx-auto overflow-hidden"
              style={{
                width: `${BOARD_WIDTH * previewScale}px`,
                height: `${boardHeight * previewScale}px`,
              }}
            >
              <div
                style={{
                  width: `${BOARD_WIDTH}px`,
                  transform: `scale(${previewScale})`,
                  transformOrigin: "top left",
                }}
              >
                <YardSummaryExportBoard
                  ref={exportBoardRef}
                  uploads={yardUploads}
                  viewFilter={viewFilter}
                />
              </div>
            </div>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}

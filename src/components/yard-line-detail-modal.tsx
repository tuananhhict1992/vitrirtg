"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import * as XLSX from "xlsx";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Clock, FileSpreadsheet, Image as ImageIcon, MapPin, Search } from "lucide-react";
import {
  getContainersForLine,
  sortYardContainers,
  type YardSortDir,
  type YardSortField,
} from "@/lib/yard-parser";
import { cn } from "@/lib/utils";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { YardLineDetailExportBoard } from "@/components/yard-export-board";
import type { YardUploadsState, YardViewFilter } from "@/types/rtg";

interface YardLineDetailModalProps {
  open: boolean;
  lineCode: string | null;
  uploads: YardUploadsState;
  initialViewFilter?: YardViewFilter;
  onClose: () => void;
}

export function YardLineDetailModal({
  open,
  lineCode,
  uploads,
  initialViewFilter = "combined",
  onClose,
}: YardLineDetailModalProps) {
  const [viewFilter, setViewFilter] = useState<YardViewFilter>(initialViewFilter);
  const [sortField, setSortField] = useState<YardSortField>("location");
  const [sortDir, setSortDir] = useState<YardSortDir>("asc");
  const [query, setQuery] = useState("");
  const [exportingPng, setExportingPng] = useState(false);
  const [renderOffscreenBoard, setRenderOffscreenBoard] = useState(false);
  const exportLineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setViewFilter(initialViewFilter);
      setQuery("");
    }
  }, [open, lineCode, initialViewFilter]);

  const rawItems = useMemo(() => {
    if (!lineCode) return [];
    return getContainersForLine(uploads, lineCode, viewFilter);
  }, [uploads, lineCode, viewFilter]);

  const allItemsCombined = useMemo(() => {
    if (!lineCode) return [];
    return getContainersForLine(uploads, lineCode, "combined");
  }, [uploads, lineCode]);

  const v1Count = useMemo(
    () => allItemsCombined.filter((c) => c.vessel_slot === 1).length,
    [allItemsCombined]
  );
  const v2Count = useMemo(
    () => allItemsCombined.filter((c) => c.vessel_slot === 2).length,
    [allItemsCombined]
  );

  const displayedItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? rawItems.filter(
          (item) =>
            item.container_no.toLowerCase().includes(q) ||
            item.disch_port.toLowerCase().includes(q) ||
            item.location.toLowerCase().includes(q)
        )
      : rawItems;
    return sortYardContainers(filtered, sortField, sortDir);
  }, [rawItems, query, sortField, sortDir]);

  function handleSortClick(field: YardSortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  }

  function handleExportLineExcel() {
    if (!lineCode || displayedItems.length === 0) return;
    const rows = displayedItems.map((item) => ({
      BLOCK: item.block || "(Trống)",
      LOCATION: item.location,
      ARR_TS: item.arr_ts_display,
      CONTAINERNO: item.container_no,
      DISCH_PORT: item.disch_port,
      "Nguồn tàu": `Tàu ${item.vessel_slot} (${item.vessel_name})`,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Line_${lineCode.replace(/[^A-Z0-9]/gi, "") || "Khac"}`);
    XLSX.writeFile(wb, `DuLieuBai_${lineCode.replace(/[^A-Z0-9]/gi, "") || "Khac"}.xlsx`);
  }

  async function handleExportLinePng() {
    if (!lineCode || displayedItems.length === 0) return;
    setExportingPng(true);
    setRenderOffscreenBoard(true);
    // Allow React to mount the offscreen export board before capturing
    await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
    try {
      if (!exportLineRef.current) return;
      const dataUrl = await toPng(exportLineRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#EEF3FA",
      });
      const link = document.createElement("a");
      link.download = `ChiTiet_Line_${lineCode.replace(/[^A-Z0-9]/gi, "") || "Khac"}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setRenderOffscreenBoard(false);
      setExportingPng(false);
    }
  }

  const showVesselBadge = viewFilter === "combined" && Boolean(uploads.vessel1 && uploads.vessel2);

  return (
    <ModalDialog
      open={open && Boolean(lineCode)}
      onClose={onClose}
      title={lineCode ? `Chi tiết Line ${lineCode} (${displayedItems.length} cont)` : ""}
      description="Đủ 5 cột: BLOCK (S) • LOCATION (T) • ARR_TS (U) • CONTAINERNO (E) • DISCH_PORT (O)."
      className="w-[min(96vw,64rem)]"
    >
      {lineCode && (
        <div className="space-y-3">
          {/* Vessel switch when both vessels exist */}
          {uploads.vessel1 && uploads.vessel2 && (
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "combined", label: "Gộp", count: v1Count + v2Count },
                  { id: "vessel_1", label: "Tàu 1", count: v1Count },
                  { id: "vessel_2", label: "Tàu 2", count: v2Count },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewFilter(tab.id)}
                  className={cn(
                    "min-h-10 rounded-xl border px-1.5 py-1 text-xs font-extrabold transition-colors cursor-pointer flex flex-col sm:flex-row items-center justify-center sm:gap-1 leading-tight",
                    viewFilter === tab.id
                      ? "bg-[#0F295C] text-white border-[#0F295C]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  <span>{tab.label}</span>
                  <span className="tabular-nums">({tab.count})</span>
                </button>
              ))}
            </div>
          )}

          {/* Search & Sort & Export Controls (Zero horizontal overflow on portrait mobile) */}
          <div className="space-y-2">
            <div className="relative">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm Số Container (E) hoặc Cảng dỡ (O)..."
                className="w-full min-h-10 rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSortClick("location")}
                className={cn(
                  "min-h-10 rounded-xl border px-2.5 sm:px-3 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                  sortField === "location"
                    ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                    : "bg-white text-slate-900 border-slate-300 hover:bg-slate-50"
                )}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Xếp Vị trí</span>
                {sortField === "location" &&
                  (sortDir === "asc" ? (
                    <ArrowUpNarrowWide className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ArrowDownWideNarrow className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ))}
              </button>

              <button
                type="button"
                onClick={() => handleSortClick("time")}
                className={cn(
                  "min-h-10 rounded-xl border px-2.5 sm:px-3 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                  sortField === "time"
                    ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                    : "bg-white text-slate-900 border-slate-300 hover:bg-slate-50"
                )}
              >
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Xếp Thời gian{sortField === "time" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
                </span>
              </button>

              {displayedItems.length > 0 && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={exportingPng}
                    onClick={() => void handleExportLinePng()}
                    className="min-h-10"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                    <span>{exportingPng ? "Đang xuất..." : "Xuất ảnh PNG"}</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleExportLineExcel}
                    className="min-h-10"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span>Xuất Excel</span>
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Content: Zero-Horizontal-Scroll Portrait Cards on Mobile (< md) + 5-Column Table on Tablet/PC (md+) */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
            {displayedItems.length === 0 ? (
              <div className="py-10 text-center text-sm font-semibold text-slate-500">
                {rawItems.length === 0
                  ? `Không có container nào tại Line ${lineCode}.`
                  : "Không tìm thấy container nào khớp từ khóa tìm kiếm."}
              </div>
            ) : (
              <>
                {/* MOBILE PORTRAIT VIEW (< md): Full 5 fields with ZERO truncation & ZERO horizontal swipe */}
                <div className="md:hidden max-h-[55vh] overflow-y-auto divide-y divide-slate-200">
                  {displayedItems.map((item) => (
                    <div key={item.id} className="p-2.5 space-y-1.5 bg-white">
                      {/* Row 1: BLOCK (S) • LOCATION (T) • CONTAINERNO (E) */}
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-[#0F295C] px-1.5 py-0.5 text-[11px] font-extrabold text-white shrink-0">
                            {item.block || "—"}
                          </span>
                          {showVesselBadge && (
                            <span className="rounded bg-slate-100 border border-slate-300 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-800 shrink-0">
                              T{item.vessel_slot}
                            </span>
                          )}
                          <span className="font-mono text-xs font-extrabold text-slate-950 tabular-nums">
                            {item.location || "—"}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-extrabold text-[#0F295C] break-all">
                          {item.container_no || "—"}
                        </span>
                      </div>

                      {/* Row 2: ARR_TS (U) • DISCH_PORT (O) */}
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]">
                        <span className="text-slate-600 font-semibold tabular-nums">
                          Hạ bãi: <strong className="text-slate-900">{item.arr_ts_display}</strong>
                        </span>
                        <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 font-extrabold text-slate-900">
                          {item.disch_port || "—"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* TABLET / PC VIEW (md+): Classic 5-Column Table */}
                <div className="hidden md:block max-h-[58vh] overflow-y-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-[#0F295C] text-white text-xs uppercase">
                      <tr>
                        <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">
                          BLOCK <span className="text-blue-200 font-semibold">(S)</span>
                        </th>
                        <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">
                          LOCATION <span className="text-blue-200 font-semibold">(T)</span>
                        </th>
                        <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">
                          ARR_TS <span className="text-blue-200 font-semibold">(U)</span>
                        </th>
                        <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">
                          CONTAINERNO <span className="text-blue-200 font-semibold">(E)</span>
                        </th>
                        <th className="px-3 py-2.5 font-extrabold whitespace-nowrap">
                          DISCH_PORT <span className="text-blue-200 font-semibold">(O)</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedItems.map((item) => (
                        <tr key={item.id} className="hover:bg-blue-50/40">
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="inline-flex min-w-10 justify-center rounded-md bg-slate-100 border border-slate-300 px-2 py-0.5 text-xs font-extrabold text-slate-950">
                                {item.block || "(Trống)"}
                              </span>
                              {showVesselBadge && (
                                <span className="rounded-full bg-slate-100 border border-slate-300 px-2 py-0.5 text-[10px] font-extrabold text-slate-800">
                                  Tàu {item.vessel_slot}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-sm font-bold text-slate-950 whitespace-nowrap tabular-nums">
                            {item.location || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-sm font-semibold text-slate-800 whitespace-nowrap tabular-nums">
                            {item.arr_ts_display}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-sm font-extrabold text-[#0F295C] whitespace-nowrap">
                            {item.container_no || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-sm font-bold text-slate-900 whitespace-nowrap">
                            {item.disch_port || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end">
            <Button onClick={onClose}>Đóng</Button>
          </div>
        </div>
      )}

      {/* Hidden offscreen board mounted only during PNG capture */}
      {renderOffscreenBoard && lineCode && (
        <div
          aria-hidden="true"
          style={{ position: "fixed", left: "-9999px", top: 0, pointerEvents: "none" }}
        >
          <YardLineDetailExportBoard
            ref={exportLineRef}
            lineCode={lineCode}
            items={displayedItems}
            showVesselBadge={showVesselBadge}
            subtitle={`Sắp xếp theo ${sortField === "location" ? "Vị trí (LOCATION)" : "Thời gian (ARR_TS)"} ${
              sortDir === "asc" ? "tăng dần" : "giảm dần"
            }`}
          />
        </div>
      )}
    </ModalDialog>
  );
}

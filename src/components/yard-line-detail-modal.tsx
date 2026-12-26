"use client";

import React, { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Clock, FileSpreadsheet, MapPin, Search } from "lucide-react";
import {
  getContainersForLine,
  sortYardContainers,
  type YardSortDir,
  type YardSortField,
} from "@/lib/yard-parser";
import { cn } from "@/lib/utils";
import { ModalDialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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

  const showVesselBadge = viewFilter === "combined" && Boolean(uploads.vessel1 && uploads.vessel2);

  return (
    <ModalDialog
      open={open && Boolean(lineCode)}
      onClose={onClose}
      title={lineCode ? `Chi tiết Container tại Line ${lineCode}` : ""}
      description={
        lineCode
          ? `Hiển thị ${displayedItems.length}/${rawItems.length} container hợp lệ (đã lọc bỏ container ngoài Loadlist).`
          : ""
      }
      className="w-[min(96vw,64rem)]"
    >
      {lineCode && (
        <div className="space-y-3.5">
          {/* Vessel switch when both vessels exist */}
          {uploads.vessel1 && uploads.vessel2 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "combined", label: `Gộp cả 2 Tàu (${v1Count + v2Count})` },
                  { id: "vessel_1", label: `Tàu 1: ${uploads.vessel1.vessel_name} (${v1Count})` },
                  { id: "vessel_2", label: `Tàu 2: ${uploads.vessel2.vessel_name} (${v2Count})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewFilter(tab.id)}
                  className={cn(
                    "min-h-9 rounded-xl border px-3 text-xs font-extrabold transition-colors cursor-pointer",
                    viewFilter === tab.id
                      ? "bg-[#0F295C] text-white border-[#0F295C]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* Search & Sort Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search
                className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm nhanh theo Số Container (E) hoặc Cảng dỡ (O)..."
                className="w-full min-h-10 rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSortClick("location")}
                className={cn(
                  "min-h-10 rounded-xl border px-3 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                  sortField === "location"
                    ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                    : "bg-white text-slate-800 border-slate-300 hover:bg-slate-50"
                )}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Sắp xếp theo Vị trí</span>
                {sortField === "location" &&
                  (sortDir === "asc" ? (
                    <ArrowUpNarrowWide className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowDownWideNarrow className="h-3.5 w-3.5" aria-hidden="true" />
                  ))}
              </button>

              <button
                type="button"
                onClick={() => handleSortClick("time")}
                className={cn(
                  "min-h-10 rounded-xl border px-3 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                  sortField === "time"
                    ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                    : "bg-white text-slate-800 border-slate-300 hover:bg-slate-50"
                )}
              >
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Sắp xếp theo Thời gian
                  {sortField === "time" ? (sortDir === "asc" ? " (Cũ→Mới)" : " (Mới→Cũ)") : ""}
                </span>
                {sortField === "time" &&
                  (sortDir === "asc" ? (
                    <ArrowUpNarrowWide className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ArrowDownWideNarrow className="h-3.5 w-3.5" aria-hidden="true" />
                  ))}
              </button>

              {displayedItems.length > 0 && (
                <Button variant="outline" size="sm" onClick={handleExportLineExcel}>
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  Xuất Excel
                </Button>
              )}
            </div>
          </div>

          {/* 5-Column Strict Detail Table: S (BLOCK), T (LOCATION), U (ARR_TS), E (CONTAINERNO), O (DISCH_PORT) */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
            {displayedItems.length === 0 ? (
              <div className="py-10 text-center text-sm font-semibold text-slate-500">
                {rawItems.length === 0
                  ? `Không có container nào tại Line ${lineCode}.`
                  : "Không tìm thấy container nào khớp từ khóa tìm kiếm."}
              </div>
            ) : (
              <div className="max-h-[58vh] overflow-auto">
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
                      <tr key={item.id} className="hover:bg-blue-50/50">
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="inline-flex min-w-10 justify-center rounded-md bg-blue-100 px-2 py-0.5 text-xs font-extrabold text-slate-950">
                              {item.block || "(Trống)"}
                            </span>
                            {showVesselBadge && (
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[10px] font-extrabold",
                                  item.vessel_slot === 1
                                    ? "bg-sky-100 text-sky-900 border border-sky-300"
                                    : "bg-purple-100 text-purple-900 border border-purple-300"
                                )}
                              >
                                Tàu {item.vessel_slot}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs sm:text-sm font-bold text-slate-950 whitespace-nowrap tabular-nums">
                          {item.location || "—"}
                        </td>
                        <td className="px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap tabular-nums">
                          {item.arr_ts_display}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs sm:text-sm font-extrabold text-[#0F295C] whitespace-nowrap">
                          {item.container_no || "—"}
                        </td>
                        <td className="px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-900 whitespace-nowrap">
                          {item.disch_port || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <Button onClick={onClose}>Đóng</Button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}

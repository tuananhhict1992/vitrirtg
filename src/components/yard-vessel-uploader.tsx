"use client";

import React, { useRef, useState } from "react";
import { CheckCircle2, FileSpreadsheet, RefreshCw, Ship, Trash2, Upload } from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import { parseYardExcelBuffer } from "@/lib/yard-parser";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { VesselSlot, YardUploadSlotData } from "@/types/rtg";

interface YardVesselUploaderGridProps {
  onUploaded?: (data: YardUploadSlotData) => void;
  onCleared?: (slot: VesselSlot) => void;
  compact?: boolean;
}

export function YardVesselUploaderGrid({
  onUploaded,
  onCleared,
  compact = false,
}: YardVesselUploaderGridProps) {
  const { yardUploads, saveYardUpload, clearYardUpload, renameYardVessel } = useRtgStore();
  const [vessel1NameInput, setVessel1NameInput] = useState(yardUploads.vessel1?.vessel_name ?? "");
  const [vessel2NameInput, setVessel2NameInput] = useState(yardUploads.vessel2?.vessel_name ?? "");
  const [loadingSlot, setLoadingSlot] = useState<VesselSlot | null>(null);
  const [errorBySlot, setErrorBySlot] = useState<Record<VesselSlot, string | null>>({ 1: null, 2: null });

  const fileInput1Ref = useRef<HTMLInputElement>(null);
  const fileInput2Ref = useRef<HTMLInputElement>(null);

  async function handleFileSelect(slot: VesselSlot, file: File | undefined) {
    if (!file) return;
    setLoadingSlot(slot);
    setErrorBySlot((prev) => ({ ...prev, [slot]: null }));

    try {
      const arrayBuffer = await file.arrayBuffer();
      const customName = slot === 1 ? vessel1NameInput : vessel2NameInput;
      const parsed = parseYardExcelBuffer({
        arrayBuffer,
        fileName: file.name,
        vesselSlot: slot,
        vesselName: customName,
      });

      await saveYardUpload(parsed);
      if (slot === 1) setVessel1NameInput(parsed.vessel_name);
      else setVessel2NameInput(parsed.vessel_name);
      onUploaded?.(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể đọc file Excel. Vui lòng kiểm tra định dạng .xls / .xlsx.";
      setErrorBySlot((prev) => ({ ...prev, [slot]: msg }));
    } finally {
      setLoadingSlot(null);
      const inputEl = slot === 1 ? fileInput1Ref.current : fileInput2Ref.current;
      if (inputEl) inputEl.value = "";
    }
  }

  async function handleClear(slot: VesselSlot) {
    await clearYardUpload(slot);
    if (slot === 1) setVessel1NameInput("");
    else setVessel2NameInput("");
    setErrorBySlot((prev) => ({ ...prev, [slot]: null }));
    onCleared?.(slot);
  }

  function renderSlotCard(slot: VesselSlot) {
    const data = slot === 1 ? yardUploads.vessel1 : yardUploads.vessel2;
    const nameValue = slot === 1 ? vessel1NameInput : vessel2NameInput;
    const setNameValue = slot === 1 ? setVessel1NameInput : setVessel2NameInput;
    const inputRef = slot === 1 ? fileInput1Ref : fileInput2Ref;
    const isBusy = loadingSlot === slot;
    const errorMsg = errorBySlot[slot];

    const accentBorder = slot === 1 ? "border-sky-300" : "border-purple-300";
    const accentHeader = slot === 1 ? "bg-sky-50/90 text-sky-950" : "bg-purple-50/90 text-purple-950";
    const accentBtn =
      slot === 1
        ? "bg-blue-600 hover:bg-blue-700 text-white"
        : "bg-purple-600 hover:bg-purple-700 text-white";

    return (
      <div
        key={slot}
        className={cn(
          "rounded-2xl border-2 bg-white shadow-xs overflow-hidden flex flex-col justify-between",
          data ? accentBorder : "border-slate-200"
        )}
      >
        <div className={cn("px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2", accentHeader)}>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <Ship className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="text-sm sm:text-base font-extrabold">Tàu {slot}</span>
            {data ? (
              <Badge variant={slot === 1 ? "default" : "dc"}>
                {data.containers.length} cont
              </Badge>
            ) : (
              <Badge variant="muted">Chưa nạp</Badge>
            )}
          </div>
          {data && (
            <button
              type="button"
              onClick={() => void handleClear(slot)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100 transition-colors cursor-pointer"
              title={`Xóa dữ liệu Tàu ${slot}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Xóa Tàu {slot}
            </button>
          )}
        </div>

        <div className={cn("space-y-3", compact ? "p-3.5" : "p-4")}>
          {/* Optional vessel name input */}
          <div>
            <label
              htmlFor={`yard-vessel-name-${slot}`}
              className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1"
            >
              Tên Tàu {slot} (tùy chọn — mặc định theo tên file)
            </label>
            <input
              id={`yard-vessel-name-${slot}`}
              type="text"
              value={nameValue}
              onChange={(e) => setNameValue(e.target.value)}
              onBlur={() => {
                if (data && nameValue.trim() && nameValue.trim() !== data.vessel_name) {
                  void renameYardVessel(slot, nameValue);
                }
              }}
              placeholder={`VD: SITC HAI PHONG (Tàu ${slot})`}
              className="w-full min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <input
            ref={inputRef}
            type="file"
            accept=".xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => void handleFileSelect(slot, e.target.files?.[0])}
          />

          {data ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
              <div className="flex items-start gap-1.5 font-extrabold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="break-words">{data.vessel_name}</span>
              </div>
              <div className="flex items-start gap-1.5 text-slate-600">
                <FileSpreadsheet className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="break-all">{data.file_name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 font-semibold pt-0.5">
                <span>
                  Hợp lệ: <strong className="text-[#0F295C]">{data.containers.length}</strong> cont
                </span>
                <span>
                  Đã lọc ngoài Loadlist (AD=Y): <strong className="text-amber-700">{data.filtered_out_count}</strong>
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Hỗ trợ file <strong>.xls / .xlsx</strong> xuất từ cảng (tự đọc định dạng OOXML, bỏ dòng AD = Y, chuẩn hóa Line A01–B12).
            </p>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size={compact ? "sm" : "default"}
              disabled={isBusy}
              onClick={() => inputRef.current?.click()}
              className={cn("flex-1 font-extrabold", accentBtn)}
            >
              {data ? (
                <>
                  <RefreshCw className={cn("h-4 w-4", isBusy && "animate-spin")} aria-hidden="true" />
                  {isBusy ? "Đang đọc file..." : `Tải lại file Tàu ${slot}`}
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {isBusy ? "Đang đọc file..." : `Tải file Tàu ${slot} (.xls/.xlsx)`}
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">{[renderSlotCard(1), renderSlotCard(2)]}</div>;
}

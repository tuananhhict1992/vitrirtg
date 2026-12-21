"use client";

import React, { useRef, useState } from "react";
import { AppLink as Link } from "@/lib/router";
import { toPng } from "html-to-image";
import { CalendarCheck2, Download, Edit3, Eye, History, Moon, Plus, Sun, Trash2 } from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import { formatDateDDMMYYYY, formatVietnameseFullDate, TEAM_LABELS } from "@/lib/domain";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModalDialog } from "@/components/ui/dialog";
import { ShiftExportBoard } from "@/components/shift-export-board";
import { ShiftNoteDisplay } from "@/components/rich-note-editor";
import { isShiftNoteEmpty } from "@/lib/note-format";
import type { ShiftRecord } from "@/types/rtg";

export default function LichSuPage() {
  const { shifts, deleteShift } = useRtgStore();
  const [previewShift, setPreviewShift] = useState<ShiftRecord | null>(null);
  const [exporting, setExporting] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);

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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F295C] tracking-tight flex items-center gap-2">
            <History className="h-6 w-6 text-blue-600" aria-hidden="true" />
            LỊCH SỬ CÁC CA ĐÃ CẮT
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Xem lại, tải lại ảnh PNG hoặc mở lại để chỉnh sửa các lịch trực đã lưu.
          </p>
        </div>

        <Link
          href="/cat-ca"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white shadow-xs hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo ca mới
        </Link>
      </div>

      {shifts.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <CalendarCheck2 className="h-12 w-12 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="text-base font-bold text-slate-700">Chưa có ca trực nào trong lịch sử</p>
            <p className="text-sm text-slate-500">
              Khi bạn bấm Xuất file PNG ở Bước 4 của phân hệ Cắt Ca, lịch trực sẽ tự động lưu tại đây.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shifts.map((sh) => {
            const assignedCount = sh.assignments_snapshot.filter((a) => Boolean(a.staff_id)).length;
            const dcCount = sh.assignments_snapshot.filter((a) => a.is_transferred).length;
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
                      </div>
                      <h2 className="mt-2 text-base font-extrabold text-slate-900">
                        {formatVietnameseFullDate(sh.shift_date)}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Đã bố trí {assignedCount}/24 vị trí •{" "}
                        {sh.period_type === "first_half" ? "15 ngày đầu" : "15 ngày cuối"}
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
            <div className="overflow-x-auto pb-2">
              <ShiftExportBoard
                ref={boardRef}
                teamCode={previewShift.team_code}
                shiftType={previewShift.shift_type}
                shiftDate={previewShift.shift_date}
                assignments={previewShift.assignments_snapshot}
                note={previewShift.note}
              />
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

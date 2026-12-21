"use client";

import React, { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { ShiftExportBoard } from "@/components/shift-export-board";
import type { ShiftAssignment, ShiftType, TeamCode } from "@/types/rtg";

interface ScaledBoardPreviewProps {
  boardRef: React.RefObject<HTMLDivElement | null>;
  teamCode: TeamCode;
  shiftType: ShiftType;
  shiftDate: string;
  assignments: ShiftAssignment[];
  note: string;
}

const LOGICAL_WIDTH = 860;

/**
 * Responsive auto-scaling preview wrapper for the 860px Zalo PNG board.
 * - On phones (iOS/Android portrait & landscape), scales smoothly to fit 100% of screen width.
 * - Includes 1-tap toggle between "Vừa màn hình" (fit) and "Phóng to 100%" (1:1 pan).
 * - Attaches boardRef directly to the unscaled inner ShiftExportBoard so html-to-image
 *   always exports a razor-sharp 860px × 3x PNG without transform distortion.
 */
export function ScaledBoardPreview({
  boardRef,
  teamCode,
  shiftType,
  shiftDate,
  assignments,
  note,
}: ScaledBoardPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(LOGICAL_WIDTH);
  const [boardHeight, setBoardHeight] = useState<number>(820);
  const [zoomFull, setZoomFull] = useState<boolean>(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;

    const updateContainer = () => {
      setContainerWidth(container.clientWidth || LOGICAL_WIDTH);
    };
    updateContainer();

    const ro = new ResizeObserver(updateContainer);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const board = boardRef.current;
    if (!board || typeof ResizeObserver === "undefined") return;

    const updateHeight = () => {
      if (board.offsetHeight > 0) setBoardHeight(board.offsetHeight);
    };
    updateHeight();

    const ro = new ResizeObserver(updateHeight);
    ro.observe(board);
    return () => ro.disconnect();
  }, [boardRef, assignments, note, teamCode, shiftType, shiftDate]);

  const needsScale = containerWidth < LOGICAL_WIDTH;
  const scale = !zoomFull && needsScale ? Math.max(0.32, containerWidth / LOGICAL_WIDTH) : 1;
  const scaledHeight = Math.ceil(boardHeight * scale);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p className="text-xs font-semibold text-slate-600">
          {needsScale && !zoomFull
            ? `Đang thu gọn ${Math.round(scale * 100)}% vừa màn hình — file PNG xuất ra vẫn đạt độ nét 3x chuẩn Zalo.`
            : "Bản xem trước chuẩn gửi Zalo — độ phân giải cao (3x), sắc nét trên mọi thiết bị."}
        </p>

        {needsScale && (
          <button
            type="button"
            onClick={() => setZoomFull((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-[#0F295C] hover:bg-slate-50 shadow-2xs cursor-pointer shrink-0"
          >
            {zoomFull ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Thu gọn vừa màn hình
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                Phóng to 100%
              </>
            )}
          </button>
        )}
      </div>

      <div
        ref={containerRef}
        tabIndex={0}
        role="region"
        aria-label="Xem trước ảnh vị trí trực RTG"
        className={
          zoomFull
            ? "w-full overflow-x-auto pb-2 [-webkit-overflow-scrolling:touch]"
            : "w-full overflow-hidden flex justify-center"
        }
      >
        <div
          style={{
            width: zoomFull ? `${LOGICAL_WIDTH}px` : `${Math.round(LOGICAL_WIDTH * scale)}px`,
            height: `${scaledHeight}px`,
            position: "relative",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              width: `${LOGICAL_WIDTH}px`,
              transform: scale < 1 ? `scale(${scale})` : undefined,
              transformOrigin: "top left",
            }}
          >
            <ShiftExportBoard
              ref={boardRef}
              teamCode={teamCode}
              shiftType={shiftType}
              shiftDate={shiftDate}
              assignments={assignments}
              note={note}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { forwardRef } from "react";
import { LINE_A_CODES, LINE_B_CODES } from "@/lib/domain";
import { summarizeYardUploads } from "@/lib/yard-parser";
import type { YardContainerItem, YardUploadsState, YardViewFilter } from "@/types/rtg";

interface YardSummaryExportBoardProps {
  uploads: YardUploadsState;
  viewFilter: YardViewFilter;
  generatedAtLabel?: string;
}

/**
 * Zalo-ready high-resolution PNG board for Yard Data Summary (2 Vessels, LINE A01–B12 + Other Blocks).
 */
export const YardSummaryExportBoard = forwardRef<HTMLDivElement, YardSummaryExportBoardProps>(
  function YardSummaryExportBoard({ uploads, viewFilter, generatedAtLabel }, ref) {
    const summary = summarizeYardUploads(uploads, viewFilter);
    const showSplit = viewFilter === "combined" && summary.hasVessel1 && summary.hasVessel2;

    const modeTitle =
      viewFilter === "vessel_1"
        ? `TÀU 1: ${uploads.vessel1?.vessel_name ?? "Chưa nạp"}`
        : viewFilter === "vessel_2"
        ? `TÀU 2: ${uploads.vessel2?.vessel_name ?? "Chưa nạp"}`
        : "TỔNG HỢP 2 TÀU";

    const lineATotal = LINE_A_CODES.reduce((s, c) => s + (summary.standardLines[c]?.totalCount ?? 0), 0);
    const lineBTotal = LINE_B_CODES.reduce((s, c) => s + (summary.standardLines[c]?.totalCount ?? 0), 0);
    const activeTotal =
      viewFilter === "vessel_1"
        ? summary.vessel1Total
        : viewFilter === "vessel_2"
        ? summary.vessel2Total
        : summary.combinedTotal;

    const nowLabel =
      generatedAtLabel ||
      new Intl.DateTimeFormat("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date());

    const renderColumn = (title: string, codes: string[], colTotal: number) => (
      <div
        style={{
          borderRadius: "14px",
          border: "1px solid #CBD5E1",
          backgroundColor: "#FFFFFF",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "linear-gradient(90deg, #0D2C6B 0%, #154296 100%)",
            color: "#FFFFFF",
            padding: "10px 14px",
            fontWeight: 800,
            fontSize: "13px",
            letterSpacing: "0.03em",
          }}
        >
          <span>{title}</span>
          <span>{colTotal} cont</span>
        </div>
        <div style={{ padding: "8px", display: "flex", flexDirection: "column", gap: "5px" }}>
          {codes.map((code) => {
            const info = summary.standardLines[code];
            const count = info?.totalCount ?? 0;
            return (
              <div
                key={code}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "6px 10px",
                  borderRadius: "9px",
                  border: "1px solid #E2E8F0",
                  backgroundColor: count > 0 ? "#F8FAFC" : "#FFFFFF",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "46px",
                    height: "24px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: 800,
                    backgroundColor: count > 0 ? "#0F295C" : "#E2E8F0",
                    color: count > 0 ? "#FFFFFF" : "#64748B",
                  }}
                >
                  {code}
                </span>

                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  {showSplit && count > 0 && (
                    <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#475569" }}>
                      T1: {info.vessel1Count} | T2: {info.vessel2Count}
                    </span>
                  )}
                  <span
                    style={{
                      fontSize: "14px",
                      fontWeight: 800,
                      color: count > 0 ? "#0F172A" : "#94A3B8",
                      minWidth: "66px",
                      textAlign: "right",
                    }}
                  >
                    {count} cont
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );

    return (
      <div
        ref={ref}
        style={{
          width: "860px",
          backgroundColor: "#EEF3FA",
          padding: "20px",
          borderRadius: "20px",
          fontFamily: '"Be Vietnam Pro", Inter, system-ui, sans-serif',
          color: "#0F172A",
        }}
      >
        {/* Header */}
        <div
          style={{
            borderRadius: "18px",
            background: "linear-gradient(135deg, #0B2660 0%, #1656C1 55%, #2880F0 100%)",
            padding: "16px 24px",
            textAlign: "center",
            color: "#FFFFFF",
            marginBottom: "14px",
          }}
        >
          <div style={{ fontSize: "22px", fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase" }}>
            THỐNG KÊ DỮ LIỆU BÃI RTG
          </div>
          <div
            style={{
              display: "inline-block",
              marginTop: "8px",
              padding: "5px 18px",
              borderRadius: "999px",
              backgroundColor: "rgba(255,255,255,0.2)",
              border: "1px solid rgba(255,255,255,0.35)",
              fontSize: "12.5px",
              fontWeight: 700,
            }}
          >
            {modeTitle} • {activeTotal} CONTAINER • {nowLabel}
          </div>
        </div>

        {/* Vessel Info Strip */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: "10px",
            marginBottom: "14px",
          }}
        >
          <div
            style={{
              borderRadius: "12px",
              backgroundColor: "#FFFFFF",
              border: "1px solid #CBD5E1",
              padding: "10px 14px",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
              Tàu 1
            </div>
            <div style={{ fontSize: "18px", fontWeight: 800, color: "#0F295C", marginTop: "2px" }}>
              {summary.vessel1Total} cont
            </div>
            <div style={{ fontSize: "11.5px", fontWeight: 600, color: "#334155", marginTop: "2px" }}>
              {uploads.vessel1 ? uploads.vessel1.vessel_name : "Chưa nạp"}
            </div>
          </div>

          <div
            style={{
              borderRadius: "12px",
              backgroundColor: "#FFFFFF",
              border: "1px solid #CBD5E1",
              padding: "10px 14px",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
              Tàu 2
            </div>
            <div style={{ fontSize: "18px", fontWeight: 800, color: "#0F295C", marginTop: "2px" }}>
              {summary.vessel2Total} cont
            </div>
            <div style={{ fontSize: "11.5px", fontWeight: 600, color: "#334155", marginTop: "2px" }}>
              {uploads.vessel2 ? uploads.vessel2.vessel_name : "Chưa nạp"}
            </div>
          </div>

          <div
            style={{
              borderRadius: "12px",
              backgroundColor: "#EFF6FF",
              border: "1.5px solid #93C5FD",
              padding: "10px 14px",
            }}
          >
            <div style={{ fontSize: "11px", fontWeight: 700, color: "#1E3A8A", textTransform: "uppercase" }}>
              Tổng 2 Tàu hợp lệ
            </div>
            <div style={{ fontSize: "18px", fontWeight: 800, color: "#1D4ED8", marginTop: "2px" }}>
              {summary.combinedTotal} cont
            </div>
            <div style={{ fontSize: "11.5px", fontWeight: 600, color: "#334155", marginTop: "2px" }}>
              Đã lọc bỏ ngoài Loadlist
            </div>
          </div>
        </div>

        {/* 2-Column 24 Standard Lines Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          {renderColumn("LINE A (A01 – A12)", LINE_A_CODES, lineATotal)}
          {renderColumn("LINE B (B01 – B12)", LINE_B_CODES, lineBTotal)}
        </div>

        {/* Other Blocks outside A01–B12 */}
        {summary.otherBlocks.length > 0 && (
          <div
            style={{
              marginTop: "12px",
              borderRadius: "14px",
              border: "1px solid #CBD5E1",
              backgroundColor: "#FFFFFF",
              padding: "12px 14px",
            }}
          >
            <div style={{ fontSize: "12px", fontWeight: 800, color: "#0F295C", marginBottom: "8px", textTransform: "uppercase" }}>
              Các Line / Khu vực khác ngoài A01–B12 ({summary.otherBlocks.length})
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {summary.otherBlocks.map((b) => (
                <span
                  key={b.lineCode}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "5px 10px",
                    borderRadius: "8px",
                    backgroundColor: "#F1F5F9",
                    border: "1px solid #CBD5E1",
                    fontSize: "12px",
                    fontWeight: 800,
                    color: "#0F172A",
                  }}
                >
                  <span>{b.lineCode}:</span>
                  <span style={{ color: "#1D4ED8" }}>{b.totalCount} cont</span>
                  {showSplit && (
                    <span style={{ fontSize: "11px", fontWeight: 600, color: "#475569" }}>
                      (T1:{b.vessel1Count} | T2:{b.vessel2Count})
                    </span>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }
);

interface YardLineDetailExportBoardProps {
  lineCode: string;
  items: YardContainerItem[];
  showVesselBadge: boolean;
  subtitle?: string;
}

/**
 * Zalo-ready high-resolution PNG board for a single Line's 5-column container detail list.
 */
export const YardLineDetailExportBoard = forwardRef<HTMLDivElement, YardLineDetailExportBoardProps>(
  function YardLineDetailExportBoard({ lineCode, items, showVesselBadge, subtitle }, ref) {
    return (
      <div
        ref={ref}
        style={{
          width: "860px",
          backgroundColor: "#EEF3FA",
          padding: "20px",
          borderRadius: "20px",
          fontFamily: '"Be Vietnam Pro", Inter, system-ui, sans-serif',
          color: "#0F172A",
        }}
      >
        <div
          style={{
            borderRadius: "16px",
            background: "linear-gradient(135deg, #0B2660 0%, #1656C1 60%, #2880F0 100%)",
            padding: "14px 20px",
            color: "#FFFFFF",
            marginBottom: "12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div style={{ fontSize: "20px", fontWeight: 800, textTransform: "uppercase" }}>
              CHI TIẾT LINE {lineCode} • {items.length} CONTAINER
            </div>
            {subtitle && (
              <div style={{ fontSize: "12px", fontWeight: 600, opacity: 0.9, marginTop: "3px" }}>
                {subtitle}
              </div>
            )}
          </div>
          <div
            style={{
              padding: "5px 12px",
              borderRadius: "999px",
              backgroundColor: "rgba(255,255,255,0.2)",
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            Tổ RTG
          </div>
        </div>

        <div
          style={{
            borderRadius: "14px",
            border: "1px solid #CBD5E1",
            backgroundColor: "#FFFFFF",
            overflow: "hidden",
          }}
        >
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px", textAlign: "left" }}>
            <thead>
              <tr style={{ backgroundColor: "#0F295C", color: "#FFFFFF" }}>
                <th style={{ padding: "9px 10px", fontWeight: 800 }}>STT</th>
                <th style={{ padding: "9px 10px", fontWeight: 800 }}>BLOCK (S)</th>
                <th style={{ padding: "9px 10px", fontWeight: 800 }}>LOCATION (T)</th>
                <th style={{ padding: "9px 10px", fontWeight: 800 }}>ARR_TS (U)</th>
                <th style={{ padding: "9px 10px", fontWeight: 800 }}>CONTAINERNO (E)</th>
                <th style={{ padding: "9px 10px", fontWeight: 800 }}>DISCH_PORT (O)</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr
                  key={item.id}
                  style={{
                    backgroundColor: idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC",
                    borderBottom: "1px solid #E2E8F0",
                  }}
                >
                  <td style={{ padding: "7px 10px", fontWeight: 700, color: "#64748B" }}>{idx + 1}</td>
                  <td style={{ padding: "7px 10px", fontWeight: 800, color: "#0F172A" }}>
                    {item.block || "—"}
                    {showVesselBadge ? ` (T${item.vessel_slot})` : ""}
                  </td>
                  <td style={{ padding: "7px 10px", fontWeight: 700, fontFamily: "monospace", color: "#0F172A" }}>
                    {item.location || "—"}
                  </td>
                  <td style={{ padding: "7px 10px", fontWeight: 600, color: "#334155" }}>
                    {item.arr_ts_display}
                  </td>
                  <td style={{ padding: "7px 10px", fontWeight: 800, fontFamily: "monospace", color: "#0F295C" }}>
                    {item.container_no || "—"}
                  </td>
                  <td style={{ padding: "7px 10px", fontWeight: 700, color: "#0F172A" }}>
                    {item.disch_port || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
);

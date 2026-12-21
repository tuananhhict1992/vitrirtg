"use client";

import React, { forwardRef } from "react";
import {
  formatDateDDMMYYYY,
  groupColumnAssignmentsForRender,
  LINE_A_CODES,
  LINE_B_CODES,
  TEAM_LABELS,
} from "@/lib/domain";
import { ShiftNoteDisplay } from "@/components/rich-note-editor";
import type { ShiftAssignment, ShiftType, TeamCode } from "@/types/rtg";

interface ShiftExportBoardProps {
  teamCode: TeamCode;
  shiftType: ShiftType;
  shiftDate: string;
  assignments: ShiftAssignment[];
  note: string;
}

/**
 * Zalo-ready shift schedule board matching the exact port-ops template.
 * Fixed logical width (860px) ensures pixel-sharp 2-column PNG output (2x-3x)
 * even when exported from a narrow mobile screen.
 */
export const ShiftExportBoard = forwardRef<HTMLDivElement, ShiftExportBoardProps>(
  function ShiftExportBoard({ teamCode, shiftType, shiftDate, assignments, note }, ref) {
    const teamNumber = TEAM_LABELS[teamCode].toUpperCase();
    const shiftLabel = shiftType === "day" ? "CA NGÀY" : "CA ĐÊM";
    const dateLabel = formatDateDDMMYYYY(shiftDate);

    const renderColumn = (title: string, codes: string[]) => {
      const blocks = groupColumnAssignmentsForRender(codes, assignments);

      return (
        <div
          style={{
            flex: 1,
            borderRadius: "14px",
            overflow: "hidden",
            border: "1px solid #D7E2F0",
            backgroundColor: "#FFFFFF",
            boxShadow: "0 2px 8px rgba(15, 41, 92, 0.05)",
          }}
        >
          {/* Table Column Header */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "56px 56px 1fr",
              alignItems: "center",
              gap: "8px",
              background: "linear-gradient(90deg, #0D2C6B 0%, #154296 100%)",
              color: "#FFFFFF",
              padding: "10px 12px",
              fontWeight: 800,
              fontSize: "12px",
              letterSpacing: "0.03em",
            }}
          >
            <span>{title}</span>
            <span style={{ textAlign: "center" }}>P.T</span>
            <span>HỌ VÀ TÊN NHÂN VIÊN VẬN HÀNH</span>
          </div>

          {/* Rows & Merged Dual-Line Cards */}
          <div style={{ padding: "8px", display: "flex", flexDirection: "column", gap: "6px" }}>
            {blocks.map((block) => {
              if (block.type === "merged") {
                const { first, second } = block;
                const highlighted = Boolean(first.is_highlighted || second.is_highlighted);
                const isTransferred = Boolean(first.is_transferred || second.is_transferred);
                const transferTeam = first.transfer_team_code ?? second.transfer_team_code;

                return (
                  <div
                    key={`${first.line_code}-${second.line_code}`}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "112px 1fr",
                      alignItems: "center",
                      gap: "10px",
                      minHeight: "90px",
                      boxSizing: "border-box",
                      padding: "8px 9px",
                      borderRadius: "10px",
                      border: highlighted ? "1px solid #1659C7" : "1.5px solid #B6CEF2",
                      background: highlighted
                        ? "linear-gradient(90deg, #165CC8 0%, #2478EC 100%)"
                        : "linear-gradient(90deg, #F0F6FF 0%, #F8FBFF 100%)",
                    }}
                  >
                    {/* Left: Stacked 2 Lines + 2 Vehicles */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {[first, second].map((item) => (
                        <div
                          key={item.line_code}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "52px 52px",
                            gap: "8px",
                            alignItems: "center",
                          }}
                        >
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              height: "28px",
                              borderRadius: "7px",
                              fontSize: "12px",
                              fontWeight: 800,
                              backgroundColor: highlighted ? "rgba(255,255,255,0.22)" : "#DCE9FC",
                              color: highlighted ? "#FFFFFF" : "#10326E",
                            }}
                          >
                            {item.line_code}
                          </span>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              height: "28px",
                              borderRadius: "7px",
                              fontSize: "12px",
                              fontWeight: 800,
                              backgroundColor: highlighted ? "#FEF3C7" : "#FEF6DC",
                              color: "#92400E",
                              border: "1px solid #FDE68A",
                            }}
                          >
                            {item.vehicle_code}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Right: Merged Single Centered Operator Name */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "6px",
                        minWidth: 0,
                        paddingLeft: "10px",
                        height: "100%",
                        borderLeft: highlighted
                          ? "1.5px solid rgba(255,255,255,0.3)"
                          : "1.5px solid #CFE0F7",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: "14px",
                            fontWeight: 800,
                            color: highlighted ? "#FFFFFF" : "#0F172A",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {first.staff_name}
                        </div>
                        <div
                          style={{
                            marginTop: "2px",
                            fontSize: "10.5px",
                            fontWeight: 700,
                            color: highlighted ? "rgba(255,255,255,0.85)" : "#1D5BD6",
                          }}
                        >
                          Trực chập {first.line_code} – {second.line_code}
                        </div>
                      </div>

                      {isTransferred && (
                        <span
                          style={{
                            flexShrink: 0,
                            padding: "2px 8px",
                            borderRadius: "999px",
                            fontSize: "10.5px",
                            fontWeight: 800,
                            backgroundColor: highlighted ? "#FFFFFF" : "#EFE6FF",
                            color: "#6D28D9",
                            border: "1px solid #D8B4FE",
                          }}
                        >
                          {transferTeam ? TEAM_LABELS[transferTeam] : "Ca khác"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              const row = block.row;
              const code = row.line_code;
              const highlighted = Boolean(row.is_highlighted);
              const isMaint = row.vehicle_status === "maintenance";
              const staffName = isMaint
                ? "ĐANG BẢO DƯỠNG"
                : row.staff_name?.trim() || "— Chưa bố trí —";

              return (
                <div
                  key={code}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "52px 52px 1fr",
                    alignItems: "center",
                    gap: "8px",
                    minHeight: "42px",
                    boxSizing: "border-box",
                    padding: "7px 9px",
                    borderRadius: "10px",
                    border: highlighted
                      ? "1px solid #1659C7"
                      : isMaint
                      ? "1px dashed #FCA5A5"
                      : "1px solid #E5ECF5",
                    background: highlighted
                      ? "linear-gradient(90deg, #165CC8 0%, #2478EC 100%)"
                      : isMaint
                      ? "#FEF2F2"
                      : "#F8FAFD",
                  }}
                >
                  {/* Line Badge */}
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      height: "26px",
                      borderRadius: "7px",
                      fontSize: "12px",
                      fontWeight: 800,
                      backgroundColor: highlighted ? "rgba(255,255,255,0.22)" : "#E6EFFB",
                      color: highlighted ? "#FFFFFF" : "#10326E",
                    }}
                  >
                    {code}
                  </span>

                  {/* Vehicle Badge (P.T) */}
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      height: "26px",
                      borderRadius: "7px",
                      fontSize: "12px",
                      fontWeight: 800,
                      backgroundColor: highlighted ? "#FEF3C7" : "#FEF6DC",
                      color: "#92400E",
                      border: "1px solid #FDE68A",
                    }}
                  >
                    {row.vehicle_code ?? "—"}
                  </span>

                  {/* Operator Name + Team badge */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "6px",
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={{
                        fontSize: "13.5px",
                        fontWeight: 700,
                        color: highlighted
                          ? "#FFFFFF"
                          : isMaint
                          ? "#B91C1C"
                          : row.staff_id
                          ? "#0F172A"
                          : "#94A3B8",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {staffName}
                    </span>

                    {row.is_transferred && !isMaint && (
                      <span
                        style={{
                          flexShrink: 0,
                          padding: "2px 8px",
                          borderRadius: "999px",
                          fontSize: "10.5px",
                          fontWeight: 800,
                          backgroundColor: highlighted ? "#FFFFFF" : "#EFE6FF",
                          color: "#6D28D9",
                          border: "1px solid #D8B4FE",
                        }}
                      >
                        {row.transfer_team_code ? TEAM_LABELS[row.transfer_team_code] : "Ca khác"}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    };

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
        {/* Header Gradient Banner */}
        <div
          style={{
            borderRadius: "18px",
            background: "linear-gradient(135deg, #0B2660 0%, #1656C1 55%, #2880F0 100%)",
            padding: "18px 24px",
            textAlign: "center",
            color: "#FFFFFF",
            boxShadow: "0 8px 20px rgba(15, 41, 92, 0.22)",
            marginBottom: "16px",
          }}
        >
          <div
            style={{
              fontSize: "24px",
              fontWeight: 800,
              letterSpacing: "0.04em",
              lineHeight: 1.2,
              textTransform: "uppercase",
            }}
          >
            VỊ TRÍ TRỰC RTG {teamNumber}
          </div>
          <div
            style={{
              display: "inline-block",
              marginTop: "10px",
              padding: "6px 20px",
              borderRadius: "999px",
              backgroundColor: "rgba(255, 255, 255, 0.2)",
              border: "1px solid rgba(255, 255, 255, 0.35)",
              fontSize: "13px",
              fontWeight: 700,
              letterSpacing: "0.05em",
            }}
          >
            {shiftLabel} • NGÀY {dateLabel}
          </div>
        </div>

        {/* 2-Column Line A & Line B Grid */}
        <div style={{ display: "flex", gap: "14px", alignItems: "stretch" }}>
          {renderColumn("LINE A", LINE_A_CODES)}
          {renderColumn("LINE B", LINE_B_CODES)}
        </div>

        {/* Footer Note Bar */}
        <div
          style={{
            marginTop: "14px",
            borderRadius: "14px",
            backgroundColor: "#FFFFFF",
            border: "1px solid #D7E2F0",
            padding: "12px 14px",
            display: "flex",
            alignItems: "flex-start",
            gap: "12px",
          }}
        >
          <span
            style={{
              flexShrink: 0,
              marginTop: "1px",
              padding: "5px 12px",
              borderRadius: "8px",
              backgroundColor: "#FEF08A",
              color: "#854D0E",
              border: "1px solid #FDE047",
              fontSize: "11.5px",
              fontWeight: 800,
              letterSpacing: "0.04em",
            }}
          >
            GHI CHÚ CA
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <ShiftNoteDisplay html={note} />
          </div>
        </div>
      </div>
    );
  }
);

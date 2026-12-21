"use client";

import React, { forwardRef } from "react";
import { buildBoardGridBlocks, formatDateDDMMYYYY, TEAM_LABELS } from "@/lib/domain";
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
 * Zalo-ready shift schedule board matching the port-ops template.
 * Uses a unified 2-column × 12-row CSS Grid so BOTH:
 * - Vertical same-column merges (A02-A03 .. B10-B11) span 2 rows cleanly
 * - Horizontal cross-column merges (A01-B01 .. A12-B12) span full width across LINE A & LINE B
 */
export const ShiftExportBoard = forwardRef<HTMLDivElement, ShiftExportBoardProps>(
  function ShiftExportBoard({ teamCode, shiftType, shiftDate, assignments, note }, ref) {
    const teamNumber = TEAM_LABELS[teamCode].toUpperCase();
    const shiftLabel = shiftType === "day" ? "CA NGÀY" : "CA ĐÊM";
    const dateLabel = formatDateDDMMYYYY(shiftDate);
    const blocks = buildBoardGridBlocks(assignments);

    const renderColumnHeader = (title: string) => (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "54px 54px 1fr",
          alignItems: "center",
          gap: "8px",
          background: "linear-gradient(90deg, #0D2C6B 0%, #154296 100%)",
          color: "#FFFFFF",
          padding: "10px 12px",
          fontWeight: 800,
          fontSize: "12px",
          letterSpacing: "0.03em",
          borderRadius: "12px",
        }}
      >
        <span>{title}</span>
        <span style={{ textAlign: "center" }}>P.T</span>
        <span>HỌ VÀ TÊN NHÂN VIÊN VẬN HÀNH</span>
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
        {/* Header Gradient Banner */}
        <div
          style={{
            borderRadius: "18px",
            background: "linear-gradient(135deg, #0B2660 0%, #1656C1 55%, #2880F0 100%)",
            padding: "18px 24px",
            textAlign: "center",
            color: "#FFFFFF",
            boxShadow: "0 8px 20px rgba(15, 41, 92, 0.22)",
            marginBottom: "14px",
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

        {/* Unified Board Container */}
        <div
          style={{
            borderRadius: "16px",
            border: "1px solid #D7E2F0",
            backgroundColor: "#FFFFFF",
            padding: "10px",
            boxShadow: "0 2px 10px rgba(15, 41, 92, 0.05)",
          }}
        >
          {/* 2-Column Header */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "12px",
              marginBottom: "8px",
            }}
          >
            {renderColumnHeader("LINE A")}
            {renderColumnHeader("LINE B")}
          </div>

          {/* 2-Column × 12-Row Schedule Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gridTemplateRows: "repeat(12, minmax(42px, auto))",
              columnGap: "12px",
              rowGap: "6px",
            }}
          >
            {blocks.map((block) => {
              const gridPlacement: React.CSSProperties = {
                gridColumn: `${block.colStart} / span ${block.colSpan}`,
                gridRow: `${block.rowStart} / span ${block.rowSpan}`,
              };

              /* 1. CROSS-COLUMN HORIZONTAL MERGE (e.g., A01 – B01) */
              if (block.type === "merged_horizontal") {
                const { left, right } = block;
                const highlighted = Boolean(left.is_highlighted || right.is_highlighted);
                const isTransferred = Boolean(left.is_transferred || right.is_transferred);
                const transferTeam = left.transfer_team_code ?? right.transfer_team_code;

                return (
                  <div
                    key={`${left.line_code}-${right.line_code}`}
                    style={{
                      ...gridPlacement,
                      display: "grid",
                      gridTemplateColumns: "112px 1fr 112px",
                      alignItems: "center",
                      gap: "10px",
                      minHeight: "44px",
                      boxSizing: "border-box",
                      padding: "7px 10px",
                      borderRadius: "10px",
                      border: highlighted ? "1px solid #1659C7" : "1.5px solid #9FC3F2",
                      background: highlighted
                        ? "linear-gradient(90deg, #165CC8 0%, #2478EC 100%)"
                        : "linear-gradient(90deg, #EDF4FF 0%, #F7FAFF 50%, #EDF4FF 100%)",
                    }}
                  >
                    {/* Left: A0k + P.T */}
                    <div style={{ display: "grid", gridTemplateColumns: "52px 52px", gap: "8px" }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          height: "26px",
                          borderRadius: "7px",
                          fontSize: "12px",
                          fontWeight: 800,
                          backgroundColor: highlighted ? "rgba(255,255,255,0.22)" : "#DCE9FC",
                          color: highlighted ? "#FFFFFF" : "#10326E",
                        }}
                      >
                        {left.line_code}
                      </span>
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
                        {left.vehicle_code}
                      </span>
                    </div>

                    {/* Center: Unified Single Operator Name */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "8px",
                        minWidth: 0,
                        padding: "0 10px",
                        borderLeft: highlighted
                          ? "1.5px solid rgba(255,255,255,0.3)"
                          : "1.5px solid #C8DDF7",
                        borderRight: highlighted
                          ? "1.5px solid rgba(255,255,255,0.3)"
                          : "1.5px solid #C8DDF7",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "14px",
                          fontWeight: 800,
                          color: highlighted ? "#FFFFFF" : "#0F172A",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {left.staff_name}
                      </span>
                      <span
                        style={{
                          flexShrink: 0,
                          padding: "2px 8px",
                          borderRadius: "999px",
                          fontSize: "10.5px",
                          fontWeight: 800,
                          backgroundColor: highlighted ? "rgba(255,255,255,0.22)" : "#DBEAFE",
                          color: highlighted ? "#FFFFFF" : "#1D4ED8",
                        }}
                      >
                        Chập {left.line_code} – {right.line_code}
                      </span>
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

                    {/* Right: B0k + P.T */}
                    <div style={{ display: "grid", gridTemplateColumns: "52px 52px", gap: "8px" }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          height: "26px",
                          borderRadius: "7px",
                          fontSize: "12px",
                          fontWeight: 800,
                          backgroundColor: highlighted ? "rgba(255,255,255,0.22)" : "#DCE9FC",
                          color: highlighted ? "#FFFFFF" : "#10326E",
                        }}
                      >
                        {right.line_code}
                      </span>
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
                        {right.vehicle_code}
                      </span>
                    </div>
                  </div>
                );
              }

              /* 2. SAME-COLUMN VERTICAL MERGE (e.g., A02 – A03) */
              if (block.type === "merged_vertical") {
                const { first, second } = block;
                const highlighted = Boolean(first.is_highlighted || second.is_highlighted);
                const isTransferred = Boolean(first.is_transferred || second.is_transferred);
                const transferTeam = first.transfer_team_code ?? second.transfer_team_code;

                return (
                  <div
                    key={`${first.line_code}-${second.line_code}`}
                    style={{
                      ...gridPlacement,
                      display: "grid",
                      gridTemplateColumns: "112px 1fr",
                      alignItems: "center",
                      gap: "10px",
                      boxSizing: "border-box",
                      padding: "8px 9px",
                      borderRadius: "10px",
                      border: highlighted ? "1px solid #1659C7" : "1.5px solid #B6CEF2",
                      background: highlighted
                        ? "linear-gradient(90deg, #165CC8 0%, #2478EC 100%)"
                        : "linear-gradient(90deg, #F0F6FF 0%, #F8FBFF 100%)",
                    }}
                  >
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
                          Chập {first.line_code} – {second.line_code}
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

              /* 3. SINGLE LINE ROW */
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
                    ...gridPlacement,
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

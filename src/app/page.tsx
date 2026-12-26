"use client";

import React from "react";
import { AppLink as Link } from "@/lib/router";
import {
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  History,
  Layers,
  LogOut,
  Settings,
  Truck,
  Users,
} from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import { formatDateDDMMYYYY, formatDateISO, formatVietnameseFullDate, TEAM_LABELS } from "@/lib/domain";
import { summarizeYardUploads } from "@/lib/yard-parser";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function HomePage() {
  const { session, isAdmin, defaultTeam, staff, lineVehicles, shifts, yardUploads, signOut } = useRtgStore();
  const yardSummary = summarizeYardUploads(yardUploads, "combined");
  const todayIso = formatDateISO(new Date());
  const activeVehicles = lineVehicles.filter((v) => v.vehicle_status === "active").length;
  const activeStaffCount = staff.filter((s) => s.is_active).length;
  const latestShift = shifts[0] ?? null;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Hero Navy Header inspired by mobile/port-ops design */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#08193B] via-[#0F2C66] to-[#1D54B5] text-white p-5 sm:p-7 shadow-lg">
        {/* Decorative RTG Crane wireframe SVG */}
        <svg
          aria-hidden="true"
          viewBox="0 0 220 150"
          className="pointer-events-none absolute right-2 top-1 h-36 w-52 sm:h-44 sm:w-64 opacity-15"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        >
          <path d="M25 26h170M42 26L22 135M178 26l20 109M42 26l40 28h56l40-28M110 26v48" />
          <rect x="82" y="74" width="56" height="32" rx="4" />
          <circle cx="22" cy="140" r="6" />
          <circle cx="198" cy="140" r="6" />
        </svg>

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-blue-200 text-xs font-bold uppercase tracking-wider">
              <span>Hệ Thống Điều Hành Ca Trực</span>
              <span>•</span>
              <span>24 Phương Tiện G01–G24</span>
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight">
              QUẢN LÝ RTG • {TEAM_LABELS[defaultTeam].toUpperCase()}
            </h1>
            <p className="mt-1 text-sm text-blue-100/90">
              {formatVietnameseFullDate(todayIso)}
            </p>
          </div>

          {/* Floating Operator Greeting Pill */}
          <div className="rounded-2xl bg-white text-slate-900 px-4 py-3 shadow-md flex items-center justify-between gap-4 sm:min-w-64">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500">Xin chào,</span>
                <Badge variant={isAdmin ? "warning" : "default"}>
                  {isAdmin ? "Admin" : "Người dùng"}
                </Badge>
              </div>
              <div className="text-sm sm:text-base font-extrabold text-[#0F295C]">
                {session?.display_name ?? "Điều độ viên"}
              </div>
              <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                <CalendarDays className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                {TEAM_LABELS[defaultTeam]} • {formatDateDDMMYYYY(todayIso)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Đăng xuất"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* 4 Primary Large Action Cards (2x2 on Mobile/Tablet, 4 balanced cards on PC) */}
      <section aria-label="Chức năng chính" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Cắt Ca */}
        <Link
          href="/cat-ca"
          className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1967D2] to-[#124CB0] p-5 sm:p-6 text-white shadow-md hover:shadow-xl transition-all active:scale-[0.99] flex flex-col justify-between min-h-44"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="h-13 w-13 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
              <CalendarCheck2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
              4 Bước • PNG
            </span>
          </div>
          <div className="mt-5">
            <h2 className="text-xl font-extrabold tracking-tight flex items-center justify-between gap-2">
              <span>Cắt Ca</span>
              <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-blue-100">
              Điểm danh, phân bổ Line A01–B12, đổi chỗ nhanh & xuất ảnh Zalo.
            </p>
          </div>
        </Link>

        {/* Card 2: Thống kê Sản lượng */}
        <Link
          href="/san-luong"
          className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F8C8C] to-[#0B6A73] p-5 sm:p-6 text-white shadow-md hover:shadow-xl transition-all active:scale-[0.99] flex flex-col justify-between min-h-44"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="h-13 w-13 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
              <BarChart3 className="h-7 w-7" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
              AI OCR • MAX
            </span>
          </div>
          <div className="mt-5">
            <h2 className="text-xl font-extrabold tracking-tight flex items-center justify-between gap-2">
              <span>Thống kê Sản lượng</span>
              <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-teal-100">
              Quét ảnh bảng tuần, lọc Tháng / Quý / 6 Tháng & tổng năm T10–T9.
            </p>
          </div>
        </Link>

        {/* Card 3: Dữ liệu Bãi (2 Tàu) */}
        <Link
          href="/du-lieu-bai"
          className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#4F46E5] to-[#3730A3] p-5 sm:p-6 text-white shadow-md hover:shadow-xl transition-all active:scale-[0.99] flex flex-col justify-between min-h-44"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="h-13 w-13 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Layers className="h-7 w-7" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
              {yardSummary.hasAnyData ? `${yardSummary.combinedTotal} cont` : "2 Tàu • Excel"}
            </span>
          </div>
          <div className="mt-5">
            <h2 className="text-xl font-extrabold tracking-tight flex items-center justify-between gap-2">
              <span>Dữ liệu Bãi (2 Tàu)</span>
              <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-indigo-100">
              Thống kê container từng Line A01–B12, lọc Loadlist & tra cứu chi tiết.
            </p>
          </div>
        </Link>

        {/* Card 4: Cài đặt */}
        <Link
          href="/cai-dat"
          className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#334155] to-[#1E293B] p-5 sm:p-6 text-white shadow-md hover:shadow-xl transition-all active:scale-[0.99] flex flex-col justify-between min-h-44"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="h-13 w-13 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center">
              <Settings className="h-7 w-7" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
              Quản Trị
            </span>
          </div>
          <div className="mt-5">
            <h2 className="text-xl font-extrabold tracking-tight flex items-center justify-between gap-2">
              <span>Cài đặt</span>
              <ArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-200">
              Nhân sự 3 ca (Excel), định biên 15 ngày, vị trí xe & ghi chú PNG.
            </p>
          </div>
        </Link>
      </section>

      {/* Quick shortcut to Shift History + Operational Snapshot */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 border-blue-200/80 bg-white">
          <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                <History className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Lịch sử các ca đã cắt</h3>
                <p className="text-sm text-slate-500 mt-0.5">
                  {latestShift
                    ? `Gần nhất: ${TEAM_LABELS[latestShift.team_code]} • ${
                        latestShift.shift_type === "day" ? "Ca Ngày" : "Ca Đêm"
                      } • ${formatDateDDMMYYYY(latestShift.shift_date)}`
                    : "Chưa có ca nào được lưu. Bắt đầu cắt ca đầu tiên ngay."}
                </p>
              </div>
            </div>
            <Link
              href="/lich-su"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-100 transition-colors shrink-0"
            >
              Xem lịch sử ({shifts.length})
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 sm:p-5 flex items-center justify-around gap-3">
            <div className="text-center">
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Users className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                Nhân sự 3 ca
              </div>
              <div className="text-2xl font-extrabold text-[#0F295C] mt-0.5">{activeStaffCount}</div>
            </div>
            <div className="h-10 w-px bg-slate-200" />
            <div className="text-center">
              <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Truck className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                Xe sẵn sàng
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-0.5">
                {activeVehicles}
                <span className="text-sm font-semibold text-slate-400">/24</span>
              </div>
            </div>
            <div className="hidden sm:block">
              <Badge variant="success">Sẵn sàng</Badge>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

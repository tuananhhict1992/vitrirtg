"use client";

import React, { useState } from "react";
import { AppLink as Link, useAppPathname as usePathname } from "@/lib/router";
import {
  BarChart3,
  CalendarCheck2,
  History,
  Home,
  LogIn,
  LogOut,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import { TEAM_CODES, TEAM_LABELS } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { TeamCode } from "@/types/rtg";

const NAV_ITEMS = [
  { href: "/", label: "Trang chủ", mobileLabel: "Trang chủ", icon: Home },
  { href: "/cat-ca", label: "Cắt Ca", mobileLabel: "Cắt ca", icon: CalendarCheck2 },
  { href: "/lich-su", label: "Lịch sử Ca", mobileLabel: "Lịch sử", icon: History },
  { href: "/san-luong", label: "Thống kê Sản lượng", mobileLabel: "Thống kê", icon: BarChart3 },
  { href: "/cai-dat", label: "Cài đặt Hệ thống", mobileLabel: "Cài đặt", icon: Settings },
];

const BREADCRUMB_MAP: Record<string, string> = {
  "/": "Tổng quan",
  "/cat-ca": "Cắt Ca Trực Phương Tiện",
  "/lich-su": "Lịch Sử Các Ca Đã Cắt",
  "/san-luong": "Thống Kê Sản Lượng",
  "/cai-dat": "Cài Đặt Hệ Thống",
};

function LoginScreen() {
  const { supabaseEnabled, signInWithSupabase, signInDemo, defaultTeam } = useRtgStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedTeam, setSelectedTeam] = useState<TeamCode>(defaultTeam);
  const [operatorName, setOperatorName] = useState("Điều độ viên RTG");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSupabaseSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await signInWithSupabase(email.trim(), password);
    setSubmitting(false);
    if (res.error) setError(res.error);
  }

  return (
    <div className="min-h-dvh bg-gradient-to-br from-[#081738] via-[#0F295C] to-[#1A4B9C] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-2xl border border-white/20">
        <div className="flex items-center gap-3 mb-5">
          <div className="h-12 w-12 rounded-2xl bg-[#0F295C] flex items-center justify-center text-white shadow-md">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#0F295C] tracking-tight">QUẢN LÝ TỔ RTG</h1>
            <p className="text-xs font-medium text-slate-500">Cắt Ca Phương Tiện & Thống Kê Sản Lượng</p>
          </div>
        </div>

        {supabaseEnabled ? (
          <form onSubmit={handleSupabaseSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                Email tài khoản Supabase
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="dieudo.ca1@cang.vn"
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                Mật khẩu
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <Button type="submit" variant="navy" size="lg" className="w-full" disabled={submitting}>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {submitting ? "Đang đăng nhập..." : "Đăng nhập hệ thống"}
            </Button>
          </form>
        ) : (
          <div className="rounded-2xl bg-blue-50 border border-blue-200 p-3.5 text-xs text-blue-900 mb-5">
            <p className="font-bold flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />
              Chế độ vận hành thử nội bộ (Local Demo)
            </p>
            <p className="mt-1 text-blue-800/90 leading-relaxed">
              Chưa phát hiện biến môi trường Supabase trong <code className="font-mono font-semibold">.env.local</code>. Bạn có thể vào ngay với dữ liệu mẫu 3 Ca, 24 xe <code className="font-mono font-semibold">G01–G24</code> và quy tắc <span className="font-semibold">Lê Ngọc Cường (B12)</span>.
            </p>
          </div>
        )}

        <div className={cn("space-y-4", supabaseEnabled && "mt-6 pt-5 border-t border-slate-200")}>
          <div>
            <span className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Chọn Ca mặc định của tài khoản
            </span>
            <div className="grid grid-cols-3 gap-2">
              {TEAM_CODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedTeam(code)}
                  className={cn(
                    "min-h-11 rounded-xl border text-sm font-bold transition-all cursor-pointer",
                    selectedTeam === code
                      ? "bg-[#0F295C] text-white border-[#0F295C] shadow-sm"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  )}
                >
                  {TEAM_LABELS[code]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="demo-name" className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Tên người điều hành
            </label>
            <input
              id="demo-name"
              type="text"
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <Button
            type="button"
            variant={supabaseEnabled ? "outline" : "default"}
            size="lg"
            className="w-full"
            onClick={() => signInDemo(selectedTeam, operatorName.trim() || "Điều độ viên RTG")}
          >
            Vào ứng dụng ({TEAM_LABELS[selectedTeam]})
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { ready, session, defaultTeam, signOut, syncNotice } = useRtgStore();

  if (!ready) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#0B1F4B] text-white">
        <div className="text-center space-y-2">
          <div className="h-10 w-10 mx-auto rounded-full border-4 border-white/30 border-t-white animate-spin" />
          <p className="text-sm font-semibold tracking-wide">Đang tải hệ thống Tổ RTG...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  const pageTitle = BREADCRUMB_MAP[pathname] ?? "Hệ Thống Tổ RTG";

  return (
    <div className="min-h-dvh flex bg-slate-100">
      {/* Desktop / Tablet Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-gradient-to-b from-[#091A3E] via-[#0F295C] to-[#0B1F4B] text-white shadow-xl z-30">
        <div className="px-5 py-6 border-b border-white/10">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-200 font-extrabold text-sm">
              RTG
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-wide leading-tight">QUẢN LÝ RTG</div>
              <div className="text-[11px] text-blue-200/80 font-medium">Hệ Thống Điều Hành Ca Trực</div>
            </div>
          </Link>
        </div>

        <nav aria-label="Điều hướng chính" className="flex-1 px-3 py-4 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition-all",
                  active
                    ? "bg-blue-600 text-white shadow-md shadow-blue-950/40"
                    : "text-blue-100/80 hover:bg-white/10 hover:text-white"
                )}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="rounded-xl bg-white/10 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white truncate">{session.display_name}</span>
              <span className="rounded-md bg-blue-500/30 px-2 py-0.5 text-[10px] font-bold text-blue-100">
                {TEAM_LABELS[defaultTeam]}
              </span>
            </div>
            <p className="text-[11px] text-blue-200/75 mt-0.5 truncate">
              {session.mode === "supabase" ? "Kết nối Supabase Live" : "Chế độ Demo cục bộ"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 py-2.5 text-xs font-semibold text-blue-100 hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Desktop Top Breadcrumb Bar */}
        <header className="hidden lg:flex items-center justify-between bg-white border-b border-slate-200 px-6 py-3.5 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-400 font-medium">Hệ thống RTG</span>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-[#0F295C]">{pageTitle}</span>
          </div>
          <div className="flex items-center gap-3">
            {session.mode === "demo" && <Badge variant="warning">Dữ liệu Demo</Badge>}
            <Badge variant="navy">{TEAM_LABELS[defaultTeam]}</Badge>
            <span className="text-sm font-semibold text-slate-700">{session.display_name}</span>
          </div>
        </header>

        {syncNotice && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs font-medium text-amber-900">
            {syncNotice}
          </div>
        )}

        <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 py-4 sm:px-6 sm:py-6 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Điều hướng di động"
        className="mobile-bottom-nav lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
      >
        <div className="grid grid-cols-4 gap-1 max-w-lg mx-auto pt-1.5">
          {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[3], NAV_ITEMS[4]].map((item) => {
            const active =
              pathname === item.href || (item.href === "/cat-ca" && pathname === "/lich-su");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold transition-colors",
                  active ? "text-blue-700 bg-blue-50/80" : "text-slate-500 hover:text-slate-800"
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

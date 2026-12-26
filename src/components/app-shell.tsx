"use client";

import React, { useState } from "react";
import { AppLink as Link, useAppPathname as usePathname } from "@/lib/router";
import {
  BarChart3,
  CalendarCheck2,
  Eye,
  EyeOff,
  History,
  Home,
  KeyRound,
  Layers,
  LogIn,
  LogOut,
  Settings,
  Shield,
  ShieldCheck,
  User,
} from "lucide-react";
import { useRtgStore } from "@/context/rtg-store";
import { TEAM_LABELS } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const NAV_ITEMS = [
  { href: "/", label: "Trang chủ", mobileLabel: "Trang chủ", icon: Home },
  { href: "/cat-ca", label: "Cắt Ca", mobileLabel: "Cắt ca", icon: CalendarCheck2 },
  { href: "/lich-su", label: "Lịch sử Ca", mobileLabel: "Lịch sử", icon: History },
  { href: "/du-lieu-bai", label: "Dữ liệu Bãi (2 Tàu)", mobileLabel: "Bãi", icon: Layers },
  { href: "/san-luong", label: "Thống kê Sản lượng", mobileLabel: "Sản lượng", icon: BarChart3 },
  { href: "/cai-dat", label: "Cài đặt Hệ thống", mobileLabel: "Cài đặt", icon: Settings },
];

const BREADCRUMB_MAP: Record<string, string> = {
  "/": "Tổng quan",
  "/cat-ca": "Cắt Ca Trực Phương Tiện",
  "/lich-su": "Lịch Sử Các Ca Đã Cắt",
  "/du-lieu-bai": "Dữ Liệu Bãi (2 Tàu)",
  "/san-luong": "Thống Kê Sản Lượng",
  "/cai-dat": "Cài Đặt Hệ Thống",
};

function LoginScreen() {
  const { supabaseEnabled, signInWithAccount, signInWithSupabase } = useRtgStore();
  const [authMode, setAuthMode] = useState<"account" | "supabase">("account");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res =
      authMode === "supabase"
        ? await signInWithSupabase(username.trim(), password)
        : await signInWithAccount(username.trim(), password);
    setSubmitting(false);
    if (res.error) setError(res.error);
  }

  return (
    <div className="min-h-dvh bg-gradient-to-br from-[#081738] via-[#0F295C] to-[#1A4B9C] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 shadow-2xl border border-white/20 space-y-5">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-[#0F295C] flex items-center justify-center text-white shadow-md shrink-0">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#0F295C] tracking-tight">QUẢN LÝ TỔ RTG</h1>
            <p className="text-xs font-medium text-slate-500">Đăng nhập hệ thống điều hành ca trực</p>
          </div>
        </div>

        {supabaseEnabled && (
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode("account");
                setError(null);
              }}
              className={cn(
                "min-h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                authMode === "account" ? "bg-[#0F295C] text-white" : "text-slate-600"
              )}
            >
              Tài khoản nội bộ
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("supabase");
                setError(null);
              }}
              className={cn(
                "min-h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                authMode === "supabase" ? "bg-[#0F295C] text-white" : "text-slate-600"
              )}
            >
              Email Supabase
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5"
            >
              {authMode === "supabase" ? "Email Supabase" : "Tên đăng nhập"}
            </label>
            <input
              id="login-username"
              type={authMode === "supabase" ? "email" : "text"}
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={authMode === "supabase" ? "dieudo@cang.vn" : "VD: admin, ca1, ca2, ca3..."}
              className="w-full min-h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5"
            >
              Mật khẩu
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full min-h-11 rounded-xl border border-slate-300 pl-3.5 pr-11 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <Button type="submit" variant="navy" size="lg" className="w-full" disabled={submitting}>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {submitting ? "Đang xác thực..." : "Đăng nhập"}
          </Button>
        </form>

        {/* Helpful quick-fill credentials for first-time setup */}
        {authMode === "account" && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <KeyRound className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              Tài khoản mặc định (Admin có thể đổi mật khẩu / tạo & xóa nick trong Cài đặt):
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setUsername("admin");
                  setPassword("admin123");
                  setError(null);
                }}
                className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-left hover:bg-blue-50 transition-colors cursor-pointer"
              >
                <div className="text-xs font-extrabold text-[#0F295C]">Admin</div>
                <div className="text-[11px] font-mono text-slate-600">admin / admin123</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername("ca1");
                  setPassword("123456");
                  setError(null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <div className="text-xs font-extrabold text-slate-800">Người dùng (Ca 1)</div>
                <div className="text-[11px] font-mono text-slate-600">ca1 / 123456</div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { ready, session, isAdmin, defaultTeam, signOut, syncNotice } = useRtgStore();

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
          <div className="rounded-xl bg-white/10 px-3.5 py-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white truncate">{session.display_name}</span>
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0",
                  isAdmin ? "bg-amber-400 text-slate-950" : "bg-blue-500/40 text-blue-100"
                )}
              >
                {isAdmin ? <Shield className="h-3 w-3" /> : <User className="h-3 w-3" />}
                {isAdmin ? "Admin" : "User"}
              </span>
            </div>
            <p className="text-[11px] text-blue-200/80 truncate">
              @{session.username} • {TEAM_LABELS[defaultTeam]}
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
        <header className="hidden lg:flex items-center justify-between bg-white border-b border-slate-200 px-6 py-3.5 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-400 font-medium">Hệ thống RTG</span>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-[#0F295C]">{pageTitle}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Badge variant={isAdmin ? "warning" : "default"}>
              {isAdmin ? "Quản trị viên (Admin)" : "Người dùng"}
            </Badge>
            <Badge variant="navy">{TEAM_LABELS[defaultTeam]}</Badge>
            <span className="text-sm font-semibold text-slate-700">{session.display_name}</span>
          </div>
        </header>

        {syncNotice && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs font-medium text-amber-900">
            {syncNotice}
          </div>
        )}

        <main className="flex-1 w-full max-w-7xl mx-auto px-3 py-3.5 sm:px-6 sm:py-6 pb-24 lg:pb-8 overflow-x-clip">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Điều hướng di động"
        className="mobile-bottom-nav lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
      >
        <div className="grid grid-cols-5 gap-0.5 max-w-lg mx-auto pt-1.5">
          {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[3], NAV_ITEMS[4], NAV_ITEMS[5]].map((item) => {
            const active =
              pathname === item.href || (item.href === "/cat-ca" && pathname === "/lich-su");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 px-0.5 text-[10.5px] leading-tight font-bold text-center transition-colors",
                  active ? "text-blue-700 bg-blue-50/80" : "text-slate-500 hover:text-slate-800"
                )}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

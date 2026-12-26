import React from "react";
import { RtgStoreProvider } from "@/context/rtg-store";
import { AppShell } from "@/components/app-shell";
import { RouterProvider, useAppPathname } from "@/lib/router";
import HomePage from "@/app/page";
import CatCaPage from "@/app/cat-ca/page";
import LichSuPage from "@/app/lich-su/page";
import SanLuongPage from "@/app/san-luong/page";
import DuLieuBaiPage from "@/app/du-lieu-bai/page";
import SettingsPage from "@/app/cai-dat/page";

function PageSwitch() {
  const pathname = useAppPathname();

  switch (pathname) {
    case "/cat-ca":
      return <CatCaPage />;
    case "/lich-su":
      return <LichSuPage />;
    case "/san-luong":
      return <SanLuongPage />;
    case "/du-lieu-bai":
      return <DuLieuBaiPage />;
    case "/cai-dat":
      return <SettingsPage />;
    case "/":
    default:
      return <HomePage />;
  }
}

export default function App() {
  return (
    <RouterProvider>
      <RtgStoreProvider>
        <AppShell>
          <PageSwitch />
        </AppShell>
      </RtgStoreProvider>
    </RouterProvider>
  );
}

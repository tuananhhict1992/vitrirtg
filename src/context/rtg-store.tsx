"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { applyProductivityMerge, QUICK_SHIFT_NOTES } from "@/lib/domain";
import { hashAccountPassword, normalizeUsername } from "@/lib/auth-crypto";
import {
  buildSeedProductivity,
  SEED_ACCOUNTS,
  SEED_LINE_VEHICLES,
  SEED_PERIOD_PRESETS,
  SEED_SHIFTS,
  SEED_STAFF,
} from "@/lib/seed-data";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
  AppAccount,
  LineVehicle,
  MonthlyProductivity,
  OcrExtractedRow,
  PeriodPreset,
  PeriodType,
  ProductivityBatch,
  ProductivityPreviewRow,
  ShiftNoteSettings,
  ShiftRecord,
  StaffMember,
  TeamCode,
  UserRole,
  UserSession,
  VesselSlot,
  YardContainerItem,
  YardUploadSlotData,
  YardUploadsState,
} from "@/types/rtg";

const STORAGE_KEYS = {
  SESSION: "rtg_ops_session_v1",
  DEFAULT_TEAM: "rtg_ops_default_team_v1",
  DEMO_DB: "rtg_ops_demo_db_v1",
  YARD_UPLOADS: "rtg_ops_yard_uploads_v1",
};

function loadLocalYardUploads(): YardUploadsState {
  if (typeof window === "undefined") return { vessel1: null, vessel2: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.YARD_UPLOADS);
    if (!raw) return { vessel1: null, vessel2: null };
    const parsed = JSON.parse(raw) as Partial<YardUploadsState>;
    return {
      vessel1: parsed.vessel1 ?? null,
      vessel2: parsed.vessel2 ?? null,
    };
  } catch {
    return { vessel1: null, vessel2: null };
  }
}

function persistLocalYardUploads(next: YardUploadsState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.YARD_UPLOADS, JSON.stringify(next));
  } catch {
    // Ignore localStorage quota overflow gracefully
  }
}

interface DemoDbShape {
  accounts: AppAccount[];
  staff: StaffMember[];
  periodPresets: PeriodPreset[];
  lineVehicles: LineVehicle[];
  shifts: ShiftRecord[];
  monthlyProductivity: MonthlyProductivity[];
  productivityBatches: ProductivityBatch[];
  shiftNoteSettings: ShiftNoteSettings;
}

const DEFAULT_SHIFT_NOTE_SETTINGS: ShiftNoteSettings = {
  default_note: QUICK_SHIFT_NOTES[0],
  quick_notes: [...QUICK_SHIFT_NOTES],
};

function createInitialDemoDb(): DemoDbShape {
  return {
    accounts: SEED_ACCOUNTS,
    staff: SEED_STAFF,
    periodPresets: SEED_PERIOD_PRESETS,
    lineVehicles: SEED_LINE_VEHICLES,
    shifts: SEED_SHIFTS,
    monthlyProductivity: buildSeedProductivity(),
    productivityBatches: [],
    shiftNoteSettings: DEFAULT_SHIFT_NOTE_SETTINGS,
  };
}

function loadDemoDb(): DemoDbShape {
  if (typeof window === "undefined") return createInitialDemoDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.DEMO_DB);
    if (!raw) return createInitialDemoDb();
    const parsed = JSON.parse(raw) as Partial<DemoDbShape>;
    const parsedPresets = parsed.periodPresets?.length ? parsed.periodPresets : SEED_PERIOD_PRESETS;
    const hydratedPresets = parsedPresets.map((p) => {
      if (p.line_assignments !== undefined) return p;
      const seedMatch = SEED_PERIOD_PRESETS.find(
        (sp) => sp.team_code === p.team_code && sp.period_type === p.period_type
      );
      return {
        ...p,
        line_assignments: seedMatch?.line_assignments ?? {},
      };
    });

    const parsedAccounts =
      Array.isArray(parsed.accounts) && parsed.accounts.length > 0 ? parsed.accounts : SEED_ACCOUNTS;

    return {
      accounts: parsedAccounts,
      staff: parsed.staff?.length ? parsed.staff : SEED_STAFF,
      periodPresets: hydratedPresets,
      lineVehicles: parsed.lineVehicles?.length ? parsed.lineVehicles : SEED_LINE_VEHICLES,
      shifts: Array.isArray(parsed.shifts) ? parsed.shifts : SEED_SHIFTS,
      monthlyProductivity: Array.isArray(parsed.monthlyProductivity)
        ? parsed.monthlyProductivity.map((r) => {
            const total = Number(r.productivity_value) || 0;
            const hasSplit = r.lift_value !== undefined || r.shifting_value !== undefined;
            const lift = hasSplit ? Number(r.lift_value) || 0 : Math.round(total * 0.72);
            const shifting = hasSplit ? Number(r.shifting_value) || 0 : Math.max(0, total - lift);
            return { ...r, productivity_value: total, lift_value: lift, shifting_value: shifting };
          })
        : buildSeedProductivity(),
      productivityBatches: Array.isArray(parsed.productivityBatches) ? parsed.productivityBatches : [],
      shiftNoteSettings: parsed.shiftNoteSettings
        ? {
            default_note: parsed.shiftNoteSettings.default_note ?? DEFAULT_SHIFT_NOTE_SETTINGS.default_note,
            quick_notes: Array.isArray(parsed.shiftNoteSettings.quick_notes)
              ? parsed.shiftNoteSettings.quick_notes
              : DEFAULT_SHIFT_NOTE_SETTINGS.quick_notes,
            updated_at: parsed.shiftNoteSettings.updated_at,
          }
        : DEFAULT_SHIFT_NOTE_SETTINGS,
    };
  } catch {
    return createInitialDemoDb();
  }
}

function persistDemoDb(db: DemoDbShape) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.DEMO_DB, JSON.stringify(db));
  } catch {
    // Ignore quota errors
  }
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface RtgStoreValue {
  ready: boolean;
  supabaseEnabled: boolean;
  session: UserSession | null;
  isAdmin: boolean;
  accounts: AppAccount[];
  defaultTeam: TeamCode;
  staff: StaffMember[];
  periodPresets: PeriodPreset[];
  lineVehicles: LineVehicle[];
  shifts: ShiftRecord[];
  monthlyProductivity: MonthlyProductivity[];
  productivityBatches: ProductivityBatch[];
  shiftNoteSettings: ShiftNoteSettings;
  yardUploads: YardUploadsState;
  syncNotice: string | null;

  signInWithAccount: (username: string, password: string) => Promise<{ error?: string }>;
  signInWithSupabase: (email: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  setDefaultTeam: (team: TeamCode) => void;

  // Admin account management
  createAccount: (input: {
    username: string;
    password: string;
    display_name: string;
    role: UserRole;
    default_team: TeamCode;
  }) => Promise<{ account?: AppAccount; error?: string }>;
  updateAccount: (
    id: string,
    patch: {
      display_name?: string;
      role?: UserRole;
      default_team?: TeamCode;
      is_active?: boolean;
      new_password?: string;
    }
  ) => Promise<{ error?: string }>;
  deleteAccount: (id: string) => Promise<{ error?: string }>;

  // Staff actions
  addStaff: (input: Omit<StaffMember, "id">) => Promise<StaffMember>;
  updateStaff: (id: string, patch: Partial<StaffMember>) => Promise<void>;
  deleteStaff: (ids: string[]) => Promise<number>;
  bulkImportStaff: (rows: Array<Omit<StaffMember, "id">>) => Promise<{ added: number; updated: number }>;

  // Period presets
  savePeriodPreset: (
    teamCode: TeamCode,
    periodType: PeriodType,
    staffIds: string[],
    lineAssignments?: Record<string, string>
  ) => Promise<void>;

  // Vehicles
  swapLineVehicles: (lineA: string, lineB: string) => Promise<void>;
  updateLineVehicle: (lineCode: string, patch: Partial<LineVehicle>) => Promise<void>;
  assignVehicleToLine: (lineCode: string, newVehicleCode: string) => Promise<void>;

  // Shifts
  saveShift: (shift: Omit<ShiftRecord, "id" | "created_at"> & { id?: string }) => Promise<ShiftRecord>;
  deleteShift: (shiftId: string) => Promise<void>;

  // Shift note settings (for PNG export)
  saveShiftNoteSettings: (settings: ShiftNoteSettings) => Promise<void>;

  // Yard uploads (2 independent vessels)
  saveYardUpload: (data: YardUploadSlotData) => Promise<void>;
  clearYardUpload: (slot: VesselSlot) => Promise<void>;
  renameYardVessel: (slot: VesselSlot, vesselName: string) => Promise<void>;

  // Productivity
  commitProductivityBatch: (params: {
    year: number;
    month: number;
    previewRows: ProductivityPreviewRow[];
    rawOcrRows: OcrExtractedRow[];
    imageStoragePath?: string | null;
  }) => Promise<ProductivityBatch>;
  undoProductivityBatch: (batchId: string) => Promise<void>;
  resetDemoData: () => void;
}

const RtgStoreContext = createContext<RtgStoreValue | null>(null);

export function RtgStoreProvider({ children }: { children: React.ReactNode }) {
  const supabaseEnabled = isSupabaseConfigured();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<UserSession | null>(null);
  const [defaultTeam, setDefaultTeamState] = useState<TeamCode>("CA_1");
  const [db, setDb] = useState<DemoDbShape>(() => createInitialDemoDb());
  const [yardUploads, setYardUploads] = useState<YardUploadsState>(() => loadLocalYardUploads());
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const setDbAndPersist = useCallback(
    (updater: (prev: DemoDbShape) => DemoDbShape, modeOverride?: "supabase" | "demo") => {
      setDb((prev) => {
        const next = updater(prev);
        if ((modeOverride ?? session?.mode ?? "demo") === "demo") {
          persistDemoDb(next);
        }
        return next;
      });
    },
    [session?.mode]
  );

  const loadFromSupabase = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return false;
    try {
      const [staffRes, presetRes, vehicleRes, shiftRes, prodRes, batchRes, settingsRes, accountsRes, yardRes] = await Promise.all([
        supabase.from("rtg_ops_staff").select("*").order("full_name", { ascending: true }),
        supabase.from("rtg_ops_period_presets").select("*"),
        supabase.from("rtg_ops_line_vehicles").select("*").order("line_code", { ascending: true }),
        supabase.from("rtg_ops_shifts").select("*").order("shift_date", { ascending: false }).limit(60),
        supabase.from("rtg_ops_monthly_productivity").select("*"),
        supabase.from("rtg_ops_productivity_batches").select("*").order("created_at", { ascending: false }).limit(30),
        supabase.from("rtg_ops_settings").select("*").eq("key", "shift_notes").maybeSingle(),
        supabase.from("rtg_ops_accounts").select("*").order("created_at", { ascending: true }),
        supabase.from("rtg_ops_yard_uploads").select("*"),
      ]);

      if (staffRes.error || vehicleRes.error) {
        setSyncNotice("Chưa chạy SQL migration rtg_ops_* trên Supabase — tạm dùng dữ liệu mẫu cục bộ.");
        return false;
      }

      const rawNoteSettings = (settingsRes.data as { value?: Partial<ShiftNoteSettings> } | null)?.value;
      const loadedNoteSettings: ShiftNoteSettings = rawNoteSettings
        ? {
            default_note: rawNoteSettings.default_note ?? DEFAULT_SHIFT_NOTE_SETTINGS.default_note,
            quick_notes: Array.isArray(rawNoteSettings.quick_notes)
              ? rawNoteSettings.quick_notes
              : DEFAULT_SHIFT_NOTE_SETTINGS.quick_notes,
            updated_at: rawNoteSettings.updated_at,
          }
        : DEFAULT_SHIFT_NOTE_SETTINGS;

      const remoteAccounts = (accountsRes.data as AppAccount[] | null) ?? [];

      if (!yardRes.error && Array.isArray(yardRes.data)) {
        const nextYard: YardUploadsState = { vessel1: null, vessel2: null };
        for (const row of yardRes.data as Array<{
          vessel_slot: number;
          vessel_name: string;
          file_name: string;
          total_raw_rows: number;
          filtered_out_count: number;
          containers_json: YardContainerItem[];
          uploaded_by?: string | null;
          uploaded_at: string;
        }>) {
          const slot: VesselSlot = row.vessel_slot === 2 ? 2 : 1;
          const mapped: YardUploadSlotData = {
            vessel_slot: slot,
            vessel_name: row.vessel_name || `Tàu ${slot}`,
            file_name: row.file_name || "",
            total_raw_rows: Number(row.total_raw_rows) || 0,
            filtered_out_count: Number(row.filtered_out_count) || 0,
            containers: Array.isArray(row.containers_json) ? row.containers_json : [],
            uploaded_by: row.uploaded_by ?? null,
            uploaded_at: row.uploaded_at || new Date().toISOString(),
          };
          if (slot === 1) nextYard.vessel1 = mapped;
          else nextYard.vessel2 = mapped;
        }
        setYardUploads(nextYard);
        persistLocalYardUploads(nextYard);
      }

      setDb({
        accounts: remoteAccounts.length > 0 ? remoteAccounts : SEED_ACCOUNTS,
        staff: (staffRes.data as StaffMember[]) ?? [],
        periodPresets: (presetRes.data as PeriodPreset[]) ?? [],
        lineVehicles: (vehicleRes.data as LineVehicle[])?.length
          ? (vehicleRes.data as LineVehicle[])
          : SEED_LINE_VEHICLES,
        shifts: (shiftRes.data as ShiftRecord[]) ?? [],
        monthlyProductivity: ((prodRes.data as MonthlyProductivity[]) ?? []).map((r) => ({
          ...r,
          productivity_value: Number(r.productivity_value) || 0,
          lift_value: Number(r.lift_value) || 0,
          shifting_value: Number(r.shifting_value) || 0,
        })),
        productivityBatches: (batchRes.data as ProductivityBatch[]) ?? [],
        shiftNoteSettings: loadedNoteSettings,
      });
      setSyncNotice(null);
      return true;
    } catch {
      setSyncNotice("Không thể kết nối Supabase — tạm dùng dữ liệu mẫu cục bộ.");
      return false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const savedTeam = (window.localStorage.getItem(STORAGE_KEYS.DEFAULT_TEAM) as TeamCode | null) || "CA_1";
      setDefaultTeamState(savedTeam);

      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { data } = await supabase.auth.getUser();
        if (active && data.user) {
          const teamMeta = (data.user.user_metadata?.team_code as TeamCode | undefined) || savedTeam;
          const roleMeta = (data.user.user_metadata?.role as UserRole | undefined) || "admin";
          setSession({
            id: data.user.id,
            username: (data.user.user_metadata?.username as string | undefined) || data.user.email || "admin",
            email: data.user.email ?? "operator@rtg.local",
            display_name: (data.user.user_metadata?.full_name as string | undefined) || data.user.email || "Điều độ viên",
            role: roleMeta,
            default_team: teamMeta,
            mode: "supabase",
          });
          setDefaultTeamState(teamMeta);
          const ok = await loadFromSupabase();
          if (!ok && active) {
            setDb(loadDemoDb());
          }
          if (active) setReady(true);
          return;
        }
      }

      const localDb = loadDemoDb();
      if (active) setDb(localDb);

      // Check saved app-account session (only restore if role + account still exist & active)
      const rawSession = window.localStorage.getItem(STORAGE_KEYS.SESSION);
      if (rawSession && active) {
        try {
          const parsed = JSON.parse(rawSession) as Partial<UserSession>;
          const matchedAccount = localDb.accounts.find(
            (a) => a.id === parsed.id && a.is_active
          );
          if (matchedAccount && (parsed.role === "admin" || parsed.role === "user")) {
            const refreshedSession: UserSession = {
              id: matchedAccount.id,
              username: matchedAccount.username,
              email: `${matchedAccount.username}@to-rtg.local`,
              display_name: matchedAccount.display_name,
              role: matchedAccount.role,
              default_team: parsed.default_team || matchedAccount.default_team,
              mode: parsed.mode === "supabase" ? "supabase" : "demo",
            };
            setSession(refreshedSession);
            setDefaultTeamState(refreshedSession.default_team);
          } else {
            window.localStorage.removeItem(STORAGE_KEYS.SESSION);
          }
        } catch {
          window.localStorage.removeItem(STORAGE_KEYS.SESSION);
        }
      }
      if (active) setReady(true);
    }

    init();
    return () => {
      active = false;
    };
  }, [loadFromSupabase]);

  const setDefaultTeam = useCallback((team: TeamCode) => {
    setDefaultTeamState(team);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEYS.DEFAULT_TEAM, team);
    }
    setSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, default_team: team };
      if (prev.mode === "demo" && typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(updated));
      }
      return updated;
    });
  }, []);

  const signInWithAccount = useCallback(
    async (username: string, password: string): Promise<{ error?: string }> => {
      const cleanUser = normalizeUsername(username);
      if (!cleanUser || !password) {
        return { error: "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." };
      }

      const candidateHash = hashAccountPassword(cleanUser, password);
      const localDb = loadDemoDb();
      let accountsPool = db.accounts.length > 0 ? db.accounts : localDb.accounts;

      // Also check Supabase rtg_ops_accounts if configured
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { data, error } = await supabase.from("rtg_ops_accounts").select("*");
        if (!error && Array.isArray(data) && data.length > 0) {
          accountsPool = data as AppAccount[];
        }
      }

      const matched = accountsPool.find((a) => normalizeUsername(a.username) === cleanUser);
      if (!matched || matched.password_hash !== candidateHash) {
        return { error: "Sai tên đăng nhập hoặc mật khẩu. Vui lòng kiểm tra lại." };
      }
      if (!matched.is_active) {
        return { error: "Tài khoản này đã bị khóa. Vui lòng liên hệ Admin." };
      }

      const nextSession: UserSession = {
        id: matched.id,
        username: matched.username,
        email: `${matched.username}@to-rtg.local`,
        display_name: matched.display_name,
        role: matched.role,
        default_team: matched.default_team,
        mode: "demo",
      };

      setSession(nextSession);
      setDefaultTeamState(matched.default_team);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(nextSession));
        window.localStorage.setItem(STORAGE_KEYS.DEFAULT_TEAM, matched.default_team);
      }
      return {};
    },
    [db.accounts]
  );

  const signInWithSupabase = useCallback(
    async (email: string, password: string): Promise<{ error?: string }> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        return { error: "Chưa cấu hình biến môi trường Supabase (.env.local)." };
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        return { error: error?.message || "Đăng nhập thất bại. Kiểm tra lại email và mật khẩu." };
      }
      const teamMeta = (data.user.user_metadata?.team_code as TeamCode | undefined) || defaultTeam;
      const roleMeta = (data.user.user_metadata?.role as UserRole | undefined) || "admin";
      setSession({
        id: data.user.id,
        username: (data.user.user_metadata?.username as string | undefined) || email.split("@")[0],
        email: data.user.email ?? email,
        display_name: (data.user.user_metadata?.full_name as string | undefined) || email.split("@")[0],
        role: roleMeta,
        default_team: teamMeta,
        mode: "supabase",
      });
      setDefaultTeamState(teamMeta);
      const ok = await loadFromSupabase();
      if (!ok) setDb(loadDemoDb());
      return {};
    },
    [defaultTeam, loadFromSupabase]
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase && session?.mode === "supabase") {
      await supabase.auth.signOut();
    }
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEYS.SESSION);
    }
    setSession(null);
  }, [session?.mode]);

  // =========================================================================
  // ADMIN ACCOUNT MANAGEMENT (CREATE / UPDATE / DELETE NICKS)
  // =========================================================================

  const isAdmin = session?.role === "admin";

  const createAccount = useCallback(
    async (input: {
      username: string;
      password: string;
      display_name: string;
      role: UserRole;
      default_team: TeamCode;
    }): Promise<{ account?: AppAccount; error?: string }> => {
      if (!isAdmin) {
        return { error: "Chỉ tài khoản Admin mới có quyền tạo nick mới." };
      }
      const cleanUser = normalizeUsername(input.username);
      if (!/^[a-z0-9._-]{2,32}$/.test(cleanUser)) {
        return { error: "Tên đăng nhập từ 2–32 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm, gạch ngang/dưới." };
      }
      if (input.password.length < 4) {
        return { error: "Mật khẩu cần tối thiểu 4 ký tự." };
      }
      if (db.accounts.some((a) => normalizeUsername(a.username) === cleanUser)) {
        return { error: `Tên đăng nhập "${cleanUser}" đã tồn tại.` };
      }

      const now = new Date().toISOString();
      const created: AppAccount = {
        id: makeUuid(),
        username: cleanUser,
        password_hash: hashAccountPassword(cleanUser, input.password),
        display_name: input.display_name.trim() || cleanUser,
        role: input.role,
        default_team: input.default_team,
        is_active: true,
        created_at: now,
        updated_at: now,
      };

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const { error } = await supabase.from("rtg_ops_accounts").insert(created);
          if (error) return { error: error.message };
        }
      }

      setDbAndPersist((prev) => ({
        ...prev,
        accounts: [...prev.accounts, created],
      }));

      return { account: created };
    },
    [db.accounts, isAdmin, session?.mode, setDbAndPersist]
  );

  const updateAccount = useCallback(
    async (
      id: string,
      patch: {
        display_name?: string;
        role?: UserRole;
        default_team?: TeamCode;
        is_active?: boolean;
        new_password?: string;
      }
    ): Promise<{ error?: string }> => {
      if (!isAdmin) {
        return { error: "Chỉ tài khoản Admin mới có quyền sửa tài khoản." };
      }
      const target = db.accounts.find((a) => a.id === id);
      if (!target) return { error: "Không tìm thấy tài khoản." };

      const activeAdmins = db.accounts.filter((a) => a.role === "admin" && a.is_active);
      const wouldRemoveLastAdmin =
        target.role === "admin" &&
        target.is_active &&
        activeAdmins.length <= 1 &&
        (patch.role === "user" || patch.is_active === false);
      if (wouldRemoveLastAdmin) {
        return { error: "Không thể hạ quyền hoặc khóa tài khoản Admin duy nhất còn lại." };
      }

      if (patch.new_password !== undefined && patch.new_password.length > 0 && patch.new_password.length < 4) {
        return { error: "Mật khẩu mới cần tối thiểu 4 ký tự." };
      }

      const now = new Date().toISOString();
      const updatedAccount: AppAccount = {
        ...target,
        display_name: patch.display_name !== undefined ? patch.display_name.trim() || target.display_name : target.display_name,
        role: patch.role ?? target.role,
        default_team: patch.default_team ?? target.default_team,
        is_active: patch.is_active ?? target.is_active,
        password_hash:
          patch.new_password && patch.new_password.length >= 4
            ? hashAccountPassword(target.username, patch.new_password)
            : target.password_hash,
        updated_at: now,
      };

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const { error } = await supabase
            .from("rtg_ops_accounts")
            .update({
              display_name: updatedAccount.display_name,
              role: updatedAccount.role,
              default_team: updatedAccount.default_team,
              is_active: updatedAccount.is_active,
              password_hash: updatedAccount.password_hash,
              updated_at: now,
            })
            .eq("id", id);
          if (error) return { error: error.message };
        }
      }

      setDbAndPersist((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === id ? updatedAccount : a)),
      }));

      // Sync active session if editing own account
      if (session?.id === id) {
        const nextSess: UserSession = {
          ...session,
          display_name: updatedAccount.display_name,
          role: updatedAccount.role,
          default_team: updatedAccount.default_team,
        };
        setSession(nextSess);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(nextSess));
        }
      }

      return {};
    },
    [db.accounts, isAdmin, session, setDbAndPersist]
  );

  const deleteAccount = useCallback(
    async (id: string): Promise<{ error?: string }> => {
      if (!isAdmin) {
        return { error: "Chỉ tài khoản Admin mới có quyền xóa tài khoản." };
      }
      if (session?.id === id) {
        return { error: "Không thể tự xóa tài khoản đang đăng nhập." };
      }
      const target = db.accounts.find((a) => a.id === id);
      if (!target) return { error: "Không tìm thấy tài khoản." };

      const remainingAdmins = db.accounts.filter((a) => a.id !== id && a.role === "admin" && a.is_active);
      if (target.role === "admin" && remainingAdmins.length === 0) {
        return { error: "Phải giữ lại ít nhất 1 tài khoản Admin đang hoạt động." };
      }

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const { error } = await supabase.from("rtg_ops_accounts").delete().eq("id", id);
          if (error) return { error: error.message };
        }
      }

      setDbAndPersist((prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
      }));

      return {};
    },
    [db.accounts, isAdmin, session?.id, session?.mode, setDbAndPersist]
  );

  // =========================================================================
  // STAFF OPERATIONS
  // =========================================================================

  const addStaff = useCallback(
    async (input: Omit<StaffMember, "id">): Promise<StaffMember> => {
      const created: StaffMember = {
        ...input,
        id: makeUuid(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const { data, error } = await supabase.from("rtg_ops_staff").insert(created).select().single();
          if (!error && data) {
            setDbAndPersist((prev) => ({ ...prev, staff: [...prev.staff, data as StaffMember] }));
            return data as StaffMember;
          }
        }
      }
      setDbAndPersist((prev) => ({ ...prev, staff: [...prev.staff, created] }));
      return created;
    },
    [session?.mode, setDbAndPersist]
  );

  const updateStaff = useCallback(
    async (id: string, patch: Partial<StaffMember>) => {
      const updatedPatch = { ...patch, updated_at: new Date().toISOString() };
      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("rtg_ops_staff").update(updatedPatch).eq("id", id);
        }
      }
      setDbAndPersist((prev) => ({
        ...prev,
        staff: prev.staff.map((s) => (s.id === id ? { ...s, ...updatedPatch } : s)),
      }));
    },
    [session?.mode, setDbAndPersist]
  );

  const deleteStaff = useCallback(
    async (ids: string[]): Promise<number> => {
      const idSet = new Set(ids.filter(Boolean));
      if (idSet.size === 0) return 0;

      const now = new Date().toISOString();
      let updatedPresetsForSync: PeriodPreset[] = [];

      setDbAndPersist((prev) => {
        const nextStaff = prev.staff.filter((s) => !idSet.has(s.id));
        const nextPresets = prev.periodPresets.map((p) => {
          const filteredIds = p.staff_ids.filter((sid) => !idSet.has(sid));
          const prevLines = p.line_assignments ?? {};
          const nextLines: Record<string, string> = {};
          let lineRemoved = false;
          for (const [sid, lineCode] of Object.entries(prevLines)) {
            if (idSet.has(sid)) {
              lineRemoved = true;
            } else {
              nextLines[sid] = lineCode;
            }
          }
          if (filteredIds.length !== p.staff_ids.length || lineRemoved) {
            const updated = {
              ...p,
              staff_ids: filteredIds,
              line_assignments: nextLines,
              updated_at: now,
            };
            updatedPresetsForSync.push(updated);
            return updated;
          }
          return p;
        });
        return {
          ...prev,
          staff: nextStaff,
          periodPresets: nextPresets,
        };
      });

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const idArray = Array.from(idSet);
          await supabase.from("rtg_ops_staff").delete().in("id", idArray);
          if (updatedPresetsForSync.length > 0) {
            await supabase.from("rtg_ops_period_presets").upsert(
              updatedPresetsForSync.map((p) => ({
                team_code: p.team_code,
                period_type: p.period_type,
                staff_ids: p.staff_ids,
                line_assignments: p.line_assignments ?? {},
                updated_at: now,
              })),
              { onConflict: "team_code,period_type" }
            );
          }
        }
      }

      return idSet.size;
    },
    [session?.mode, setDbAndPersist]
  );

  const bulkImportStaff = useCallback(
    async (rows: Array<Omit<StaffMember, "id">>): Promise<{ added: number; updated: number }> => {
      let added = 0;
      let updated = 0;
      const now = new Date().toISOString();

      let mergedStaff: StaffMember[] = [];
      setDbAndPersist((prev) => {
        const byName = new Map(prev.staff.map((s) => [s.full_name.trim().toLowerCase(), { ...s }]));
        for (const r of rows) {
          const cleanName = r.full_name.trim();
          if (!cleanName) continue;
          const key = cleanName.toLowerCase();
          const existing = byName.get(key);
          if (existing) {
            byName.set(key, {
              ...existing,
              team_code: r.team_code,
              is_active: r.is_active ?? true,
              day_shift_only: r.day_shift_only ?? existing.day_shift_only,
              off_weekends: r.off_weekends ?? existing.off_weekends,
              default_line_code: r.default_line_code !== undefined ? r.default_line_code : existing.default_line_code,
              updated_at: now,
            });
            updated++;
          } else {
            byName.set(key, {
              ...r,
              full_name: cleanName,
              id: makeUuid(),
              created_at: now,
              updated_at: now,
            });
            added++;
          }
        }
        mergedStaff = Array.from(byName.values());
        return { ...prev, staff: mergedStaff };
      });

      if (session?.mode === "supabase" && mergedStaff.length > 0) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("rtg_ops_staff").upsert(mergedStaff, { onConflict: "id" });
        }
      }

      return { added, updated };
    },
    [session?.mode, setDbAndPersist]
  );

  // =========================================================================
  // PERIOD PRESETS
  // =========================================================================

  const savePeriodPreset = useCallback(
    async (
      teamCode: TeamCode,
      periodType: PeriodType,
      staffIds: string[],
      lineAssignments?: Record<string, string>
    ) => {
      const now = new Date().toISOString();
      const existingPreset = db.periodPresets.find(
        (p) => p.team_code === teamCode && p.period_type === periodType
      );
      const nextLineAssignments = lineAssignments ?? existingPreset?.line_assignments ?? {};

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("rtg_ops_period_presets").upsert(
            {
              team_code: teamCode,
              period_type: periodType,
              staff_ids: staffIds,
              line_assignments: nextLineAssignments,
              updated_at: now,
            },
            { onConflict: "team_code,period_type" }
          );
        }
      }
      setDbAndPersist((prev) => {
        const exists = prev.periodPresets.some((p) => p.team_code === teamCode && p.period_type === periodType);
        const nextPresets = exists
          ? prev.periodPresets.map((p) =>
              p.team_code === teamCode && p.period_type === periodType
                ? { ...p, staff_ids: staffIds, line_assignments: nextLineAssignments, updated_at: now }
                : p
            )
          : [
              ...prev.periodPresets,
              {
                id: makeUuid(),
                team_code: teamCode,
                period_type: periodType,
                staff_ids: staffIds,
                line_assignments: nextLineAssignments,
                updated_at: now,
              },
            ];
        return { ...prev, periodPresets: nextPresets };
      });
    },
    [db.periodPresets, session?.mode, setDbAndPersist]
  );

  // =========================================================================
  // LINE VEHICLES
  // =========================================================================

  const swapLineVehicles = useCallback(
    async (lineA: string, lineB: string) => {
      if (lineA === lineB) return;
      const now = new Date().toISOString();
      let updatedA: LineVehicle | undefined;
      let updatedB: LineVehicle | undefined;

      setDbAndPersist((prev) => {
        const itemA = prev.lineVehicles.find((v) => v.line_code === lineA);
        const itemB = prev.lineVehicles.find((v) => v.line_code === lineB);
        if (!itemA || !itemB) return prev;

        updatedA = {
          ...itemA,
          vehicle_code: itemB.vehicle_code,
          vehicle_status: itemB.vehicle_status,
          updated_at: now,
        };
        updatedB = {
          ...itemB,
          vehicle_code: itemA.vehicle_code,
          vehicle_status: itemA.vehicle_status,
          updated_at: now,
        };

        return {
          ...prev,
          lineVehicles: prev.lineVehicles.map((v) =>
            v.line_code === lineA ? updatedA! : v.line_code === lineB ? updatedB! : v
          ),
        };
      });

      if (session?.mode === "supabase" && updatedA && updatedB) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          // Use temporary placeholder vehicle_code to avoid UNIQUE constraint collision during swap
          const tempCode = `TMP_${Date.now()}`;
          await supabase.from("rtg_ops_line_vehicles").update({ vehicle_code: tempCode }).eq("line_code", lineA);
          await supabase
            .from("rtg_ops_line_vehicles")
            .update({ vehicle_code: updatedB.vehicle_code, vehicle_status: updatedB.vehicle_status, updated_at: now })
            .eq("line_code", lineB);
          await supabase
            .from("rtg_ops_line_vehicles")
            .update({ vehicle_code: updatedA.vehicle_code, vehicle_status: updatedA.vehicle_status, updated_at: now })
            .eq("line_code", lineA);
        }
      }
    },
    [session?.mode, setDbAndPersist]
  );

  const assignVehicleToLine = useCallback(
    async (lineCode: string, newVehicleCode: string) => {
      const currentOwner = db.lineVehicles.find((v) => v.vehicle_code === newVehicleCode);
      if (currentOwner && currentOwner.line_code !== lineCode) {
        await swapLineVehicles(lineCode, currentOwner.line_code);
        return;
      }
      const now = new Date().toISOString();
      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase
            .from("rtg_ops_line_vehicles")
            .update({ vehicle_code: newVehicleCode, updated_at: now })
            .eq("line_code", lineCode);
        }
      }
      setDbAndPersist((prev) => ({
        ...prev,
        lineVehicles: prev.lineVehicles.map((v) =>
          v.line_code === lineCode ? { ...v, vehicle_code: newVehicleCode, updated_at: now } : v
        ),
      }));
    },
    [db.lineVehicles, session?.mode, setDbAndPersist, swapLineVehicles]
  );

  const updateLineVehicle = useCallback(
    async (lineCode: string, patch: Partial<LineVehicle>) => {
      const now = new Date().toISOString();
      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase
            .from("rtg_ops_line_vehicles")
            .update({ ...patch, updated_at: now })
            .eq("line_code", lineCode);
        }
      }
      setDbAndPersist((prev) => ({
        ...prev,
        lineVehicles: prev.lineVehicles.map((v) =>
          v.line_code === lineCode ? { ...v, ...patch, updated_at: now } : v
        ),
      }));
    },
    [session?.mode, setDbAndPersist]
  );

  // =========================================================================
  // SHIFTS
  // =========================================================================

  const saveShift = useCallback(
    async (input: Omit<ShiftRecord, "id" | "created_at"> & { id?: string }): Promise<ShiftRecord> => {
      const now = new Date().toISOString();
      const id = input.id || makeUuid();
      const record: ShiftRecord = {
        id,
        shift_date: input.shift_date,
        team_code: input.team_code,
        shift_type: input.shift_type,
        period_type: input.period_type,
        note: input.note,
        assignments_snapshot: input.assignments_snapshot,
        attendance_records: input.attendance_records ?? [],
        created_by: session?.id ?? null,
        created_at: now,
      };

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("rtg_ops_shifts").upsert({
            id: record.id,
            shift_date: record.shift_date,
            team_code: record.team_code,
            shift_type: record.shift_type,
            period_type: record.period_type,
            note: record.note,
            assignments_snapshot: record.assignments_snapshot,
            attendance_records: record.attendance_records ?? [],
            created_by: session.id,
            updated_at: now,
          });
          await supabase.from("rtg_ops_shift_assignments").delete().eq("shift_id", record.id);
          const rows = record.assignments_snapshot.map((a) => ({
            shift_id: record.id,
            line_code: a.line_code,
            vehicle_code: a.vehicle_code,
            staff_id: a.staff_id,
            is_transferred: a.is_transferred,
            transfer_team_code: a.transfer_team_code ?? null,
            is_highlighted: a.is_highlighted,
          }));
          if (rows.length > 0) {
            await supabase.from("rtg_ops_shift_assignments").insert(rows);
          }
        }
      }

      setDbAndPersist((prev) => {
        const filtered = prev.shifts.filter((s) => s.id !== record.id);
        return {
          ...prev,
          shifts: [record, ...filtered].sort((a, b) => b.shift_date.localeCompare(a.shift_date)),
        };
      });

      return record;
    },
    [session?.id, session?.mode, setDbAndPersist]
  );

  const deleteShift = useCallback(
    async (shiftId: string) => {
      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("rtg_ops_shifts").delete().eq("id", shiftId);
        }
      }
      setDbAndPersist((prev) => ({
        ...prev,
        shifts: prev.shifts.filter((s) => s.id !== shiftId),
      }));
    },
    [session?.mode, setDbAndPersist]
  );

  const saveShiftNoteSettings = useCallback(
    async (settings: ShiftNoteSettings) => {
      const now = new Date().toISOString();
      const nextSettings: ShiftNoteSettings = {
        default_note: settings.default_note.trim(),
        quick_notes: settings.quick_notes.map((n) => n.trim()).filter(Boolean),
        updated_at: now,
      };
      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("rtg_ops_settings").upsert(
            {
              key: "shift_notes",
              value: nextSettings,
              updated_at: now,
            },
            { onConflict: "key" }
          );
        }
      }
      setDbAndPersist((prev) => ({
        ...prev,
        shiftNoteSettings: nextSettings,
      }));
    },
    [session?.mode, setDbAndPersist]
  );

  // =========================================================================
  // PRODUCTIVITY (KEEP-MAX + SNAPSHOT UNDO)
  // =========================================================================

  const commitProductivityBatch = useCallback(
    async (params: {
      year: number;
      month: number;
      previewRows: ProductivityPreviewRow[];
      rawOcrRows: OcrExtractedRow[];
      imageStoragePath?: string | null;
    }): Promise<ProductivityBatch> => {
      const { year, month, previewRows, rawOcrRows, imageStoragePath = null } = params;
      const batchId = makeUuid();
      const now = new Date().toISOString();

      const previousSnapshot = db.monthlyProductivity.filter((r) => r.year === year && r.month === month);
      const batch: ProductivityBatch = {
        id: batchId,
        year,
        month,
        image_storage_path: imageStoragePath,
        raw_ocr_json: rawOcrRows,
        previous_snapshot_json: previousSnapshot,
        created_by: session?.id ?? null,
        created_at: now,
      };

      const nextProductivity = applyProductivityMerge(
        db.monthlyProductivity,
        previewRows,
        year,
        month,
        batchId
      );

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("rtg_ops_productivity_batches").insert({
            id: batch.id,
            year,
            month,
            image_storage_path: imageStoragePath,
            raw_ocr_json: rawOcrRows,
            previous_snapshot_json: previousSnapshot,
            created_by: session.id,
          });
          const affectedStaffIds = new Set(
            previewRows.filter((r) => r.include && r.matched_staff_id).map((r) => r.matched_staff_id!)
          );
          const upserts = nextProductivity
            .filter((r) => r.year === year && r.month === month && affectedStaffIds.has(r.staff_id))
            .map((r) => ({
              year: r.year,
              month: r.month,
              staff_id: r.staff_id,
              productivity_value: r.productivity_value,
              lift_value: r.lift_value ?? 0,
              shifting_value: r.shifting_value ?? 0,
              last_batch_id: batchId,
              updated_at: now,
            }));
          if (upserts.length > 0) {
            await supabase
              .from("rtg_ops_monthly_productivity")
              .upsert(upserts, { onConflict: "year,month,staff_id" });
          }
        }
      }

      setDbAndPersist((prev) => ({
        ...prev,
        monthlyProductivity: nextProductivity,
        productivityBatches: [batch, ...prev.productivityBatches],
      }));

      return batch;
    },
    [db.monthlyProductivity, session?.id, session?.mode, setDbAndPersist]
  );

  const undoProductivityBatch = useCallback(
    async (batchId: string) => {
      const target = db.productivityBatches.find((b) => b.id === batchId);
      if (!target) return;

      const { year, month, previous_snapshot_json } = target;

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase
            .from("rtg_ops_monthly_productivity")
            .delete()
            .eq("year", year)
            .eq("month", month);
          if (previous_snapshot_json.length > 0) {
            await supabase.from("rtg_ops_monthly_productivity").upsert(
              previous_snapshot_json.map((r) => ({
                year: r.year,
                month: r.month,
                staff_id: r.staff_id,
                productivity_value: r.productivity_value,
                lift_value: r.lift_value ?? 0,
                shifting_value: r.shifting_value ?? 0,
                last_batch_id: r.last_batch_id ?? null,
                updated_at: new Date().toISOString(),
              })),
              { onConflict: "year,month,staff_id" }
            );
          }
          await supabase.from("rtg_ops_productivity_batches").delete().eq("id", batchId);
        }
      }

      setDbAndPersist((prev) => ({
        ...prev,
        monthlyProductivity: [
          ...prev.monthlyProductivity.filter((r) => !(r.year === year && r.month === month)),
          ...previous_snapshot_json,
        ],
        productivityBatches: prev.productivityBatches.filter((b) => b.id !== batchId),
      }));
    },
    [db.productivityBatches, session?.mode, setDbAndPersist]
  );

  const saveYardUpload = useCallback(
    async (data: YardUploadSlotData) => {
      const payload: YardUploadSlotData = {
        ...data,
        uploaded_by: session?.id ?? null,
        uploaded_at: data.uploaded_at || new Date().toISOString(),
      };

      setYardUploads((prev) => {
        const next: YardUploadsState =
          payload.vessel_slot === 1
            ? { ...prev, vessel1: payload }
            : { ...prev, vessel2: payload };
        persistLocalYardUploads(next);
        return next;
      });

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("rtg_ops_yard_uploads").upsert(
            {
              vessel_slot: payload.vessel_slot,
              vessel_name: payload.vessel_name,
              file_name: payload.file_name,
              total_raw_rows: payload.total_raw_rows,
              filtered_out_count: payload.filtered_out_count,
              containers_json: payload.containers,
              uploaded_by: payload.uploaded_by,
              uploaded_at: payload.uploaded_at,
            },
            { onConflict: "vessel_slot" }
          );
        }
      }
    },
    [session?.id, session?.mode]
  );

  const clearYardUpload = useCallback(
    async (slot: VesselSlot) => {
      setYardUploads((prev) => {
        const next: YardUploadsState =
          slot === 1 ? { ...prev, vessel1: null } : { ...prev, vessel2: null };
        persistLocalYardUploads(next);
        return next;
      });

      if (session?.mode === "supabase") {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("rtg_ops_yard_uploads").delete().eq("vessel_slot", slot);
        }
      }
    },
    [session?.mode]
  );

  const renameYardVessel = useCallback(
    async (slot: VesselSlot, vesselName: string) => {
      const trimmed = vesselName.trim() || `Tàu ${slot}`;
      let updatedSlot: YardUploadSlotData | null = null;
      setYardUploads((prev) => {
        const current = slot === 1 ? prev.vessel1 : prev.vessel2;
        if (!current) return prev;
        updatedSlot = {
          ...current,
          vessel_name: trimmed,
          containers: current.containers.map((c) => ({ ...c, vessel_name: trimmed })),
        };
        const next: YardUploadsState =
          slot === 1 ? { ...prev, vessel1: updatedSlot } : { ...prev, vessel2: updatedSlot };
        persistLocalYardUploads(next);
        return next;
      });

      if (session?.mode === "supabase" && updatedSlot) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase
            .from("rtg_ops_yard_uploads")
            .update({
              vessel_name: trimmed,
              containers_json: (updatedSlot as YardUploadSlotData).containers,
            })
            .eq("vessel_slot", slot);
        }
      }
    },
    [session?.mode]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createInitialDemoDb();
    setDb(fresh);
    persistDemoDb(fresh);
  }, []);

  const value = useMemo<RtgStoreValue>(
    () => ({
      ready,
      supabaseEnabled,
      session,
      isAdmin,
      accounts: db.accounts,
      defaultTeam,
      staff: db.staff,
      periodPresets: db.periodPresets,
      lineVehicles: db.lineVehicles,
      shifts: db.shifts,
      monthlyProductivity: db.monthlyProductivity,
      productivityBatches: db.productivityBatches,
      shiftNoteSettings: db.shiftNoteSettings,
      yardUploads,
      syncNotice,
      signInWithAccount,
      signInWithSupabase,
      signOut,
      setDefaultTeam,
      createAccount,
      updateAccount,
      deleteAccount,
      addStaff,
      updateStaff,
      deleteStaff,
      bulkImportStaff,
      savePeriodPreset,
      swapLineVehicles,
      updateLineVehicle,
      assignVehicleToLine,
      saveShift,
      deleteShift,
      saveShiftNoteSettings,
      saveYardUpload,
      clearYardUpload,
      renameYardVessel,
      commitProductivityBatch,
      undoProductivityBatch,
      resetDemoData,
    }),
    [
      ready,
      supabaseEnabled,
      session,
      isAdmin,
      defaultTeam,
      db,
      yardUploads,
      syncNotice,
      signInWithAccount,
      signInWithSupabase,
      signOut,
      setDefaultTeam,
      createAccount,
      updateAccount,
      deleteAccount,
      addStaff,
      updateStaff,
      deleteStaff,
      bulkImportStaff,
      savePeriodPreset,
      swapLineVehicles,
      updateLineVehicle,
      assignVehicleToLine,
      saveShift,
      deleteShift,
      saveShiftNoteSettings,
      saveYardUpload,
      clearYardUpload,
      renameYardVessel,
      commitProductivityBatch,
      undoProductivityBatch,
      resetDemoData,
    ]
  );

  return <RtgStoreContext.Provider value={value}>{children}</RtgStoreContext.Provider>;
}

export function useRtgStore(): RtgStoreValue {
  const ctx = useContext(RtgStoreContext);
  if (!ctx) throw new Error("useRtgStore must be used inside RtgStoreProvider");
  return ctx;
}

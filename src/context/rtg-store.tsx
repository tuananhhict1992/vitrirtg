"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { applyProductivityMerge, QUICK_SHIFT_NOTES } from "@/lib/domain";
import {
  buildSeedProductivity,
  SEED_LINE_VEHICLES,
  SEED_PERIOD_PRESETS,
  SEED_SHIFTS,
  SEED_STAFF,
} from "@/lib/seed-data";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type {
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
  UserSession,
} from "@/types/rtg";

const STORAGE_KEYS = {
  SESSION: "rtg_ops_session_v1",
  DEFAULT_TEAM: "rtg_ops_default_team_v1",
  DEMO_DB: "rtg_ops_demo_db_v1",
};

interface DemoDbShape {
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

    return {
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
  defaultTeam: TeamCode;
  staff: StaffMember[];
  periodPresets: PeriodPreset[];
  lineVehicles: LineVehicle[];
  shifts: ShiftRecord[];
  monthlyProductivity: MonthlyProductivity[];
  productivityBatches: ProductivityBatch[];
  shiftNoteSettings: ShiftNoteSettings;
  syncNotice: string | null;

  signInWithSupabase: (email: string, password: string) => Promise<{ error?: string }>;
  signInDemo: (team: TeamCode, displayName?: string) => void;
  signOut: () => Promise<void>;
  setDefaultTeam: (team: TeamCode) => void;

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
      const [staffRes, presetRes, vehicleRes, shiftRes, prodRes, batchRes, settingsRes] = await Promise.all([
        supabase.from("rtg_ops_staff").select("*").order("full_name", { ascending: true }),
        supabase.from("rtg_ops_period_presets").select("*"),
        supabase.from("rtg_ops_line_vehicles").select("*").order("line_code", { ascending: true }),
        supabase.from("rtg_ops_shifts").select("*").order("shift_date", { ascending: false }).limit(60),
        supabase.from("rtg_ops_monthly_productivity").select("*"),
        supabase.from("rtg_ops_productivity_batches").select("*").order("created_at", { ascending: false }).limit(30),
        supabase.from("rtg_ops_settings").select("*").eq("key", "shift_notes").maybeSingle(),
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

      setDb({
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
          setSession({
            id: data.user.id,
            email: data.user.email ?? "operator@rtg.local",
            display_name: (data.user.user_metadata?.full_name as string | undefined) || data.user.email || "Điều độ viên",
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

      // Check saved demo session
      const rawSession = window.localStorage.getItem(STORAGE_KEYS.SESSION);
      if (rawSession && active) {
        try {
          const parsed = JSON.parse(rawSession) as UserSession;
          setSession(parsed);
          setDefaultTeamState(parsed.default_team || savedTeam);
          setDb(loadDemoDb());
        } catch {
          window.localStorage.removeItem(STORAGE_KEYS.SESSION);
        }
      } else if (active) {
        setDb(loadDemoDb());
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

  const signInWithSupabase = useCallback(
    async (email: string, password: string): Promise<{ error?: string }> => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        return { error: "Chưa cấu hình biến môi trường Supabase (.env.local). Vui lòng dùng Chế độ Demo nội bộ." };
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        return { error: error?.message || "Đăng nhập thất bại. Kiểm tra lại email và mật khẩu." };
      }
      const teamMeta = (data.user.user_metadata?.team_code as TeamCode | undefined) || defaultTeam;
      setSession({
        id: data.user.id,
        email: data.user.email ?? email,
        display_name: (data.user.user_metadata?.full_name as string | undefined) || email.split("@")[0],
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

  const signInDemo = useCallback((team: TeamCode, displayName = "Điều độ viên RTG") => {
    const demoUser: UserSession = {
      id: "demo-operator-1",
      email: "dieudo@to-rtg.local",
      display_name: displayName,
      default_team: team,
      mode: "demo",
    };
    setSession(demoUser);
    setDefaultTeamState(team);
    setDb(loadDemoDb());
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(demoUser));
      window.localStorage.setItem(STORAGE_KEYS.DEFAULT_TEAM, team);
    }
  }, []);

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
      defaultTeam,
      staff: db.staff,
      periodPresets: db.periodPresets,
      lineVehicles: db.lineVehicles,
      shifts: db.shifts,
      monthlyProductivity: db.monthlyProductivity,
      productivityBatches: db.productivityBatches,
      shiftNoteSettings: db.shiftNoteSettings,
      syncNotice,
      signInWithSupabase,
      signInDemo,
      signOut,
      setDefaultTeam,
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
      commitProductivityBatch,
      undoProductivityBatch,
      resetDemoData,
    }),
    [
      ready,
      supabaseEnabled,
      session,
      defaultTeam,
      db,
      syncNotice,
      signInWithSupabase,
      signInDemo,
      signOut,
      setDefaultTeam,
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

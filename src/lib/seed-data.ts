import { hashAccountPassword } from "@/lib/auth-crypto";
import type {
  AppAccount,
  LineVehicle,
  MonthlyProductivity,
  PeriodPreset,
  ShiftRecord,
  StaffMember,
} from "@/types/rtg";

export const SEED_ACCOUNTS: AppAccount[] = [
  {
    id: "acc-admin-01",
    username: "admin",
    password_hash: hashAccountPassword("admin", "admin123"),
    display_name: "Quản trị viên Tổ RTG",
    role: "admin",
    default_team: "CA_1",
    is_active: true,
    created_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "acc-ca1-01",
    username: "ca1",
    password_hash: hashAccountPassword("ca1", "123456"),
    display_name: "Điều độ viên Ca 1",
    role: "user",
    default_team: "CA_1",
    is_active: true,
    created_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "acc-ca2-01",
    username: "ca2",
    password_hash: hashAccountPassword("ca2", "123456"),
    display_name: "Điều độ viên Ca 2",
    role: "user",
    default_team: "CA_2",
    is_active: true,
    created_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "acc-ca3-01",
    username: "ca3",
    password_hash: hashAccountPassword("ca3", "123456"),
    display_name: "Điều độ viên Ca 3",
    role: "user",
    default_team: "CA_3",
    is_active: true,
    created_at: "2026-12-01T00:00:00.000Z",
  },
];

export const SEED_LINE_VEHICLES: LineVehicle[] = [
  { line_code: "A01", vehicle_code: "G14", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A02", vehicle_code: "G06", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A03", vehicle_code: "G08", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A04", vehicle_code: "G23", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A05", vehicle_code: "G07", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A06", vehicle_code: "G22", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A07", vehicle_code: "G24", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A08", vehicle_code: "G12", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A09", vehicle_code: "G01", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A10", vehicle_code: "G15", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A11", vehicle_code: "G13", is_highlighted: false, vehicle_status: "active" },
  { line_code: "A12", vehicle_code: "G19", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B01", vehicle_code: "G11", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B02", vehicle_code: "G09", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B03", vehicle_code: "G04", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B04", vehicle_code: "G21", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B05", vehicle_code: "G17", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B06", vehicle_code: "G03", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B07", vehicle_code: "G20", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B08", vehicle_code: "G02", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B09", vehicle_code: "G05", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B10", vehicle_code: "G10", is_highlighted: false, vehicle_status: "active" },
  { line_code: "B11", vehicle_code: "G16", is_highlighted: true, vehicle_status: "active" },
  { line_code: "B12", vehicle_code: "G18", is_highlighted: true, vehicle_status: "active" },
];

export const SEED_STAFF: StaffMember[] = [
  // CA 1 (25 nhân sự — khớp danh sách mẫu + Lê Ngọc Cường mặc định B12)
  { id: "c1-01", full_name: "Phạm Như Tuấn", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-02", full_name: "Lê Tuấn Anh", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-03", full_name: "Nguyễn Văn Quang", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-04", full_name: "Ngô Thanh Hải", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-05", full_name: "Lê Tiến Đức", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-06", full_name: "Phạm Ngọc Tuấn", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-07", full_name: "Mai Đăng Luân", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-08", full_name: "Nguyễn Viết Hùng", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-09", full_name: "Nguyễn Văn Đức", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-10", full_name: "Lê Hưng Thịnh", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-11", full_name: "Lương Quang Hiển", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-12", full_name: "Nguyễn Văn Thiệu", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-13", full_name: "Vũ Công Hướng", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-14", full_name: "Vũ Văn Thuận", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-15", full_name: "Cao Trần Nhưỡng", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-16", full_name: "Hà Văn Dương", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-17", full_name: "Vũ Văn Hào", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-18", full_name: "Nguyễn Ngọc Phương", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-19", full_name: "Lê Đăng Hoàng", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-20", full_name: "Nguyễn Công Tuyền", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-21", full_name: "Nguyễn Quang Như", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-22", full_name: "Trần Đình Thế", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-23", full_name: "Lê Ngọc Cường", team_code: "CA_1", is_active: true, day_shift_only: true, off_weekends: true, default_line_code: "B12" },
  { id: "c1-24", full_name: "Đỗ Quốc Bảo", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c1-25", full_name: "Bùi Minh Chiến", team_code: "CA_1", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },

  // CA 2 (24 nhân sự — gồm Lê Văn Tài & Nguyễn Văn Quang (B))
  { id: "c2-01", full_name: "Lê Văn Tài", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-02", full_name: "Nguyễn Văn Quang (B)", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-03", full_name: "Nguyễn Văn Hải", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-04", full_name: "Trần Minh Đức", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-05", full_name: "Phạm Tiến Dũng", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-06", full_name: "Lê Hoàng Nam", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-07", full_name: "Hoàng Quốc Việt", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-08", full_name: "Vũ Đình Toàn", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-09", full_name: "Đặng Văn Mạnh", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-10", full_name: "Trịnh Xuân Trường", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-11", full_name: "Nguyễn Hữu Thắng", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-12", full_name: "Phạm Văn Kiên", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-13", full_name: "Bùi Trọng Nghĩa", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-14", full_name: "Đinh Công Minh", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-15", full_name: "Lương Văn Thành", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-16", full_name: "Vũ Văn Long", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-17", full_name: "Trần Văn Phong", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-18", full_name: "Nguyễn Đức Duy", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-19", full_name: "Lê Quang Huy", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-20", full_name: "Phạm Minh Quân", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-21", full_name: "Hoàng Văn Tùng", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-22", full_name: "Đoàn Văn Sơn", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-23", full_name: "Ngô Văn Tuấn", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c2-24", full_name: "Trương Văn Bình", team_code: "CA_2", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },

  // CA 3 (24 nhân sự)
  { id: "c3-01", full_name: "Đỗ Văn Hưng", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-02", full_name: "Nguyễn Minh Hiếu", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-03", full_name: "Trần Quốc Khánh", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-04", full_name: "Lê Văn Dũng", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-05", full_name: "Phạm Hoàng Anh", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-06", full_name: "Vũ Xuân Bách", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-07", full_name: "Hoàng Đức Anh", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-08", full_name: "Bùi Văn Trung", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-09", full_name: "Nguyễn Thế Vinh", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-10", full_name: "Đặng Quốc Huy", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-11", full_name: "Lương Minh Tuấn", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-12", full_name: "Trịnh Văn Phúc", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-13", full_name: "Phan Văn Hậu", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-14", full_name: "Ngô Xuân Đạt", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-15", full_name: "Vũ Đức Mạnh", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-16", full_name: "Trần Hữu Nghĩa", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-17", full_name: "Nguyễn Thành Đạt", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-18", full_name: "Lê Minh Khôi", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-19", full_name: "Phạm Văn Lâm", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-20", full_name: "Đinh Văn Tài", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-21", full_name: "Hoàng Minh Tâm", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-22", full_name: "Đoàn Thanh Tùng", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-23", full_name: "Bùi Đức Thịnh", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
  { id: "c3-24", full_name: "Nguyễn Quốc Cường", team_code: "CA_3", is_active: true, day_shift_only: false, off_weekends: false, default_line_code: null },
];

function buildTeamPeriodLineAssignments(
  teamStaff: StaffMember[],
  period: "first_half" | "second_half"
): Record<string, string> {
  const lineACodes = Array.from({ length: 12 }, (_, i) => `A${String(i + 1).padStart(2, "0")}`);
  const lineBCodes = Array.from({ length: 12 }, (_, i) => `B${String(i + 1).padStart(2, "0")}`);
  const orderedLines = period === "first_half" ? [...lineACodes, ...lineBCodes] : [...lineBCodes, ...lineACodes];

  const result: Record<string, string> = {};
  const usedLines = new Set<string>();

  // Keep special fixed-line staff (e.g. Lê Ngọc Cường -> B12) at their fixed line in both periods
  for (const s of teamStaff) {
    if (s.default_line_code) {
      result[s.id] = s.default_line_code;
      usedLines.add(s.default_line_code);
    }
  }

  const remainingLines = orderedLines.filter((code) => !usedLines.has(code));
  const remainingStaff = teamStaff.filter((s) => !result[s.id]);

  remainingStaff.slice(0, remainingLines.length).forEach((s, idx) => {
    result[s.id] = remainingLines[idx];
  });

  return result;
}

const CA1_STAFF = SEED_STAFF.filter((s) => s.team_code === "CA_1");
const CA2_STAFF = SEED_STAFF.filter((s) => s.team_code === "CA_2");
const CA3_STAFF = SEED_STAFF.filter((s) => s.team_code === "CA_3");

export const SEED_PERIOD_PRESETS: PeriodPreset[] = [
  {
    id: "preset-ca1-first",
    team_code: "CA_1",
    period_type: "first_half",
    staff_ids: CA1_STAFF.slice(0, 24).map((s) => s.id),
    line_assignments: buildTeamPeriodLineAssignments(CA1_STAFF.slice(0, 24), "first_half"),
  },
  {
    id: "preset-ca1-second",
    team_code: "CA_1",
    period_type: "second_half",
    staff_ids: CA1_STAFF.filter((s) => s.id !== "c1-24").map((s) => s.id),
    line_assignments: buildTeamPeriodLineAssignments(
      CA1_STAFF.filter((s) => s.id !== "c1-24"),
      "second_half"
    ),
  },
  {
    id: "preset-ca2-first",
    team_code: "CA_2",
    period_type: "first_half",
    staff_ids: CA2_STAFF.map((s) => s.id),
    line_assignments: buildTeamPeriodLineAssignments(CA2_STAFF, "first_half"),
  },
  {
    id: "preset-ca2-second",
    team_code: "CA_2",
    period_type: "second_half",
    staff_ids: CA2_STAFF.map((s) => s.id),
    line_assignments: buildTeamPeriodLineAssignments(CA2_STAFF, "second_half"),
  },
  {
    id: "preset-ca3-first",
    team_code: "CA_3",
    period_type: "first_half",
    staff_ids: CA3_STAFF.map((s) => s.id),
    line_assignments: buildTeamPeriodLineAssignments(CA3_STAFF, "first_half"),
  },
  {
    id: "preset-ca3-second",
    team_code: "CA_3",
    period_type: "second_half",
    staff_ids: CA3_STAFF.map((s) => s.id),
    line_assignments: buildTeamPeriodLineAssignments(CA3_STAFF, "second_half"),
  },
];

export const SEED_SHIFTS: ShiftRecord[] = [
  {
    id: "shift-sample-2026-12-20-night",
    shift_date: "2026-12-20",
    team_code: "CA_1",
    shift_type: "night",
    period_type: "second_half",
    note: "Tình hình sản xuất điều chỉnh lúc sau",
    created_at: "2026-12-20T18:10:00.000Z",
    assignments_snapshot: [
      { line_code: "A01", vehicle_code: "G14", staff_id: "c1-02", staff_name: "Lê Tuấn Anh", is_transferred: false, is_highlighted: false },
      { line_code: "A02", vehicle_code: "G06", staff_id: "c1-01", staff_name: "Phạm Như Tuấn", is_transferred: false, is_highlighted: false },
      { line_code: "A03", vehicle_code: "G08", staff_id: "c1-04", staff_name: "Ngô Thanh Hải", is_transferred: false, is_highlighted: false },
      { line_code: "A04", vehicle_code: "G23", staff_id: "c1-03", staff_name: "Nguyễn Văn Quang", is_transferred: false, is_highlighted: false },
      { line_code: "A05", vehicle_code: "G07", staff_id: "c1-06", staff_name: "Phạm Ngọc Tuấn", is_transferred: false, is_highlighted: false },
      { line_code: "A06", vehicle_code: "G22", staff_id: "c2-01", staff_name: "Lê Văn Tài", is_transferred: true, transfer_team_code: "CA_2", is_highlighted: false },
      { line_code: "A07", vehicle_code: "G24", staff_id: "c1-05", staff_name: "Lê Tiến Đức", is_transferred: false, is_highlighted: false },
      { line_code: "A08", vehicle_code: "G12", staff_id: "c1-08", staff_name: "Nguyễn Viết Hùng", is_transferred: false, is_highlighted: false },
      { line_code: "A09", vehicle_code: "G01", staff_id: "c1-07", staff_name: "Mai Đăng Luân", is_transferred: false, is_highlighted: false },
      { line_code: "A10", vehicle_code: "G15", staff_id: "c1-10", staff_name: "Lê Hưng Thịnh", is_transferred: false, is_highlighted: false },
      { line_code: "A11", vehicle_code: "G13", staff_id: "c1-09", staff_name: "Nguyễn Văn Đức", is_transferred: false, is_highlighted: false },
      { line_code: "A12", vehicle_code: "G19", staff_id: "c1-11", staff_name: "Lương Quang Hiển", is_transferred: false, is_highlighted: false },
      { line_code: "B01", vehicle_code: "G11", staff_id: "c1-13", staff_name: "Vũ Công Hướng", is_transferred: false, is_highlighted: false },
      { line_code: "B02", vehicle_code: "G09", staff_id: "c1-12", staff_name: "Nguyễn Văn Thiệu", is_transferred: false, is_highlighted: false },
      { line_code: "B03", vehicle_code: "G04", staff_id: "c1-15", staff_name: "Cao Trần Nhưỡng", is_transferred: false, is_highlighted: false },
      { line_code: "B04", vehicle_code: "G21", staff_id: "c1-14", staff_name: "Vũ Văn Thuận", is_transferred: false, is_highlighted: false },
      { line_code: "B05", vehicle_code: "G17", staff_id: "c1-17", staff_name: "Vũ Văn Hào", is_transferred: false, is_highlighted: false },
      { line_code: "B06", vehicle_code: "G03", staff_id: "c1-16", staff_name: "Hà Văn Dương", is_transferred: false, is_highlighted: false },
      { line_code: "B07", vehicle_code: "G20", staff_id: "c1-19", staff_name: "Lê Đăng Hoàng", is_transferred: false, is_highlighted: false },
      { line_code: "B08", vehicle_code: "G02", staff_id: "c1-18", staff_name: "Nguyễn Ngọc Phương", is_transferred: false, is_highlighted: false },
      { line_code: "B09", vehicle_code: "G05", staff_id: "c1-21", staff_name: "Nguyễn Quang Như", is_transferred: false, is_highlighted: false },
      { line_code: "B10", vehicle_code: "G10", staff_id: "c1-20", staff_name: "Nguyễn Công Tuyền", is_transferred: false, is_highlighted: false },
      { line_code: "B11", vehicle_code: "G16", staff_id: "c1-22", staff_name: "Trần Đình Thế", is_transferred: false, is_highlighted: true },
      { line_code: "B12", vehicle_code: "G18", staff_id: "c1-25", staff_name: "Bùi Minh Chiến", is_transferred: false, is_highlighted: true },
    ],
  },
];

function deterministicProductivity(staffIdx: number, monthIndex: number): number {
  const base = 360 + ((staffIdx * 37) % 145);
  const seasonal = ((monthIndex * 23 + staffIdx * 11) % 65) - 20;
  return Math.max(240, base + seasonal);
}

export function buildSeedProductivity(): MonthlyProductivity[] {
  const records: MonthlyProductivity[] = [];
  // Fiscal year 2025-2026 (full 12 months: T10/2025 -> T9/2026) + start of 2026-2027 (T10, T11, T12/2026)
  const months: Array<[number, number]> = [
    [2025, 10],
    [2025, 11],
    [2025, 12],
    [2026, 1],
    [2026, 2],
    [2026, 3],
    [2026, 4],
    [2026, 5],
    [2026, 6],
    [2026, 7],
    [2026, 8],
    [2026, 9],
    [2026, 10],
    [2026, 11],
    [2026, 12],
  ];

  SEED_STAFF.forEach((staff, sIdx) => {
    months.forEach(([year, month], mIdx) => {
      const total = deterministicProductivity(sIdx, mIdx);
      const liftRatio = 0.68 + ((sIdx + mIdx) % 9) * 0.01;
      const lift = Math.round(total * liftRatio);
      const shifting = Math.max(0, total - lift);
      records.push({
        id: `seed-prod-${year}-${month}-${staff.id}`,
        year,
        month,
        staff_id: staff.id,
        productivity_value: total,
        lift_value: lift,
        shifting_value: shifting,
        updated_at: "2026-12-20T10:00:00.000Z",
      });
    });
  });

  return records;
}

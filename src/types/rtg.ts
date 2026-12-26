export type TeamCode = "CA_1" | "CA_2" | "CA_3";
export type ShiftType = "day" | "night";
export type PeriodType = "first_half" | "second_half";
export type VehicleStatus = "active" | "maintenance";
export type ProductivityMetric = "total" | "lift" | "shifting";
export type UserRole = "admin" | "user";
export type AttendanceStatus = "working" | "swapped" | "absent";

export interface ShiftAttendanceRecord {
  staff_id: string;
  staff_name?: string;
  status: AttendanceStatus; // "working" (Trực - tính công), "swapped" (Đổi ca - vẫn tính công), "absent" (Nghỉ - không tính công)
}

export interface AppAccount {
  id: string;
  username: string;
  password_hash: string;
  display_name: string;
  role: UserRole;
  default_team: TeamCode;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface StaffMember {
  id: string;
  full_name: string;
  team_code: TeamCode;
  is_active: boolean;
  day_shift_only: boolean;
  off_weekends: boolean;
  default_line_code: string | null;
  external_profile_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface PeriodPreset {
  id?: string;
  team_code: TeamCode;
  period_type: PeriodType;
  staff_ids: string[];
  line_assignments?: Record<string, string>; // staff_id -> line_code (VD: { "c1-01": "A01" })
  updated_at?: string;
}

export interface LineVehicle {
  line_code: string;
  vehicle_code: string;
  is_highlighted: boolean;
  vehicle_status: VehicleStatus;
  updated_at?: string;
}

export interface ShiftAssignment {
  line_code: string;
  vehicle_code: string;
  staff_id: string | null;
  staff_name?: string;
  is_transferred: boolean; // Nhân sự đổi ca / tăng cường từ ca khác
  transfer_team_code?: TeamCode | null; // Ca gốc của nhân sự đổi ca/tăng cường (VD: CA_2 -> hiển thị huy hiệu "Ca 2")
  is_highlighted: boolean; // Nền xanh dương đậm nổi bật (VD: B11, B12)
  is_locked_default?: boolean;
  vehicle_status?: VehicleStatus;
}

export interface ShiftNoteSettings {
  default_note: string;
  quick_notes: string[];
  updated_at?: string;
}

export interface ShiftRecord {
  id: string;
  shift_date: string; // YYYY-MM-DD
  team_code: TeamCode;
  shift_type: ShiftType;
  period_type: PeriodType;
  note: string;
  assignments_snapshot: ShiftAssignment[];
  attendance_records?: ShiftAttendanceRecord[];
  created_by?: string | null;
  created_at: string;
}

export interface MonthlyProductivity {
  id?: string;
  year: number;
  month: number; // 1..12
  staff_id: string;
  productivity_value: number; // Sản lượng Tổng
  lift_value?: number; // Sản lượng Nâng hạ
  shifting_value?: number; // Sản lượng Đảo chuyển
  last_batch_id?: string | null;
  updated_at?: string;
}

export interface OcrExtractedRow {
  employee_name: string;
  productivity_value: number; // Tổng
  lift_value?: number; // Nâng hạ
  shifting_value?: number; // Đảo chuyển
  raw_note?: string;
  confidence: number; // 0..1
}

export interface OcrApiResponse {
  detected_year: number | null;
  detected_month: number | null;
  source_title?: string;
  model_used?: string;
  elapsed_ms?: number;
  rows: OcrExtractedRow[];
}

export interface ProductivityBatch {
  id: string;
  year: number;
  month: number;
  image_storage_path?: string | null;
  raw_ocr_json: OcrExtractedRow[];
  previous_snapshot_json: MonthlyProductivity[];
  created_by?: string | null;
  created_at: string;
}

export type ProductivityDiffStatus = "increased" | "kept_max" | "unmatched" | "manual_override";

export interface ProductivityPreviewRow {
  rowKey: string;
  ocr_name: string;
  ocr_value: number; // Tổng mới từ ảnh
  ocr_lift_value: number; // Nâng hạ mới từ ảnh
  ocr_shifting_value: number; // Đảo chuyển mới từ ảnh
  raw_note?: string;
  confidence: number;
  matched_staff_id: string | null;
  matched_staff_name: string | null;
  matched_team_code: TeamCode | null;
  existing_value: number; // Tổng đang lưu
  existing_lift_value: number; // Nâng hạ đang lưu
  existing_shifting_value: number; // Đảo chuyển đang lưu
  final_value: number; // Tổng sẽ lưu (Keep-MAX)
  final_lift_value: number; // Nâng hạ sẽ lưu (Keep-MAX)
  final_shifting_value: number; // Đảo chuyển sẽ lưu (Keep-MAX)
  status: ProductivityDiffStatus;
  manual_override: boolean;
  include: boolean;
}

export interface UserSession {
  id: string;
  username: string;
  email: string;
  display_name: string;
  role: UserRole;
  default_team: TeamCode;
  mode: "supabase" | "demo";
}

export interface FatigueWarning {
  staff_id: string;
  staff_name: string;
  type: "over_24h" | "consecutive_nights";
  message: string;
}

export type VesselSlot = 1 | 2;
export type YardViewFilter = "vessel_1" | "vessel_2" | "combined";

export interface YardContainerItem {
  id: string;
  vessel_slot: VesselSlot;
  vessel_name: string;
  block: string; // Cột S (BLOCK) đã chuẩn hóa: A01..B12, A16, ...
  raw_block: string;
  location: string; // Cột T (LOCATION) giữ nguyên số 0 đầu, VD "0510203"
  arr_ts_raw: string; // Cột U (ARR_TS) gốc
  arr_ts_ms: number | null; // Timestamp (ms) để sắp xếp chuẩn theo thời gian thực
  arr_ts_display: string; // DD/MM/YYYY HH:mm
  container_no: string; // Cột E (CONTAINERNO) đã trim
  disch_port: string; // Cột O (DISCH_PORT) đã trim
}

export interface YardUploadSlotData {
  vessel_slot: VesselSlot;
  vessel_name: string;
  file_name: string;
  total_raw_rows: number;
  filtered_out_count: number; // Số dòng bị loại do NOTIN_LOADLIST_FLG === 'Y'
  containers: YardContainerItem[];
  uploaded_by?: string | null;
  uploaded_at: string;
}

export interface YardUploadsState {
  vessel1: YardUploadSlotData | null;
  vessel2: YardUploadSlotData | null;
}

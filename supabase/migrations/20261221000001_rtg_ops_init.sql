-- ============================================================================
-- MIGRATION: Hệ thống Cắt Ca Trực Phương Tiện & Thống Kê Sản Lượng (Tổ RTG)
-- Tiền tố bảng: rtg_ops_* (tách biệt hoàn toàn khỏi dữ liệu đang vận hành)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Bảng nhân sự Tổ RTG (3 ca: CA_1, CA_2, CA_3)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  team_code TEXT NOT NULL CHECK (team_code IN ('CA_1', 'CA_2', 'CA_3')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  day_shift_only BOOLEAN NOT NULL DEFAULT FALSE,
  off_weekends BOOLEAN NOT NULL DEFAULT FALSE,
  default_line_code TEXT NULL,
  external_profile_id UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rtg_ops_staff_team ON public.rtg_ops_staff(team_code, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS idx_rtg_ops_staff_name_unique ON public.rtg_ops_staff(LOWER(TRIM(full_name)));

-- ----------------------------------------------------------------------------
-- 2. Cấu hình Line mặc định cho từng nhân sự theo 15 ngày đầu tháng (Line Xuất) / 15 ngày cuối tháng (Line Nhập)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_period_presets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_code TEXT NOT NULL CHECK (team_code IN ('CA_1', 'CA_2', 'CA_3')),
  period_type TEXT NOT NULL CHECK (period_type IN ('first_half', 'second_half')),
  staff_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  line_assignments JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (team_code, period_type)
);

ALTER TABLE public.rtg_ops_period_presets
  ADD COLUMN IF NOT EXISTS line_assignments JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ----------------------------------------------------------------------------
-- 3. Sơ đồ 24 Line (A01..A12, B01..B12) gắn với 24 phương tiện (G01..G24)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_line_vehicles (
  line_code TEXT PRIMARY KEY,
  vehicle_code TEXT NOT NULL UNIQUE,
  is_highlighted BOOLEAN NOT NULL DEFAULT FALSE,
  vehicle_status TEXT NOT NULL DEFAULT 'active' CHECK (vehicle_status IN ('active', 'maintenance')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. Lịch sử các ca đã cắt
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_date DATE NOT NULL,
  team_code TEXT NOT NULL CHECK (team_code IN ('CA_1', 'CA_2', 'CA_3')),
  shift_type TEXT NOT NULL CHECK (shift_type IN ('day', 'night')),
  period_type TEXT NOT NULL CHECK (period_type IN ('first_half', 'second_half')),
  note TEXT NOT NULL DEFAULT '',
  assignments_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.rtg_ops_shifts
  ADD COLUMN IF NOT EXISTS attendance_records JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_rtg_ops_shifts_date_team ON public.rtg_ops_shifts(shift_date DESC, team_code);

-- ----------------------------------------------------------------------------
-- 5. Chi tiết bố trí từng Line trong 1 ca trực
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_shift_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES public.rtg_ops_shifts(id) ON DELETE CASCADE,
  line_code TEXT NOT NULL,
  vehicle_code TEXT NOT NULL,
  staff_id UUID NULL REFERENCES public.rtg_ops_staff(id) ON DELETE SET NULL,
  is_transferred BOOLEAN NOT NULL DEFAULT FALSE,
  transfer_team_code TEXT NULL CHECK (transfer_team_code IN ('CA_1', 'CA_2', 'CA_3')),
  is_highlighted BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (shift_id, line_code)
);

-- ----------------------------------------------------------------------------
-- 5b. Cài đặt chung hệ thống (VD: Ghi chú mặc định & danh sách mẫu ghi chú xuất PNG)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5c. Tài khoản đăng nhập ứng dụng & phân quyền (admin / user)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  default_team TEXT NOT NULL DEFAULT 'CA_1' CHECK (default_team IN ('CA_1', 'CA_2', 'CA_3')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rtg_ops_accounts_username ON public.rtg_ops_accounts(LOWER(username));

CREATE INDEX IF NOT EXISTS idx_rtg_ops_shift_assignments_shift ON public.rtg_ops_shift_assignments(shift_id);
CREATE INDEX IF NOT EXISTS idx_rtg_ops_shift_assignments_staff ON public.rtg_ops_shift_assignments(staff_id);

-- ----------------------------------------------------------------------------
-- 6. Lịch sử từng đợt upload ảnh AI OCR sản lượng (phục vụ Hoàn tác)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_productivity_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year INTEGER NOT NULL CHECK (year >= 2020 AND year <= 2100),
  month INTEGER NOT NULL CHECK (month >= 1 AND month <= 12),
  image_storage_path TEXT NULL,
  raw_ocr_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  previous_snapshot_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rtg_ops_prod_batches_ym ON public.rtg_ops_productivity_batches(year DESC, month DESC, created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. Sản lượng lũy kế theo tháng của từng nhân sự (quy tắc giữ MAX trong tháng)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_monthly_productivity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year INTEGER NOT NULL CHECK (year >= 2020 AND year <= 2100),
  month INTEGER NOT NULL CHECK (month >= 1 AND month <= 12),
  staff_id UUID NOT NULL REFERENCES public.rtg_ops_staff(id) ON DELETE CASCADE,
  productivity_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (productivity_value >= 0),
  lift_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (lift_value >= 0),
  shifting_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shifting_value >= 0),
  last_batch_id UUID NULL REFERENCES public.rtg_ops_productivity_batches(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (year, month, staff_id)
);

ALTER TABLE public.rtg_ops_monthly_productivity
  ADD COLUMN IF NOT EXISTS lift_value NUMERIC(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.rtg_ops_monthly_productivity
  ADD COLUMN IF NOT EXISTS shifting_value NUMERIC(12, 2) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_rtg_ops_monthly_prod_ym ON public.rtg_ops_monthly_productivity(year, month);

-- ----------------------------------------------------------------------------
-- 7b. Dữ liệu bãi 2 Tàu (rtg_ops_yard_uploads)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rtg_ops_yard_uploads (
  vessel_slot SMALLINT PRIMARY KEY CHECK (vessel_slot IN (1, 2)),
  vessel_name TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  total_raw_rows INTEGER NOT NULL DEFAULT 0,
  filtered_out_count INTEGER NOT NULL DEFAULT 0,
  containers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  uploaded_by UUID,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 8. Row Level Security (RLS) - chỉ người dùng đã đăng nhập Supabase Auth
-- ----------------------------------------------------------------------------
ALTER TABLE public.rtg_ops_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtg_ops_period_presets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtg_ops_line_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtg_ops_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtg_ops_shift_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtg_ops_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtg_ops_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtg_ops_productivity_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtg_ops_monthly_productivity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rtg_ops_yard_uploads ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'rtg_ops_staff',
    'rtg_ops_period_presets',
    'rtg_ops_line_vehicles',
    'rtg_ops_shifts',
    'rtg_ops_shift_assignments',
    'rtg_ops_settings',
    'rtg_ops_accounts',
    'rtg_ops_productivity_batches',
    'rtg_ops_monthly_productivity',
    'rtg_ops_yard_uploads'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "rtg_ops_auth_select_%1$s" ON public.%1$s', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "rtg_ops_auth_insert_%1$s" ON public.%1$s', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "rtg_ops_auth_update_%1$s" ON public.%1$s', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "rtg_ops_auth_delete_%1$s" ON public.%1$s', tbl);

    EXECUTE format('CREATE POLICY "rtg_ops_auth_select_%1$s" ON public.%1$s FOR SELECT TO authenticated USING (true)', tbl);
    EXECUTE format('CREATE POLICY "rtg_ops_auth_insert_%1$s" ON public.%1$s FOR INSERT TO authenticated WITH CHECK (true)', tbl);
    EXECUTE format('CREATE POLICY "rtg_ops_auth_update_%1$s" ON public.%1$s FOR UPDATE TO authenticated USING (true) WITH CHECK (true)', tbl);
    EXECUTE format('CREATE POLICY "rtg_ops_auth_delete_%1$s" ON public.%1$s FOR DELETE TO authenticated USING (true)', tbl);
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 9. Storage Bucket cho ảnh sản lượng OCR (nếu quyền cho phép)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('rtg-ops-ocr', 'rtg-ops-ocr', false)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 10. SEED DATA MẪU (24 phương tiện G01-G24 trên A01-A12 & B01-B12 + 3 Ca)
-- ----------------------------------------------------------------------------
INSERT INTO public.rtg_ops_line_vehicles (line_code, vehicle_code, is_highlighted, vehicle_status)
VALUES
  ('A01', 'G14', FALSE, 'active'),
  ('A02', 'G06', FALSE, 'active'),
  ('A03', 'G08', FALSE, 'active'),
  ('A04', 'G23', FALSE, 'active'),
  ('A05', 'G07', FALSE, 'active'),
  ('A06', 'G22', FALSE, 'active'),
  ('A07', 'G24', FALSE, 'active'),
  ('A08', 'G12', FALSE, 'active'),
  ('A09', 'G01', FALSE, 'active'),
  ('A10', 'G15', FALSE, 'active'),
  ('A11', 'G13', FALSE, 'active'),
  ('A12', 'G19', FALSE, 'active'),
  ('B01', 'G11', FALSE, 'active'),
  ('B02', 'G09', FALSE, 'active'),
  ('B03', 'G04', FALSE, 'active'),
  ('B04', 'G21', FALSE, 'active'),
  ('B05', 'G17', FALSE, 'active'),
  ('B06', 'G03', FALSE, 'active'),
  ('B07', 'G20', FALSE, 'active'),
  ('B08', 'G02', FALSE, 'active'),
  ('B09', 'G05', FALSE, 'active'),
  ('B10', 'G10', FALSE, 'active'),
  ('B11', 'G16', TRUE,  'active'),
  ('B12', 'G18', TRUE,  'active')
ON CONFLICT (line_code) DO NOTHING;

-- Seed nhân sự 3 ca (bao gồm Lê Ngọc Cường với quy tắc đặc thù mặc định B12)
INSERT INTO public.rtg_ops_staff (full_name, team_code, is_active, day_shift_only, off_weekends, default_line_code)
VALUES
  -- CA 1 (25 nhân sự)
  ('Phạm Như Tuấn',       'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Lê Tuấn Anh',         'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Văn Quang',    'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Ngô Thanh Hải',       'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Lê Tiến Đức',         'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Phạm Ngọc Tuấn',      'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Mai Đăng Luân',       'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Viết Hùng',    'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Văn Đức',      'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Lê Hưng Thịnh',       'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Lương Quang Hiển',    'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Văn Thiệu',    'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Vũ Công Hướng',       'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Vũ Văn Thuận',        'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Cao Trần Nhưỡng',     'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Hà Văn Dương',        'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Vũ Văn Hào',          'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Ngọc Phương',  'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Lê Đăng Hoàng',       'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Công Tuyền',   'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Quang Như',    'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Trần Đình Thế',       'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Lê Ngọc Cường',       'CA_1', TRUE, TRUE,  TRUE,  'B12'),
  ('Đỗ Quốc Bảo',         'CA_1', TRUE, FALSE, FALSE, NULL),
  ('Bùi Minh Chiến',      'CA_1', TRUE, FALSE, FALSE, NULL),

  -- CA 2 (24 nhân sự, gồm Nguyễn Văn Quang (B) và Lê Văn Tài)
  ('Lê Văn Tài',            'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Văn Quang (B)',  'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Văn Hải',        'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Trần Minh Đức',         'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Phạm Tiến Dũng',        'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Lê Hoàng Nam',          'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Hoàng Quốc Việt',       'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Vũ Đình Toàn',          'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Đặng Văn Mạnh',         'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Trịnh Xuân Trường',     'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Hữu Thắng',      'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Phạm Văn Kiên',         'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Bùi Trọng Nghĩa',       'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Đinh Công Minh',        'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Lương Văn Thành',       'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Vũ Văn Long',           'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Trần Văn Phong',        'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Đức Duy',        'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Lê Quang Huy',          'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Phạm Minh Quân',        'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Hoàng Văn Tùng',        'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Đoàn Văn Sơn',          'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Ngô Văn Tuấn',          'CA_2', TRUE, FALSE, FALSE, NULL),
  ('Trương Văn Bình',       'CA_2', TRUE, FALSE, FALSE, NULL),

  -- CA 3 (24 nhân sự)
  ('Đỗ Văn Hưng',           'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Minh Hiếu',      'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Trần Quốc Khánh',       'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Lê Văn Dũng',           'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Phạm Hoàng Anh',        'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Vũ Xuân Bách',          'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Hoàng Đức Anh',         'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Bùi Văn Trung',         'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Thế Vinh',       'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Đặng Quốc Huy',         'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Lương Minh Tuấn',       'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Trịnh Văn Phúc',        'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Phan Văn Hậu',          'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Ngô Xuân Đạt',          'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Vũ Đức Mạnh',           'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Trần Hữu Nghĩa',        'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Thành Đạt',      'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Lê Minh Khôi',          'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Phạm Văn Lâm',          'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Đinh Văn Tài',          'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Hoàng Minh Tâm',        'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Đoàn Thanh Tùng',       'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Bùi Đức Thịnh',         'CA_3', TRUE, FALSE, FALSE, NULL),
  ('Nguyễn Quốc Cường',     'CA_3', TRUE, FALSE, FALSE, NULL)
ON CONFLICT DO NOTHING;

-- Tự động tạo preset 15 ngày đầu & 15 ngày cuối tháng cho 3 ca từ danh sách nhân sự vừa seed
INSERT INTO public.rtg_ops_period_presets (team_code, period_type, staff_ids)
SELECT
  t.team_code,
  p.period_type,
  COALESCE(
    (
      SELECT jsonb_agg(s.id ORDER BY s.full_name)
      FROM (
        SELECT id, full_name
        FROM public.rtg_ops_staff
        WHERE team_code = t.team_code AND is_active = TRUE
        ORDER BY created_at, full_name
        LIMIT 24
      ) s
    ),
    '[]'::jsonb
  )
FROM (VALUES ('CA_1'), ('CA_2'), ('CA_3')) AS t(team_code)
CROSS JOIN (VALUES ('first_half'), ('second_half')) AS p(period_type)
ON CONFLICT (team_code, period_type) DO NOTHING;

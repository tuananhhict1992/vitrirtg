-- ============================================================================
-- MIGRATION BỔ SUNG: DỮ LIỆU BÃI (2 TÀU) — rtg_ops_yard_uploads
-- Lưu trữ độc lập dữ liệu container đã làm sạch cho Tàu 1 & Tàu 2
-- ============================================================================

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

ALTER TABLE public.rtg_ops_yard_uploads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rtg_ops_auth_select_rtg_ops_yard_uploads" ON public.rtg_ops_yard_uploads;
DROP POLICY IF EXISTS "rtg_ops_auth_insert_rtg_ops_yard_uploads" ON public.rtg_ops_yard_uploads;
DROP POLICY IF EXISTS "rtg_ops_auth_update_rtg_ops_yard_uploads" ON public.rtg_ops_yard_uploads;
DROP POLICY IF EXISTS "rtg_ops_auth_delete_rtg_ops_yard_uploads" ON public.rtg_ops_yard_uploads;

CREATE POLICY "rtg_ops_auth_select_rtg_ops_yard_uploads"
  ON public.rtg_ops_yard_uploads FOR SELECT TO authenticated USING (true);
CREATE POLICY "rtg_ops_auth_insert_rtg_ops_yard_uploads"
  ON public.rtg_ops_yard_uploads FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "rtg_ops_auth_update_rtg_ops_yard_uploads"
  ON public.rtg_ops_yard_uploads FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "rtg_ops_auth_delete_rtg_ops_yard_uploads"
  ON public.rtg_ops_yard_uploads FOR DELETE TO authenticated USING (true);

-- Bổ sung cột attendance_records cho bảng rtg_ops_shifts (lưu trạng thái Trực / Đổi ca / Nghỉ để tính công)
ALTER TABLE public.rtg_ops_shifts
  ADD COLUMN IF NOT EXISTS attendance_records JSONB NOT NULL DEFAULT '[]'::jsonb;

# Quản Lý Tổ RTG — Cắt Ca Trực Phương Tiện & Thống Kê Sản Lượng

Web App điều hành nội bộ cho **Tổ RTG** (3 ca: `Ca 1`, `Ca 2`, `Ca 3`; 24 phương tiện `G01`–`G24` trên 24 Line `A01`–`A12` và `B01`–`B12`), tối ưu thao tác 1 tay trên Mobile & PC, sẵn sàng mở và **Publish trực tiếp trên Google AI Studio (`aistudio.google.com`)**.

## Tính năng chính
1. **Cắt Ca (4 bước + Xuất ảnh PNG gửi Zalo):**
   - Chọn ngày, ca vận hành, Ca Ngày / Ca Đêm, 15 ngày đầu / 15 ngày cuối tháng.
   - Điểm danh quân số trực với Sticky Counter, quy tắc tự động (VD: `Lê Ngọc Cường` tự khóa `B12` vào Ca Ngày T2–T6, tự mở khóa vào Ca Đêm/T7/CN/Nghỉ), chọn nhanh nhân sự Đổi ca / Tăng cường từ 2 ca còn lại và gắn huy hiệu theo Ca nguồn (`Ca 1`, `Ca 2`, `Ca 3`).
   - Gợi ý tự động công bằng, Tap-to-Swap đổi chỗ nhanh, ghi chú ca WYSIWYG giữ đúng xuống dòng & định dạng đậm/nhạt trên file PNG.
2. **Thống kê Sản lượng (Gemini Vision OCR + Keep-MAX):**
   - Trích xuất bảng sản lượng tuần trực tiếp từ hình ảnh bằng `@google/genai` (Structured Output).
   - Quy tắc bắt buộc **Keep-MAX** trong cùng tháng, hỗ trợ đối chiếu trước khi lưu và hoàn tác.
   - Lọc theo Tháng, Quý (Q1–Q4), 6 Tháng và Tổng năm vận hành (**Tháng 10 năm trước → hết Tháng 9 năm nay**).
3. **Cài đặt Hệ thống (4 mục quản trị):**
   - Nhân sự 3 ca (Import Excel, chuyển ca, xóa 1 / xóa theo ca / xóa đồng loạt, cấu hình quy tắc đặc biệt).
   - Định biên 15 ngày đầu & 15 ngày cuối tháng.
   - Sơ đồ 24 phương tiện `G01`–`G24` trên 24 Line.
   - Ghi chú mặc định & mẫu ghi chú xuất PNG (WYSIWYG).

## Đưa lên Google AI Studio & Public
1. Push repository này lên GitHub.
2. Mở [Google AI Studio](https://aistudio.google.com/) → chọn **Build** → **Import from GitHub** và chọn repository của bạn.
3. Google AI Studio sẽ tự nhận `index.html`, `vite.config.ts`, `metadata.json` và tự cấp `GEMINI_API_KEY` cho tính năng AI OCR.
4. Bấm **Deploy / Publish** (Cloud Run) để lấy link public gửi nhóm vận hành.

## Kết nối Supabase (tùy chọn)
Chạy file SQL migration `supabase/migrations/20261221000001_rtg_ops_init.sql` trong Supabase SQL Editor, sau đó thiết lập biến môi trường `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`. Nếu chưa cấu hình Supabase, ứng dụng tự động chạy Chế độ Demo lưu cục bộ trên trình duyệt.

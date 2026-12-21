# Quản Lý Tổ RTG — Cắt Ca Trực Phương Tiện & Thống Kê Sản Lượng

Web App điều hành nội bộ cho **Tổ RTG** (3 ca: `Ca 1`, `Ca 2`, `Ca 3`; 24 phương tiện `G01`–`G24` trên 24 Line `A01`–`A12` và `B01`–`B12`), tối ưu thao tác 1 tay trên điện thoại iOS/Android & PC (dọc & ngang), sẵn sàng đồng bộ và **Publish trực tiếp trên Google AI Studio (`aistudio.google.com`)**.

## Tính năng chính
1. **Cắt Ca (4 bước + Xuất ảnh PNG gửi Zalo):**
   - Chọn ngày, ca vận hành, Ca Ngày / Ca Đêm, **15 ngày đầu tháng (Trực Line Xuất)** / **15 ngày cuối tháng (Trực Line Nhập)**.
   - Điểm danh quân số trực với Sticky Counter, quy tắc tự động (VD: `Lê Ngọc Cường` tự khóa `B12` vào Ca Ngày T2–T6, tự mở khóa vào Ca Đêm/T7/CN/Nghỉ), lọc nhanh nhân sự đổi ca/tăng cường theo từng Ca còn lại và gắn huy hiệu theo Ca nguồn (`Ca 1`, `Ca 2`, `Ca 3`).
   - Bước 3 sắp xếp **LINE A → LINE B**, tự động bố trí theo Line mặc định 15 ngày đầu/cuối, hiển thị **Tổng sản lượng tháng mới nhất** để tham khảo cân bằng vị trí (không in ra file ảnh), hỗ trợ **chập 2 line** cho 10 cặp dọc (`A02–A03`..`B10–B11`) và 12 cặp ngang trùng số (`A01–B01`..`A12–B12`), Tap-to-Swap, ghi chú WYSIWYG.
   - Bước 4 xem trước ảnh tự co giãn vừa khít màn hình điện thoại (kèm nút phóng to 100%) và xuất PNG 3x sắc nét.
2. **Thống kê Sản lượng (Gemini Vision OCR đa ảnh + Keep-MAX):**
   - Chia 3 chế độ thống kê: **Sản lượng Tổng**, **Sản lượng Nâng hạ**, **Sản lượng Đảo chuyển**.
   - Chọn **nhiều ảnh cùng lúc**, trích xuất song song tốc độ cao qua `@google/genai` (`gemini-3.5-flash-lite`, `thinking_level: "minimal"`), tự gộp dòng trùng giữa các ảnh theo **Keep-MAX** và hoàn tác theo đợt.
   - Lọc theo Tháng, Quý (Q1–Q4), 6 Tháng và Tổng năm vận hành (**Tháng 10 năm trước → hết Tháng 9 năm nay**).
3. **Cài đặt Hệ thống (4 mục quản trị):**
   - Nhân sự 3 ca (Import Excel, chuyển ca, xóa 1 / xóa theo ca / xóa đồng loạt, cấu hình quy tắc đặc biệt).
   - Cài đặt Line mặc định từng nhân viên theo **15 ngày đầu (Line Xuất)** & **15 ngày cuối (Line Nhập)**.
   - Sơ đồ 24 phương tiện `G01`–`G24` trên 24 Line.
   - Ghi chú mặc định & mẫu ghi chú xuất PNG (WYSIWYG giữ đúng xuống dòng, in đậm, chữ nhạt, màu sắc).

## Đồng bộ & Public trên Google AI Studio
1. Mở [Google AI Studio](https://aistudio.google.com/) → vào mục **Build** → mở app liên kết repo **`tuananhhict1992/vitrirtg`** (nhánh `main`).
2. Bấm **Sync / Pull from GitHub** (hoặc **Import from GitHub** nếu tạo mới) để lấy bản commit mới nhất.
3. Bấm **Deploy / Publish** (Cloud Run) để cập nhật link public cho anh em Tổ RTG.

## Cập nhật Supabase (nếu đang nối Supabase)
Chạy lại file SQL migration `supabase/migrations/20261221000001_rtg_ops_init.sql` (an toàn chạy lại nhờ `IF NOT EXISTS`) để bổ sung đủ các cột mới (`line_assignments`, `lift_value`, `shifting_value`, `transfer_team_code`, bảng `rtg_ops_settings`).

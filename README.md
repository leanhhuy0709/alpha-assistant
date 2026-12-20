# Habit Quest

Web app theo dõi thói quen hằng ngày / hằng tuần. HTML + CSS + JS thuần, không cần build, dữ liệu lưu bằng `localStorage`.

## Chạy

Mở `index.html` trực tiếp trong trình duyệt, hoặc chạy một server tĩnh trong thư mục này:

```bash
npx serve .
```

Để dùng trên điện thoại: đưa thư mục lên một host tĩnh (GitHub Pages, Netlify, Vercel…), mở link trên điện thoại rồi chọn "Thêm vào màn hình chính".

## Tính năng

- **Hôm nay**: tick / đếm / nhập số đo / chụp ảnh cho từng nhiệm vụ, xem lại và ghi bù ngày trước, ghi chú mỗi ngày.
- **Nhiệm vụ**: tạo, sửa, xoá, sắp xếp nhiệm vụ; mỗi nhiệm vụ có chu kỳ (ngày/tuần) và nhiều mức yêu cầu (vd. Đồng ≥2, Bạc ≥3, Vàng ≥5). Đạt mức đầu tiên là hoàn thành.
- **Điểm**: mỗi việc hằng ngày được chấm mỗi ngày, việc hằng tuần chấm khi hết tuần: đạt **+1**, trượt **−5** (chỉnh được trong Cài đặt). Mỗi lần trượt có thể ghi nhận **đóng phạt** kèm ghi chú (vd. "chuyển 50k vào quỹ") để lấy lại 5 điểm. Có biểu đồ điểm tích luỹ và lịch sử 14 ngày.
- **Thống kê**: 7 ngày / 30 ngày / 12 tuần, biểu đồ cột, lịch nhiệt, tỉ lệ theo nhiệm vụ, biểu đồ số đo (cân nặng), thư viện ảnh.
- **Cài đặt**: điểm khi đạt / bị trừ khi trượt, ngày bắt đầu tính điểm, ngưỡng ngày đạt chuẩn cho chuỗi 🔥, xuất/nhập file JSON, xoá dữ liệu.

## Dữ liệu

- `habitQuest.v1`: nhiệm vụ, nhật ký, ghi chú, các lần đóng phạt, cài đặt.
- `habitQuest.photos.v1`: ảnh (nén JPEG ~720px).

`localStorage` giới hạn khoảng 5 MB và gắn với từng trình duyệt + địa chỉ trang, nên hãy xuất file sao lưu định kỳ.

# 🚀 Đường dẫn Dự án & Hướng dẫn Kết nối Database (VisualEar)

Tài liệu này chứa các liên kết hoạt động của hệ thống VisualEar và thông tin kết nối Cơ sở dữ liệu (PostgreSQL) phục vụ quá trình phát triển và kiểm tra cục bộ (local).

---

## 💻 1. Địa chỉ các dịch vụ đang chạy (Local Services)

| Dịch vụ | Địa chỉ truy cập | Trạng thái / Chức năng |
|:---|:---|:---|
| **Web Dashboard (Frontend)** | ➜ **[http://localhost:5173/](http://localhost:5173/)** | Giao diện điều khiển, theo dõi sự kiện và gán nhãn thời gian thực. |
| **Backend REST API** | ➜ **[http://localhost:3000/](http://localhost:3000/)** | API trung tâm. Đường dẫn kiểm tra sức khỏe: [http://localhost:3000/health](http://localhost:3000/health). |
| **EMQX Cloud MQTT Broker** | ➜ **`s0b7d811.ala.asia-southeast1.emqxsl.com`** | MQTT Broker bảo mật (cổng 8883 MQTTS). |

---

## 🐘 2. Thông tin Kết nối Cơ sở dữ liệu (PostgreSQL)

Để xem, chỉnh sửa và quản lý dữ liệu trong cơ sở dữ liệu của dự án, bạn kết nối bằng các thông tin sau:

| Thông số | Giá trị cấu hình |
|:---|:---|
| **Loại DB (DBMS)** | **PostgreSQL** |
| **Host / Địa chỉ** | `localhost` (hoặc `127.0.0.1`) |
| **Port / Cổng** | `5432` |
| **Database Name** | `broker_db` |
| **User / Tài khoản** | `broker` |
| **Password / Mật khẩu** | `broker_pass_2026` |

---



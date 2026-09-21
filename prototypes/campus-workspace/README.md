# ทดลอง Campus Workspace B

Milestone 2 ผู้ใช้ทดสอบผ่านแล้ว; Milestone 3 เปิดหน้ารวมมาตรฐานที่ http://127.0.0.1:3100/components

ตรวจ catalog ซ้ำ: `node prototypes/campus-workspace/qa-components.mjs`

เริ่มจาก root โปรเจกต์: `node prototypes/campus-workspace/server.mjs`

เปิด http://127.0.0.1:3100 ต้องมี dependencies และ .next จาก build เดิมสำหรับฟอนต์ ไม่อ่าน env และไม่ใช้ DB/cookies/API จริง

## ทดลอง

- เปลี่ยนบทบาทด้านบนเป็นผู้บริหาร/แอดมิน หรือครู
- กรองห้อง เลือกห้อง เปิดทั้งหมด และเปิดรายงานตัวอย่าง
- ลงเวลาจำลองและเช็กชื่อนักเรียนตัวอย่าง 3 คน
- เปิดรายละเอียดกิจกรรม/งาน
- กดเริ่มทดลองใหม่หรือรีเฟรชเพื่อล้างสถานะ

ต้นแบบนี้ยังไม่ใช่ระบบครบทุกฟังก์ชัน ไม่มี export/auth/DB ใช้ยืนยันหน้าตาและ interaction ก่อนขยายจริง ไม่ deploy โดยอัตโนมัติ

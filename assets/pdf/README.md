# PDF assets

ไฟล์ในโฟลเดอร์นี้ใช้สำหรับสร้างรายงาน PDF ฝั่งเซิร์ฟเวอร์เท่านั้น
ไม่ควรย้ายไปไว้ใน `public/` เพราะไฟล์ใน `public/` สามารถเปิดผ่าน URL ได้โดยตรง

## โครงสร้าง

- `templates/` เก็บไฟล์ PDF แม่แบบต้นฉบับ
- `fonts/` เก็บไฟล์ฟอนต์ที่ต้องฝังใน PDF

`next.config.ts` ต้องกำหนด `outputFileTracingIncludes` ให้รวมไฟล์ที่ Route Handler
ใช้งาน เพื่อให้ release ที่ build สำหรับ VPS มีแม่แบบและฟอนต์ครบถ้วน

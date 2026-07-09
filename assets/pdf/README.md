# PDF assets

ไฟล์ในโฟลเดอร์นี้ใช้สำหรับสร้างรายงาน PDF ฝั่งเซิร์ฟเวอร์เท่านั้น
ไม่ควรย้ายไปไว้ใน `public/` เพราะไฟล์ใน `public/` สามารถเปิดผ่าน URL ได้โดยตรง

## โครงสร้าง

- `templates/` เก็บไฟล์ PDF แม่แบบต้นฉบับ
- `fonts/` เก็บไฟล์ฟอนต์ที่ต้องฝังใน PDF

เมื่อนำระบบสร้าง PDF ขึ้น Vercel ต้องกำหนด `outputFileTracingIncludes`
ใน `next.config.ts` ให้รวมไฟล์ที่ Route Handler ใช้งานด้วย

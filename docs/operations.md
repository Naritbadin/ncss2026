# คู่มือขึ้นระบบและดูแล NCSS 2026

เอกสารนี้เป็น checklist สำหรับ production โดยแยกฐานข้อมูลจริงออกจากฐานทดสอบเสมอ

## 1. Environment ที่ต้องมี

- `DATABASE_URL`: MySQL production พร้อม TLS
- `AIVEN_CA_CERT` หรือ `AIVEN_CA_CERT_PATH`: CA ที่ใช้ตรวจสอบ TLS
- `AUTH_SECRET`: ค่าสุ่มยาวอย่างน้อย 32 ตัวอักษร และแยกจาก local ได้
- `CRON_SECRET`: ค่าสุ่มอย่างน้อย 16 ตัวอักษรสำหรับ Vercel Cron
- `ALERT_WEBHOOK_URL`: webhook ที่รับ JSON รูปแบบ `{ "text": "..." }`
- `AUDIT_RETENTION_DAYS`: ค่าแนะนำ 365 วัน

ห้ามนำ `.env`, CA certificate, database dump หรือรหัสผ่านขึ้น Git

## 2. Checklist ก่อน deploy

1. รัน `npm ci`
2. รัน `npm run verify`
3. รัน `npm run test:e2e`
4. ตรวจว่า CI บน GitHub ผ่านทุกขั้น
5. ตรวจ environment บน Vercel ทั้ง Production และ Preview
6. Deploy แล้วเปิด `/api/health` ต้องได้ HTTP 200 และ `{ "ok": true }`
7. ทดสอบ login อย่างน้อย Admin, ครู, ผู้บริหาร และนักเรียนหนึ่งบัญชี
8. ตรวจ `/admin/data-health` แล้วแก้รายการระดับอันตรายก่อนเปิดใช้งาน

`vercel-build` จะรัน migration ที่ยังไม่เคยใช้ก่อน build และหยุดทันทีเมื่อ checksum ไม่ตรงกับ migration ที่เคยรันแล้ว

## 3. Monitoring และ Alert

- ใช้ uptime monitor เรียก `https://2026.ncss.ac.th/api/health` ทุก 5 นาที
- ตั้ง alert เมื่อ status ไม่ใช่ 200 ติดต่อกัน 2 ครั้ง และตั้ง recovery notification เมื่อกลับมา 200
- Vercel Cron เรียก `/api/maintenance/health-check` วันละครั้งและส่ง webhook เมื่อฐานข้อมูลติดต่อไม่ได้
- Vercel Hobby รองรับ cron แต่แต่ละงานรันได้ไม่เกินวันละครั้ง จึงต้องใช้ uptime monitor ภายนอกสำหรับการตรวจถี่กว่า
- เปิด `ENABLE_PERF_LOGS=1` และ `NEXT_PUBLIC_ENABLE_WEB_VITALS=1` เมื่อต้องการเก็บ Web Vitals และ client error ใน runtime logs

ตรวจ cron จาก Vercel Project > Settings > Cron Jobs และตรวจ runtime logs ของ health check หลัง deploy ทุกครั้ง

## 4. Backup

ใช้ backup อัตโนมัติของผู้ให้บริการฐานข้อมูลเป็นชั้นแรก และสร้าง logical dump เพิ่มก่อน migration ใหญ่หรือ import ข้อมูลจำนวนมาก

ตัวอย่างบน Windows โดยให้ `mysqldump.exe` ถามรหัสผ่านเอง:

```powershell
mysqldump.exe --host=DB_HOST --port=DB_PORT --user=DB_USER -p `
  --ssl-mode=VERIFY_CA --ssl-ca=C:\secure\aiven-ca.pem `
  --single-transaction --quick --routines --triggers --events `
  --default-character-set=utf8mb4 --set-gtid-purged=OFF `
  --result-file=C:\secure\backups\ncss2026-YYYYMMDD-HHmm.sql DB_NAME
```

หลัง backup ให้ตรวจว่าไฟล์มีขนาดมากกว่า 0, เข้ารหัสพื้นที่เก็บ และบันทึก checksum:

```powershell
Get-FileHash -Algorithm SHA256 C:\secure\backups\ncss2026-YYYYMMDD-HHmm.sql
```

นโยบายขั้นต่ำ: รายวัน 7 ชุด, รายสัปดาห์ 4 ชุด และรายเดือน 12 ชุด เก็บอย่างน้อยหนึ่งชุดคนละระบบกับฐานข้อมูล production

## 5. Restore Drill

ห้ามทดลอง restore ทับ production โดยตรง ให้สร้างฐานชื่อที่ลงท้าย `_test` แล้วทำตามลำดับ:

1. สร้างฐานว่าง เช่น `ncss2026_restore_test`
2. นำ dump เข้าโดยใช้ TLS และบัญชีสำหรับ restore
3. ตั้ง `INTEGRATION_DATABASE_URL` ให้ชี้ฐาน restore
4. รัน `npm run test:integration`
5. ตรวจจำนวนบุคลากร นักเรียน ห้องเรียน การมาเรียน และ SDQ เทียบกับต้นทาง
6. บันทึกวันที่ ระยะเวลา ผู้ทดสอบ และผล restore drill
7. ลบฐานทดสอบหลังยืนยันผล

ควรทำ restore drill อย่างน้อยทุก 3 เดือน และก่อนการเปลี่ยน schema ที่มีการรวม/ลบข้อมูล

## 6. Incident เบื้องต้น

เมื่อ `/api/health` เป็น 503:

1. ตรวจ Vercel Runtime Logs และสถานะ MySQL
2. หยุด import, reset และ migration เพิ่มเติมชั่วคราว
3. ห้ามแก้ checksum หรือแก้ migration เก่าที่เคย deploy แล้ว
4. หากข้อมูลเสีย ให้ restore ไปฐานทดสอบเพื่อประเมินก่อนตัดสินใจ production
5. หลังแก้แล้วรัน health check, integration test และ smoke test ซ้ำ

เอกสารอ้างอิง cron: https://vercel.com/docs/cron-jobs/usage-and-pricing

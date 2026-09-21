# v2.7.0 — Modern Campus Workspace

สถานะ: ผู้ใช้อนุมัติ release เมื่อ 22 กันยายน 2569 / เตรียม commit, push และ tag แล้ว / ยังไม่ deploy

## สิ่งที่ผู้ใช้จะได้รับ

- ยกเครื่องหน้าตาและลำดับข้อมูลของ Admin ผู้บริหาร ครู และนักเรียนให้ทันสมัย อ่านง่าย และทำงานหลักได้เร็วขึ้น
- หน้าแรกเน้นสถานการณ์และงานที่ต้องทำวันนี้ ลดการเลื่อนบนมือถือ โดยยังเข้าถึงข้อมูลครบ
- ปรับตาราง รายงาน ตัวกรอง สีสถานะ กราฟ และรายละเอียดรายบุคคลให้แยกแถวและตีความตัวเลขง่ายขึ้น
- ปรับ workflow เช็กชื่อ ลงเวลา งาน หนังสือเข้า ปฏิทิน ประกาศ โปรไฟล์ และรูปภาพให้ตอบสนองบนมือถือและมี feedback ชัดเจน
- ปรับ PWA ให้รับอัปเดตเบื้องหลังโดยไม่รบกวนงานที่กำลังกรอก พร้อมสถานะ offline/online และทางกู้คืนที่เข้าใจง่าย
- เพิ่ม accessibility สำหรับคีย์บอร์ด focus, contrast, reduced motion, text zoom และ empty/error states

## ความเร็วและความกระชับ

- หน้า Admin บนมือถือสั้นลงประมาณ 56% และหน้าผู้บริหารสั้นลงประมาณ 71% เทียบกับ v2.6.2
- JavaScript เริ่มต้นของหน้าผู้บริหารและรายงานการมาเรียนลดประมาณ 41% ด้วยการโหลดกราฟเมื่อใกล้ใช้งาน
- Local performance gate ผ่านครบ 9 หน้า: TTFB สูงสุด 436 ms, FCP 536 ms, LCP 868 ms, CLS ต่ำกว่า 0.006 และกราฟ deferred พร้อมภายใน 423 ms
- ตัวเลขเป็น synthetic Local production build ไม่ใช่ Core Web Vitals จากเครือข่ายมือถือจริงบน VPS

## ความถูกต้องและความปลอดภัย

- แก้การเลือกผู้รับผิดชอบหลัง form validation ล้มเหลว ให้ค่าที่แสดงและค่าที่ส่งตรงกัน
- แยก upload root ของ Windows Local ออกจาก VPS Linux และคง `/opt/ncss2026/shared/uploads` สำหรับ production
- แก้ Integration Test ให้โหลด `.env.local` และบังคับตรวจฐานที่ลงท้าย `_test` จริง
- ปิดข้อสงสัย hydration โดยทดสอบการกดเมนู เปิดหน้าโดยตรง และ refresh; QA ใช้ navigation แบบเดียวกับผู้ใช้แล้ว
- ไม่มี migration ใหม่ใน release นี้; schema ล่าสุดยังเป็น `028`

## หลักฐานการตรวจ

- `npm run verify:release` ผ่าน: ESLint, TypeScript, unit 218/218, migration manifest 28 รายการ, Integration migration 028, release config, production build, performance budget, image และ PDF assets
- Authorization ปฏิเสธ 11 เส้นทางต้องห้าม และ authenticated route matrix ผ่าน 206 checks ทุกบทบาท
- Motion ปกติและ Reduce Motion ผ่านอย่างละ 16/16 ชุด; รายงาน responsive, PWA, calendar, work, incoming documents, uploads และ trainee scope ผ่าน
- `git diff --check` ผ่าน ไม่เหลือ debug marker หรือ reproduction harness และไม่พบ credential ในไฟล์ release
- รายงานก่อน–หลัง: `docs/ui-overhaul-before-after-2026-09-22.md`
- รายละเอียด Milestone: `docs/ui-overhaul-milestone-2.md` ถึง `docs/ui-overhaul-milestone-7.md`

## ขั้นตอนหลังอนุมัติ

1. Commit ชุด release บน `main`, push และสร้าง tag `v2.7.0`
2. ตรวจ VPS ปัจจุบันต้องยังเป็น `v2.6.2` และ health/storage พร้อม
3. สร้าง coordinated snapshot ของฐานข้อมูลและ uploads พร้อมตรวจ checksum ก่อน deploy
4. Deploy immutable tag `v2.7.0`; migration ควรรายงาน 001–028 เป็น skipped ทั้งหมด
5. ตรวจ service, current symlink, local/public health, MySQL, upload write path, timers และ workflow สำคัญบนเว็บจริง
6. หาก application มีปัญหาและ schema ไม่เปลี่ยน ให้ rollback ไป `v2.6.2`

การ deploy ใช้ VPS โดยตรง ไม่พึ่ง GitHub Actions และไม่มีการส่ง backup ไป Google Drive อัตโนมัติ

# Operations Feedback Implementation Plan

งานทุก Milestone พัฒนาและทดสอบบน Local ก่อน และรวม deploy ขึ้น VPS เพียงครั้งเดียวเมื่อผ่านทั้งหมด

## Milestone 1 — ล็อกลงเวลากลับ

- เพิ่มกฎเวลา 16:00 น. ตาม Asia/Bangkok ที่ domain function และ server action
- ปิดปุ่มก่อนเวลา พร้อมข้อความบอกเวลาที่เริ่มใช้งานได้
- เพิ่ม admin override สำหรับลงเวลากลับก่อนเวลาโดยบังคับเหตุผล
- ผู้บริหารอ่านได้อย่างเดียว และทุก override มี Audit log
- ทดสอบขอบเขต 15:59/16:00, ลงเวลาแล้ว, ยังไม่ลงเวลาเข้า และวันหยุด

## Milestone 2 — นักศึกษาฝึกสอนและสิทธิ์เทียบเท่าครู

- Migration เพิ่ม role `trainee`, ตำแหน่งนักศึกษาฝึกสอน และวันเริ่ม/สิ้นสุดการฝึก
- ใช้ navigation, home, workflow ลงเวลา เช็กชื่อ รายงาน และปฏิทินเทียบเท่าครู
- เข้าถึงข้อมูลนักเรียน SDQ และ Student Care ตามขอบเขตเดียวกับครู
- สามารถแต่งตั้งเป็นครูที่ปรึกษา และหยุดสิทธิ์เมื่อพ้นวันสิ้นสุด
- ปรับทะเบียน นำเข้า/ส่งออก รายงาน และ QA matrix ให้รู้จัก role ใหม่

## Milestone 3 — รูปทะเบียนนักเรียนและบุคลากร

- Migration เพิ่ม metadata รูปให้ข้อมูลนักเรียนและบุคลากร
- กำหนด `UPLOAD_ROOT` สำหรับ Local และ `/opt/ncss2026/shared/uploads` สำหรับ VPS
- เพิ่ม upload endpoint ที่ตรวจ MIME/signature, จำกัด 5 MB, หมุน ย่อ และแปลงด้วย Sharp
- เพิ่มหน้า crop 1:1 และ preview ก่อนบันทึก
- ใช้สิทธิ์ admin ทุกคน, บุคลากรตนเอง, ครูที่ปรึกษาเฉพาะนักเรียนในห้อง
- ใช้ภาพเริ่มต้นเมื่อไม่มีรูป พร้อม Audit log และตรวจ path traversal/orphan files

## Milestone 4 — ฐานข้อมูลปฏิทินและงาน

- Migration เพิ่ม `work_groups` พร้อม 4 กลุ่มเริ่มต้นและหน้าจัดการ master data
- เพิ่มทะเบียนเลขรับรายปีแบบ transaction-safe และ unique ต่อปี พ.ศ.
- เพิ่ม `incoming_documents`, `work_items`, `work_item_assignees` และความสัมพันธ์หนังสือต้นเรื่อง
- แยก `status` ออกจาก `hidden` และเก็บผู้/เวลาที่ทำเสร็จหรือซ่อน
- เพิ่ม permission functions และ Audit log ก่อนสร้าง UI
- ทดสอบ concurrency ของเลขรับ, state transition, visibility และ role access

## Milestone 5 — UI “ปฏิทินและงาน”

- ปรับเมนูเป็น ปฏิทิน, งาน, หนังสือเข้า และคลังงาน
- ปฏิทินเดิมยังใช้งานได้ และรวมเฉพาะงานที่มีวันที่และเลือกแสดง
- งานมีตัวกรองกลุ่มงาน ผู้รับผิดชอบ สถานะ ช่วงวัน และช่องค้นหา
- การกดเสร็จสิ้นถามยืนยัน พร้อมเลือกซ่อนจากหน้าแรกและปฏิทินไว้ล่วงหน้า
- คลังงานค้นจากเลขรับ เลขที่หนังสือ ชื่องาน ปี กลุ่มงาน สถานะ และผู้รับผิดชอบ
- admin/ผู้บริหารเปิดดำเนินการใหม่หรือนำกลับมาแสดงได้
- ตรวจ desktop, mobile/PWA, keyboard, empty/loading/error states

## Milestone 6 — ไฟล์แนบหนังสือเข้า

- เพิ่ม metadata ไฟล์แนบและ private download route
- รองรับ PDF/DOC/DOCX/JPG/PNG/WebP สูงสุด 10 ไฟล์ ไฟล์ละ 10 MiB รวมไฟล์เดิมและไฟล์ใหม่ไม่เกิน 50 MiB ต่อหนังสือ ตรวจโครงสร้าง Word และไม่รับไฟล์ Word เข้ารหัส
- ตรวจ content signature, ป้องกันชื่อไฟล์/path traversal และเก็บชื่อเดิมเพื่อแสดงผล
- จำกัดการดูไฟล์ไว้ที่ admin, ผู้บริหาร, กลุ่มงานหลัก และผู้รับผิดชอบร่วม
- ตรวจพื้นที่ก่อนเขียนและหยุด upload เมื่อพื้นที่ว่างต่ำกว่า 30 GB
- เก็บบน persistent VPS storage; ไม่เชื่อม Google Drive ในรุ่นนี้

## Milestone 7 — Integration QA และ Release

- หน้าแรกและ popup ไม่แสดงงานที่เสร็จสิ้นและเลือกซ่อน
- เพิ่มสถานะพื้นที่เก็บไฟล์ในหน้า admin และ health/maintenance checks
- รัน migration จากฐานสะอาดและฐาน Local ที่มีข้อมูลจริง
- รัน unit, migration, integration, security, build และ performance checks
- ทดสอบ role admin, executive, teacher, trainee และ student บน desktop/mobile
- ตรวจ rollback, persistent upload directory และสิทธิ์ systemd ก่อนสร้าง release
- รวม push/tag/deploy เพียงครั้งเดียวหลังผู้ใช้อนุมัติ

## Migration boundaries

- Checkout policy and admin override required no schema change.
- `023`: trainee role, position, placement dates, and guards
- `024`: profile image metadata and persistent storage configuration
- `025`: work groups, incoming documents, receipt counters, work items, and assignees
- `026`: incoming-document attachment metadata and storage policy
- `027`: document urgency, explicit work-group membership, durable file-cleanup jobs, and work-item daily popup dismissal
- `028`: student attendance activity status; counted as attended and shown as its own status

## สถานะตรวจรอบก่อน release — 3 กันยายน 2569

ขอบเขตข้างต้นเป็นแผน ไม่ใช่หลักฐานว่าผ่าน production แล้ว ผลทดสอบและข้อจำกัดล่าสุดดู [release checklist](./operations-feedback-release-checklist.md) และ [predeploy review](./operations-feedback-predeploy-review-2026-09-03.md)

- สมาชิกกลุ่มงานกำหนดโดย admin ที่ `/work/groups`; ไม่เดาสิทธิ์จากชื่อฝ่ายหรือตำแหน่ง
- งานที่มีวันที่และเลือกแสดงปฏิทินขึ้น popup รายวันเฉพาะบุคลากรที่อ่านงานนั้นได้ งานที่ซ่อนจะไม่ขึ้น
- คลังงานค้นได้ทุกสถานะ; ทะเบียนหนังสือและรายการงานแบ่งหน้า 25 รายการ
- หากลบไฟล์จริงไม่สำเร็จ เก็บงานรอลบและให้ admin ตรวจ/ลองใหม่ได้ ไม่รายงานว่าไฟล์หายแล้ว
- Manual backup ต้องเก็บฐานข้อมูลและ uploads คู่กัน ดู [release runbook](./operations-feedback-release-runbook.md); ยังไม่ส่ง Google Drive อัตโนมัติ

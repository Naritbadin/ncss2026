# ตรวจความพร้อมก่อน deploy — Operations feedback

วันที่ 3 กันยายน 2569 · ผล: **Fix then ship — ยังไม่พร้อม deploy**

อัปเดต 6 กันยายน 2569: ฐานใหม่ `ncss2026_release_test` ผ่าน bootstrap จากฐานว่าง, migration 001–027, การรัน migration ซ้ำ และ integration smoke รวมเลขรับพร้อมกันแล้ว ข้อค้าง clean-database integration ด้านล่างจึงปิดแล้ว เหลือ user acceptance และ VPS preflight/backup/restore ตาม release checklist

## อัปเดตหลังอนุมัติแก้ไข (วันเดียวกัน)

R1–R5 และ S1–S4 ด้านล่างเป็นข้อค้นพบ **ก่อนแก้ไข** เก็บไว้เป็นประวัติ ไม่ใช่สถานะโค้ดล่าสุด ดำเนินการแก้แล้วพร้อม migration 027 บน dev; regression ผ่านทั้ง quota พร้อมกัน, เอกสารเดิมนอก 300 ตัวเลือก, รายการเกิน 250, Word ปลอม, สิทธิ์กลุ่ม, popup งาน และคิวลบไฟล์ที่จำลอง failure จริง นักศึกษาฝึกสอนผ่าน 50 browser checks รวมหมดช่วงฝึก

พบเพิ่มระหว่าง QA: ข้อมูลบันทึกแล้วแต่ action/route transition ค้าง และ partial refresh ไม่เปลี่ยนหน้าจอ ปรับเฉพาะ workflow งานให้ตอบผลก่อนแล้วโหลดหน้าใหม่ พร้อม confirmation toast; ชุดทดสอบยืนยันทั้ง UI และข้อมูลจริงหลังโหลด ไม่ใช้การรีเฟรชด้วยมือเพื่อทำให้ผลผ่าน

ยังไม่พร้อม deploy จนผ่านฐานทดสอบสะอาด, ผู้ใช้รับรอง local และ VPS backup/restore/preflight ดูหลักฐานและข้อจำกัดล่าสุดใน [release checklist](./operations-feedback-release-checklist.md) และ [release runbook](./operations-feedback-release-runbook.md) ข้อความ "ไม่แก้โค้ด" และตัวเลขผลทดสอบด้านล่างหมายถึงรอบตรวจเดิมเท่านั้น

ตรวจ Implementation Plan และ Decision Map เทียบกับเส้นทางจริงตั้งแต่ UI → authorization → server action/query → database/filesystem → calendar/home และ release scripts ไม่ใช่ตรวจเฉพาะผล build

รอบนี้ไม่แก้ application code ไม่เปลี่ยนฐานข้อมูล ไม่ push/tag/deploy เอกสารนี้เป็นผลตรวจใหม่และมีน้ำหนักเหนือข้อความ “Milestone 6 verified” ใน checklist ก่อนหน้า

## เป้าหมายและแนวทางที่เล็กที่สุด

ให้ครูและผู้บริหารใช้ลงเวลา รูปทะเบียน หนังสือเข้า งาน และไฟล์แนบได้ตามสิทธิ์ พร้อมเก็บข้อมูลอย่างปลอดภัยข้าม release

ไม่ต้องออกแบบระบบใหม่: เก็บโครงสร้างปัจจุบันและแก้ validation, options, pagination, และข้อกำหนดที่ยังตกหล่น ใช้รายชื่อผู้รับผิดชอบเป็นสิทธิ์หลักต่อไปจนกว่าจะตกลงความหมายของสมาชิกกลุ่มงานให้ชัดเจน ไม่ขยายสิทธิ์ทั้งกลุ่มโดยอนุมานเอง

## สถานะตาม Milestone

| Milestone | ผลตรวจ |
| --- | --- |
| 1 ลงเวลากลับ | พบกฎเวลา Bangkok 16:00 ทั้ง server และ UI; admin override มีเหตุผลและ audit; unit tests ผ่าน |
| 2 นักศึกษาฝึกสอน | พบ role/placement guards, teacher-equivalent routes และ import fields; ยังขาด browser QA บัญชี trainee จริง |
| 3 รูปทะเบียน | พบ crop/preview, Sharp แปลงรูป, permission, persistent root และ audit; ยังต้องยืนยัน backup ไฟล์และ VPS write access |
| 4 ฐานข้อมูลงาน | พบ counter แบบ transaction/unique, กลุ่มงาน 4 กลุ่ม, status/hidden แยกกัน; ยังขาด urgency และนิยามสมาชิกกลุ่มงาน; concurrency integration ยังไม่ได้รัน |
| 5 UI งาน | workflow หลักมี; พบ old-document link loss, รายการถูกตัด และ archive ไม่ตรง all-status contract |
| 6 ไฟล์แนบ | upload/download/assigned access มี; พบโควตาสะสมไม่ถูกบังคับ, ตรวจ Word ไม่เพียงพอ และกลืนข้อผิดพลาดตอนลบไฟล์ |
| 7 QA/release | unit/manifest/static release checks ผ่าน; integration ยัง skip, trainee UI ยังขาด และยังไม่ได้ตรวจค่าจริงบน VPS |

## บัคที่ต้องแก้ก่อน release

### R1 — High: เพิ่มไฟล์ภายหลังทะลุโควตาต่อหนังสือได้

- หลักฐาน: [prepareIncomingAttachments](../src/actions/work-management.ts:102) นับจำนวน/ขนาดเฉพาะไฟล์ใน request; [updateIncomingDocument](../src/actions/work-management.ts:354) เพิ่มลงฐานโดยไม่รวมไฟล์เดิม; migration 026 ไม่มีข้อบังคับยอดรวม
- ผล: หนังสือที่มี 10 ไฟล์แล้วอัปโหลดเพิ่มได้อีก 10 ไฟล์ และเกิน 50 MB ได้แม้แต่ละ request ผ่าน
- แก้: ภายใน transaction ที่ล็อกหนังสือ ให้อ่าน `COUNT` และ `SUM(size_bytes)` เดิม แล้วตรวจยอดเดิม + ใหม่ก่อนเขียน; เพิ่ม tests สำหรับ append และ concurrent append
- วิธีตรวจรอบนี้: trace code/schema; ไม่สร้างข้อมูลทดสอบในฐานที่ผู้ใช้กำลังใช้

### R2 — High: แก้ไขงานอาจทำให้ความเชื่อมโยงหนังสือเก่าหาย

- หลักฐาน: [getWorkFormOptions](../src/lib/work-management-data.ts:295) คืนหนังสือล่าสุดเพียง 300 ฉบับ; [หน้าแก้ไขงาน](../src/app/(dashboard)/work/[workItemId]/page.tsx:36) ไม่เติมฉบับปัจจุบันกลับเข้า options; [Select](../src/components/work-item-form.tsx:44) มีตัวเลือกว่างเป็นตัวแรก
- ผล: เมื่อฉบับที่งานเชื่อมอยู่พ้น 300 รายการ ฟอร์มส่งค่าว่างได้ และ update เปลี่ยน `incoming_document_id` เป็น NULL แม้ผู้ใช้แก้แค่ชื่อหรือรายละเอียด
- ยืนยันด้วย browser probe แบบ synthetic: React select ตั้ง defaultValue เป็น `1` แต่มีเพียงตัวเลือกว่างและ `301`; browser อ่านค่ากลับเป็น `""` ไม่ใช่ `1` โดยไม่ได้แตะข้อมูลจริง
- แก้: เติมหนังสือปัจจุบันใน options เสมอเช่นเดียวกับหน้า create-from-document หรือใช้ searchable lookup; เพิ่ม regression test ของ edit หนังสือเก่า

### R3 — High: การตรวจเนื้อหา DOCX/DOC ยังแยกชนิดจริงไม่ได้

- หลักฐาน: [detectIncomingDocumentFileType](../src/lib/incoming-document-attachments.ts:22) ตีความ ZIP magic ทุกไฟล์เป็น DOCX และ CFB magic ทุกไฟล์เป็น DOC
- ผล: ZIP ที่ไม่ใช่ Word หรือไฟล์เสียที่เปลี่ยนนามสกุลผ่าน validation ได้ ไม่ตรงข้อกำหนดตรวจชนิดจากเนื้อหาจริง
- ยืนยัน: ส่ง byte array `50 4b 03 04 00 00 00 00` (8 bytes ไม่ใช่เอกสาร Word) พร้อมชื่อ `invalid.docx` และ MIME ของ DOCX; validator ยอมรับ
- แก้: ตรวจโครงสร้าง OOXML และ Word document entry จริงด้วยขอบเขตการอ่าน/คลายข้อมูลที่จำกัด; สำหรับ DOC ตรวจ Word stream ใน CFB ไม่ใช่แค่ magic; ใส่ malformed/renamed archive tests ไม่ถือ signature check เป็น antivirus

### R4 — Medium: รายการงาน/หนังสือถูกตัดเงียบเมื่อมีมาก

- หลักฐาน: [work list query](../src/lib/work-management-data.ts:145) และ [document list query](../src/lib/work-management-data.ts:240) ใช้ `LIMIT 250` ไม่มี offset/cursor/total; UI ใช้จำนวนรายการที่ได้เป็นจำนวนที่พบ
- ผล: ผู้ใช้เข้าใจว่าเห็นครบ แต่รายการอื่นยังอยู่ในฐานและไม่มีหน้าถัดไป โดยเฉพาะเมื่อใช้งานสะสมหลายปี
- แก้: pagination พร้อม total/next-page และ stable sorting; ทดสอบอย่างน้อย 251 รายการ

### R5 — Medium: ลบไฟล์ไม่สำเร็จแต่ระบบรายงานว่าลบแล้ว

- หลักฐาน: [deleteIncomingDocumentAttachment](../src/lib/incoming-document-attachment-storage.ts:44) กลืนข้อผิดพลาด `unlink` ทุกชนิด; [deleteIncomingDocumentAdmin](../src/actions/work-management.ts:455) ลบ metadata ก่อนแล้วจึงเรียก cleanup
- ผล: กรณี filesystem ปฏิเสธสิทธิ์หรือ I/O error ไฟล์อาจยังอยู่บน VPS ทั้งที่ UI แจ้งลบถาวรแล้ว และไม่มี metadata ให้ retry
- แก้: ยอมรับเฉพาะ ENOENT เป็น already-deleted; เก็บ failure/retry record หรือ cleanup queue และแจ้งสถานะให้ตรงจริง; ทดสอบ EACCES/I/O failure

## ข้อกำหนดที่ยังไม่ตรงกับสองเอกสาร

### S1 — สิทธิ์บุคลากรในกลุ่มงานหลักยังไม่มี

- Decision Map หัวข้อ incoming-document-files ให้สมาชิกกลุ่มงานหลักอ่านได้ แต่ [access policy](../src/lib/incoming-document-access.ts:3), list/detail SQL และ [download route](../src/app/(dashboard)/incoming-documents/attachments/[attachmentId]/route.ts:45) ยอมรับ manager หรือ document/work assignee เท่านั้น
- `work_group_id` ในหนังสือเป็นการจัดหมวด ไม่ใช่รายชื่อสมาชิกกลุ่มงาน ไม่มี membership check ในทางเข้าเหล่านี้
- ต้องทำ mapping สมาชิกกลุ่มงานตามที่ตกลง หรือยืนยันปรับสัญญาเป็นเฉพาะผู้รับผิดชอบที่ระบุ; ห้ามเพียงเปลี่ยนเอกสารเป็น “ผ่าน”

### S2 — ไม่มีระดับความเร่งด่วนของหนังสือ

- Decision Map หัวข้อ incoming-document-fields ระบุระดับความเร่งด่วน แต่ [schema 025](../database/migrations/025_work_management_foundation.sql:35), [form](../src/components/incoming-document-form.tsx:25) และ [action input](../src/actions/work-management.ts:77) ไม่มี field นี้
- ต้องเพิ่ม field/default/validation/form/display ผ่าน migration ใหม่ ไม่แก้ย้อนหลัง migration ที่ใช้แล้ว

### S3 — คลังงานไม่ได้ค้นทุกสถานะตาม Decision Map

- [workVisibility](../src/lib/work-management-data.ts:76) เมื่อ archive ใช้ `(is_hidden=1 OR status='completed')`; งานกำลังดำเนินการและยังแสดงอยู่ไม่เข้า archive แม้เลือกสถานะ “ทั้งหมด”
- Domain helper `shouldShowWorkItem(..., 'archive')` กลับคืน true สำหรับทุกงาน จึงมี contract สองแบบที่ไม่ตรงกัน และ unit test ของ helper ไม่ได้ตรวจ SQL path นี้
- แก้ archive ให้ค้นทุกสถานะได้ตามแผน โดยอาจตั้ง default filter เป็นงานเสร็จ/ซ่อนเพื่อคง UX เดิม

### S4 — ต้องแยกกิจกรรม popup เดิมจากงานใหม่ให้ชัด

- [getPopupCalendarEvents](../src/lib/daily-popup-data.ts:32) อ่านเฉพาะ `school_calendar_events`; [calendar month](../src/lib/calendar-data.ts:71) รวม `work_items` ด้วย
- ดังนั้นงานใหม่ที่เลือกขึ้นปฏิทินไม่ได้ขึ้น popup รายวัน ทั้งงานปกติและงานที่ซ่อน ไม่ใช่หลักฐานว่า popup-work integration ผ่าน
- Plan ระบุเพียงว่าไม่แสดงงานที่ซ่อน; หากตั้งใจให้ popup รวมงานใหม่ด้วย ต้องตกลงและทดสอบ source/สิทธิ์/daily dismissal นี้ก่อนนับว่าครบ ห้ามตีความว่าได้ทำแล้วจากการทดสอบ popup กิจกรรมเดิม

## Release gates ที่ยังขาดหลักฐาน

1. **Clean database + migration integration:** รันซ้ำแล้วได้ `integration: skipped` เพราะ `INTEGRATION_DATABASE_URL` ไม่ตั้งค่า ([guard](../database/scripts/integration-smoke.mjs:11)). รวมถึง concurrency เลขรับยังไม่ใช่ผลทดสอบฐานจริงที่ผ่านในรอบนี้
2. **Trainee browser QA:** matrix ก่อนหน้า 206 checks ไม่รวม trainee เพราะไม่มี eligible fixture; [role selection](../scripts/qa-ui-roles.mjs:279) เพิ่ม role นี้เมื่อพบบัญชีเท่านั้น ต้องทดสอบด้วย dev-only fixture และกรณีสิ้นสุดฝึก
3. **Backup ไฟล์:** Decision Map ระบุรูปอยู่ใน backup แต่ [runbook](./operations.md:50) บันทึกเฉพาะ MySQL dump; ยังไม่มีหลักฐาน archive/restore `shared/uploads`. ไม่จำเป็นต้องเชื่อม Google Drive ตอนนี้ แต่ต้องกำหนด manual backup ทั้ง DB และ uploads ที่กู้คืนเข้าคู่กัน
4. **VPS upload path/permissions/proxy:** ยังไม่ได้ตรวจ service จริง, `UPLOAD_ROOT` เป็น absolute persistent path, Nginx body limit และพื้นที่ว่าง 30 GiB. `next.config.ts` ตั้ง Server Action 60 MB ไม่พิสูจน์ว่า reverse proxy รับได้เท่ากัน
5. **Deployment/rollback:** สคริปต์ deploy ไม่รัน migration; ต้องทำ runbook ของ migration 022–026 ตามเวอร์ชันจริงที่ production มี และยืนยัน application rollback หลังเปลี่ยน role/schema. ห้ามอนุมานว่ามีเพียง migration 026 ถ้า VPS ยังอยู่ v2.5.0

## เอกสารที่ต้อง sync หลังตกลง/แก้ไข

- Decision Map ระบุ migration 023–027 แต่ manifest ปัจจุบันมีถึง 026 และ Implementation Plan ระบุ 023–026
- Implementation Plan และ Decision Map ยังบอกไฟล์ PDF/JPG/PNG ขณะที่คำขอเพิ่มเติมและโค้ดรองรับ DOC/DOCX/WebP ด้วย
- Release checklist ก่อนหน้าบอกว่าไม่รองรับ Word เป็นข้อมูลผิด; ดู [UI](../src/components/incoming-document-form.tsx:49) และ MIME allowlist ใน validator
- คำว่า resolved ใน Decision Map หมายถึงตกลงแนวทางแล้ว ไม่ใช่ implemented/verified แล้วทุกข้อ

## หลักฐานการทดสอบ

รันใหม่ในรอบ review นี้:

- Unit: **203/203 ผ่าน**, ไม่มี skipped unit
- Migration manifest: **26 migrations ผ่าน** (ไม่ใช่รัน migration จริง)
- Static release configuration: **ผ่าน** (ไม่ใช่ตรวจ VPS จริง)
- Integration: **SKIPPED**
- Synthetic DOCX validation probe: **ยืนยัน R3**
- Synthetic browser select probe: **ยืนยัน R2**

ผลจากรอบก่อน ไม่รันซ้ำโดยไม่จำเป็น: lint/typecheck/build/performance ผ่าน, E2E 4/4 ผ่าน, role UI 206 checks ผ่านโดยไม่รวม trainee. ผลเหล่านี้ไม่หักล้างบัคและข้อกำหนดที่ตกหล่นข้างต้น

## ลำดับปิดงานที่เสนอ

1. แก้ R1–R3 พร้อม regression tests ก่อน
2. แก้ R4–R5; ปิด S1–S3 ตามข้อกำหนดที่ยืนยัน และสรุปความหมาย popup S4 ให้ชัด
3. รัน integration บนฐานทดสอบเฉพาะ + trainee QA; ให้ผู้ใช้ทดสอบเฉพาะจุดที่เปลี่ยน
4. Sync สองแผนและ checklist, ตรวจ preflight VPS แบบ read-only และเตรียม backup/restore uploads
5. ขออนุมัติ release แยกอีกครั้ง จึง push/tag/deploy

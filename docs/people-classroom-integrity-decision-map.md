# Current System Completion — Decision Map

เป้าหมาย: ปิดงานระบบปัจจุบันหลัง `v2.7.0` ให้สมบูรณ์ก่อนเริ่มระบบหนังสือดิจิทัล ครอบคลุมข้อมูลนักเรียน บุคลากร ห้องเรียน สิทธิ์ผู้ใช้ ฟีเจอร์สำคัญ และฟีเจอร์ที่เตรียมไว้แต่ยังไม่ผ่านการใช้งานจริง โดยทดสอบ Local ทีละรายการก่อน deploy

## batch-shape: ขอบเขตรอบพัฒนาถัดไป

Blocked by: -
Status: resolved
Type: Grilling

### Question

รอบถัดไปควรมีขอบเขตเพียงบุคลากรและครูที่ปรึกษา หรือปิดงานระบบปัจจุบันทั้งหมดก่อนเริ่มระบบหนังสือดิจิทัล?

### Answer

ผู้ใช้ยืนยันให้ขยายเป็น “ปิดงานระบบปัจจุบันให้สมบูรณ์” รวมข้อมูลนักเรียน บุคลากร ห้องเรียน และการทดสอบฟีเจอร์สำคัญ/ฟีเจอร์ที่เตรียมไว้แต่ยังไม่ได้ใช้จริง ทำเป็นชุด `v2.8.0` บน Local ก่อน และค่อย commit/release เมื่อผ่าน acceptance ทั้งหมด ระบบทะเบียนหนังสือรับ การเกษียนหนังสือ และลายเซ็นดิจิทัลเป็นงานรุ่นถัดไป ไม่อยู่ในขอบเขตรอบนี้

## feature-inventory: บัญชีฟีเจอร์และระดับความพร้อม

Blocked by: batch-shape
Status: resolved
Type: Research

### Question

ระบบปัจจุบันมีฟีเจอร์ เส้นทางเขียนข้อมูล บทบาท และการทดสอบอะไรบ้าง ส่วนใดใช้งานจริงแล้ว เตรียมไว้แต่ยังไม่ถูกใช้ หรือยังขาดหลักฐานยืนยัน?

### Answer

จัดทำ [Current System Feature Readiness Matrix](./current-system-feature-readiness-matrix.md) จาก 68 หน้า, 21 route handlers, 96 exported server actions, migration 28 รุ่น และไฟล์ทดสอบ/QA 82 ไฟล์ แยกสถานะ ready, needs-data, needs-test, needs-fix, deferred แล้ว พบช่องว่างหลักคือ Data Health นักเรียน/บุคลากร, integrity ที่ปรึกษาหลายคน, regression เปลี่ยนปีการศึกษา/วงจรชีวิต, role-aware QA ของ SDQ/student-care/import/uploads/reports และ release gate ที่ยังไม่รวม E2E/test:ux:*

## staff-data-quality: จัดการข้อมูลบุคลากรเดิมที่ไม่ครบ

Blocked by: feature-inventory
Status: resolved
Type: Task

### Question

แอดมินควรเห็นและแก้บุคลากรที่ขาดคำนำหน้า ตำแหน่ง กลุ่มงาน หรือข้อมูลหลักอย่างไรโดยไม่ต้องค้นทีละคน?

### Answer

เพิ่มหมวด “ความพร้อมข้อมูลบุคลากร” ใน `/admin/data-health` แล้ว แยกจำนวนแฟ้ม คำนำหน้า ตำแหน่ง และหน่วยงาน กรองตามกลุ่ม/ระดับ/สาเหตุได้ pagination รักษาตัวกรอง และลิงก์เปิดหมวดแก้ไขแฟ้มโดยตรง หลังล้าง QA fixture ฐานพัฒนาพบไม่มีแฟ้ม 0, ขาดคำนำหน้า 17, ขาดตำแหน่ง 16 และขาดหน่วยงาน 20 รายการ โดยตำแหน่งเดิมหลายรายการเป็นชื่อห้องจึงไม่แปลงอัตโนมัติ เพิ่ม `test:ux:data-health` ตรวจ filter, summary, direct link, mobile overflow และ fixture cleanup แล้ว

## staff-data-remediation: แก้ข้อมูลบุคลากรจริงที่กำกวม

Blocked by: staff-data-quality
Status: in-progress
Type: Task

### Question

ข้อมูลบุคลากรที่ขาดคำนำหน้า ตำแหน่ง หรือหน่วยงานในฐานจริงควรถูกแก้เป็นค่าใด โดยเฉพาะตำแหน่งเดิมที่บันทึกเป็นชื่อห้อง?

### Answer

เพิ่ม migration `029_staff_prefix_backfill` เพื่อเชื่อม `prefix_id` เฉพาะเมื่อคำนำหน้า legacy ตรงกับข้อมูลหลักที่ active เพียงค่าเดียว ผ่าน regression, integration และ idempotency test ทั้งฐานทดสอบและฐานพัฒนาแล้ว ทำให้คำนำหน้าที่ขาดลดจาก 17 เหลือ 0 โดยไม่แก้ตำแหน่งหรือหน่วยงาน ปัจจุบันเหลือตำแหน่ง 16 คนและหน่วยงานหลัก 19 คนที่ต้องให้แอดมินเลือกค่าจริงผ่านคิว `/admin/data-health` ห้ามเดาตำแหน่งจากชื่อห้อง และต้องตรวจจำนวนคงเหลืออีกครั้งก่อน release acceptance

## advisor-room-management: จัดการที่ปรึกษาจากมุมห้องเรียน

Blocked by: feature-inventory
Status: resolved
Type: Prototype

### Question

แอดมินจะตรวจและจัดการครูที่ปรึกษาหลายคนต่อห้องได้อย่างไรโดยเห็นผลกระทบครบในหน้าเดียว?

### Answer

ผู้ใช้เลือกแนวผสมจาก Prototype: desktop ใช้ตารางควบคุมครบทุกห้องและ mobile ใช้ตัวเลือกห้องแล้วเปิดรายละเอียดห้องนั้นทันที หน้า production อยู่ในแท็บห้องเรียนของ `/admin/master-data` แสดงที่ปรึกษาหลัก/ร่วม เตือนห้องที่ไม่มีที่ปรึกษา ค้นหาห้องหรือชื่อครู และเปิดห้องปัญหาจาก Data Health ได้โดยตรง แอดมินเพิ่ม/ถอดหลายคน กำหนดคนหลัก และย้ายครูจากห้องเดิมพร้อมข้อความผลกระทบได้ใน transaction เดียว การย้ายต้องส่งการรับทราบที่ server ตรวจซ้ำ และข้อมูล legacy ที่คนเดียวอยู่หลายห้องจะหยุดให้ตรวจแทนการลบเงียบ ระบบรักษาสถานะครูหลักเมื่อบันทึกห้องเดิม เลื่อนคนที่เหลือเป็นหลักให้ห้องเดิม บังคับเหตุผล เก็บ audit และตรวจสิทธิ์/สถานะซ้ำฝั่ง server ผ่าน unit 225 รายการ, integration, build และ `test:ux:people` ที่ครอบคลุมหลายที่ปรึกษา การย้าย การเลื่อน/รักษาคนหลัก audit, mobile selector/overflow และ fixture cleanup แบบจำกัดขอบเขตแล้ว Prototype ถูกลบหลังถ่ายทอดแนวที่เลือกเข้าสู่หน้าจริง

## advisor-integrity: ป้องกันข้อมูลที่ปรึกษาผิดรูป

Blocked by: advisor-room-management
Status: resolved
Type: Task

### Question

จะป้องกันห้องหนึ่งมีที่ปรึกษาหลักซ้ำ หรือไม่มีคนหลักทั้งที่ยังมีที่ปรึกษาร่วมอย่างไร?

### Answer

เพิ่ม regression สำหรับเพิ่ม ย้าย ถอด และเลื่อนคนหลัก รวมทั้งกรณีเปลี่ยนบุคลากรเป็น inactive แล้ว Migration 030 บังคับได้ไม่เกินหนึ่งคนหลักต่อห้องที่ชั้นฐานข้อมูล และตรวจข้อมูลเดิมก่อนเปลี่ยน schema เพื่อไม่เลือกคนแทนโรงเรียน Data Health แสดงปัญหาและลิงก์ตรงไปหน้าเลือกครูหลัก ผู้ใช้เลือกครูหลักของ 9 ห้องที่กำกวมในฐานพัฒนาแล้ว ตรวจทุกปีไม่พบห้องกำกวม จึงรัน migration 030 บนฐานพัฒนาได้สำเร็จ ตรวจพบ unique index/check constraint ครบ รันซ้ำโดยไม่มีงานเพิ่ม และ QA เพิ่ม/ย้าย/ถอด/เลื่อนคนหลักผ่านบนฐานพัฒนาหลัง migration ฐานทดสอบผ่าน integration/idempotency ด้วย งานนี้ปิดได้ แต่ยังไม่ใช่การอนุมัติ deploy รุ่นทั้งชุด

## staff-form-recovery: ทำให้แฟ้มบุคลากรแก้ข้อผิดพลาดได้ทันที

Blocked by: feature-inventory
Status: in-progress
Type: Prototype

### Question

เมื่อข้อมูลผิดอยู่ในหมวดที่ถูกซ่อน ผู้ใช้ควรถูกพาไปแก้จุดนั้นอย่างไร?

### Answer

ต่อยอดข้อความเฉพาะช่องด้วย error summary ที่บอกหมวด เปิดหมวดที่ผิด โฟกัสช่องที่ผิด และคงค่าที่กรอกไว้หลังบันทึกไม่สำเร็จแล้ว ผ่าน unit, Playwright regression ทั้งกรณีเปลี่ยนหมวดและผิดซ้ำในหมวดเดิม, lint, typecheck และ build; รอผู้ใช้ทดลอง Local จึงยังไม่ปิด ticket

## student-data-quality: จัดการข้อมูลนักเรียนที่ไม่ครบหรือขัดแย้ง

Blocked by: feature-inventory
Status: resolved
Type: Prototype

### Question

แอดมินควรตรวจและแก้นักเรียนที่ขาดวันเกิด บัญชี ทะเบียนเรียน ห้อง เลขที่ ผู้ปกครอง ที่อยู่ หรือข้อมูลหลักอย่างไร?

### Answer

ขยาย `/admin/data-health` และทะเบียนนักเรียนให้แยกสาเหตุ กรอง และเปิดแฟ้มที่ต้องแก้ได้โดยตรง ตรวจความสอดคล้องระหว่างนักเรียน บัญชีนักเรียน ทะเบียนเรียนรายปี ห้องเรียน ผู้ปกครอง และสถานะการศึกษา โดยไม่เขียนทับข้อมูลที่กำกวมอัตโนมัติ

### Local progress

- เพิ่มคิวตรวจนักเรียนแบบแยกสาเหตุและลิงก์เปิดหมวดที่ต้องแก้ในแฟ้มรายบุคคล: ทะเบียนเรียน สถานะ ห้อง/เลขที่ วันเกิด คำนำหน้า ผู้ปกครอง และที่อยู่
- ไม่แจ้งเตือนบัญชีที่ยังไม่ถูกสร้าง เพราะระบบสร้างเมื่อเข้าสู่ระบบครั้งแรก; ไม่ถือว่าการไม่มีที่อยู่ปัจจุบันแยกต่างหากเป็นข้อมูลผิด
- Migration 031 เติมรหัสคำนำหน้าเฉพาะชื่อเดิมที่ตรงกับรายการ active ประเภทนักเรียนเพียงหนึ่งรายการ ทดสอบกรณีตรงตัว/กำกวม/ปิดใช้งาน/รันซ้ำในฐาน test แล้ว และเชื่อมสำเร็จ 357 รายการในฐาน dev
- ผ่าน unit, lint, typecheck, build และ Playwright บน Local; ผู้ใช้ตรวจหน้าจอจริงและยืนยันว่าลิงก์เปิดหมวดได้ตรงแล้ว ยังไม่ deploy

## student-lifecycle: ทดสอบวงจรชีวิตนักเรียนครบเส้นทาง

Blocked by: student-data-quality, academic-year-transition
Status: in-progress
Type: Task

### Question

การเพิ่ม นำเข้า ย้ายห้อง เลื่อนชั้น ย้ายออก จบการศึกษา เปิดบัญชี และกลับเข้าเรียน ทำงานถูกต้องและรักษาประวัติหรือไม่?

### Answer

สร้าง fixture และ regression สำหรับวงจรชีวิตรายปี ตรวจสถานะปัจจุบันเทียบประวัติ ทะเบียนเรียนไม่ซ้ำ การเข้าพอร์ทัล และผลกระทบต่อรายงาน/สิทธิ์ครูที่ปรึกษา

### Progress และเงื่อนไขที่ยังไม่ผ่าน

- ผู้ใช้เลือกให้การรับนักเรียนที่เคยย้ายออก/พักการเรียนกลับเข้าเรียนต้องระบุห้องและเลขที่ใหม่เอง ห้ามคืนค่าเดิมอัตโนมัติ
- แยกการเปลี่ยนสถานะออกจากฟอร์มแก้แฟ้ม และห้ามถอดห้องด้วยการลบ `student_enrollments`; เมื่อย้ายออก/พัก/จบ ให้ปิด enrollment ของปีปัจจุบันและคงแถวไว้
- Migration 032 เพิ่มสถานะพักการเรียนของ enrollment; 033 อนุญาตให้เลขที่ของผู้ย้ายออกถูกใช้โดยผู้ที่กำลังศึกษา โดยยังห้ามเลขที่ซ้ำในกลุ่มที่กำลังศึกษา
- Regression บนฐานทดสอบผ่านกรณีปิดสถานะ, ใช้เลขที่เดิม, พักการเรียน, รับกลับห้อง/เลขที่ใหม่ และ rollback fixture; lint, typecheck, unit, migration check และ build ผ่าน
- ผู้ใช้อนุมัติขอบเขตเพิ่มประวัติห้องรายช่วงและแก้ทุกช่องทางรายงานแล้ว เพิ่ม migration 034 และ helper ร่วมเพื่อเก็บห้อง/เลขที่/วันเริ่ม–สิ้นสุดก่อนย้ายหรือรับกลับ โดยยังไม่รัน migration 032–034 บนฐาน dev หรือ production
- Query หน้าเว็บ/CSV/พิมพ์และ PDF ใช้ช่วงทะเบียนเรียนเดียวกัน ผลเช็กชื่อที่ยืนยันไว้คงสมาชิกห้องเดิม; ในวันย้าย ผลที่ยืนยันแล้วมีสิทธิ์เหนือห้องใหม่ และไม่เปิดให้เช็กซ้ำสองห้อง รายเดือนนับเฉพาะวันที่อยู่ในช่วงทะเบียนหรือมีผลบันทึกจริง ไม่รวมช่วงพัก/ย้ายออก
- Regression ฐาน `ncss2026_release_test` ผ่าน: รับกลับต้องเลือกเลขที่, เลขที่ผู้ย้ายออกใช้ต่อได้, รายงานห้อง/เลขที่เดิม, บันทึกซ้ำไม่เพิ่มประวัติ, วันสิ้นสุดเป็นขอบเขตไม่รวมวันนั้นยกเว้นผลที่ยืนยัน, เปิดผลเดิมในวันย้าย, วันที่จบ/จำหน่ายตรงทั้งทะเบียนและประวัติ, และ DMC นักเรียน active ที่ยังรอเลขที่
- DMC ไม่รับกลับนักเรียน inactive/deleted อัตโนมัติ ต้องผ่านงานสถานะพร้อมห้อง/เลขที่ก่อน; CSV ใช้ helper ร่วม สคริปต์ setup เดิมหยุดเมื่อพบการย้าย/รับกลับ/เลขที่ชนแทนการลบทิ้ง การย้อนปีที่เตรียมไว้หยุดเมื่อมีประวัติทะเบียน
- ล่าสุดผ่าน unit 231 รายการ, typecheck, lint, build, integration รายงาน, integration ปีการศึกษา และตรวจ manifest 34 migrations
- `test:ux:student-lifecycle-reports` ผ่านบน Local แยกพอร์ต 3102/ฐาน test ด้วย fixture นักเรียนที่ย้ายห้อง: หน้ารายวัน/รายเดือน/รายบุคคลและหน้าพิมพ์ทั้ง desktop/mobile ไม่ overflow และยังแสดงนักเรียนห้องเดิม, CSV สองแบบคงสมาชิกห้องเดิม, PDF สามแบบดาวน์โหลดสำเร็จ ตรวจภาพ render ด้วย PDFium แล้วรูปแบบมาตรฐานไม่ทับคอลัมน์ และล้าง fixture เฉพาะที่สร้างครบหลังทดสอบ
- 28 ก.ย. 2569: `test:ux:student-lifecycle` ผ่านการเปลี่ยนสถานะผ่านฟอร์ม/Server Action จริงบน Local 3102 กับฐาน `ncss2026_release_test` ทั้ง desktop และมือถือ 390×844: พักการเรียน ย้ายออก ออกกลางคัน จบการศึกษา และรับกลับพร้อมห้อง/เลขที่ใหม่ ตรวจทะเบียน ประวัติ 9 transitions การล็อกบัญชี การยกเลิก session เดิม และการปฏิเสธคำสั่งตรงจากครู พร้อม cleanup fixture ครบ
- ฟอร์ม lifecycle แสดง validation เฉพาะเหตุและคงค่าที่กรอกเมื่อไม่ผ่าน; พบกรณี server คืนผลสำเร็จแต่ปุ่มยัง pending เมื่อ refresh RSC ระหว่างส่งผล แยก Server Action result โดยตรงและ refresh ฝั่ง client หลังรับผลแล้ว ชุดทดสอบซ้ำผ่านโดยไม่ต้อง reload แก้ขัด ไม่เปลี่ยนหน้าตาหรือฟอร์มอื่น
- `test:ux:student-admission` ผ่าน desktop/mobile: รับเข้าโดยใช้เลขที่ของทะเบียน inactive ได้และไม่ลบทะเบียนเดิม, บล็อกเลขที่ของผู้กำลังศึกษา รหัสนักเรียนซ้ำ และเลขบัตรประชาชนซ้ำ, คง draft เมื่อไม่ผ่าน, บล็อกวันที่ไม่มีจริง, แปลงวันที่ พ.ศ. ถูกต้อง และปฏิเสธคำขอรับเข้าจากครูโดยตรง ฟอร์มใช้ result/refresh-after-success ร่วมกับงานสถานะเพื่อไม่ให้ปุ่มค้าง; ตรวจพบและแก้ duplicate query เดิมที่นับ inactive เป็นเลขที่ซ้ำ
- ขยายชุดสถานะจริงให้ตรวจวันที่จำหน่ายก่อนเริ่ม enrollment / ในอนาคต / ไม่มีจริง โดย assert ว่าสถานะ ทะเบียน และ account version ถูก rollback ทั้งหมด ผ่าน desktop/mobile พร้อม unit 232 รายการ, integration lifecycle และ build
- ยังเหลือการนำเข้า DMC/CSV ผ่านหน้าเว็บ และเตรียม migration ฐานพัฒนาหลังสำรองก่อนให้ผู้ใช้ทดสอบ ดังนั้นยังไม่ปิด milestone/ไม่พร้อม deploy
- ข้อจำกัด: ประวัติห้องที่ถูกเขียนทับก่อนมี migration 034 และไม่มีผลเช็กชื่อบันทึกไว้ ไม่สามารถกู้คืนจากข้อมูลที่ไม่เหลือได้ ห้ามเดาหรือรับรองว่ารายงานเก่าทั้งหมดกู้คืนครบแล้ว

## academic-year-transition: เปลี่ยนปีการศึกษาและเลื่อนระดับชั้นอย่างปลอดภัย

Blocked by: feature-inventory, student-data-quality
Status: in-progress
Type: Grilling

### Question

โรงเรียนใช้การเลื่อนห้องแบบเดิมเสมอ เช่น ม.1/1 ไป ม.2/1 หรือแต่ละปีต้องเลือกห้องปลายทางใหม่ก่อนเลื่อนชั้น และระบบจะยืนยันได้อย่างไรว่าการเตรียมปี เลื่อนชั้น จบการศึกษา ย้อนกลับ และเปิดใช้ปีใหม่ไม่ทำลายข้อมูลเดิม?

### Answer

ยกเป็น Milestone ความเสี่ยงสูงแยกต่างหากและทดสอบบน `ncss2026_test` ก่อนเท่านั้น ครอบคลุมการเตรียมปี/ภาคเรียน/ห้องใหม่โดยไม่แตะปีปัจจุบัน การคัดลอกที่ปรึกษาหลายคนและคงคนหลักหนึ่งคน การ preview และ mapping ห้องต้นทางไปห้องปลายทาง การเลื่อน ม.1–ม.5 โดยรักษา student ID บัญชี และประวัติ การจบ ม.6 เมื่อ activate เท่านั้น การไม่เลื่อนผู้ย้ายออก/พัก/จบแล้ว การบล็อกก่อนเขียนเมื่อห้องปลายทางไม่ครบ การรันซ้ำโดยไม่สร้างข้อมูลซ้ำ การ rollback ที่ลบเฉพาะปีเตรียมไว้ การ activate แบบ atomic และการตรวจว่ารายงาน เช็กชื่อ SDQ student-care และประวัติปีเก่ายังถูกต้อง พร้อม backup/restore rehearsal ก่อนใช้งานจริง

### Read-only audit before implementation

- โค้ดปัจจุบันเลื่อน ม.1/1 → ม.2/1 ตามเลขห้องเดิมเสมอ; ยังไม่มี mapping ที่แอดมินเลือกได้
- หน้า preview บอกจำนวนห้องปลายทางที่ขาด แต่ action เปิดใช้ปีใหม่ยังไม่ตรวจว่านักเรียนที่ควรเลื่อนมี enrollment ปีใหม่ครบก่อนสลับปี
- ฟอร์มเปิดใช้ปีใหม่เลือกได้ทุกปีในฐานข้อมูล; action ยังไม่จำกัดเฉพาะปีถัดจากปี active
- การเตรียมปีใหม่ซ้ำพร้อมคัดลอกที่ปรึกษาจะลบที่ปรึกษาในปีเตรียมแล้วคัดลอกจากปีเดิมอีกครั้ง จึงอาจทับการจัดที่ปรึกษาที่แก้ด้วยมือ
- รอข้อยืนยันจากโรงเรียนเรื่องการจับคู่ห้องปลายทางก่อนปรับ workflow นี้ จากนั้นทดสอบสถานการณ์ทั้งหมดบนฐาน `ncss2026_test` เท่านั้น

### Progress on Local (not released)

- ผู้ใช้ยืนยันค่าเริ่มต้นเลื่อนเลขห้องเดิม เช่น ม.1/1 → ม.2/1 ส่วนข้อยกเว้นให้แอดมินย้ายห้องรายคน **หลังเปิดใช้ปีใหม่** ผ่านหน้าแก้ห้องนักเรียนของปี active ที่มีอยู่ ไม่เปลี่ยนกฎให้ระบบสุ่มหรือจัดห้องอัตโนมัติ
- จำกัด prepare, promote, activate และ rollback ให้ทำกับปีถัดไปที่ยังไม่ active เท่านั้น ป้องกันเลือกปีประวัติหรือปีอื่นโดยไม่ได้ตั้งใจ
- การเตรียมปีซ้ำคัดลอกที่ปรึกษาเฉพาะห้องปลายทางที่ยังไม่มีที่ปรึกษา จึงรักษาการจัดที่ปรึกษาหลัก/ร่วมที่แอดมินแก้เองในปีเตรียม
- เลื่อนชั้นแบบสร้างเฉพาะ enrollment ที่ขาดและรักษาห้องปลายทางที่แอดมินเลือกเอง ตรวจห้องและ enrollment ที่ผิดก่อนเขียน พร้อมนับ ม.6 เป็นกลุ่มจบการศึกษา
- ก่อน activate ตรวจทุกคนที่ยังศึกษาใน ม.1–ม.5 ว่ามี enrollment ปีใหม่ในระดับชั้นถูกต้อง และตรวจว่า enrollment ปีใหม่ทั้งหมดชี้ห้องของปีใหม่นั้นจริง หน้า UI แสดงจำนวนที่พร้อม/ยังต้องตรวจ และปิดปุ่มเปิดใช้เมื่อยังไม่ครบ
- Integration บน `ncss2026_test` ผ่านกรณีหลายที่ปรึกษา, ครูหลัก inactive, รันซ้ำ, ห้องรายคน, ม.6, ห้องปลายทางขาด, enrollment ไม่ครบ/สถานะผิด/ห้องผิดปี และ transaction rollback fixture ทุกครั้ง; unit 230 รายการ, lint, typecheck และ build ผ่าน
- QA หน้าปีการศึกษาทั้ง 4 ขั้นตอนบนจอ desktop/mobile ผ่านแบบอ่านอย่างเดียว ไม่มีการเขียนฐาน dev; ยังต้องให้ผู้ใช้ตรวจหน้าจอ Local และทำ acceptance ก่อนปิด milestone นี้

## student-services: ทดสอบบริการนักเรียนและข้อมูลอ่อนไหว

Blocked by: feature-inventory, student-data-quality
Status: open
Type: Task

### Question

แฟ้มนักเรียน รูปภาพ การเช็กชื่อ SDQ student-care DMC และสิทธิ์ข้อมูลอ่อนไหวทำงานครบตามบทบาทหรือไม่?

### Answer

ทดสอบเส้นทางอ่านและเขียนด้วย admin, executive, teacher, trainee และ student รวมการนำเข้า/เขียนทับที่อนุมัติ รูปทะเบียนบุคคล ข้อมูลผู้ปกครอง สุขภาพ และการป้องกันบุคคลที่ไม่มีสิทธิ์

## critical-workflow-qa: ทดสอบฟีเจอร์สำคัญทุกโมดูล

Blocked by: feature-inventory
Status: open
Type: Task

### Question

จะยืนยันฟีเจอร์ปัจจุบันทั้งหมดอย่างมีหลักฐานโดยไม่ทดสอบเพียงเปิดหน้าได้อย่างไร?

### Answer

ทุก route ต้องผ่าน role-aware smoke test และทุกเส้นทางเขียนข้อมูลที่มีความเสี่ยงสูงต้องมี fixture ทดสอบผลก่อน/หลังและ cleanup ครอบคลุมเช็กชื่อนักเรียน ลงเวลาบุคลากร ปฏิทิน/ประกาศ งาน/หนังสือเข้า รายงาน/PDF/CSV อัปโหลด Session/PWA และงานดูแลระบบ

## prepared-feature-review: ตรวจฟีเจอร์ที่เตรียมไว้แต่ยังไม่ได้ใช้จริง

Blocked by: feature-inventory
Status: resolved
Type: Research

### Question

มีตาราง route action หรือเมนูใดที่มีโค้ดแล้วแต่ไม่มีข้อมูลจริง ไม่มีทางเข้าจาก UI หรือยังไม่เคยผ่าน acceptance?

### Answer

ไล่จาก migration และ schema กลับมายัง action, route, navigation และ QA หากไม่มีทางใช้งานให้จัดเป็น `complete`, `expose`, `finish`, หรือ `remove/defer` พร้อมเหตุผล ห้ามเปิดฟีเจอร์ที่ยังไม่มีสิทธิ์ ข้อมูล และ recovery path ครบ

### Resolution — 2026-10-02

- `qa-predeploy-regressions`: **complete** — ตัวเลือกผู้รับผิดชอบในงาน/หนังสือเข้าคงค่าขณะค้นหาและนำออกถูกคน; การล้างค้นหา/ย้อนกลับประกาศรักษาเดือนเดิม
- `qa-calendar-workflow`: **complete** — กิจกรรมหลายวัน วันที่มี 6 รายการ งานที่เปิดรายละเอียดได้ การนำทางเดือน ฟอร์มวันที่ และมุมมองนักเรียน ผ่าน mobile/desktop
- `qa-campus-workspace`: **complete** — admin/executive/teacher/student ผ่าน 360/390/768/1440 px, Axe, keyboard/focus/forced-colors/reduced-motion, เมนูตามบทบาท, dashboard scrolling และ profile edit layout โดย block request ที่เขียนข้อมูล
- `qa-campus-reports`: **complete** — admin/executive ผ่าน staff/attendance daily/monthly และหน้ารองใน 4 viewport; ไม่มี horizontal/nested vertical overflow, zebra rows ทึบ, ตารางตัวเลขและ filter navigation ถูกต้อง, Axe ไม่พบ violation; SDQ route ที่ซ้ำถูกจัดให้ `test:ux:sdq-workflow` เป็นเจ้าของหลัก
- ทั้งสี่ชุดใช้ `INTEGRATION_DATABASE_URL` ที่ลงท้าย `_test`, สร้าง fixture ของตนเอง, cleanup ใน `finally` และผูกเป็นคำสั่ง `test:ux:*`; ไม่อ่านหรือเขียนฐาน `_dev`/production

## release-reliability: เก็บงาน deploy ที่เคยสะดุด

Blocked by: feature-inventory
Status: in-progress
Type: Task

### Question

มีจุดใดในขั้นตอน release ที่ควรแก้ก่อน deploy รอบถัดไป?

### Answer

ทำให้ `backup-vps-release-data.sh` มี executable bit ใน Git, ตรวจ `systemctl daemon-reload` ใน deploy flow, ปรับสถานะเอกสาร release ให้ตรงกับ production และเพิ่ม QA นักเรียน/บุคลากร/ห้องเรียนใน checklist ก่อน deploy

### Progress — 2026-10-02

- แก้ executable bit ของ `scripts/backup-vps-release-data.sh` จาก `100644` เป็น `100755` ใน Git ตรงกับสาเหตุที่เคยเรียกไฟล์ตรง ๆ บน VPS ไม่ได้
- เพิ่ม `systemctl daemon-reload` ก่อน restart ทั้งเส้น deploy ปกติและ automatic rollback พร้อม static regression ใน `test:release-config`
- static release check ผ่านและยืนยัน mode/ลำดับ daemon reload; เครื่อง Windows ไม่มี Bash/WSL จึงไม่อ้างว่าได้รัน `bash -n` ในรอบนี้ การ syntax-check จริงให้ทำบน Linux candidate/VPS ก่อน release
- อัปเดต release checklist ให้ Production ปัจจุบันเป็น v2.7.0 และแยกบันทึกเก่า v2.5/v2.6 ออกจากสถานะปัจจุบัน
- งานที่ยังเหลือ: รวม isolated workflow commands เป็น release gate เดียว, รัน candidate migration/restore rehearsal คู่ DB+uploads และ acceptance ก่อน commit/tag/deploy

## release-acceptance: เกณฑ์พร้อมปล่อยรุ่น

Blocked by: staff-data-remediation, advisor-integrity, staff-form-recovery, academic-year-transition, student-lifecycle, student-services, critical-workflow-qa, prepared-feature-review, release-reliability
Status: open
Type: Task

### Question

ต้องผ่านอะไรบ้างก่อน commit/tag/deploy?

### Answer

ผู้ใช้ทดสอบ Local ตาม Feature Readiness Matrix, ทุกฟีเจอร์สำคัญมีหลักฐานตามระดับความเสี่ยง, lint/typecheck/unit/integration/build ผ่าน, ไม่มี fixture ค้าง, ตรวจ desktop/mobile/PWA, สำรองฐานข้อมูลคู่ uploads และทดสอบกู้คืนตาม runbook ก่อน deploy

## Notes

### CSV student import QA — 28 กันยายน 2569 (Local/test only)

- `npm run test:ux:student-csv-import` ผ่าน desktop 1440×900 และ mobile 390×844 บน `ncss2026_release_test`: preview ไม่เขียนข้อมูล, เพิ่ม/อัปเดตโดยไม่สร้างคนซ้ำ, วันเกิด/ความด้อยโอกาส, เลขที่ซ้ำ, เลขบัตรซ้ำกับฐานและในไฟล์, บล็อกย้ายออก/ถูกลบ, ตรวจสถานะซ้ำตอน commit และปฏิเสธ action จากครู
- พบและแก้สองช่องว่างใน `src/actions/import-export.ts`: เงื่อนไขเดิม `!deleted_at && status !== studying` ยกเว้นนักเรียนที่ถูกลบจาก lifecycle guard; planner เดิมไม่ตรวจเจ้าของ `citizen_id` ทั้งที่ SQL bulk upsert ใช้ unique key นี้ด้วย จึงมีความเสี่ยงอัปเดตผิดตัวตน
- แก้ guard ให้บล็อกทั้ง deleted และ inactive และตรวจเจ้าของเลขบัตรจากฐานในทั้ง preview/commit พร้อม `FOR UPDATE` ใน transaction; ตรวจเลขบัตรซ้ำในไฟล์ก่อนวางแผน ไม่แสดงเลขบัตรเต็มในข้อความผิดพลาด
- Breadcrumb: create/update เดิมผ่าน → transferred เดิมถูกบล็อก แต่ deleted ผ่าน preview → แก้ guard → citizen collision ยังผ่าน preview → เพิ่ม identity checks → regression ทั้งสองจอผ่านทั้งหมด ชุดเดิมไม่มี workflow QA สำหรับสองกรณีนี้
- Unit 232/232 และ build รวม lint/typecheck ผ่าน; ตรวจ actor/student/room ของ fixture เหลือ 0 หลัง cleanup ยังไม่มี commit/push/deploy และไม่ได้ migrate dev/production
- ยังเหลือ DMC Excel ผ่านหน้าเว็บจริง, CSV บุคลากร, acceptance ปีการศึกษา และชุด QA โมดูลอื่นตามแผน ไม่ถือว่า import milestone หรือ release acceptance เสร็จแล้ว

### DMC Excel QA — 29 กันยายน 2569 (Local/test only)

- `npm run test:ux:student-dmc-import` ผ่าน 22 กรณีทั้ง desktop 1440×900 และ mobile 390×844 บน `ncss2026_release_test` ด้วย Excel จำลองจาก `scripts/fixtures/build-dmc-qa-workbook.mjs` ไม่ใช้ข้อมูลส่วนบุคคลจริง
- ครอบคลุม preview ไม่เขียน, เพิ่มนักเรียน, วันเกิด/ความด้อยโอกาส/สุขภาพ/ที่อยู่/บิดามารดาผู้ปกครอง, เขียนทับตาม DMC, รักษาเลขที่เมื่อห้องเดิม, ย้ายห้องพร้อมประวัติและเลขที่ใหม่ว่าง, วันเกิดเปลี่ยนยกเลิก session เดิม และนำเข้าซ้ำโดยไม่เพิ่มประวัติหรือผู้ปกครอง
- ครอบคลุมเหตุผลเปลี่ยนหลัง preview, เลขบัตรซ้ำกับฐาน/ในไฟล์, วันที่ไม่จริง, ครูที่ปรึกษา inactive, นักเรียนย้ายออก/ถูกลบ, ตรวจสถานะซ้ำตอน commit และปฏิเสธ action จากครู
- ไม่พบข้อผิดพลาดของ product ใน 22 กรณีนี้; ไม่มีการแก้ DMC runtime เพิ่ม ตรวจ actor/student/parent/reference fixture เหลือ 0 หลัง cleanup และบันทึกหลักฐาน CSV บุคลากรแยกในขั้นถัดไป
- ยังต้องทำ acceptance ร่วมกับการเปลี่ยนปีการศึกษาและ QA โมดูลอื่น ไม่มี commit/push/deploy และไม่ migrate dev/production

### CSV personnel QA and prefix consistency — 29 กันยายน 2569 (Local/test only)

- `npm run test:ux:staff-csv-import` ผ่าน desktop 1440×900 และ mobile 390×844 บน `ncss2026_release_test`: preview ไม่สร้างบัญชี/ตำแหน่ง/หน่วยงาน, เพิ่มบัญชีและประวัติ, วันเกิด พ.ศ., อัปเดตโดยไม่เพิ่มคนซ้ำ, รักษารหัสผ่าน/ข้อมูล optional ที่ไม่ได้ส่ง, ชื่อผู้ใช้/รหัสบุคลากร/เลขบัตรซ้ำ, conflicting identity keys, นำเข้าเลขบัตรของตนเอง และตรวจ identity ซ้ำตอน commit
- ทดสอบนักศึกษาฝึกสอน: บล็อกวันที่ขาด/กลับด้าน ประเภทการจ้างหรือตำแหน่งผิด; บันทึกช่วงฝึกสอนถูกต้อง; เปลี่ยนเป็นครูแล้วล้างช่วงฝึกสอนและเพิ่ม session version โดยไม่เปลี่ยนรหัสผ่าน; ครูที่ย้ายออกไม่ถูกคืนสถานะโดย CSV ปกติ
- ตรวจคำนำหน้าผ่านฟอร์มแฟ้มจริง, ส่งออก CSV บุคลากรพร้อมข้อมูลและ cache policy และปฏิเสธครูทั้ง action นำเข้าและไฟล์ส่งออก ไม่มี pageerror หรือ horizontal overflow ในทั้งสองจอ
- CSV นักเรียนรันซ้ำทั้งสองจอ เพิ่ม regression คำนำหน้าในฟอร์ม, ข้อมูลส่งออก/การตัดนักเรียน inactive/deleted และสิทธิ์ส่งออกจากครู ผ่านทั้งหมด; DMC 22 กรณีรันซ้ำทั้งสองจอผ่าน
- ชุด QA ทั้งสามบล็อกฐานที่ไม่ใช่ localhost/test และตรวจชื่อบัญชี fixture ที่หน้าเว็บก่อนกดนำเข้า ป้องกันชี้ Local ผิดฐานแม้ session user ID บังเอิญตรงกัน
- หลังรันรอบสุดท้าย ตรวจฐาน `ncss2026_release_test` (migration 034) แบบอ่านอย่างเดียว: staff/CSV/DMC actors, นักเรียน, ผู้ปกครอง, ตำแหน่ง/หน่วยงานจำลอง และ reference ที่อยู่/ศาสนา/สัญชาติ/เชื้อชาติ เหลือ 0 ทุกกลุ่ม; ปิด test server พอร์ต 3102 แล้ว ไม่เปลี่ยน Local ฐาน dev หรือ production

#### Bug-fix record (working tree on `main`, not committed)

- **Summary / fix:** เพิ่ม identity guards ใน `normalizeStaffRows`/`planStaffImport` และ sync `prefix_id` คู่กับ `prefix` ใน `commitStaffImport`/`commitStudentImport` ผ่าน `importPrefixIds` ใช้เฉพาะคำนำหน้า active ของบุคคลประเภทนั้นที่จับคู่ได้หนึ่งรายการ; ข้อความที่ไม่รู้จักยังเก็บได้แต่ไม่ผูกกับรหัสเก่าที่ผิด
- **Root cause:** planner บุคลากรเดิมค้นเฉพาะ username/employee_code แต่ `teachers` bulk upsert มี unique key `citizen_id` ด้วย ทำให้ไฟล์ของบัญชีใหม่ที่ชนเลขบัตรอีกคนผ่าน preview และเสี่ยงอัปเดตแฟ้มผิดเจ้าของ; ไม่มี file-level citizen guard และไม่มี guard เมื่อหลายแถว resolve เป็น user ID เดียวกัน นอกจากนี้ CSV อัปเดตข้อความ prefix แต่ไม่ใส่ prefix_id ใน SQL จึงทำให้ฟอร์มเลือกคำนำหน้าเดิมหรือว่าง
- **Evidence / ledger:** create/update รักษารหัสผ่านผ่าน → เลขบัตรของอีกบัญชีผ่าน preview (red) → เพิ่ม owner/file checks พร้อม `FOR UPDATE` → เลขบัตรตนเองผ่าน แต่ stale commit ถูกบล็อก → สองแถว resolve บัญชีเดียวกันยังผ่าน preview (red) → เพิ่ม resolved-ID guard → ฟอร์มบุคลากรรับค่า “นาย” หลังนำเข้า “นางสาว” (red) และฟอร์มนักเรียนใหม่ว่าง (red) → sync ทั้งสองเส้นทาง → regression desktop/mobile ผ่าน; ไม่มี debugger ต่อกับ Next production-mode Local จึงใช้ actual HTTP/UI + source trace
- **Why it slipped through:** ไม่มี workflow regression ที่เปิดฟอร์มหลัง CSV หรือใช้ alternate unique keys/หลายแถวจับคู่บัญชีเดียวกัน; การตรวจเพียงข้อความชื่อและจำนวนรายการไม่ตรวจความสอดคล้องของ normalized foreign key
- **Validation:** unit 232/232, build รวม lint/typecheck, lint QA scripts และ CSV นักเรียน/บุคลากร + DMC ทั้งสองจอผ่าน ล้าง fixture ทุกครั้ง ไม่อ้างว่าทดสอบ concurrent writer แบบ stress หรือทั้งระบบครบแล้ว
- **Follow-up:** เพิ่มชุดนี้ใน release gate พร้อม acceptance เปลี่ยนปีการศึกษา/ส่งออกหลายบทบาทและ boundary ผู้ดูแลระบบคนสุดท้าย ไม่เปลี่ยน admin จริงเพื่อจำลองกรณีนี้; dev/production ยังไม่ migrate และไม่มี commit/push/tag/deploy

### 2026-09-29 — Academic-year workflow acceptance (Local/test only)

- เพิ่ม `npm run test:ux:academic-year-workflow` ใช้เฉพาะ localhost + ฐานชื่อ `ncss2026*_test` และบังคับโรงเรียนจำลองว่าง/ปีเริ่มต้นเพียงปีเดียว; ใช้ advisory lock กันสคริปต์นี้ซ้อนกัน ตรวจตัวตน fixture จากหน้าเว็บก่อนเขียน และคืนปี/เทอมเริ่มต้นพร้อมล้างข้อมูลจำลองใน `finally` (ไม่ใช้กับ dev หรือ production)
- กดฟอร์มจริง: เตรียมปี → ตรวจห้อง/ครูที่ปรึกษา/เทอม → ย้อนกลับ → เตรียมอีกครั้ง → ห้ามเปิดเมื่อยังเลื่อนชั้นไม่ครบ → เลื่อนชั้นสองครั้งไม่ซ้ำ → เปิดปี/เทอมเดียว → ม.6 จบและล็อกบัญชี; รักษารหัสผ่านและ enrollment ปีเก่า ตรวจ HTTP พอร์ทัลกับ session เก่า/ใหม่ และปฏิเสธครู replay ทั้ง 4 คำสั่ง
- เพิ่มสถานการณ์พักเรียนหลังเลื่อนชั้นแต่ก่อนเปิดปี: ต้องหยุด activation ทั้ง transaction ไม่คืนสถานะ ไม่ปลดล็อก ไม่เพิ่ม session version; integration ครอบคลุม soft-deleted student เพิ่มด้วย
- ยังต้องทำ acceptance ต่อ: ย้ายห้องรายคนหลังเปิดปีร่วมกับรายงาน, ประวัติเช็กชื่อ/SDQ/student-care ข้ามปี, rollback เมื่อมีข้อมูลอ้างอิง, และ concurrent writers; ผลรอบนี้ไม่ใช่ release gate ครบทั้งระบบ

#### Bug-fix record — year workflow (working tree, not committed)

- **Summary:** แก้ปุ่มเลื่อนชั้นค้างหลังข้อมูลบันทึก และป้องกันรายชื่อเตรียมปีที่ล้าสมัยคืนสถานะนักเรียนพักเรียนโดยอัตโนมัติ
- **Root cause:** `promoteStudentsToAcademicYear` เรียก `revalidatePath` ขณะ `InlineActionForm` ยังรอ action ใน client `useActionState`; UI regression พบ HTTP ตอบและ enrollment commit แล้วแต่ปุ่มยัง pending. อีกจุด `assertTransitionReadyForActivation` ตรวจเฉพาะนักเรียนต้นทางที่ยัง studying จึงไม่พบคนที่พักเรียนหลังเตรียมรายชื่อ ขณะที่ activation UPDATE ใช้ target enrollment และตั้ง studying/unlock
- **Fix:** คำสั่งปีการศึกษาส่งผลกลับก่อน แล้วใช้ `refreshOnSuccess` ที่มีอยู่โหลดหน้าใหม่หลัง action จบ; ไม่แก้ component กลาง. Guard อ่านและล็อกนักเรียนใน target enrollment ที่ studying ก่อน activation และปฏิเสธ current status ที่ไม่ studying หรือ deleted พร้อมข้อความให้ตรวจคนที่เปลี่ยนสถานะหลังเตรียมปี
- **Evidence / ledger:** สคริปต์ครั้งแรกเลือก rollback step ผิด (แก้สคริปต์จาก 3 เป็น 4 ไม่ใช่ app bug); promotion UI pending เกิดซ้ำสองรอบแม้ DB commit → ย้าย refresh หลัง action แล้ว workflow ผ่าน; จากนั้นจำลองพักเรียนระหว่างเตรียม → ระบบเปิดปีจริงผิดคาด (red) → เพิ่ม guard → ปีเดิม/บัญชีไม่เปลี่ยนและแสดงข้อผิดพลาด (green). Mobile header ซ่อน username ตาม responsive design จึงตรวจ identity จาก DOM แทน visibility. Action ที่ปฏิเสธส่ง HTTP 500 ตามเส้นทาง throw เดิมและถูก form จับแสดงข้อความ โดยไม่มี pageerror
- **Validation:** build รวม lint/typecheck ผ่าน; unit 232/232; integration transition รวม stale inactive/deleted ผ่าน. Full UI บน Next 15.5.25/Node 24 ผ่านทั้ง desktop 1440×900 และ mobile 390×844 รวมพอร์ทัลนักเรียนและปฏิเสธครูทั้ง 4 actions; ไม่อ้าง concurrent stress. ตรวจ cleanup ได้ students/classrooms/enrollments/status-history = 0, ปี 2569 และเทอม 1 active ตามเดิม; ปิด test server 3102 แล้ว. ใช้ฐาน `ncss2026_release_test` เท่านั้น ไม่ migrate dev/production และไม่ commit/push/tag/deploy
- **Why it slipped through:** QA เดิมเป็น read-only page smoke และ helper integration ไม่กด submit จริง และไม่มีสถานะเปลี่ยนระหว่าง prepare กับ activate
- **Follow-up:** รวมคำสั่งใหม่ใน release gate หลังเติม acceptance ข้ามปีและ dependency guards; ห้ามสรุปว่าปีการศึกษาพร้อม deploy ทั้งหมดจาก happy path นี้

### 2026-10-01 — Student-care CRUD และสิทธิ์ตามบทบาท

- **Summary:** ตรวจเส้นทางจริงของข้อมูลสุขภาพ เยี่ยมบ้าน เคสช่วยเหลือ การเปลี่ยนสถานะ การแก้ไขโดย Admin การลบแบบเก็บประวัติ และการกู้คืน บนฐานทดสอบแยกทั้ง desktop/mobile
- **Root cause ที่พบ:** Server Actions เรียก `revalidatePath` ของหน้าที่กำลังส่ง `InlineActionForm` ก่อน client ได้รับผลลัพธ์ ทำให้ข้อมูล commit และ audit สำเร็จ แต่ปุ่มค้างที่ “กำลังบันทึก” ปัญหาเกิดกับทั้งหน้าครูและหน้าจัดการของ Admin
- **Fix:** ให้ Server Actions จบการบันทึกก่อน และใช้ `refreshOnSuccess` ของฟอร์มโหลดข้อมูลล่าสุดหลังได้รับผลสำเร็จ โดยไม่เปลี่ยนกฎสิทธิ์หรือ validation
- **Validation:** Admin ทำ CRUD/soft-delete/restore พร้อม audit ผ่าน; ครูและนักศึกษาฝึกสอนเขียนข้อมูลนักเรียนห้องที่ปรึกษาได้ แต่การ replay คำสั่งเดียวกันกับนักเรียนต่างห้องถูก server ปฏิเสธโดยไม่สร้าง audit; ผู้บริหารอ่านได้แต่เขียนไม่ได้; นักเรียนถูกส่งกลับพอร์ทัลและ Server Action ปฏิเสธ ผ่านที่ 1440×900 และ 390×844
- **Isolation:** ใช้ `ncss2026_release_test` เท่านั้น fixture ถูกลบครบทุกครั้ง ไม่ migrate หรือเขียน production

### 2026-10-01 — SDQ workflow ครบวงจร

- **Summary:** ตรวจเปิด/ปิดรอบ นักเรียนประเมินตนเอง ผู้ปกครองประเมิน ครูและนักศึกษาฝึกสอนประเมินห้องที่ปรึกษา รายงานผู้บริหาร การ void พร้อม audit และการส่งใหม่
- **Root cause ที่พบ:** การส่งแบบนักเรียนและการ void ของ Admin commit สำเร็จ แต่ `revalidatePath`/`redirect` ภายใน action ที่ถูกครอบด้วย `InlineActionForm` ไม่ทำให้ client เปลี่ยนหน้า จึงค้างหน้าเดิม
- **Fix:** action ส่ง `{ ok, message, redirectTo }` กลับผ่าน interface ของ `InlineActionForm`; หน้าปลายทางโหลดข้อมูลใหม่ตามปกติ โดยคง redirect ของ validation/error ไว้
- **Validation:** workflow ผ่านที่ 1440×900; ครูต่างห้องไม่มีฟอร์ม, trainee มีสิทธิ์เท่าครูในห้องที่รับผิดชอบ, executive อ่านรายงานได้, รอบปิดกั้นการส่งใหม่ และ fixture/audit ถูก cleanup จาก `ncss2026_release_test`

### 2026-10-01 — ย้ายห้องหลังเปิดปีและแฟ้มย้อนหลัง

- ขยาย `test:ux:academic-year-workflow` ด้วยรอบเช็กชื่อ/สุขภาพ/SDQ ของปีเดิม จากนั้นเปิดปีใหม่และย้ายรายคน ม.2/1 → ม.2/2 เลขที่ 7 ผ่านฟอร์มจริง; ตรวจทะเบียนปีเดิมไม่เปลี่ยนและรายงานรายบุคคล/CSV ยังมีนักเรียนและหมายเหตุเดิม ตรวจ SDQ และสุขภาพจากปีเก่า รวมผู้จบ ม.6
- **Bug 1 / symptom:** ฟอร์มจัดห้องตอบ HTTP และ enrollment commit แล้ว แต่ปุ่ม “กำลังบันทึก” ค้างและไม่มีข้อความสำเร็จ เกิดซ้ำสองรอบก่อนแก้
- **Mechanism / fix:** `updateStudentEnrollmentAdmin` revalidate server tree ระหว่าง state action เช่นเดียวกับฟอร์มปีการศึกษา ใช้ `StudentEnrollmentForm` ผ่านฟอร์มทะเบียนเดิม รับผลก่อน `router.refresh()` และส่ง `PROFILE_SAVED_EVENT` เพื่อล้าง dirty state; เอา revalidation ออกจาก action ที่มีผู้เรียกเพียง result wrapper นี้ ไม่เปลี่ยน component `ActionStateForm` กลางหรือกฎจัดห้อง
- **Bug 2 / symptom:** แฟ้มดูแลของผู้จบ ม.6 แสดง not-found หลังเปิดปีใหม่ ทั้งที่สุขภาพปีเดิมยังอยู่
- **Mechanism / fix:** หน้า care ต้องมี enrollment ใน active year จึงไม่พบผู้จบ; ให้ admin/executive อ่านจาก enrollment ปีล่าสุดเมื่อไม่มีปี active และระบุแฟ้มย้อนหลังอ่านอย่างเดียว ซ่อนการเพิ่มบันทึก/อัปเดตเคสในปีเก่า; ครูยังใช้ enrollment ปีปัจจุบันตามขอบเขตเดิม ไม่เปิดเขียนประวัติย้อนหลัง
- **Validation:** workflow ทั้ง desktop 1440×900 และ mobile 390×844 ผ่านบน Local 3102/Node 24/`ncss2026_release_test`; ตรวจ executive เปิดแฟ้มผู้จบได้ด้วย, build รวม lint/typecheck ผ่าน, unit 232/232 และ targeted lint ผ่าน. Regression ฟอร์มรับเข้าและวงจรชีวิตนักเรียนผ่าน (ทุกสถานะ/รับกลับ/validation/session/สิทธิ์). ตรวจ cleanup ตารางนักเรียน ห้อง ทะเบียน ประวัติ เช็กชื่อ สุขภาพ และ SDQ เหลือ 0; ปี 2569/เทอม 1 active ตามเดิม ปิด test server 3102 แล้ว ข้อมูลทั้งหมดเป็น fixture ไม่ใช้ข้อมูลนักเรียนจริง
- **Why it slipped through:** ชุดทดสอบเดิมตรวจย้ายห้องภายในปีผ่าน helper และไม่ได้กดฟอร์มจริงหลังเปิดปี หรือเปิด care ของผู้จบที่ไม่มีทะเบียนปีใหม่
- **Remaining:** rollback เมื่อปีเตรียมมีข้อมูลอ้างอิง, concurrent changes และ release regression; PDF ข้ามปีกับ CRUD/สิทธิ์ SDQ/student-care ปิดด้วย QA วันที่ 1–2 ต.ค. แล้ว แต่ยังไม่ถือว่า release acceptance ครบ ไม่ commit/push/migrate dev หรือ production/deploy

### 2026-10-02 — PDF/CSV หลายหน้า ข้ามปี และสิทธิ์ดาวน์โหลด

- เพิ่ม `test:ux:report-exports` ใช้ฐาน `ncss2026_release_test` เท่านั้น สร้าง roster ให้ PDF ลงเวลามี 27 คน/2 หน้า ตรวจ PDF รายวัน/รายเดือน/รายบุคคล, CSV UTF-8 BOM และ role scope; render ด้วย Poppler ยืนยันหน้าที่ 2 มีเฉพาะลำดับ 26–27 ไม่มีลำดับในแถวว่าง และ 07:10 เรียงก่อน 08:30 ผู้ยังไม่ลงเวลาอยู่ด้านล่าง
- เพิ่ม `test:ux:cross-year-reports` สร้างนักเรียนที่มีทะเบียน ม.1 ปี 2568 และ ม.2 ปีปัจจุบัน ตรวจหน้ารายวัน/รายเดือน/รายบุคคล/print ที่ desktop และ mobile, CSV สองแบบ และ PDF นักเรียนครบ 4 route (ภาพรวม/รายห้องรายวัน/รายห้องรายเดือน/รายการติดตาม) ใช้ปี 2568 และห้องเดิม ไม่สลับเป็นห้องปัจจุบัน
- สิทธิ์ผ่าน: admin/executive อ่านภาพรวม, ครูและนักศึกษาฝึกสอนที่ปรึกษาอ่านห้องเดิม, ครูนอกห้องได้ 404 สำหรับ PDF และ CSV ไม่มีแถวนักเรียน, ครูเปิด PDF ทั้งโรงเรียนไม่ได้, นักเรียนกลับพอร์ทัล และ anonymous กลับ login
- ตรวจภาพ PDF ทั้งสามชนิดแล้วไม่พบข้อความทับคอลัมน์หรือแนวตาราง; fixture ทุกกลุ่มถูก cleanup ใน `finally`. การสงสัยว่าสถานะ “ขออนุญาตเข้าสาย” อยู่ผิดรายงานถูกหักล้างจาก UI/นิยามจริง: หน้านี้คือ “รายการที่ต้องติดตาม” และแยกตัวกรองสถานะไว้โดยตั้งใจ จึงไม่แก้ product โดยเดา
- ขยาย `test:ux:sdq-workflow` ตรวจ CSV ห้อง/รายคน, UTF-8 BOM และสิทธิ์ executive/admin เทียบ teacher/trainee/student/anonymous ผ่านทั้ง 1440×900 และ 390×844; เมื่อรวมสาม workflow แล้ว export route ปัจจุบันครบทั้งหมด
- ยังเหลือ prepared-feature review และ release gate รวม; ไม่มี commit/push/migrate dev หรือ production/deploy

### 2026-10-02 — รูปนักเรียน/บุคลากรและพื้นที่จัดเก็บ

- เพิ่ม `test:ux:profile-images` ใช้เฉพาะ `INTEGRATION_DATABASE_URL` ที่ลงท้าย `_test` และ `UPLOAD_ROOT` ชั่วคราว ตรวจ UI เปลี่ยนรูปตนเอง, API อัปโหลด/แทนที่/ลบ, WebP 480×480, metadata, fallback, audit log และ health storage
- สิทธิ์ผ่าน: admin จัดการรูปนักเรียน/บุคลากร, ครูและนักศึกษาฝึกสอนที่ active จัดการรูปนักเรียนในห้องที่ปรึกษา, ครูจัดการรูปตนเอง; ครูนอกห้อง ผู้บริหาร บุคลากร inactive นักศึกษาฝึกสอนหมดช่วง นักเรียน และ anonymous ถูกกั้นตาม policy
- ตรวจไฟล์จริง: ปฏิเสธ signature ผิด, MIME ไม่ตรง และไฟล์เกิน 5 MB; การแทนที่ลบไฟล์เก่า, การลบล้าง metadata และซ่อน legacy image, storage audit ตรวจพบ orphan ที่สร้างทดสอบ และผลสะอาดเมื่อเอา orphan ออก
- ปิดช่องว่างด้านความจุ: route รูปเรียก safety-margin guard เดียวกับ storage health ก่อนเขียนไฟล์ เพื่อไม่ให้ upload กินพื้นที่สำรองของระบบ
- Validation ผ่าน: production build, typecheck, targeted lint, unit 232/232 และ residue ในฐาน test (`qa_users`, `qa_students`, `cleanup_jobs`) เป็น 0; ไม่มี production write หรือ deploy

### 2026-10-05 — release gates และ cleanup รอบ candidate

- เพิ่ม `verify:workflows` เป็น orchestrator แบบ fail-closed: ยอมรับเฉพาะ localhost และฐานที่ลงท้าย `_test`, เปิด production server ของ build ล่าสุดบนพอร์ต 3102 ด้วย upload root ชั่วคราว, รัน workflow 16 ชุดตามลำดับ และปิด server/ลบ storage ใน `finally`
- แก้ race ใน `test:ux:student-care`: เดิม Page ที่ hydrate ใน staff shell ถูกสลับ cookie เป็นนักเรียนแล้ว redirect ข้ามไป student shell ทำให้ React #418 เกิดไม่แน่นอน; แยก Page สำหรับบัญชีนักเรียน ผ่าน focused regression 3 รอบและ full gate 2 รอบ โดยไม่เปลี่ยน authorization ของ product
- แก้ ownership ของ upload root ใน profile-image QA ให้ล้างข้อมูลแล้วคง directory ของ orchestrator จน gate จบ และให้ report QA ทั้งสามชุดลบเฉพาะ PDF ที่ตนสร้างใน `finally`
- `npm run verify:release` ผ่าน exit 0: lint/typecheck, unit 232/232, migration/integration 034, release config, build 69 routes, performance และ assets; จากนั้น post-build `npm run verify:workflows` ผ่าน 16/16 ใน 283 วินาที
- ตรวจ residue หลัง gate: QA users, Q-prefixed students, high-number classrooms, calendar events, work items, incoming documents และ SDQ rounds เป็น 0; QA server ปิดและ temporary uploads เหลือ 0
- ยังไม่มี commit/push/tag/migrate production/deploy; production คง v2.7.0. ขั้นถัดไปคือ Linux/VPS candidate preflight และ coordinated database+uploads restore rehearsal ก่อนขออนุมัติ release

### 2026-10-05 — Data Health QA บนฐานแยก

- ย้าย `test:ux:data-health` จากการใช้แอดมินจริงในฐานพัฒนาเป็น fixture แอดมิน/บุคลากร/นักเรียนในฐาน `_test`; ตรวจ issue filters ของข้อมูลบุคลากรและนักเรียน, ลิงก์แก้ปัญหาไปฟอร์มและหมวดที่ถูกต้อง, และไม่แจ้งบัญชีนักเรียนที่ยังไม่จำเป็นเป็นปัญหา
- เพิ่มใน `verify:workflows`; gate ผ่าน 17/17 (exit 0, 295 วินาที) พร้อมลบ fixture และปิด QA server/upload ชั่วคราว
- งาน admin ที่ยังต้องมี workflow QA ได้แก่ CRUD ข้อมูลหลักและตั้งค่า, รีเซ็ตรหัสผ่าน, dependency guards และ Audit; Data Health ของบุคลากรจริงยังต้องให้แอดมินเลือกตำแหน่ง/หน่วยงานเอง

### 2026-10-05 — รีเซ็ตรหัสผ่านบุคลากรและ Audit

- เพิ่ม QA บนฐาน `_test` ด้วยบัญชี admin/teacher จำลอง ตรวจครูเข้าเมนู admin ไม่ได้, ฟอร์มปฏิเสธข้อมูลไม่ครบโดยไม่เปลี่ยน hash/session, รีเซ็ตรหัสผ่านสำเร็จทำให้ session เดิมใช้ต่อไม่ได้, audit บันทึกเหตุการณ์ และตัวกรอง Audit อ่านได้บนมือถือ
- ระหว่าง QA พบ redirect จาก Server Action หลัง validation บางครั้งเปลี่ยน URL แต่ `<main>` ว่าง; เปลี่ยนเป็นผลลัพธ์ inline ใน `InlineActionForm` และโหลดหน้าใหม่หลังบันทึกสำเร็จ โดยไม่เปลี่ยนนโยบายสิทธิ์หรือรหัสผ่าน
- `verify:workflows` ผ่าน 18/18 (exit 0, 321 วินาที) พร้อมปิด QA server/ลบพื้นที่อัปโหลดชั่วคราว; ยังเหลือ CRUD ข้อมูลหลัก/ตั้งค่าและ dependency guards, ข้อมูลบุคลากรจริงให้แอดมินเลือกเอง, ไม่มีการแตะ production

### 2026-10-05 — ข้อมูลหลักหน่วยงานและเสถียรภาพรอบ SDQ

- เพิ่ม QA ผ่านหน้าจอมือถือบนฐาน `_test` สำหรับแอดมินเพิ่ม/แก้/ปิดใช้หน่วยงาน ตรวจ Audit และครูถูกกั้นจากเมนูข้อมูลหลัก
- tracer แรกพบว่าหน่วยงานบันทึกในฐานแล้วแต่ปุ่มค้าง “กำลังบันทึก”; ปรับ action ไม่ revalidate server tree ระหว่างตอบกลับ และให้ฟอร์มโหลดรายการใหม่หลังยืนยันสำเร็จ
- ระหว่างรันรวม SDQ สร้างรอบสำเร็จแต่ redirect ไม่เสถียร และ QA ล้างรอบไม่ครบเมื่อยังไม่ทันเก็บ ID; ให้ action สร้าง/แก้สถานะส่งผลการนำทางให้ฟอร์ม และให้ QA ค้นรอบด้วยชื่อ fixture ก่อน cleanup. ลบ fixture เก่าที่ค้างด้วย ID/ชื่อ/เจ้าของที่ตรวจแล้วในฐาน `_test`
- `verify:workflows` ผ่าน 19/19 (exit 0, 327 วินาที), `verify:release` ผ่าน 232 unit และ migration/integration 034; ไม่เหลือบัญชี หน่วยงาน หรือรอบ SDQ จำลอง และไม่มี production write/deploy. ยังเหลือ QA ตำแหน่ง กลุ่มงาน ตั้งค่า และ dependency guards

### 2026-10-06 — ตำแหน่ง กลุ่มงาน ตั้งค่า และ guard ภาคเรียน

- ขยาย QA ข้อมูลหลักจากหน่วยงานไปที่ตำแหน่งและกลุ่มงาน ผ่านการเพิ่ม/แก้/ปิดใช้บนมือถือ พบทั้งสองฟอร์มบันทึกแล้วค้าง; เปลี่ยนให้ตอบกลับก่อนโหลดข้อมูลใหม่ตามรูปแบบที่ทดสอบผ่านกับหน่วยงาน
- QA ตั้งค่าเวลาตัดรอบ/เวลาเข้าสายและชื่อโรงเรียนพบอาการเดียวกัน; แก้เฉพาะสองฟอร์มนี้ แล้วตรวจค่าในหน้าหลังโหลดใหม่ โดยคืนค่าเดิมของฐาน `_test` ใน `finally`
- QA สร้างปีและภาคเรียนจำลอง จากนั้นลองย่อปีให้ภาคเรียนตกนอกช่วง: guard เดิมป้องกันการเปลี่ยนข้อมูลได้ แต่ข้อความเดิมกว้างเกินไป จึงเพิ่มข้อความเหตุผลเฉพาะกรณีและตรวจวันสิ้นสุดเดิมหลังโหลดหน้าใหม่
- `verify:release` ผ่าน 232 unit และ migration/integration 034; `verify:workflows` ผ่าน 19/19 (exit 0, 307 วินาที) ไม่มี fixture ค้างและไม่แตะ production. ยังเหลือทดสอบตั้งค่าวันหยุด/สร้างบัญชีผู้บริหาร และตัดสินนโยบายปิดใช้ข้อมูลหลักที่มีข้อมูลอื่นอ้างอิง

### 2026-10-06 — วันหยุด บัญชีผู้บริหาร และข้อมูลหลักที่ปิดใช้

- ผู้ใช้ตัดสินใจให้ปิดใช้ตำแหน่ง/หน่วยงาน/กลุ่มงานได้ โดยเก็บข้อมูลเก่าที่อ้างอิงไว้ และไม่ให้เลือกสำหรับรายการใหม่
- เพิ่ม QA บนฐาน `_test`: ตั้งวันหยุด, สร้างบัญชีผู้บริหารและตรวจ role, ป้องกันครูเข้าเมนู admin, คืนข้อมูลจำลองใน `finally`. ฟอร์มวันหยุด/บัญชีผู้บริหารพบอาการบันทึกแล้วปุ่มค้าง จึงให้ action ตอบกลับก่อน reload เช่นฟอร์มตั้งค่าอื่น และจำกัดชื่อวันหยุดให้ตรง varchar(150)
- Data Health เคยแจ้งตำแหน่งเก่าที่ปิดใช้ว่า “ไม่มีตำแหน่ง”; เปลี่ยนให้แยก FK ที่ยังมีอยู่จากข้อมูลที่หายจริง เพิ่ม QA แฟ้มบุคลากรที่ถือค่าตำแหน่งและหน่วยงานปิดใช้: เลือกค่าเดิมได้ แก้ข้อมูลอื่นได้ ทั้งแอดมินและเจ้าของข้อมูล แต่ค่าเก่าไม่ปรากฏเป็นตัวเลือกให้บุคลากรอื่น และ server action ตรวจสิทธิ์การคงค่าเดิม
- `verify:release` ผ่านก่อนการแก้แฟ้มบุคลากรล่าสุด; `verify:workflows` รอบแรกผ่าน 18 ชุดและล้มที่ React hydration #418 ใน `campus-reports` ครั้งเดียว รอบแยกทั้ง suite และรอบรวมซ้ำผ่าน 19/19 (333 วินาที) โดยยังไม่ทราบสาเหตุของความไม่สม่ำเสมอ ห้ามสรุปว่าแก้ error นี้แล้ว
- หลังการแก้แฟ้มบุคลากรล่าสุด targeted QA ผ่านพร้อม cleanup; หนังสือเข้า/งานเก่าที่อ้างกลุ่มงานปิดใช้แก้ข้อมูลอื่นได้โดยคงกลุ่มเดิม รายการใหม่เลือกกลุ่มที่ปิดใช้ไม่ได้ และตัวกรองงาน/คลังงาน/หนังสือเข้ายังค้นข้อมูลเก่าได้ โดย focused QA ผ่านพร้อม cleanup; ต้องรัน `verify:release` และ `verify:workflows` ใหม่อีกครั้งก่อนถือว่า candidate ผ่าน
- 6 ต.ค. หลังการแก้ชุดล่าสุด `verify:release` ผ่าน exit 0 (232 unit, migration/integration 034, build 69 routes, performance/assets) และ `verify:workflows` ผ่าน 19/19 exit 0 ใน 352 วินาที พร้อม cleanup; รอบนี้ `campus-reports` ผ่าน แต่ยังไม่ระบุสาเหตุของ hydration #418 ที่เกิดครั้งหนึ่งในรอบก่อน
- 6 ต.ค. ตรวจ Data Health บน `ncss2026_dev` แบบ read-only ตาม SQL เดียวกับหน้าเว็บ: นักเรียน active 362 คน พบ 6 คนเดียวกันขาดวันเกิด/ผู้ปกครอง/ที่อยู่ และอีก 15 คนยังไม่มีเลขที่ (ไม่ซ้อนกับ 6 คนแรก); บุคลากร active 27 แฟ้ม พบ 15 คนขาดตำแหน่งและ 19 คนขาดหน่วยงาน โดย 15 คนแรกซ้อนในกลุ่ม 19 คน. ไม่พบ issue ชนิดอื่นในคิวนี้ ณ เวลาตรวจ; ต้องให้แอดมินเลือก/เติมข้อมูลจริง ไม่เขียนทับโดยเดา และตัวเลขฐานพัฒนาไม่ใช่การยืนยันสถานะ production
- 6 ต.ค. ผู้ดูแลรัน read-only SQL บน `ncss2026_prod` migration 028: ปี active 2569, นักเรียน active 360 คน ขาดวันเกิด 6, ผู้ปกครอง 6, ที่อยู่ 6, เลขที่ 15; บุคลากร active 28 แฟ้ม ขาดตำแหน่ง 17 และหน่วยงานหลัก 19. จำนวนไม่เท่าฐานพัฒนา (362/27, ตำแหน่งขาด 15) จึงห้ามคัดลอกผลแก้ข้อมูลจาก Local ไป production โดยเดา; ยังต้องตรวจ overlap/ความพร้อมทะเบียนเรียนและบัญชีบน production ก่อนสรุปคิวจริง
- ผล read-only production รอบถัดมา: นักเรียน 6 คนเดียวกันขาดทั้งวันเกิด/ผู้ปกครอง/ที่อยู่ และไม่ซ้อนกับ 15 คนที่ไม่มีเลขที่ จึงมี 21 แฟ้มนักเรียนไม่ซ้ำ; ไม่มีนักเรียนกำลังศึกษาที่ขาดทะเบียนปี active, ทะเบียนสถานะไม่ตรง หรือบัญชีถูกล็อก. บุคลากร 17 คนขาดทั้งตำแหน่งและหน่วยงาน จึงมี 19 แฟ้มบุคลากรไม่ซ้ำที่ต้องให้แอดมินเลือกข้อมูลจริง. คิวนี้ยังไม่รวมการตรวจคำนำหน้าหลัง migration 029/031 และ integrity ครูที่ปรึกษา
- ผล dry-run แบบ read-only ของคำนำหน้า production migration 028: นักเรียน active 360 คนมี `prefix_id` ว่าง 349 และชื่อคำนำหน้าทั้ง 349 ตรงรายการ active แบบเอกลักษณ์สำหรับ migration 031; บุคลากร active 28 แฟ้มมี `prefix_id` ว่าง 17 และทั้ง 17 ตรงสำหรับ migration 029. คาดว่าไม่มีรายการต้องเลือกคำนำหน้าด้วยมือหลัง backfill หากข้อมูลไม่เปลี่ยนระหว่างนี้; ยังไม่ได้รัน migration หรือแก้ production
- ก่อนการแก้ 6 ต.ค. read-only advisor preflight บน production พบ `invalid_primary_rooms_all_years=10`: ทั้งหมดอยู่ปี 2569 คือ ม.1/1, ม.1/2, ม.2/1, ม.2/2, ม.3/1, ม.3/2, ม.3/3, ม.4/2, ม.5/1, ม.5/2; แต่ละห้องมีที่ปรึกษา 2 คนและ `is_primary=1` ทั้งคู่. ห้องปี active ทั้ง 14 ห้องมีที่ปรึกษาครบ ไม่มี inactive advisor. Migration 030 จะหยุดโดยตั้งใจจนกว่าโรงเรียนเลือกหลักคนเดียวต่อห้อง; ห้ามเลือกอัตโนมัติหรือลบที่ปรึกษาร่วม
- เทียบ read-only กับฐานพัฒนาพบทั้ง 10 ห้องมีครูหลักคนเดียวแล้ว และ `employee_code` ของตัวเลือกตรงกับคู่ครูใน production: ม.1/1 T003, ม.1/2 T005, ม.2/1 T008, ม.2/2 T010, ม.3/1 T013, ม.3/2 T016, ม.3/3 T017, ม.4/2 T020, ม.5/1 T022, ม.5/2 T025. โรงเรียนยืนยันตัวเลือกทั้ง 10 ห้องก่อน production write
- ผู้ดูแลสั่ง online MySQL backup สำเร็จ (`Result=success`, `ExecMainStatus=0`) และตรวจ SHA-256 ของ dev/prod/test dump ชุด `/opt/ncss2026/mysql/backups/automatic/20261006T154251Z` เป็น `OK` ทั้งหมด ก่อนการแก้ข้อมูล
- 6 ต.ค. ผู้ใช้อนุมัติ production write แยกต่างหาก; preflight ยืนยันห้องละ 2 คนและรหัสครูครบ 10 ห้อง. Transaction เปลี่ยนเฉพาะ `is_primary` ของที่ปรึกษารอง 10 แถว (`id` 3, 5, 8, 10, 13, 14, 17, 20, 22, 23) เป็น 0; `ROW_COUNT()=10`, ตรวจห้องทั้ง 10 แล้วยังคงมีที่ปรึกษาห้องละ 2 คนและครูหลักตามที่ยืนยันคนเดียว, `invalid_primary_rooms_all_years=0` ทั้งก่อนและหลัง `COMMIT`. ผู้ใช้ส่งผล `COMMIT` สำเร็จ; ถือว่าตัวบล็อกข้อมูลของ migration 030 ด้าน primary advisor ถูกแก้แล้ว. ยังไม่รัน migration 029–034 หรือ deploy; ก่อน deploy ต้องทำ coordinated DB+uploads snapshot ใหม่
- 6–7 ต.ค. ทำ coordinated snapshot หลังแก้ primary advisor ขณะหยุดแอป แล้วเปิดเว็บกลับและยืนยัน health/maintenance ปกติ. กู้ฐานจาก snapshot ไป `ncss2026_restore_20261006_test` และ uploads ไปโฟลเดอร์แยก; import ผ่าน, ตาราง 64/64 ผ่าน CHECK TABLE, ข้อมูลนักเรียน 362 และผู้ใช้ 28. รัน candidate migration 029–034 จาก Local ผ่าน tunnel โดยบังคับบัญชี/ชื่อฐานทดสอบ; ผ่านและรันซ้ำไม่เพิ่มรายการ, integration ผ่าน, หลังอัปเกรด CHECK TABLE 65/65, advisor invalid 0, index/check constraint ครบ. ไฟล์ uploads ที่กู้คืน 1 ไฟล์มี SHA-256 ตรงกับสมาชิกใน archive. นี่เป็น restore/upgrade rehearsal บนฐาน VPS แต่ Node runner ยังทำงานบน Local ไม่ใช่ candidate Linux build; production ยังเป็น v2.7.0/migration 028 และยังไม่ได้อนุมัติ release

- Domain: ระบบสารสนเทศโรงเรียน — นักเรียน บุคลากร ห้องเรียน งานประจำวัน และรายงาน
- Standing preference: Local-first, ทำทีละรายการ, ผู้ใช้ยืนยันก่อน deploy
- ห้ามเดาข้อมูลจริงจากข้อมูล legacy ที่กำกวม
- ขอบเขตอนาคตที่พักไว้: ทะเบียนหนังสือรับ การเกษียนหนังสือของรองผู้อำนวยการ/ผู้อำนวยการ เอกสารดิจิทัลและลายเซ็นตามขั้นตอนราชการ เพื่อลดกระดาษ รายละเอียดจะออกแบบหลังระบบปัจจุบันผ่าน release acceptance
- ฟีเจอร์หนังสือเข้าปัจจุบันยังอยู่ในขอบเขต QA แต่ห้ามถือว่าเท่ากับ workflow เกษียนและลงลายเซ็นดิจิทัลในอนาคต

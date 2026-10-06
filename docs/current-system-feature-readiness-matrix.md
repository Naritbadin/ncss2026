# Current System Feature Readiness Matrix

วันที่ตรวจเริ่มต้น: 22 กันยายน 2569; อัปเดตหลักฐาน QA ล่าสุด: 7 ตุลาคม 2569
ฐานอ้างอิง: โค้ดหลัง v2.7.0 รวมงานแก้ครูที่ปรึกษาหลายคนและข้อความผิดพลาดแฟ้มบุคลากรที่ยังไม่ได้ deploy

## วิธีอ่านสถานะ

- ready — มีเส้นทางใช้งาน สิทธิ์ และหลักฐานทดสอบเพียงพอสำหรับรอบ acceptance
- needs-data — ตัวฟีเจอร์มีแล้ว แต่ข้อมูลจริง/ข้อมูลเดิมยังต้องตรวจหรือแก้
- needs-test — มีโค้ดและหน้าใช้งาน แต่ยังขาด regression หรือ role-aware workflow ที่ยืนยันผลก่อน/หลัง
- needs-fix — พบช่องว่างที่ต้องแก้ก่อน release acceptance
- deferred — ตั้งใจพักไว้นอกรอบปัจจุบัน

## ภาพรวมที่ตรวจพบ

- 68 หน้า, 21 route handlers และ 96 exported server actions
- migration 34 รุ่น ครอบคลุมฐาน SIS, auth, attendance, calendar, SDQ, student-care, DMC, announcements, profile images, work management และ activity attendance
- release gate แยกเป็น `verify:release` (static/unit/integration/build) และ `verify:workflows` (browser workflow 19 ชุดบนฐาน `_test` และ storage ชั่วคราว) เพื่อไม่ให้ build ชนกับ preview server
- QA prepared features เดิมทั้งสี่ชุดย้ายจากฐาน `_dev` ไปใช้ fixture ในฐาน `_test`, ผูก package scripts และผ่านแล้ว: calendar workflow, campus reports, campus workspace และ predeploy regressions
- กระบวนการเปลี่ยนปีการศึกษาผ่าน regression ครบ prepare → rollback dependencies → promote ซ้ำ → stale-state guard → activate → ย้ายห้องรายคน → อ่านประวัติข้ามปี

## Matrix

| โมดูล | เจ้าของ/บทบาท | อ่าน/เขียนหลัก | ความเสี่ยง | หลักฐานปัจจุบัน | สถานะ | งานถัดไป |
|---|---|---|---|---|---|---|
| Login, session, จดจำการเข้าสู่ระบบ, PWA | ทุกบทบาท | session cookie, users, student_accounts | สูง | session/login unit, PWA lifecycle QA, route guard tests | ready | รัน PWA/role QA ใน release gate |
| สิทธิ์และเมนูตามบทบาท | admin, executive, teacher, trainee, student | route guards และ navigation | สูง | route/staff/student navigation tests, qa-ui-roles, trainee QA | ready | เพิ่ม QA scripts เข้า release checklist |
| หน้าแรก admin/executive/teacher | staff ตามบทบาท | attendance, work, calendar, summaries | กลาง | role-aware UI QA และผู้ใช้ทดสอบจริงหลายรอบ | ready | smoke test ทุกบทบาทก่อน release |
| ข้อมูลนักเรียนและผู้ปกครอง | admin เขียน; executive/teacher/trainee อ่านตามสิทธิ์; student แก้ตนเองบางส่วน | students, addresses, parents, mappings | สูง | validation/access/parent tests; DMC tests; 6 ต.ค. ผล read-only จาก production migration 028 มีนักเรียน active 360 คน ขาดวันเกิด/ผู้ปกครอง/ที่อยู่ประเภทละ 6 คน และเลขที่ 15 คน; ฐานพัฒนามี 362 คน | needs-data | ใช้ Local ซ้อมวิธีแก้; ให้แอดมินเติมข้อมูลจริงบน production หลังฟีเจอร์ Data Health ถูก deploy; ไม่เดาค่าหรือคัดลอกข้อมูลจากฐานพัฒนา |
| บัญชีนักเรียนและการเข้าพอร์ทัล | admin จัดการ; student ใช้งาน | student_accounts, enrollment readiness | สูง | portal access tests และหน้า admin | needs-data | ตรวจนักเรียนไม่มีบัญชี/บัญชีล็อก/enrollment ไม่พร้อม |
| บุคลากรและแฟ้มข้อมูล | admin จัดการ; บุคลากรแก้ตนเอง | users, teachers, departments, positions | สูง | form tests, qa-people-admin, Data Health แยกสาเหตุ/ลิงก์ตรง และ migration 029 เติมคำนำหน้าแบบ exact match; 6 ต.ค. ผล read-only จาก production migration 028 มี 28 แฟ้ม active ขาดตำแหน่ง 17 และหน่วยงานหลัก 19 (ฐานพัฒนา 15/19) | needs-data | ใช้ Local ซ้อมวิธีแก้; ให้แอดมินเลือกตำแหน่ง/หน่วยงานจริงบน production หลัง deploy; ไม่อนุมานจากชื่อเดิม |
| ห้องเรียนและครูที่ปรึกษาหลายคน | admin จัดการ; ครูใช้ห้องตนเอง | classrooms, classroom_advisors | สูง | หน้าจัดการจากมุมห้อง, QA เพิ่ม/ถอด/ย้าย/เลื่อน primary, audit/mobile ผ่านฐานพัฒนาและฐานทดสอบ; 6 ต.ค. โรงเรียนยืนยันครูหลัก 10 ห้อง, สำรองฐานและแก้ production เฉพาะ `is_primary` ของที่ปรึกษารอง 10 แถว, ตรวจหลัง commit ว่า `invalid_primary_rooms_all_years=0` | ready | ก่อน deploy ทำ coordinated DB+uploads snapshot และหลัง migration 030 ตรวจ constraint กับห้องทั้ง 10 ซ้ำ; ระหว่างรอ deploy งดเปลี่ยนที่ปรึกษาของห้องเหล่านี้ |
| ปีการศึกษาและการเลื่อนชั้น | admin | academic_years, terms, classrooms, enrollments, statuses | วิกฤต | UI เตรียม/ย้อนกลับ/เลื่อนซ้ำ/เปิดปี/จบ ม.6/session/สิทธิ์ครูครบ 4 actions ผ่าน desktop/mobile บน test DB; ย้ายห้องรายคนหลังเปิดปี; รายงาน/CSV/SDQ/care/PDF/print ปีเก่า; rollback dependencies, stale-state guard และ release regression ผ่าน 5 ต.ค. | ready | ทำ coordinated backup/restore rehearsal ของ candidate ก่อน deploy |
| วงจรชีวิตนักเรียน | admin | admit, transfer, withdraw, return, graduate, account state | วิกฤต | integration/history/reports, UI รับเข้า/ทุกสถานะ, กลับเข้าเรียนพร้อมห้อง/เลขที่ใหม่ และ CSV/DMC lifecycle guards ผ่าน desktop/mobile; ผ่าน workflow gate ร่วมกับปีการศึกษา 5 ต.ค. | ready | smoke test หลัง deploy โดยไม่เปลี่ยนข้อมูลจริง |
| เช็กชื่อนักเรียนและรายงานการมาเรียน | admin/teacher/trainee เขียน; executive อ่าน | sessions, records, reports, CSV/PDF | สูง | unit/role UI/user acceptance; 2 ต.ค. หน้าจอ desktop/mobile, CSV/PDF/print ข้ามปีและสิทธิ์ admin/executive/advisor/trainee/outside-room/student/anonymous ผ่านบนฐาน test | ready | รัน `test:ux:cross-year-reports` ซ้ำใน release gate |
| ลงเวลาบุคลากรและการตรวจสอบ | staff ลงเวลา; admin ตรวจ; executive อ่าน | teacher_attendance, verification | สูง | unit/workflow/user acceptance; 2 ต.ค. PDF 27 คน/2 หน้า ลำดับ 26–27 ไม่มีเลขในแถวว่าง เรียง 07:10 ก่อน 08:30 และสิทธิ์ PDF/CSV ตามบทบาทผ่าน | ready | รัน `test:ux:report-exports` และตรวจ cutoff/exception อีกครั้ง |
| SDQ นักเรียน/ครู/ผู้บริหาร | student/teacher/trainee เขียน; admin จัดรอบ; executive อ่าน | rounds, assessments, reports | สูง | 1 ต.ค.: UI workflow เปิด/ปิดรอบ นักเรียน/ผู้ปกครอง/ครู/trainee ประเมิน รายงาน executive, ครูต่างห้องถูกกั้น, admin void+audit และนักเรียนส่งใหม่ผ่าน | ready | รัน `test:ux:sdq-workflow` ซ้ำใน release gate |
| Student-care/สุขภาพ/เยี่ยมบ้าน/ช่วยเหลือ | ครูที่ปรึกษาเขียน; admin จัดการ; executive อ่านทั้งหมด | health, home visits, support cases | สูงมาก | 1 ต.ค.: full UI CRUD ผ่าน desktop/mobile; admin แก้ไข/soft-delete/restore/audit ผ่าน; ครูและนักศึกษาฝึกสอนเขียนเฉพาะห้องที่ปรึกษา; executive อ่านอย่างเดียวและนักเรียนถูกกั้นทั้งหน้า/Server Action | ready | รัน `test:ux:student-care` ซ้ำใน release gate |
| DMC และนำเข้า/ส่งออก | admin | student/staff import, authoritative overwrite, CSV | วิกฤต | CSV นักเรียน/บุคลากรและ DMC Excel ผ่าน UI desktop/mobile — preview → commit → cleanup, identity/lifecycle/session guards, trainee, password/optional preservation, prefix consistency, ส่งออก/สิทธิ์ และ workflow gate ร่วมปีการศึกษาผ่าน 5 ต.ค. | ready | เก็บไฟล์ต้นฉบับจริงและสำรองก่อน import รอบ production |
| ปฏิทินและประกาศ popup | admin/executive จัดการ; ทุกคนอ่าน | events, ranges, announcements, dismissals | กลาง | unit tests; 2 ต.ค. calendar QA ฐาน test ผ่านช่วงหลายวัน วันละหลายรายการ งานเชื่อมปฏิทิน นำทางเดือน ฟอร์มวันที่ และมุมมองนักเรียนทั้ง 390/1440 px | ready | รัน `test:ux:calendar-workflow` และ `test:ux:predeploy-regressions` ใน release gate |
| งานและกลุ่มงาน | admin/executive สร้าง; ผู้รับผิดชอบอ่าน/อัปเดต | work_items, groups, assignees, archive | สูง | work unit + qa-work-management | ready | รัน QA พร้อมไฟล์แนบก่อน release |
| หนังสือเข้าปัจจุบันและไฟล์แนบ | admin/executive สร้าง; ผู้รับผิดชอบอ่าน | incoming_documents, assignees, attachments | สูงมาก | access/quota/storage/unit + incoming file QA | ready | ตรวจ backup/restore uploads คู่ฐานข้อมูล |
| รูปนักเรียน/บุคลากรและ storage | เจ้าของ/admin อัปโหลด; ครู/นักศึกษาฝึกสอนแก้รูปนักเรียนในห้องที่ปรึกษา; ผู้มีสิทธิ์อ่าน | uploads, metadata, health endpoint | สูง | 2 ต.ค.: UI อัปโหลดรูปตนเองและ API CRUD ผ่านบนฐาน test/พื้นที่ชั่วคราว; ตรวจ admin/advisor/trainee/outside/executive/inactive/student/anonymous, ชนิด–signature–5 MB, WebP 480×480, replace/delete, audit, orphan scan, storage health และ cleanup ศูนย์ | ready | รัน `test:ux:profile-images` ใน release gate และคง backup/restore uploads คู่ฐานข้อมูล |
| รายงาน PDF/CSV/print | ตามบทบาทของข้อมูล | attendance, staff, SDQ exports | สูง | 2 ต.ค. PDF บุคลากรรายวัน/รายเดือน/รายบุคคล, PDF นักเรียนครบ 4 route, CSV บุคลากร/นักเรียน/SDQ, print, ข้อมูลหลายหน้า/ข้ามปี, BOM, visual render และสิทธิ์ 7 กลุ่มผ่าน | ready | รัน `test:ux:report-exports`, `test:ux:cross-year-reports` และ `test:ux:sdq-workflow` ใน release gate |
| ข้อมูลหลัก/ตั้งค่า/รหัสผ่าน/audit/data-health | admin | master data, school settings, audit logs | สูง | 6 ต.ค. QA มือถือบนฐาน `_test` ผ่านเพิ่ม–แก้–ปิดใช้หน่วยงาน/ตำแหน่ง/กลุ่มงาน, บันทึกเวลา/ข้อมูลโรงเรียน/วันหยุด, สร้างบัญชีผู้บริหารและสิทธิ์, Audit, guard ภาคเรียน; Data Health ไม่ตีตำแหน่งเก่าที่ปิดใช้ว่าข้อมูลหาย; แฟ้มบุคลากร/โปรไฟล์ตนเองและหนังสือเข้า/งานเก่าคงค่าเก่าที่ปิดใช้ได้ โดยรายการใหม่เลือกได้เฉพาะค่าที่ active; ตัวกรองงานเก่ารองรับกลุ่มงานปิดใช้ | needs-test | gate หลังแก้ล่าสุดผ่านทั้งคู่แล้ว; ให้ผู้ใช้ลองขั้นตอนสำคัญใน Local และติดตาม React hydration #418 ที่เคยเกิดเป็นครั้งคราว |
| Health, maintenance, backup, release | ผู้ดูแลระบบ | health/storage, timers, DB+uploads snapshot | วิกฤต | backup script executable ใน Git; deploy/rollback reload systemd ก่อน restart; `verify:release` ผ่าน (232 unit, migration/integration 034, build 69 routes) และ `verify:workflows` ผ่าน 19/19; 6–7 ต.ค. coordinated snapshot, กู้ DB/ไฟล์แยก, ตรวจ SHA-256 ไฟล์, upgrade 028→034 กับฐานกู้คืน, integration และ CHECK TABLE ผ่าน; VPS ยืนยัน Nginx 60 MB, `NODE_ENV=production` และ fallback uploads ที่ shared path | needs-test | final diff/Local acceptance และแผน migration ระหว่าง maintenance; candidate migration ยังรันจาก Local ผ่าน tunnel ไม่ใช่บน VPS Linux; ตรวจ build และ authenticated smoke หลัง deploy |
| ทะเบียนหนังสือรับ–เกษียน–ลายเซ็นดิจิทัลตามราชการ | อนาคต | workflow เอกสารราชการและลายเซ็น | วิกฤต | ยังไม่ออกแบบ domain/workflow | deferred | เริ่มหลังระบบปัจจุบันผ่าน release acceptance |

## ช่องว่างที่ต้องปิดก่อนถือว่าระบบปัจจุบันสมบูรณ์

1. ทำ Data Health ของนักเรียนและบุคลากรให้ค้นและแก้รายการจริงได้
2. ~~ทำ integrity ของครูที่ปรึกษาหลายคนและหน้าจัดการจากมุมห้อง~~ — ผ่าน constraint/UI/QA และ release gate
3. ~~สร้าง test fixture สำหรับเปลี่ยนปีการศึกษาและวงจรชีวิตนักเรียน~~ — ผ่าน workflow gate วันที่ 5 ต.ค. 2569
4. ~~เติม role-aware CRUD QA ให้ SDQ, student-care, import และ profile images~~ — ผ่าน Local/test ช่วง 29 ก.ย.–2 ต.ค. 2569
5. ~~ตรวจรายงาน PDF/CSV ด้วยข้อมูลหลายหน้าและสิทธิ์ทุกบทบาท~~ — ผ่าน Local/test วันที่ 2 ต.ค. 2569
6. ~~ตรวจ prepared features ทั้งสี่ QA scripts ที่ยังไม่ถูกผูกกับคำสั่ง~~ — ย้ายเป็น isolated test fixtures, ผูก package scripts และผ่านวันที่ 2 ต.ค. 2569
7. ~~สร้าง release gate ที่รัน unit/integration/build ควบคู่ workflow QA โดยไม่ยิง production~~ — `verify:release` + `verify:workflows` ผ่านตามลำดับวันที่ 5 ต.ค. 2569

## ลำดับดำเนินการที่แนะนำ

1. staff-data-quality
2. advisor-room-management → advisor-integrity
3. staff-form-recovery
4. student-data-quality
5. academic-year-transition → student-lifecycle
6. student-services
7. critical-workflow-qa และ prepared-feature-review
8. release-reliability → release-acceptance

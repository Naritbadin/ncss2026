# UX/UI Release Candidate Checklist

เอกสารนี้เป็น gate ของ Milestone 6 สำหรับทดสอบ branch UX/UI บน local เท่านั้น การผ่าน checklist นี้ **ไม่ใช่** การอนุมัติ merge, tag หรือ deploy VPS การอนุมัติ production ต้องเกิดเป็นคำสั่งแยกหลังสรุปผลทั้งหมดแล้ว

## 1. เตรียม local

- ใช้ฐาน `ncss2026_dev` ผ่าน SSH tunnel ที่ `127.0.0.1:13306`; ห้ามชี้ `DATABASE_URL` ไป `ncss2026_prod`
- ตรวจว่า `http://127.0.0.1:3000/api/health` ตอบ `"ok":true`
- ใช้บัญชีทดสอบครบ 4 บทบาท: ผู้บริหาร, ครู, ผู้ดูแลระบบ/ธุรการ และนักเรียนที่มี active enrollment
- ห้ามใช้ import commit, reset, cleanup หรือ mutation จำนวนมากระหว่าง usability session

## 2. Responsive และ accessibility evidence

รันจาก PowerShell ขณะที่ local app ทำงาน:

```powershell
$env:QA_CAPTURE = "1"
$env:QA_RELEASE_MATRIX = "1"
npm run test:ux:roles
Remove-Item Env:QA_CAPTURE, Env:QA_RELEASE_MATRIX
```

Release matrix ตรวจทุก route ที่ประกาศไว้สำหรับแต่ละบทบาทที่ 1280×900 และตรวจ workflow หลักของแต่ละบทบาทซ้ำที่ 390×844, 768×1024 และ 1440×1000 พร้อม authorization probe, horizontal overflow, browser error และ axe WCAG A/AA ระดับ serious/critical หากต้องการ Cartesian QA ทุก route ที่ทั้ง 4 ขนาด ให้รันโดยไม่กำหนด `QA_RELEASE_MATRIX` ผลแต่ละรอบอยู่ใน directory ใหม่ใต้ `%TEMP%\ncss2026-ui-role-qa\<timestamp>`:

- `report.json` — route, role, viewport, เวลา และผลผ่าน/ไม่ผ่าน
- `*-passed.png` — ภาพหลักฐานเมื่อเปิด `QA_CAPTURE=1`
- ภาพที่ไม่มี `-passed` — หลักฐานของ route ที่ล้มเหลว

ภาพอาจมีข้อมูลส่วนบุคคลจากฐาน dev จึงห้าม commit, upload สาธารณะ หรือส่งต่อโดยไม่ปกปิดข้อมูล

## 3. Local usability session

ให้ผู้ทดสอบทำงานด้วยตนเองโดยไม่บอกตำแหน่งปุ่มก่อน เริ่มจาก 390px สำหรับครู/นักเรียน และ 1280px สำหรับผู้บริหาร/ธุรการ จากนั้นตรวจหน้าสำคัญซ้ำที่ 768px และ 1440px

| บทบาท | งานที่ต้องทำ | ผ่านเมื่อ |
| --- | --- | --- |
| ผู้บริหาร | เปิดหน้าแรกและบอกเรื่องที่ต้องติดตามวันนี้ภายใน 30 วินาที | เข้าใจลำดับความเร่งด่วนและเปิดรายงานที่เกี่ยวข้องได้ |
| ผู้บริหาร | หาห้อง/บุคคลที่ผิดปกติจาก attendance, staff, information และ SDQ | ใช้ filter/search/view, เปิด drill-down, ย้อนกลับโดย state ไม่หาย และ export ได้ขอบเขตเดียวกับหน้าจอ |
| ครู | เช็กชื่อหนึ่งห้องบนจอ 390px ตั้งแต่ค้นหานักเรียน เปลี่ยนสถานะ จนถึงยืนยันยอด | แตะง่าย, เห็นจำนวนที่แก้/ความครบถ้วน และเข้าใจว่าจะเกิดอะไรเมื่อบันทึก |
| ธุรการ | ค้นหานักเรียนหรือบุคลากร เปิดรายละเอียด แล้วกลับรายการ | คำค้นหา/ตัวกรองเดิมยังอยู่และไม่ต้องเริ่มใหม่ |
| ธุรการ | preview ไฟล์นำเข้าโดยไม่ commit และตรวจรายการเพิ่ม/อัปเดต/ข้าม/error | รู้ขั้นตอนปัจจุบัน, รู้ว่าต้องแก้แถวใด และค่าที่กรอกไม่หายเมื่อ validation ล้มเหลว |
| นักเรียน | อ่านหน้าแรก, attendance, SDQ และข้อมูลครอบครัวใน profile บนจอ 390px | ข้อความไม่บีบ, ไม่เห็นข้อมูลบุคคลอื่น และเข้าใจสถานะแต่ละรายการ |
| นักเรียน | แก้ข้อมูลที่อนุญาตหนึ่งรายการ แล้วทดสอบกรอกเลขบัตรผิด | บันทึกสำเร็จมี feedback; กรณีผิดชี้หมวด/สาเหตุและไม่ล้างค่าที่กรอก |

บันทึกผลแต่ละงานเป็น `ผ่าน / ติดขัด / blocker` พร้อม route, viewport, สิ่งที่ผู้ทดสอบพยายามทำ และข้อความหรือภาพที่เห็น แก้เฉพาะ blocker หรือปัญหาความเข้าใจก่อน freeze release candidate

## 4. Acceptance ของ Milestone 0–5

- [x] Milestone 0: โลโก้กลับหน้าแรกและ profile responsive
- [x] Milestone 1: executive today-first dashboard
- [x] Milestone 2: dense reports, drill-down, filters และ scoped export
- [x] Milestone 3: teacher mobile attendance workflow
- [x] Milestone 4: admin people/import workflow
- [x] Milestone 5: student self-service workflow
- [ ] Milestone 6: usability session ทุกบทบาทไม่มี blocker

เครื่องหมายของ Milestone 0–5 อ้างอิงการทดสอบ local ที่ผู้ใช้ยืนยันระหว่างการพัฒนา ส่วน Milestone 6 จะปิดได้เมื่อรายการในเอกสารนี้ครบ

## 5. Automated release gate

- [ ] `npm run verify` ผ่าน; integration ต้องรันจริงกับ `ncss2026_test` หรือระบุชัดว่า skipped
- [x] release matrix ผ่านทุกบทบาท โดยตรวจทุก route ที่ 1280px และ workflow ตัวแทนที่ 390/768/1440; `report.json` มี `failed: 0`
- [x] interaction QA ของ homeroom, import, people return และ student profile ผ่าน
- [x] Impeccable detector ไม่มี finding ที่ยังไม่ได้ตัดสินหรือยกเว้นพร้อมเหตุผล
- [x] code review สองแกน Standards และ Spec ไม่มี P1/P2 ที่เป็น code defect คงเหลือ
- [ ] GitHub Actions เริ่ม job จริงและผ่าน ไม่ใช่ `Startup failure`

รัน interaction QA แยกเป็นรอบสั้นเพื่อจำลองการใช้งานและความผิดพลาดโดยไม่ commit ข้อมูล:

```powershell
$env:QA_ROLE = "teacher"; $env:QA_ROUTE = "/homeroom"; $env:QA_HOMEROOM_DRAFT = "1"; npm run test:ux:roles
$env:QA_HOMEROOM_FAILURE = "1"; npm run test:ux:roles
Remove-Item Env:QA_HOMEROOM_DRAFT, Env:QA_HOMEROOM_FAILURE

$env:QA_ROLE = "admin"; $env:QA_ROUTE = "/admin/import-export"; $env:QA_IMPORT_PREVIEW = "1"; npm run test:ux:roles
$env:QA_ROUTE = "/admin/people"; $env:QA_PEOPLE_RETURN = "1"; npm run test:ux:roles
Remove-Item Env:QA_IMPORT_PREVIEW, Env:QA_PEOPLE_RETURN

$env:QA_ROLE = "student"; $env:QA_ROUTE = "/student/profile"; $env:QA_STUDENT_PROFILE = "1"; npm run test:ux:roles
$env:QA_STUDENT_PROFILE_SAVE = "1"; Remove-Item Env:QA_STUDENT_PROFILE; npm run test:ux:roles
Remove-Item Env:QA_ROLE, Env:QA_ROUTE, Env:QA_STUDENT_PROFILE_SAVE
```

ก่อนรัน `npm run verify` ให้หยุด dev server เพื่อให้ `next build` และ performance budget อ่าน production build ที่สมบูรณ์ ไม่ใช่ `.next` จาก dev server

หลักฐานรอบ agent วันที่ 14 สิงหาคม 2569:

- production-mode release matrix ผ่าน 149/149 checks: responsive workflow 390/768/1280/1440, route coverage ที่ 1280 และ authorization redirects 10 เส้นทาง
- interaction QA ผ่าน 20/20 checks: homeroom draft/network recovery, import preview, people return และ student profile validation
- unit tests ผ่าน 113/113, migration manifest 19 รายการ, build และ performance budget 60 routes ผ่าน
- `npm run verify` ผ่านโดย integration ถูกระบุว่า `skipped` เพราะยังไม่มี `INTEGRATION_DATABASE_URL`; การทดลองใช้ credential `ncss_dev` กับ `ncss2026_test` ถูกฐานข้อมูลปฏิเสธตามสิทธิ์ จึงยังต้องจัด test-only credential ก่อนปิด release gate

## 6. Production gate หลัง local ผ่าน

Release candidate ชุดนี้ไม่มี migration ใหม่หลัง `019_dmc_student_enrichment`; ก่อน deploy ให้รัน migration check และคาดว่า 001–019 ถูก `skipped` ทั้งหมด หาก manifest หรือผลจริงต่างจากนี้ให้หยุดก่อน deploy

- [ ] สั่ง backup ใหม่และตรวจ `Result=success`, `ExecMainStatus=0`, SHA-256 และ `gzip -t`
- [ ] บันทึก tag ปัจจุบันจาก `sudo readlink -f /opt/ncss2026/current` เพื่อใช้เป็น rollback target
- [ ] เปิด maintenance เฉพาะเมื่อมีงานเสี่ยงต่อฐานข้อมูล
- [ ] merge และ tag หลังผู้ใช้อนุมัติแยกต่างหาก
- [ ] deploy tag ด้วย `sudo ncss-deploy <new-tag>`
- [ ] ตรวจ service, current symlink, local/public health, login 4 บทบาท และ `/admin/data-health`
- [ ] ตรวจ backup/maintenance timers

หากโค้ดใหม่มีปัญหาแต่ฐานข้อมูลไม่ได้เปลี่ยน ให้ rollback ด้วย tag ที่บันทึกไว้:

```bash
sudo /opt/ncss2026/current/scripts/rollback-vps.sh <previous-tag>
```

คำสั่งจะยืนยันว่า release เป้าหมายมีอยู่, ใช้ deploy lock เดียวกัน, สลับ symlink, restart และตรวจ health ถ้า rollback ไม่ healthy จะคืน release เดิมโดยอัตโนมัติ คำสั่งนี้ไม่ย้อนข้อมูลหรือ schema ฐานข้อมูล

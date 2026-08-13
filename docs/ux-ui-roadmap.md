# NCSS 2026 UX/UI Roadmap

เป้าหมายคือทำให้ระบบดูน่าเชื่อถือแบบผลิตภัณฑ์มืออาชีพ และทำให้งานจริงของผู้บริหาร ครู ธุรการ และนักเรียนเร็วขึ้น โดยไม่เพิ่มการตกแต่งที่รบกวนการอ่านข้อมูล

## หลักการออกแบบที่ใช้ร่วมกัน

1. **งานสำคัญมาก่อนข้อมูลทั้งหมด** — ทุกหน้าตอบให้ได้ว่าผู้ใช้ต้องรู้อะไรและทำอะไรต่อ ก่อนแสดงรายละเอียดจำนวนมาก
2. **ภาพรวม → ข้อยกเว้น → รายละเอียด** — เริ่มจากสถานะหรือเรื่องที่ผิดปกติ แล้วค่อยเปิดรายห้อง รายคน หรือรายการดิบ
3. **ตารางเป็นเครื่องมือตรวจสอบ ไม่ใช่กำแพงตัวเลข** — มี summary, filter, sort, sticky context และ drill-down; บนโทรศัพท์ใช้รายการหรือการ์ดแทนการย่อตารางจนอ่านไม่ได้
4. **ภาษาภาพเดียวกันทั้งระบบ** — ใช้ typography, spacing, สีสถานะ, card, button, filter, form และ feedback จากชุด pattern กลาง
5. **สีต้องมีความหมาย** — ใช้สีแบรนด์กับ action/ตำแหน่งปัจจุบัน และใช้เขียว เหลือง แดงเฉพาะสถานะ พร้อมข้อความหรือไอคอน ไม่สื่อด้วยสีอย่างเดียว
6. **ทุก milestone เป็น vertical slice** — ปรับหนึ่งงานจริงตั้งแต่หน้าแรกถึงรายละเอียด พร้อม responsive, keyboard, loading, empty, error และ success ในรอบเดียว
7. **Local first** — พัฒนาและทดสอบที่ local เท่านั้นจนกว่าผู้ใช้จะยืนยัน; ห้าม merge, tag หรือ deploy VPS ก่อนผ่าน release gate

## รายการที่ควรปรับทั้งระบบ

1. **Navigation และตำแหน่งปัจจุบัน**
   - โลโก้และชื่อโรงเรียนกดกลับหน้าแรกตามบทบาท
   - เมนู active ชัด, ชื่อหมวดตรงกับงาน, ลดเมนูซ้ำ และมี breadcrumb เฉพาะหน้าลึก
   - มือถือมี action ที่ใช้บ่อยและเมนูทั้งหมดโดยไม่แย่งพื้นที่เนื้อหา
2. **Visual hierarchy**
   - กำหนดระดับ page title, section title, metric, label และ helper text ให้คงที่
   - ใช้ความกว้างเนื้อหา ระยะห่าง เส้นขอบ และพื้นผิวให้สม่ำเสมอ; ลดกล่องซ้อนหลายชั้น
   - ใช้ตัวเลขแบบ `tabular-nums` และจัดแนวตัวเลขเพื่อเทียบค่าได้เร็ว
3. **Dashboard ที่นำไปตัดสินใจได้**
   - แสดงเรื่องที่ต้องติดตามวันนี้ก่อน KPI ทั่วไป
   - เทียบกับวันก่อน/เดือนก่อนเมื่อการเปรียบเทียบช่วยตัดสินใจ
   - ทุก card ที่ต้องทำงานกดไปยังรายการที่กรองแล้วได้
4. **ตารางและข้อมูลจำนวนมาก**
   - แสดง summary 3–5 ค่า, filter chips และ “จัดอันดับตามสิ่งผิดปกติ” ก่อนตารางเต็ม
   - หัวตารางและคอลัมน์ตัวตนคงที่เมื่อเลื่อน, ซ่อนคอลัมน์รอง และเปิดรายละเอียดเมื่อจำเป็น
   - แยกปุ่มส่งออกออกจากงานอ่านหน้าจอ; mobile เปลี่ยนแต่ละแถวเป็นการ์ดสรุป
5. **แบบฟอร์มและ workflow**
   - แบ่งเป็นกลุ่มตามภาษาของผู้ใช้, มีตัวอย่าง/คำอธิบายตรงจุด และสรุป error ที่พา focus ไปช่องผิด
   - action หลักเด่นเพียงหนึ่งรายการ, action เสี่ยงแยกชัด, ป้องกันกดซ้ำ และรักษาข้อมูลเมื่อเกิด error
   - workflow ยาวมี step/progress และหน้าสรุปก่อนยืนยัน
6. **สถานะของระบบ**
   - ทุกหน้ามี loading skeleton, empty state ที่บอกทางไปต่อ, error ที่กู้คืนได้ และ success feedback ที่ชัด
   - ไม่มีหน้าว่างหรือข้อความเทคนิคที่ผู้ใช้ต้องตีความเอง
7. **Responsive และ accessibility**
   - ตรวจ 390, 768, 1280 และ 1440 พิกเซลโดยไม่มี horizontal overflow หรือข้อความไทยแตกทีละตัวอักษร
   - touch target อย่างน้อย 44px, ใช้ keyboard ได้ครบ, focus มองเห็น, contrast ระดับ WCAG AA และมี accessible name
8. **ความเร็วและความมั่นใจ**
   - โหลด chart/table เฉพาะเมื่อจำเป็น, ใช้ skeleton ที่ไม่ทำให้ layout กระโดด และรักษา performance budget
   - แสดงวันที่/ขอบเขตข้อมูล/ตัวกรองปัจจุบันชัด เพื่อไม่ให้ผู้ใช้ตัดสินใจจากบริบทผิด

## ลำดับการพัฒนาแบบ vertical slice

### Milestone 0 — Foundation fix และทางกลับหน้าแรก (ผ่านการทดสอบ local)

หน้าที่แตะ: shell ของ staff/student และ `/student/profile`

พัฒนา:

- เพิ่มโลโก้ที่กดกลับหน้าแรกตามบทบาททั้ง desktop/mobile
- รวมกติกา role → home route ไว้จุดเดียวให้ login, redirect และโลโก้ใช้ค่าเดียวกัน
- แก้ definition list ของที่อยู่/ผู้ปกครองไม่ให้ grid ซ้อนบีบชื่อภาษาไทย

เกณฑ์รับงาน:

- โลโก้ staff/admin ไป `/teacher`, executive ไป `/executive`, student ไป `/student`
- ใช้ Tab แล้วเห็น focus และกด Enter เพื่อกลับหน้าแรกได้
- `/student/profile` ที่ 390/768/1280/1440 ไม่มีข้อความแตกทีละตัวและไม่มี horizontal overflow
- lint, typecheck, unit tests, build และ asset checks ผ่าน

### Milestone 1 — Executive daily command center (ผ่านการทดสอบ local)

Scenario: ผู้บริหารเปิดระบบและรู้ภายใน 30 วินาทีว่าวันนี้ต้องติดตามอะไร แล้วเปิดห้องหรือรายงานที่เกี่ยวข้องได้

หน้าที่ปรับ: `/executive`, `/reports/attendance`, `/reports/staff` และ drill-down ที่เกี่ยวข้อง

พัฒนา:

- วาง “ห้องยังไม่เช็กชื่อ / นักเรียนขาด / นักเรียนสาย / บุคลากรยังไม่ลงหรือขาด” ไว้ส่วนแรก
- ทำ priority list เรียงความเร่งด่วน พร้อม CTA ไปยังรายการที่กรองแล้ว
- ลด KPI ที่ซ้ำ, เพิ่มการเทียบช่วงเวลาเฉพาะจุดที่ช่วยตัดสินใจ และทำ chart ให้มีคำอธิบาย/ตารางสำรอง
- ปรับ mobile เป็นรายการสั้นก่อนกราฟและตาราง

เกณฑ์รับงาน:

- ผู้บริหารหาเรื่องผิดปกติสูงสุดและเปิดรายละเอียดได้ภายใน 3 action
- จำนวน “ขาด” และ “สาย” อยู่ในสัญญาณเตือน ไม่ถูกซ่อนในยอดมาเรียน
- 390/768/1280/1440 อ่านลำดับเดียวกัน, keyboard ไปถึงทุก CTA, สีไม่ใช่สัญญาณเพียงอย่างเดียว
- loading/empty/error ของข้อมูลวันนี้มีคำอธิบายและทางไปต่อ

### Milestone 2 — Executive dense reports ที่อ่านง่าย (attendance + staff + information + SDQ พร้อมทดสอบ local)

Scenario: ผู้บริหารหาระดับชั้น/ห้องที่ผิดปกติจากข้อมูลจำนวนมากโดยไม่ต้องไล่อ่านทุกช่อง

หน้าที่ปรับ: `/information`, `/information/levels/[level]`, `/information/classrooms/[classroomId]`, รายงาน attendance/staff/SDQ

พัฒนา:

- สร้าง pattern กลาง `SummaryStrip`, `FilterBar`, `RankedList`, `ResponsiveDataView` และ `TableToolbar`
- ค่าเริ่มต้นเรียงตามความผิดปกติ; มี filter chips, search, column visibility และตัวกรองที่ล้างได้ในครั้งเดียว
- desktop ใช้ sticky header/identity column; mobile ใช้ card list เปิดรายละเอียดทีละรายการ
- export เป็น secondary action และระบุขอบเขตข้อมูลที่จะส่งออก

เกณฑ์รับงาน:

- หา “ห้องที่ต้องติดตามมากที่สุด” และเหตุผลได้โดยไม่ต้องอ่านตารางทั้งหมด
- ตัวกรอง/การเรียงแสดงสถานะชัดและไม่สูญหายเมื่อเปิดรายละเอียดแล้วย้อนกลับ
- ไม่มีคอลัมน์แคบจนข้อความไทยแตก; ตัวเลขเปรียบเทียบแนวตั้งได้
- ตารางยังรองรับการตรวจสอบและ export โดยไม่ลดความถูกต้องของข้อมูล

### Milestone 3 — Teacher morning workflow บนโทรศัพท์

Scenario: ครูเปิดงานวันนี้ เช็กชื่อนักเรียนทั้งห้อง ตรวจความครบถ้วน และส่งจากโทรศัพท์ได้อย่างมั่นใจ

หน้าที่ปรับ: `/teacher`, `/homeroom` และรายงานติดตามการขาดเรียน

พัฒนา:

- หน้าแรกครูแสดงงานเช็กชื่อ/งานค้างและ CTA หลักก่อนเมนูรอง
- แถวเช็กชื่อแบบ mobile-first, ค้นหาชื่อ/เลขที่ได้, action จำนวนมากไม่เบียดกัน และมี sticky summary/action bar
- แสดงจำนวนที่เปลี่ยน สถานะที่ยังไม่ครบ และ confirmation ก่อนส่ง
- success/error รักษาบริบทเดิมและบอกวิธีกู้คืน

เกณฑ์รับงาน:

- ทำ happy path ทั้งห้องที่ 390px ได้โดยไม่เลื่อนแนวนอน
- ค้นหานักเรียน เปลี่ยนสถานะ ตรวจจำนวน และส่งได้ด้วย touch target ≥44px
- ห้ามส่ง roster ไม่ครบ และหากเครือข่ายผิดพลาดค่าที่เลือกยังอยู่
- ครูใช้ keyboard ทำ workflow เดียวกันได้บน desktop

### Milestone 4 — Admin data and people workflow

Scenario: ธุรการค้นหาบุคคล แก้ข้อมูล หรือนำเข้าข้อมูล และเข้าใจผลกระทบก่อนยืนยัน

หน้าที่ปรับ: `/admin`, `/admin/people`, `/people`, `/admin/import-export`, `/admin/data-health`

พัฒนา:

- ทำ admin inbox แยกงานต้องทำ/คำเตือน/ข้อมูลสุขภาพระบบ
- ใช้ search + filter ที่คงบริบท, profile summary ที่ไม่ซ้ำ และ form section ที่สแกนง่าย
- import แสดงขั้นตอน `เลือกไฟล์ → ตรวจสอบ → สรุปการเปลี่ยนแปลง → ยืนยัน → ผลลัพธ์`
- action เสี่ยงมีผลกระทบ เหตุผล และ rollback/ทางแก้ที่เข้าใจได้

เกณฑ์รับงาน:

- ค้นหานักเรียนหรือบุคลากรและเปิดงานแก้ไขได้โดยไม่ผ่านเมนูเกินจำเป็น
- error ชี้แถว/ช่องที่ผิดและไม่ทำข้อมูลที่กรอกหาย
- preview import แยกเพิ่ม/อัปเดต/ข้าม/ผิดพลาดชัดก่อน commit
- ขอบเขตสิทธิ์และข้อมูลอ่อนไหวไม่เปลี่ยนจาก policy

### Milestone 5 — Student self-service

Scenario: นักเรียนดูสถานะของตนและแก้ข้อมูลที่อนุญาตบนโทรศัพท์ได้โดยไม่สับสน

หน้าที่ปรับ: `/student`, `/student/profile`, `/student/attendance`, `/student/sdq`, `/student/card`

พัฒนา:

- หน้าแรกแสดงข้อมูลและงานที่เกี่ยวกับนักเรียนคนนั้นก่อน
- profile แบ่งข้อมูลส่วนตัว ที่อยู่ ครอบครัว และสุขภาพอย่างเหมาะสมกับจอ
- form มี label/helper/error ที่ชัด พร้อม action bar บน mobile
- attendance/SDQ ใช้ status wording และ empty state ที่อธิบายความหมาย

เกณฑ์รับงาน:

- นักเรียนอ่านข้อมูลครอบครัวได้โดยไม่มีข้อความบีบหรือ card สูงผิดปกติ
- แก้ไขข้อมูลที่อนุญาตและเข้าใจผลสำเร็จ/ข้อผิดพลาดได้โดยไม่ย้อนกรอกใหม่
- ข้อมูลของบุคคลอื่นไม่ปรากฏ และ session/enrollment guards ยังทำงาน
- ผ่าน 390/768/1280/1440, keyboard และ screen-reader naming

### Milestone 6 — Cross-system polish และ release gate

พัฒนา:

- ตรวจความสม่ำเสมอของ component/copy, responsive, accessibility, performance และ role authorization ทั้งระบบ
- ทำ local usability session กับผู้บริหาร ครู ธุรการ และนักเรียน โดยบันทึก task success, จุดติดขัด และข้อเสนอแนะ
- แก้เฉพาะ blocker/ปัญหาความเข้าใจก่อน freeze release candidate

เกณฑ์ก่อน merge/deploy:

- ผู้ใช้ยืนยัน acceptance checklist ของทุก milestone พร้อมภาพ 390/768/1280/1440
- automated verify ผ่านทั้งหมด และไม่มี P1/P2 จาก code review/UX review
- มี production backup ที่ตรวจสอบได้, migration plan (ถ้ามี), rollback command และ health-check plan
- ผู้ใช้อนุมัติ merge, tag และ deploy VPS แยกจากการอนุมัติ local development

## Decision map

## executive-today-first: ผู้บริหารต้องเห็นอะไรก่อน

Blocked by: -
Status: resolved
Type: Grilling

### Question

หน้าแรกของผู้บริหารควรให้น้ำหนักกับภาพรวมสถิติ หรือสิ่งผิดปกติที่ต้องตัดสินใจวันนี้ก่อน?

### Answer

ใช้ “วันนี้มีอะไรผิดปกติและต้องติดตาม” เป็นลำดับแรก ได้แก่ ห้องยังไม่เช็กชื่อ นักเรียนขาด/สายที่ควรติดตาม และบุคลากรยังไม่ลงเวลา จากนั้นจึงเปิดแนวโน้มและรายงานละเอียด

## ux-foundation: โลโก้ ทางกลับหน้าแรก และ responsive profile

Blocked by: -
Status: resolved
Type: Task

### Question

จุดใดควรแก้ทันทีเพื่อให้ navigation คาดเดาได้และแก้ปัญหา profile ที่ผู้ใช้พบจริง?

### Answer

ส่งมอบ Milestone 0 บน local branch: โลโก้กลับหน้าแรกตามบทบาท, canonical home route และ definition list แบบหนึ่งคอลัมน์ภายในการ์ดแคบ พร้อมเกณฑ์ responsive/accessibility/automated verification

## executive-dashboard-slice: ผู้บริหารเห็นและเปิดเรื่องที่ต้องติดตามวันนี้

Blocked by: ux-foundation
Status: resolved
Type: Prototype

### Question

priority queue และ drill-down แบบใดทำให้ผู้บริหารเข้าใจและลงมือได้ภายใน 30 วินาที?

### Answer

ผ่านการทดสอบ local แล้ว: ผู้บริหารเห็นสถานการณ์ที่ต้องติดตามก่อน, เปิดห้องหรือรายงานที่เกี่ยวข้องได้ และอ่านแนวโน้มภายหลังโดยไม่ถูกรบกวนจากกราฟตั้งแต่ต้นหน้า

## executive-dense-data-slice: รายห้องและรายงานที่ไม่ทำให้ตาลาย

Blocked by: executive-dashboard-slice
Status: resolved
Type: Prototype

### Question

pattern ใดช่วยหา outlier จากข้อมูลจำนวนมาก โดยยังรักษาตารางตรวจสอบและ export?

### Answer

ส่งมอบต้นแบบรายงาน attendance, staff, information และ SDQ ตั้งแต่ภาพรวมถึงรายนักเรียนบน local branch แล้ว: แยกภาพรวมออกจากรายละเอียด, เพิ่มตัวกรองเรื่องที่ต้องติดตาม, จัดอันดับห้อง/บุคลากร/นักเรียนตามความเร่งด่วนพร้อมเหตุผล, ลดตัวเลขซ้ำ, เพิ่มการค้นหา, มุมมองคอลัมน์สำเร็จรูป, ปุ่มล้างตัวกรองทั้งหมด และ CSV export ที่ใช้ขอบเขตเดียวกับข้อมูลบนหน้าจอ Milestone 2 พร้อมให้ผู้บริหารทดสอบและยืนยันบน local ก่อนปิดงาน

## teacher-mobile-slice: งานเช็กชื่อเช้าบนโทรศัพท์

Blocked by: executive-dense-data-slice
Status: resolved
Type: Prototype

### Question

ครูจะเช็กชื่อทั้งห้องด้วยความมั่นใจบนจอ 390px ได้อย่างไร?

### Answer

ส่งมอบ workflow เช็กชื่อเช้าบน local branch แล้ว: หน้าแรกครูนำงานวันนี้และ CTA หลักขึ้นก่อนเมนูรอง, หน้ารอบเช็กชื่อค้นหาชื่อ/รหัส/เลขที่ได้, ใช้ปุ่มสถานะที่แตะง่ายบนมือถือ, แสดงยอดรวม จำนวนที่เปลี่ยน และความครบถ้วนของ roster ใน sticky action bar พร้อมให้ครูยืนยันยอดก่อนส่ง ค่าที่เลือกเก็บใน client state เมื่อ request ขาดระหว่างทางและมีข้อความบอกให้ตรวจการเชื่อมต่อแล้วลองใหม่ QA interaction ครอบคลุมการค้นหา, touch target 44px ที่ 390px, keyboard บน desktop, confirmation และการจำลอง network failure โดยไม่เขียนฐานข้อมูล ส่วน server validation มี unit test ยืนยันว่าห้ามส่ง roster ไม่ครบ Milestone 3 พร้อมให้ครูทดสอบและยืนยันบน local ก่อนปิดงาน

## admin-data-slice: งานบุคคลและนำเข้าข้อมูล

Blocked by: teacher-mobile-slice
Status: resolved
Type: Prototype

### Question

จะลดภาระการค้นหา ตรวจ preview และแก้ error ของธุรการได้อย่างไร?

### Answer

ส่งมอบต้นแบบ Milestone 4 บน local branch แล้วโดยไม่เปลี่ยน privacy/authorization policy: เพิ่มกล่องงานของผู้ดูแลพร้อมค้นหานักเรียน/บุคลากรจากหน้าแรก, รักษาคำค้นหาและตัวกรองเมื่อเปิดรายละเอียดแล้วกลับรายการ, เพิ่มขั้นตอนนำเข้า 5 ขั้นที่บอกสถานะปัจจุบัน, แยกเพิ่ม/อัปเดต/ข้าม/ข้อผิดพลาดก่อนยืนยัน, ชี้ข้อผิดพลาดกลับไปยังข้อมูลต้นทางโดยไม่ล้างค่าที่กรอก และแยกตัวอย่าง CSV ออกจากข้อมูลที่จะนำเข้าจริงเพื่อลดการนำเข้าผิดพลาด พร้อมให้ธุรการทดสอบและยืนยันบน local ก่อนปิดงาน

## student-self-service-slice: ประสบการณ์นักเรียนบนมือถือ

Blocked by: admin-data-slice
Status: resolved
Type: Prototype

### Question

นักเรียนจะอ่านและแก้ข้อมูลของตนได้ง่ายโดยไม่เห็นข้อมูลนอกสิทธิ์อย่างไร?

### Answer

ส่งมอบและผ่านการทดสอบ local แล้ว: หน้าแรกนักเรียนแสดงงานและข้อมูลเฉพาะตน, โปรไฟล์แบ่งหมวดสำหรับจอเล็กและใช้ action bar ที่แตะง่าย, validation ชี้หมวดและสาเหตุพร้อมเก็บค่าที่กรอกเมื่อบันทึกไม่สำเร็จ, ประวัติการมาเรียนอธิบายความหมายของแต่ละสถานะและทางแก้เมื่อข้อมูลไม่ตรง, SDQ อธิบายวัตถุประสงค์และแยก “ต้องทำ/ส่งแล้ว” ชัดเจน Automated QA ตรวจ student-only routes, guard ที่ต้องมี active enrollment, 390/768/1280/1440, keyboard, screen-reader naming และกรณี validation ล้มเหลวโดยไม่เขียนฐานข้อมูล ผู้ใช้ยืนยันผลการทดสอบ local และอนุมัติให้เดินหน้า Milestone 6 แล้ว

## release-gate: ยืนยันก่อนขึ้น VPS

Blocked by: student-self-service-slice
Status: open
Type: Task

### Question

หลักฐานใดต้องครบก่อน merge, tag และ deploy?

### Answer

ใช้ Milestone 6 และ `docs/ux-ui-release-checklist.md`: user acceptance, responsive/accessibility evidence ที่สร้างรายงานต่อรอบ, automated verification, authorization probes, code review, backup, migration expectation, rollback command และ health check พร้อมการอนุมัติ deploy แยกต่างหาก

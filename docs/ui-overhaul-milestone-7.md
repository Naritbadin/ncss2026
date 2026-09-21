# Milestone 7 — ความลื่นและคุณภาพ

วันที่เริ่ม 15 กันยายน 2569 / Local เท่านั้น / ยังไม่ commit, push หรือ deploy

## 7.1 ลด JavaScript ที่ไม่จำเป็นตามหลักฐาน — ผู้ใช้ยอมรับแล้ว

### ปัญหาที่พบจากการวัด

- performance budget เดิมตรวจ 69 routes และผ่านทั้งหมด แต่ตัวเลขจาก build manifest ไม่รวม layout และไฟล์ที่โหลดตามหลัง จึงไม่ใช่ปริมาณ JavaScript ที่ browser ได้รับจริง
- การวัด production build บน Chromium มือถือ 390×844 แบบ fresh context 3 รอบต่อหน้า พบว่า `/executive` รับ JavaScript 273.8 KB และ `/reports/attendance` รับ 272.0 KB
- หน้าทั่วไปในชุดเดียวกันอยู่ประมาณ 150.6–165.9 KB; ส่วนต่างของสองหน้ารายงานมาจาก Recharts ที่โหลดทันทีทั้งที่กราฟอยู่ล่างหน้าหรืออยู่ในหัวข้อที่ยังพับไว้

### การปรับ

- เพิ่ม `DeferredRender` ให้กราฟเริ่มดาวน์โหลดเมื่อเข้าใกล้ viewport 320px; browser ที่ไม่มี IntersectionObserver จะโหลดกราฟตามปกติเป็น fallback
- ใช้กับกราฟผู้บริหาร รายงานการมาเรียน สารสนเทศ และ SDQ โดยไม่เปลี่ยนข้อมูล สูตร หรือ interaction ของกราฟ
- สำรองความสูงจากสูตรเดียวกับกราฟจริงตลอดช่วงโหลด เพื่อให้ skeleton เปลี่ยนเป็นกราฟโดยไม่ทำให้เนื้อหากระโดด
- เพิ่ม `npm run perf:ui` สำหรับวัด TTFB, FCP, LCP, CLS, จำนวนคำขอและขนาด JavaScript จาก browser จริงบน Local พร้อมตรวจว่ากราฟโหลดครบหลังเปิดหัวข้อและเลื่อนถึง

### ผลก่อน–หลัง

| หน้า | JS ก่อน | JS หลัง | ลดลง | คำขอ JS ก่อน → หลัง |
|---|---:|---:|---:|---:|
| `/executive` | 273.8 KB | 160.7 KB | 113.1 KB (41.3%) | 18 → 16 |
| `/reports/attendance` | 272.0 KB | 161.0 KB | 111.0 KB (40.8%) | 18 → 16 |

- `/information` เริ่มต้นที่ 154.9 KB และ `/reports/sdq` 154.5 KB หลังใช้ deferred loading
- กราฟโหลดหลังเลื่อนครบ 2/2, 1/1, 2/2 และ 2/2 ตามลำดับ
- ความสูง skeleton และกราฟตรงกันทุกชุด; CLS เฉพาะช่วงเปลี่ยนเป็นกราฟเท่ากับ 0
- ตัวเลขเป็น Local production build ไม่มี CPU/network throttling ไม่ใช่ข้อมูลผู้ใช้จริงจาก VPS และไม่ใช่การรับรอง Core Web Vitals ภาคสนาม

### Validation

- Production build, TypeScript และ ESLint ผ่าน
- Unit tests 215/215 ผ่าน
- performance budget ผ่าน 69 routes
- Browser QA หน้าที่กระทบ 16/16 checks ครบ 390, 768, 1280 และ 1440px; accessibility, horizontal overflow, HTTP status และ browser console ผ่าน
- Impeccable detector: `[]`

สถานะ: ผู้ใช้ทดสอบและยอมรับ 7.1 บน Local เมื่อ 15 กันยายน 2569; ยังไม่ commit/push/deploy

## 7.2 ตรวจเวลารอข้อมูลและกราฟ — ตรวจอัตโนมัติผ่านบน Local

### วิธีวัด

- ขยาย `npm run perf:ui` ให้แยก TTFB, เวลาดาวน์โหลด HTML, เวลาประมวลผล DOM และเวลาจากเลื่อนถึงกราฟจนกราฟวาดเสร็จ
- เพิ่มงบ Local ที่ตรวจซ้ำได้: TTFB ≤ 750 ms, FCP ≤ 1,000 ms, LCP ≤ 1,500 ms, CLS ≤ 0.1 และกราฟพร้อมหลังถูกเรียก ≤ 1,000 ms
- เพิ่ม `npm run perf:ui:check` สำหรับให้การตรวจล้มเหลวทันทีเมื่อหน้าใดเกินงบ
- วัด production build ด้วย fresh mobile browser context 390×844 จำนวน 5 รอบต่อหน้า แล้วใช้ค่ามัธยฐาน; ไม่มี CPU/network throttling

### ผลหน้าที่มีกราฟ

| หน้า | TTFB | FCP | LCP | กราฟแรกพร้อม | กราฟถัดไป | CLS หลังกราฟ |
|---|---:|---:|---:|---:|---:|---:|
| `/executive` | 138 ms | 236 ms | 544 ms | 398 ms | 50 ms | 0 |
| `/reports/attendance` | 135 ms | 240 ms | 576 ms | 406 ms | — | 0 |
| `/information` | 126 ms | 240 ms | 544 ms | 420 ms | 32 ms | 0 |
| `/reports/sdq` | 135 ms | 284 ms | 284 ms | 414 ms | 35 ms | 0 |

### ข้อสรุป

- ทั้ง 4 หน้าผ่านงบ Local ทุกค่า และกราฟครบตามจำนวนที่คาด
- กราฟแรกเป็นรอบดาวน์โหลด/ประมวลผล Recharts แบบ deferred ส่วนกราฟถัดไปใช้โค้ดที่ browser มีแล้ว จึงเร็วกว่าอย่างชัดเจน
- TTFB อยู่ 126–138 ms จึงยังไม่มีหลักฐานว่าการรอ query เป็นคอขวด การเปลี่ยน query ตอนนี้จะเพิ่มความเสี่ยงโดยไม่มีประโยชน์ที่วัดได้ จึงคง data path เดิม
- ตัวเลขนี้ใช้หาการถดถอยบนเครื่อง Local ไม่ใช่ Core Web Vitals ภาคสนาม; การยืนยัน PWA มือถือจริงอยู่ใน 7.4

สถานะ: ตรวจอัตโนมัติผ่าน รอผู้ใช้ยอมรับ 7.2 บน Local; ยังไม่ commit/push/deploy

ผู้ใช้ยอมรับ Milestone 7.2 บน Local เมื่อ 15 กันยายน 2569

## 7.3 Motion และ feedback — พร้อมให้ผู้ใช้ทดสอบบน Local

### Motion thesis

- จุดเด่นหลัก: dialog กลางหน้าสื่อการเปลี่ยนความลึก ส่วนเมนูและแบบฟอร์ม drawer เคลื่อนจากขอบขวาที่เป็นต้นทางของพื้นที่ทำงาน
- ความต่อเนื่อง: ใช้ motion เฉพาะตอนเปิด/ปิดพื้นที่ซ้อนทับและสถานะกดของ control ไม่ทำ page-load animation หรือ scroll reveal
- Feedback: ปุ่มย่อตัวเล็กน้อยเมื่อกดภายใน 120 ms เพื่อยืนยันการสัมผัสโดยไม่รู้สึกหน่วง
- งบ: CSS เท่านั้น 120–220 ms; ไม่เพิ่ม animation library และปิด motion เหลือ 0.01 ms เมื่อเปิด Reduce Motion

### การปรับ

- dialog กลางหน้าค่อย ๆ เปลี่ยนความลึกและตำแหน่งใน 160–220 ms
- เมนูทั้งหมดและ drawer สำหรับประกาศ/กิจกรรมเคลื่อนจากขอบขวา เพื่อสื่อว่าพื้นที่ทำงานเปิดทับหน้าเดิม
- backdrop เปลี่ยนพร้อม dialog โดยไม่ทำ page-load animation หรือซ่อนเนื้อหาก่อน JavaScript ทำงาน
- ปุ่มทุกชนิดที่ใช้ component กลางตอบสนองตอนกดด้วย scale 0.98 ภายใน 120 ms; hover เดิมยังคงเบาและไม่รบกวนงาน
- `prefers-reduced-motion: reduce` ยังคงบังคับ animation/transition เหลือ 0.01 ms ทั้งระบบ

### Validation

- production build ผ่าน
- Browser QA ครบ admin, executive, teacher และ student ที่ 360, 390, 768 และ 1440px: 16/16 ผ่าน พร้อม accessibility, overflow, focus restoration และไม่มีคำขอเขียนข้อมูล
- ทดสอบ motion ปกติที่มือถือ 390px: dialog transition อยู่ในงบ 150–250 ms และ flow ผ่าน
- ทดสอบ Reduce Motion: transition ไม่เกิน 1 ms และ flow ผ่าน
- performance gate ครบ 9 หน้าผ่าน; TTFB, FCP, LCP, CLS และ chart reveal ไม่ถอยเกินงบ
- Impeccable detector: `[]`
- เพิ่ม browser page-error guard ใน performance harness และแก้ text-zoom QA ให้ลบ `style` attribute ของ `<html>` หลังทดสอบ; direct profile navigation ผ่าน 20/20 และ flow ที่เคยเกิด false positive ผ่าน 8/8

สถานะ: ผู้ใช้ทดสอบและยอมรับ Milestone 7.3 บน Local เมื่อ 15 กันยายน 2569; ยังไม่ commit/push/deploy

## 7.4 PWA lifecycle และสถานะเครือข่าย — พร้อมให้ผู้ใช้ทดสอบบน Local/PWA

### หลักการ

- เวอร์ชันใหม่ต้องไม่แทรกกลางงานที่ครูกำลังกรอก Service Worker เปลี่ยนรุ่นเบื้องหลังโดยไม่บังคับโหลดหน้าปัจจุบันใหม่
- ไม่ทำ offline editing หรือแคชข้อมูลนักเรียน รายงาน และ API เพราะข้อมูลโรงเรียนต้องยืนยันกับฐานข้อมูลล่าสุดก่อนบันทึก
- สถานะออฟไลน์ต้องบอกผลกระทบและทางกู้คืน ไม่ใช้เพียงข้อความผิดพลาดทางเทคนิค

### การปรับ

- Service Worker รุ่นใหม่เปลี่ยนรุ่นอัตโนมัติเบื้องหลัง โดยไม่แสดงปุ่มทางเทคนิคให้ผู้ใช้ตัดสินใจ
- ตรวจอัปเดตเมื่อแอปเปิดเสร็จ กลับมาออนไลน์ หรือกลับเข้าหน้าแอป เพื่อตอบโจทย์ PWA ที่เปิดค้างหลายวัน
- แสดงสถานะออฟไลน์โดยไม่ปิดหน้าปัจจุบัน และแจ้ง “กลับมาออนไลน์แล้ว” พร้อมปุ่มโหลดข้อมูลล่าสุด
- หน้า fallback ออฟไลน์อธิบายข้อจำกัดการบันทึกและมีปุ่มลองใหม่ โดยยังไม่เก็บข้อมูลส่วนบุคคลหรือ API response ลง cache
- worker รุ่นใหม่ดึง offline assets สดด้วย cache reload เพื่อไม่คัดลอก fallback รุ่นเก่าจาก HTTP cache

### Validation

- production build และ TypeScript ผ่าน
- ESLint ของ component และ PWA QA ผ่าน; unit tests 215/215 ผ่าน
- browser QA บน mobile context 390×844 ผ่านทั้งการติดตั้งครั้งแรก สถานะออฟไลน์/กลับมาออนไลน์ และหน้า fallback
- ตรวจ source contract ว่า worker รุ่นใหม่ activate อัตโนมัติ โดยไม่บังคับหน้าเว็บที่กำลังใช้งานให้ reload
- accessibility ของแถบสถานะผ่าน axe และไม่ล้นแนวนอน
- regression UI ที่ยืนยันตัวตนผ่าน 455 checks และ performance budget ผ่านครบ 9 หน้าตัวแทน
- Impeccable detector พบค่าที่คลาด Design System 3 จุดในหน้าออฟไลน์และแก้ครบแล้ว

สถานะ: ผู้ใช้ทดสอบและยอมรับ Milestone 7.4 บน Local/PWA เมื่อ 16 กันยายน 2569; ยังไม่ commit/push/deploy

## 7.5 Contrast, keyboard, focus และ reduced motion — อยู่ระหว่างตรวจบน Local

### สิ่งที่ตรวจและปรับ

- ใช้ Axe ตรวจ WCAG 2 A/AA และ contrast ในหน้าตัวแทนของทุกบทบาทและหลายขนาดหน้าจอ
- ตรวจ skip link ด้วยคีย์บอร์ดจริง: Tab ต้องแสดงลิงก์ และ Enter ต้องย้ายโฟกัสไปยังเนื้อหาหลัก
- เพิ่มกรอบโฟกัสให้ผลค้นหาบุคลากรและนักเรียนซึ่งเดิมเปลี่ยนเพียงสีพื้นหลัง
- เพิ่มกรอบโฟกัสแบบ system color สำหรับ Windows High Contrast ซึ่งอาจซ่อน focus ring ที่สร้างด้วยเงา
- ตรวจการเปิด/ปิดเมนู การคืนโฟกัส และ feedback ใน Reduce Motion โดยสถานะยังเปลี่ยนทันทีและไม่พึ่ง animation

### ผลตรวจ 21 กันยายน 2569

- Build, lint, TypeScript, syntax และ unit tests 215/215 ผ่าน; Impeccable detector ของไฟล์ UI ที่แก้ไม่พบรายการผิด
- Reduce Motion ผ่าน 16/16 ชุด (admin/executive/teacher/student × 360/390/768/1440px) รวม Axe, skip link, keyboard, forced colors และ text zoom
- หลักฐาน: Temp/ncss-campus-m4/2026-09-21T11-19-45-228Z/results.json
- Motion ปกติเคยผ่านครบ 4 บทบาท แต่รอบยืนยันยังพบ React hydration error #418 และ parentNode ที่ /account/profile จึงยังไม่นับงานนี้เสร็จ

### ปัญหาที่ส่งต่อไปตรวจใน 7.8

- คำสั่ง repro: ตั้ง CAMPUS_QA_WIDTH=390 และ CAMPUS_QA_MOTION=no-preference แล้วรัน node scripts/qa-campus-workspace.mjs
- รอบ 11:14 และ 11:20 พบ error ใน profile ครู หลัง admin/executive ผ่าน; ผลล้มถูกเก็บใน failure.txt ของแต่ละ evidence directory
- การย้าย forced colors ไปท้ายชุด, รอ networkidle และย้าย text zoom ไปท้ายชุด ยังไม่ทำให้ปัญหาหายอย่างสม่ำเสมอ
- Dev mode และ production ที่เปิด CDP debugger ผ่านซ้ำ จึงเป็นปัญหาที่ไวต่อ timing; ยังไม่ยืนยันว่าอยู่ในแอป, framework หรือ harness
- ข้อสรุปก่อนหน้าว่า High Contrast เป็น root cause ถูกหักล้างแล้ว ต้องไม่ใช้เป็นข้อยืนยันว่าหน้า profile ปลอดปัญหา
- ลบ debugger ชั่วคราวแล้ว และคง browser-error assertion ไว้ทั้งหมด

สถานะ: ผู้ใช้ทดสอบและยอมรับ UI ของ Milestone 7.5 บน Local เมื่อ 21 กันยายน 2569; ข้อสงสัย hydration ถูกวินิจฉัยและปิดใน 7.8; ยังไม่ commit/push/deploy

## 7.6 ข้อมูลมาก ข้อความยาว สถานะว่าง ข้อผิดพลาด และ text zoom — พร้อมให้ผู้ใช้ทดสอบบน Local

### การปรับ

- หน้าเข้าสู่ระบบเลิกบังคับหัวข้อให้อยู่บรรทัดเดียว เพื่อให้ขยายตัวอักษร 200% แล้วข้อความไม่ถูกตัด
- หน้า error ของบุคลากรและนักเรียนย้าย keyboard focus ไปยังหัวข้อแจ้งปัญหาอัตโนมัติ ทำให้ผู้ใช้คีย์บอร์ดและ screen reader ทราบทันทีว่าโหลดไม่สำเร็จ
- รายการงานหน้าแรกยอมให้วันที่ กลุ่มงาน และสถานะตัดบรรทัดได้เมื่อชื่อกลุ่มงานยาว
- ข้อมูลหนังสือเข้า ทั้งเรื่อง เลขหนังสือ ผู้ส่ง กลุ่มงาน และผู้รับผิดชอบตัดคำยาวได้โดยไม่ดัน layout ล้น
- Empty state ซ่อนไอคอนตกแต่งจาก screen reader และคงข้อความกับทางเลือกถัดไปเป็นสาระหลัก

### Validation

- production build, ESLint, TypeScript, syntax และ diff check ผ่าน
- Impeccable detector ของไฟล์ UI ที่แก้ไม่พบรายการผิด
- Login และ offline fallback ผ่าน Axe และไม่มี horizontal overflow เมื่อขยายตัวอักษร 200%
- สถานะค้นหาไม่พบนักเรียนผ่านบน mobile 390px และ desktop 1440px; สถานะค้นหาไม่พบบุคลากรผ่านบน mobile
- รายงานการมาเรียนที่มีข้อมูลหนาแน่นผ่านทั้ง mobile และ desktop โดยตารางเลื่อนภายในได้และหน้าไม่ล้น

สถานะ: ผู้ใช้ทดสอบและยอมรับ Milestone 7.6 บน Local เมื่อ 22 กันยายน 2569; ยังไม่ commit/push/deploy

## 7.7 เปรียบเทียบความเร็ว งาน และภาพก่อน–หลัง — ผู้ใช้ยอมรับแล้ว

- สร้าง build ชั่วคราวจาก tag `v2.6.2` และวัดเทียบกับ working tree ปัจจุบันด้วยฐาน dev, viewport และ browser harness เดียวกัน
- หน้า admin มือถือสั้นลงประมาณ 56%; หน้าผู้บริหารสั้นลงประมาณ 71%; ทุกหน้าตัวแทนไม่มี horizontal overflow
- TTFB, FCP และ LCP ดีขึ้นทุกหน้าในชุดเทียบ; JavaScript ของหน้าผู้บริหารและรายงานการมาเรียนลดประมาณ 41% จาก deferred chart loading
- performance gate ปัจจุบันผ่านครบ 9 หน้า และภาพก่อน–หลังครบ 4 บทบาทที่ mobile/desktop
- รายงานเต็มอยู่ที่ `docs/ui-overhaul-before-after-2026-09-22.md`
- ระหว่างตรวจพบ hydration QA flake เดิมซ้ำเมื่อ harness ใช้ `page.goto` จากเอกสาร Next.js ที่ hydrate แล้ว จึงส่งต่อให้ 7.8 ตรวจเส้นทางใช้งานจริงก่อนสรุป

สถานะ: ผู้ใช้ยอมรับและให้ทำขั้นถัดไปเมื่อ 22 กันยายน 2569; ยังไม่ commit/push/deploy

## 7.8 Regression และสิทธิ์ทุกบทบาท — ผู้ใช้ยอมรับแล้ว

### ปิดข้อสงสัย hydration

- ทำซ้ำแยกตามเส้นทางแล้วพบว่า error React #418 และ `parentNode` null เกิดเฉพาะเมื่อ QA สั่ง `page.goto` ทับเอกสาร Next.js ที่ hydrate แล้วในแท็บเดิม ซึ่งไม่ใช่เส้นทางนำทางของผู้ใช้
- การเปิดหน้า profile โดยตรง, refresh, เปิดในแท็บใหม่ และกด `<Link>` จากเมนูจริงผ่านซ้ำทั้งหมด; เส้นทางเมนูจริงผ่าน 20/20 รอบ
- แก้ QA ให้กดลิงก์เมนูจริงแทนการสร้าง navigation race และคง page-error assertion ไว้ จึงไม่ได้ซ่อน error
- Motion ปกติและ Reduce Motion ผ่านครบอย่างละ 16/16 ชุดสำหรับ admin, executive, teacher และ student ที่ 360/390/768/1440px

### ข้อผิดพลาดที่พบและแก้

- ตัวเลือกผู้รับผิดชอบอาจแสดงว่าติ๊กแล้ว แต่ไม่ส่ง `assigneeIds` หลัง server validation ล้มเหลว แก้ให้ checkbox ส่งค่าผ่าน native form และใช้ hidden input เฉพาะคนที่ถูกเลือกแต่ถูกตัวกรองซ่อน
- production build บน Windows เคยเลือก upload root แบบ VPS จนสร้างไฟล์ทดสอบใต้ `C:\opt`; แยกนโยบาย root ให้ Windows ใช้ `.local/uploads`, Linux production ใช้ `/opt/ncss2026/shared/uploads` และค่า `UPLOAD_ROOT` ที่กำหนดชัดเจนยังมีลำดับสูงสุด
- ลบเฉพาะโฟลเดอร์ไฟล์ QA กำพร้า 5 รายการหลังตรวจว่าไม่มีระเบียนในฐานข้อมูล และเพิ่ม unit test ป้องกัน root ผิดระบบปฏิบัติการ
- Integration Test เคยข้ามเพราะสคริปต์ไม่โหลด `.env.local`; แก้ให้โหลด environment ด้วยกลไกเดียวกับ release verifier แล้วตรวจฐาน `ncss2026_test` ถึง migration 028 สำเร็จ

### Regression และ release gate

- Authorization matrix ปฏิเสธ 11 เส้นทางต้องห้ามถูกต้อง และ authenticated route matrix ผ่าน 206 checks ทุกบทบาท
- Calendar, งาน, หนังสือเข้า/ไฟล์แนบ/ผู้รับผิดชอบ/ลบ, ประกาศ, กลุ่มงาน, quota พร้อมกัน, ไฟล์ Word เสีย, การลบแบบ retry และ trainee scope ผ่าน
- รายงาน admin/executive ทั้งรายวัน/รายเดือนและ responsive ผ่าน; PWA login reflow, registration, network feedback และ offline fallback ผ่าน
- `npm run verify:release` ผ่าน: ESLint, TypeScript, unit 218/218, migration manifest 28 รายการ, Integration migration 028, release config, production build, performance budget, image assets และ PDF assets
- `npm run perf:ui:check` ผ่านครบ 9 หน้า: TTFB ≤ 436 ms, FCP ≤ 536 ms, LCP ≤ 868 ms, CLS ≤ 0.006 และ deferred chart reveal ≤ 423 ms ในสภาพ Local production build
- `git diff --check` ผ่าน และไม่เหลือ temporary debug marker หรือ reproduction harness

สถานะ: ชุดอัตโนมัติผ่านครบและผู้ใช้ยอมรับ Milestone 7.8 บน Local เมื่อ 22 กันยายน 2569; เข้าสู่ขั้นเตรียม Release 8 แล้ว; ยังไม่ commit/push/deploy

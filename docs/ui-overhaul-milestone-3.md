# Milestone 3 — Campus Workspace B UI standard

วันที่ 9 กันยายน 2569 / ผู้ใช้ทดสอบ Milestone 2 ผ่านและอนุมัติให้ทำต่อ

สถานะล่าสุด: ผู้ใช้ทดสอบ catalog ผ่านและอนุมัติ Milestone 4 แล้ว; รายละเอียดด้านล่างเป็นบันทึกการส่งมอบ Milestone 3 ไม่ใช่การ port React ทุก component

## เปิดดู

http://127.0.0.1:3100/components

กลับต้นแบบหน้าผู้บริหาร/ครูได้ที่ http://127.0.0.1:3100

## สิ่งที่ส่งมอบ

| รายการ | ไฟล์ | การใช้งาน |
|---|---|---|
| Semantic tokens | prototypes/campus-workspace/tokens.css | สี พื้น ข้อความ สถานะ ขอบ มุม เงา และระยะ motion |
| Reusable patterns | prototypes/campus-workspace/components.css | ปุ่ม ฟอร์ม checkbox badge ข้อความแจ้งผล ตาราง drawer |
| Catalog | prototypes/campus-workspace/components.html | ตัวอย่างสี ฟอนต์ เงา และรูปแบบทุกสถานะ |
| Mock interactions | prototypes/campus-workspace/components.js | กรอก/validate/reset, loading, delete confirmation, retry, filter |
| Repeatable checks | prototypes/campus-workspace/qa-components.mjs | browser assertions, axe, screenshots และไม่ส่งคำขอภายนอก |

ต้นแบบ B เดิมใช้ tokens ชุดเดียวกันผ่าน style.css; Tailwind v4 @theme inline เชื่อมสี semantic เป็น utilities เช่น bg-cw-primary ไม่ใช้ CDN และไม่เพิ่ม dependency

## กติกาที่ตัดสินแล้ว

- ฟ้า #3454cf คือคำสั่งหลัก; ส้ม #b64613 เป็น brand; แดง #b4233c คืออันตราย/ผิดพลาด แยกกันทั้งความหมายและน้ำหนัก
- สีสถานะรักษาหมวดเดิมจาก src/lib/status-presentation.ts: success,warning,leave,danger,info,official,review,muted พร้อม icon+label
- Kanit เดิม; ปุ่มหลักสูงอย่างน้อย 44px; input 16px เพื่ออ่านง่ายบนมือถือ
- ข้อผิดพลาดอยู่ข้างช่องและผูก aria-describedby; ย้าย focus ไปช่องผิดแรก ไม่ล้างข้อมูลที่กรอก
- Native dialog สำหรับยืนยันลบ (focus เริ่มที่ยกเลิก) และ drawer สำหรับรายละเอียด; Escape ปิดและกลับปุ่มต้นทาง
- แถวตารางขาว–เทาทั้งแถว ตัวเลขชิดขวาและ tabular; ตารางกว้างเลื่อนแนวนอนได้โดยไม่กักการเลื่อนหน้าแนวตั้ง
- Motion เฉพาะเมื่อผู้ใช้ไม่ลดการเคลื่อนไหว; loading ต้องมีข้อความ ไม่พึ่ง spinner อย่างเดียว
- ข้อมูลทั้งหมดสมมติ ไม่มี env/auth/DB, ไม่ส่ง POST หรือข้อมูลไป production

## Validation

รัน `node prototypes/campus-workspace/qa-components.mjs` ขณะ local server เปิด

- 1440,768,390,360px: ผ่านทุก viewport
- Axe ปกติและ dialog: 0 violations ใน states ที่ตรวจ (ไม่ใช่ใบรับรอง WCAG)
- ไม่มี page-level overflow รวม root font-size 200%; เป็นการตรวจ text scaling แบบจำลอง ไม่แทน browser zoom/โทรศัพท์จริงทั้งหมด
- Validate ชื่อว่างและหมายเหตุขออนุญาตเข้าสาย, รักษาค่าที่กรอก, reset, save busy/success, table filter, row background, delete focus/cancel/confirm, drawer Escape/focus restoration และ retry ผ่าน
- ไม่มี pageerror และไม่มี request ภายนอกหรือ non-GET
- Impeccable detector บนไฟล์ catalog/components/tokens: []
- หลักฐานใน prototypes/campus-workspace/evidence/components-results.json และ components/drawer screenshots

## Migration boundary สำหรับ Milestone ถัดไป

| ปัจจุบันในระบบจริง | นำมาตรฐาน B ไปใช้ภายหลัง |
|---|---|
| src/app/globals.css | ย้าย semantic token หลังอนุมัติ catalog โดยมี regression screenshots |
| src/components/ui/button.tsx | คง props/variants/asChild และพฤติกรรมเดิม เปลี่ยน visual tokens |
| Input/Select/SubmitButton | คง server-action validation และ pending state จริง; ไม่คัดลอก mock setTimeout |
| StatusBadge/statusPresentation | คง mapping เดิม ปรับพื้น/ตัวอักษร/icon ตามชุดกลาง |
| Table/TableRow | คง semantic HTML, sorting/filter/access เดิม และ zebra ทั้งแถว |
| Dialog/drawer ของระบบจริง | รักษา focus, escape, scroll lock และ confirm actions เดิม |

ใน Milestone 3 ยังไม่แทนที่ production DESIGN.md ให้ขัดกับโค้ดที่ยังไม่ย้าย และไม่เปลี่ยน business logic เพื่อให้เหมือนภาพ mock หลังผู้ใช้อนุมัติแล้ว การนำไปใช้จริงบน Local และการบันทึกขอบเขต DESIGN.md อยู่ใน ui-overhaul-milestone-4.md

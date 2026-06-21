---
name: NCSS 2026
description: ระบบสารสนเทศโรงเรียนที่สงบ แม่นยำ และใช้งานจริงได้ทุกวัน
colors:
  background: "#f5f7f8"
  foreground: "#17211f"
  card: "#ffffff"
  primary: "#dcefeb"
  primary-foreground: "#174b43"
  accent: "#e8f4f1"
  accent-foreground: "#245b52"
  muted: "#f1f4f4"
  muted-foreground: "#64716e"
  border: "#dde4e3"
  input: "#d4dddb"
  ring: "#82b9ae"
  destructive: "#c24141"
  success: "#4f9d7e"
  warning: "#e6b84f"
  info: "#62a8c7"
  danger: "#d66a6a"
typography:
  headline:
    fontFamily: "Kanit, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0"
  title:
    fontFamily: "Kanit, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0"
  body:
    fontFamily: "Kanit, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0"
  label:
    fontFamily: "Kanit, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0"
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-outline:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "44px"
---

# Design System: NCSS 2026

## 1. Overview

**Creative North Star: "ทะเบียนกลางที่สงบและแม่นยำ"**

NCSS 2026 เป็นระบบงานภายในโรงเรียนที่ต้องให้ความรู้สึกสงบ เชื่อถือได้ และทำงานเร็ว ระบบภาพจึงใช้พื้นหลังเทาอ่อน พื้นผิวสีขาว เส้นขอบบาง และสีเขียวอมฟ้าอ่อนเป็น accent หลัก อินเทอร์เฟซต้องดูเป็นเครื่องมือจริง ไม่ใช่หน้าโฆษณา และต้องช่วยให้ครู ธุรการ และผู้บริหารรู้ทันทีว่าต้องทำอะไรต่อ

ความทันสมัยของระบบไม่ได้มาจากเอฟเฟกต์หนักหรือสีแรง แต่มาจากลำดับข้อมูลที่ชัดเจน ระยะห่างที่สบายตา สถานะที่อ่านเร็ว และ component ที่คงรูปแบบเดียวกันทุกหน้า ทุกหน้าควรให้ความรู้สึกว่า “ข้อมูลโรงเรียนอยู่ในที่ที่ถูกต้อง” และทุก action สำคัญมีผลลัพธ์ที่เข้าใจได้

ระบบนี้ปฏิเสธ dashboard ราชการเก่าที่แน่นและรก สีจัดเกินไป glassmorphism หนักๆ เงาตกแต่งที่ไม่ช่วยงานจริง และ interaction ที่ซ่อนข้อมูลสำคัญไว้หลัง affordance ที่เดายาก

**Key Characteristics:**

- สงบ เป็นระเบียบ และเน้นงานจริง
- พื้นผิวขาวบนพื้นหลังเทาอ่อน พร้อมขอบบางและ shadow ต่ำ
- Accent เขียวอมฟ้าใช้กับ action สำคัญ สถานะ และจุดนำสายตาเท่านั้น
- Typography เดียวทั้งระบบด้วย Kanit เพื่ออ่านภาษาไทยได้ชัด
- ตาราง ฟอร์ม และรายงานต้องรองรับข้อมูลจำนวนมากโดยไม่ทำให้ผู้ใช้หลงทาง

## 2. Colors

Palette ของ NCSS 2026 เป็น restrained product palette: neutral นำ, accent เขียวอมฟ้าใช้ประหยัด, semantic colors ใช้เฉพาะสถานะและกราฟ

### Primary

- **School Mist Green** (`primary`): สีเขียวอมฟ้าอ่อนสำหรับปุ่มหลักและพื้นหลัง selected state ใช้เพื่อให้ action สำคัญเด่นแบบสุภาพ
- **Deep School Teal** (`primary-foreground`): สีข้อความบน primary และข้อความ accent ที่ต้องการน้ำหนักสูง
- **Institution Teal** (`ring`): สี focus ring และ interaction border เพื่อบอกสถานะ active โดยไม่แย่งสายตาจากเนื้อหา

### Secondary

- **Soft Action Tint** (`accent`): พื้นหลัง hover ของเมนู ปุ่ม ghost และ event ขนาดเล็ก
- **Action Ink** (`accent-foreground`): ข้อความหรือ icon ที่วางบน accent tint

### Tertiary

- **Present Green** (`success`): สถานะมาเรียนหรือมาปฏิบัติงานในกราฟและตัวชี้วัด
- **Late Amber** (`warning`): สถานะสายหรือรอตรวจสอบ
- **Leave Blue** (`info`): สถานะลา
- **Absent Red** (`danger`, `destructive`): สถานะขาด หรือ action ที่ลบ/รีเซ็ตข้อมูล

### Neutral

- **School Canvas** (`background`): พื้นหลังหลักของ app ช่วยแยก content surface โดยไม่ทำให้หน้าดูแบน
- **Official Ink** (`foreground`): ข้อความหลัก ใช้กับหัวข้อ ตัวเลข และข้อมูลสำคัญ
- **Paper Surface** (`card`): พื้นผิวของ card, sidebar, header, table container และ form
- **Quiet Field** (`muted`): พื้นหลังรองสำหรับ empty icon, mini stat, hover และ disabled
- **Administrative Gray** (`muted-foreground`): ข้อความรอง คำอธิบาย และ metadata
- **Ledger Line** (`border`, `input`): เส้นแบ่งและกรอบช่องกรอกที่ต้องมองเห็นแต่ไม่แข็ง

### Named Rules

**The Quiet Accent Rule.** Accent เขียวอมฟ้าต้องใช้เพื่อบอก action, current selection, focus หรือสถานะเท่านั้น ห้ามใช้เป็น decoration ทั่วหน้า

**The Semantic Color Rule.** สีเขียว เหลือง ฟ้า แดง ใช้กับความหมายของข้อมูลเท่านั้น ไม่ใช้เพื่อความสวยงามล้วนๆ

## 3. Typography

**Display Font:** Kanit (with sans-serif fallback)
**Body Font:** Kanit (with sans-serif fallback)
**Label/Mono Font:** Kanit with tabular numbers where needed

**Character:** Typography ของระบบเป็น sans ไทยเดียวทั้งระบบ น้ำหนักชัด ระยะตัวอักษรปกติ และไม่ใช้ heading ใหญ่เกินงาน product UI จุดแข็งคืออ่านเร็วในฟอร์ม ตาราง และรายงาน

### Hierarchy

- **Display** (600, 1.5rem to 2rem, 1.25): ใช้เฉพาะชื่อหน้าหลักหรือ dashboard summary ห้ามใช้กับ card ภายใน
- **Headline** (600, 1.5rem, 1.3): ชื่อหน้า เช่น ข้อมูลรายบุคคล, Dashboard ภาพรวมโรงเรียน
- **Title** (600, 1.125rem, 1.4): ชื่อ card, section, dialog หรือกลุ่มข้อมูล
- **Body** (400, 0.875rem to 1rem, 1.6): ข้อความทั่วไป คำอธิบาย รายละเอียด และเนื้อหาในตาราง
- **Label** (500, 0.875rem, 1.4): label ฟอร์ม ปุ่ม เมนู และสถานะสั้นๆ

### Named Rules

**The No Display Drama Rule.** Product UI นี้ห้ามใช้ตัวอักษร hero-scale หรือ fluid typography เพื่อสร้างความตื่นเต้น หน้าที่ของ type คือทำให้ครูอ่านและตัดสินใจเร็ว

**The Thai Legibility Rule.** ข้อความไทยต้องใช้ line-height ที่หายใจได้และ letter spacing เป็น `0` เสมอ ห้ามบีบตัวอักษรเพื่อให้ดูเท่

## 4. Elevation

ระบบใช้ tonal layering กับเส้นขอบเป็นหลัก และใช้ shadow ต่ำมากเพื่อแยกชั้นข้อมูล เงาไม่ใช่องค์ประกอบตกแต่ง แต่เป็นสัญญาณของ container, popover, tooltip หรือ state ที่ลอยขึ้นจากพื้นผิว

### Shadow Vocabulary

- **Surface Hairline** (`0 1px 2px rgba(23, 33, 31, 0.04)`): ใช้กับ card และปุ่ม outline ที่ต้องแยกจากพื้นหลังอย่างสุภาพ
- **Popover Lift** (`shadow-lg` / `shadow-xl` in Tailwind): ใช้เฉพาะ tooltip, popover, modal หรือ calendar event preview ที่ต้องอยู่เหนือข้อมูลอื่น
- **No-Shadow Print** (`shadow-none`): ใช้กับเอกสาร print/report เสมอ เพราะเอกสารราชการต้องชัดและไม่ดูเหมือนภาพหน้าจอ

### Named Rules

**The Flat Until Needed Rule.** พื้นผิวปกติแบนและมีขอบบาง เงาหนักจะเกิดได้เฉพาะเมื่อ element ลอยทับเนื้อหา เช่น tooltip หรือ dialog

## 5. Components

### Buttons

- **Shape:** มุมโค้งสุภาพ (8px radius)
- **Primary:** พื้นหลัง School Mist Green กับข้อความ Deep School Teal สูง 44px และ padding แนวนอน 16px
- **Hover / Focus:** hover เปลี่ยน tint เล็กน้อย, focus ใช้ ring สี Institution Teal, disabled ลด opacity และปิด pointer events
- **Secondary / Ghost / Outline:** outline ใช้พื้นขาวและ border input, ghost ใช้เฉพาะพื้นที่ sidebar/action ที่ไม่ใช่ primary task

### Chips

- **Style:** rounded pill ใช้ tint อ่อน เช่น `#edf6f4` กับข้อความ teal สำหรับ filter/status ที่ไม่ใช่ warning
- **State:** selected ต้องมีความต่างด้วยสีและข้อความ ไม่ใช้สีเพียงอย่างเดียว

### Cards / Containers

- **Corner Style:** card ใช้มุมโค้ง 12px หรือน้อยกว่า ห้าม over-round
- **Background:** Paper Surface บน School Canvas
- **Shadow Strategy:** ใช้ Surface Hairline และ border บาง หลีกเลี่ยง ghost-card shadow หนัก
- **Border:** Ledger Line เป็น default เพื่อให้ container อ่านง่ายบนพื้นหลังเทาอ่อน
- **Internal Padding:** 20px บน mobile และ 24px บน desktop เป็นค่าเริ่มต้น

### Inputs / Fields

- **Style:** สูง 44px พื้นขาว ขอบ Ledger Line มุม 8px และ padding 12px
- **Focus:** border และ ring เปลี่ยนเป็น Institution Teal แบบนุ่ม
- **Error / Disabled:** error ใช้ red tint พร้อมข้อความอธิบาย, disabled ใช้ muted background และลด opacity

### Navigation

Sidebar desktop กว้าง 240px ใช้พื้นขาว แบ่งกลุ่มเมนูด้วย label ขนาดเล็กและ icon จาก lucide เมนู hover ใช้ Soft Action Tint และข้อความ Action Ink ส่วน mobile ใช้ bottom-like compact nav ภายใต้ header โดยคง icon + label ที่อ่านได้

### Signature Component

**StatusBadge** เป็น signature component สำหรับระบบสถานะโรงเรียน ใช้ icon + label + semantic tint ทุกครั้ง เช่น มาเรียน, สาย, ลา, ขาด, ตรวจสอบแล้ว สีไม่เคยเป็นสัญญาณเดียวของความหมาย

## 6. Do's and Don'ts

### Do:

- **Do** ใช้พื้นหลัง `#f5f7f8` และ surface ขาวเพื่อให้ระบบดูสงบและแยกข้อมูลเป็นชั้น
- **Do** ใช้ accent เขียวอมฟ้าเฉพาะกับ primary action, selected state, focus และสถานะที่เกี่ยวข้อง
- **Do** ใส่วันที่ บริบท และสถานะบนหน้าที่เกี่ยวข้องกับการเช็คชื่อหรือรายงานเสมอ
- **Do** ใช้ StatusBadge หรือข้อความกำกับทุกสถานะ ห้ามปล่อยให้ผู้ใช้ตีความจากสีอย่างเดียว
- **Do** ทำตารางให้เลื่อนแนวนอนได้บนจอเล็ก และให้หัวตาราง/label อ่านได้แม้ข้อมูลยาว

### Don't:

- **Don't** ทำให้ระบบดูเหมือน dashboard ราชการเก่าที่แน่นและรกจนผู้ใช้หา action สำคัญไม่เจอ
- **Don't** ใช้สีจัดเกินไป, glassmorphism หนักๆ, gradient text, orb decoration หรือเอฟเฟกต์ที่ไม่ช่วยงานจริง
- **Don't** ใช้เงาหนักคู่กับ border บางบน card/button เพราะจะกลายเป็น ghost-card pattern
- **Don't** ซ่อนข้อมูลสำคัญไว้หลัง interaction ที่เดายาก เช่น hover-only บน mobile หรือ modal ที่ไม่จำเป็น
- **Don't** ใช้ heading ใหญ่เกิน context ภายใน card, table, sidebar หรือฟอร์ม

---
name: NCSS 2026
description: ระบบสารสนเทศโรงเรียนพื้นเทาอ่อนอ่านง่าย ใช้สีประจำโรงเรียนแดง-ส้มกับ action และสถานะสำคัญ
colors:
  background: "#f3f6fa"
  foreground: "#182033"
  card: "#ffffff"
  primary: "#9b0f06"
  primary-foreground: "#fff7ec"
  accent: "#fff0e5"
  accent-foreground: "#5e0006"
  muted: "#eef2f6"
  muted-foreground: "#596579"
  border: "#dfe5ec"
  input: "#cfd8e3"
  ring: "#b52a08"
  destructive: "#9b0f06"
  success: "#2f855a"
  warning: "#c7360a"
  info: "#0284c7"
  danger: "#9b0f06"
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

**Creative North Star: "ระบบโรงเรียนที่สงบ อ่านง่าย และมีสำเนียงแสด-แดง"**

NCSS 2026 เป็นระบบงานภายในโรงเรียน จึงต้องอ่านง่ายก่อนเสมอ พื้นหลักใช้ `#F3F6FA` และ surface สีขาวเพื่อให้ครูและธุรการทำงานได้นานโดยไม่ล้า สีประจำโรงเรียนแสด-แดงใช้เป็นสำเนียงของระบบ ไม่ใช่สีพื้นหลัก สีแดงทางการ `#9B0F06` ใช้กับปุ่มหลักและ action สำคัญ ส่วน `#B52A08` ใช้เป็น brand/focus และ `#C7360A` ใช้กับ hover หรือ warning ระยะสั้น

ระบบต้องดูเป็นเครื่องมือทำงานจริง: อ่านง่าย ใช้งานเร็ว เป็นทางการ และเหมาะกับบริบทโรงเรียน สีแบรนด์ต้องช่วยนำสายตาไปยัง action สำคัญ ไม่ใช่แย่งความสนใจจากข้อมูล

## 2. Color Rules

- **Primary Action:** ใช้ `#9B0F06` สำหรับปุ่มหลัก ปุ่มยืนยัน และ action สำคัญเท่านั้น
- **Brand/Focus:** ใช้ `#B52A08` กับ focus ring, selected state และเส้นนำสายตา ไม่ใช้ถมพื้นที่ยาว
- **School Orange:** ใช้ `#C7360A` สำหรับ hover accent, warning, graph highlight และจุดนำสายตาสั้น ๆ โดยรักษา contrast อย่างน้อย WCAG AA บนพื้นหลัก
- **Neutral Surface First:** พื้นหลักใช้ `#F3F6FA` และ surface ขาว ส่วน `#FFF0E5` ใช้เฉพาะ tint ของ active/hover หรือจุดเน้นเล็ก ๆ เท่านั้น
- **Semantic Safety:** สีสถานะข้อมูลยังต้องมีความหมายของตัวเอง เช่น มาเรียนใช้เขียว, ลาใช้ฟ้า, ขาดใช้แดงเข้ม เพื่อไม่ให้ครูตีความผิด

## 3. Components

### Buttons

ปุ่มหลักเป็นพื้นแดงเข้มและข้อความครีมอ่อน สูงอย่างน้อย 44px เพื่อกดง่ายบนมือถือ Hover เปลี่ยนเป็นแดงเข้มกว่าเดิม ไม่ใช้ gradient หรือ glow หนัก ปุ่มรองใช้พื้น `card` หรือ `secondary` พร้อม border อุ่น เพื่อคงความเป็นทางการ

### Navigation

เมนูที่เลือกใช้พื้น `#FFF0E5` อ่อน ๆ และข้อความแดงเข้ม ส่วน sidebar/header ใช้พื้นผิวขาวกับเส้นขอบ `#DFE5EC` เพื่อให้ระบบมีบุคลิกโรงเรียนโดยยังอ่านง่าย

### Cards and Tables

Card ใช้พื้นขาว `#FFFFFF`, border `#DFE5EC` และ shadow ต่ำ ตารางใช้ header `#EEF3F8`, แถวสลับ `#F8FAFC` และ row hover `#EDF4FB` เพื่อให้ข้อมูลจำนวนมากอ่านเป็นแถวได้ง่าย ไม่ใช้สีเข้มกับพื้นที่ข้อมูลยาว

### Status and Charts

Status badge ต้องมี icon + label เสมอ สีไม่ใช่สัญญาณเดียวของความหมาย กราฟใช้สี semantic ตามข้อมูล: เขียวสำหรับมาเรียน/สำเร็จ, เหลืองหรือส้มสำหรับสาย/รอดำเนินการ, แดงสำหรับขาด/ผิดพลาด, ฟ้าสำหรับลาและ “ขออนุญาตเข้าสาย”

## 4. Motion

Motion ใช้เพื่อ feedback เท่านั้น: hover ยกขึ้นเล็กน้อย, active กลับเข้าที่, focus ring ชัดเจน ระยะเวลา 150-220ms และต้องเคารพ `prefers-reduced-motion`

## 5. Don'ts

- ห้ามใช้ gradient text, glassmorphism หนัก, shadow หนา หรือ decoration ที่ไม่ช่วยงานจริง
- ห้ามถมสีแดง/แสดทั้งหน้า เพราะจะทำให้ระบบดูตึงและอ่านรายงานยาก
- ห้ามใช้สีประจำโรงเรียนแทน semantic status ทั้งหมด
- ห้ามใช้มุมโค้งใหญ่เกินไปกับ card/form เพราะระบบต้องดูเป็นทางการ

## 6. Implementation source of truth

- ค่า token ที่ถูกใช้งานจริงอยู่ที่ `src/app/globals.css` ภายใต้ `:root` และ `@theme inline` เอกสารนี้เป็นคำอธิบายเชิงนโยบาย ไม่ควรสร้างสีใหม่ใน component โดยไม่เพิ่ม token ก่อน
- shell และ component หลักต้องใช้ semantic token เช่น `bg-card`, `bg-surface`, `text-muted-foreground`, `text-brand` และ `ring-brand-border` เพื่อให้เปลี่ยนธีมได้จากจุดเดียว
- ตารางรายงานทุกชนิดใช้แถวขาว–เทาสลับกัน (`--table-row-stripe`) และ hover (`--table-row-hover`) โดยให้สีทั้งแถวสอดคล้องกัน ไม่ลงสีเฉพาะ cell
- ปฏิทินมีข้อยกเว้นด้านความหนาแน่น: ชื่อกิจกรรมบนจอเล็กใช้ตัวอักษร 9px และตัดบรรทัดเพื่อให้เห็นหลายงานในวันเดียว รายละเอียดเต็มต้องเปิดอ่านได้จาก drawer/detail view ไม่ควรแก้ด้วยการขยายทั้ง grid
- สี `#0284C7` เป็น semantic info ที่สงวนไว้สำหรับ “ขออนุญาตเข้าสาย” ในกราฟและรายละเอียด ไม่ใช่สี brand ใหม่
- การปรับ design รอบถัดไปต้องแก้ token และเอกสารนี้พร้อมกัน แล้วตรวจ responsive, focus, reduced-motion และ contrast ก่อนนำไปใช้ในทุกบทบาท

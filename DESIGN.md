---
name: NCSS 2026
description: ระบบสารสนเทศโรงเรียนพื้นขาวอ่านง่าย ใช้สีประจำโรงเรียนแสด-ดำกับ action และสถานะสำคัญ
colors:
  background: "#f6f7f8"
  foreground: "#241514"
  card: "#ffffff"
  primary: "#9b0f06"
  primary-foreground: "#fff7ec"
  accent: "#f5e6d0"
  accent-foreground: "#5e0006"
  muted: "#f1f3f4"
  muted-foreground: "#61666b"
  border: "#dfe3e6"
  input: "#cfd5d9"
  ring: "#c7360a"
  destructive: "#9b0f06"
  success: "#2f855a"
  warning: "#c7360a"
  info: "#2c6f86"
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

**Creative North Star: "ระบบโรงเรียนพื้นขาวที่มีสำเนียงแสด-ดำ"**

NCSS 2026 เป็นระบบงานภายในโรงเรียน จึงต้องอ่านง่ายก่อนเสมอ พื้นหลักใช้ขาวและเทาอ่อนเพื่อให้ครูและธุรการทำงานได้นานโดยไม่ล้า สีประจำโรงเรียนแสด-ดำใช้เป็นสำเนียงของระบบ ไม่ใช่สีพื้นหลัก สีเข้ม `#5E0006` และแดงทางการ `#9B0F06` ใช้กับปุ่มหลัก เมนูที่เลือก และจุดยืนยันการกระทำ สีแสดเข้ม `#C7360A` ใช้เป็น accent สำหรับ hover, focus, warning และกราฟบางส่วน

ระบบต้องดูเป็นเครื่องมือทำงานจริง: อ่านง่าย ใช้งานเร็ว เป็นทางการ และเหมาะกับบริบทโรงเรียน สีแบรนด์ต้องช่วยนำสายตาไปยัง action สำคัญ ไม่ใช่แย่งความสนใจจากข้อมูล

## 2. Color Rules

- **Primary Action:** ใช้ `#9B0F06` สำหรับปุ่มหลัก ปุ่มยืนยัน และ action สำคัญเท่านั้น
- **Deep Official Ink:** ใช้ `#5E0006` เป็น hover หรือข้อความ/เส้นที่ต้องมีน้ำหนักสูง ห้ามถมพื้นที่ใหญ่เกินจำเป็น
- **School Orange:** ใช้ `#C7360A` สำหรับ focus ring, hover accent, warning, graph highlight และจุดนำสายตาสั้น ๆ โดยรักษา contrast อย่างน้อย WCAG AA บนพื้นหลัก
- **Neutral Surface First:** พื้นหลักเป็นขาว/เทาอ่อน ส่วน `#EED9B9` ใช้เฉพาะ tint ของ active/hover หรือจุดเน้นเล็ก ๆ เท่านั้น
- **Semantic Safety:** สีสถานะข้อมูลยังต้องมีความหมายของตัวเอง เช่น มาเรียนใช้เขียว, ลาใช้ฟ้า, ขาดใช้แดงเข้ม เพื่อไม่ให้ครูตีความผิด

## 3. Components

### Buttons

ปุ่มหลักเป็นพื้นแดงเข้มและข้อความครีมอ่อน สูงอย่างน้อย 44px เพื่อกดง่ายบนมือถือ Hover เปลี่ยนเป็นแดงเข้มกว่าเดิม ไม่ใช้ gradient หรือ glow หนัก ปุ่มรองใช้พื้น `card` หรือ `secondary` พร้อม border อุ่น เพื่อคงความเป็นทางการ

### Navigation

เมนูที่เลือกใช้พื้นครีมเข้มขึ้นเล็กน้อยและข้อความแดงเข้ม ส่วน sidebar/header ใช้พื้นผิวขาวอมครีมและเส้นขอบอุ่น เพื่อให้ระบบมีบุคลิกโรงเรียนโดยยังอ่านง่าย

### Cards and Tables

Card ใช้พื้น `#fffdf9`, border อุ่น, shadow ต่ำมาก ตารางใช้ header ครีมอ่อนและ row hover อ่อน ๆ ไม่ใช้สีเข้มกับพื้นที่ข้อมูลยาว เพราะจะทำให้รายงานอ่านยาก

### Status and Charts

Status badge ต้องมี icon + label เสมอ สีไม่ใช่สัญญาณเดียวของความหมาย กราฟใช้สีประจำโรงเรียนเฉพาะ late/absent/issue และใช้สีเขียวกับข้อมูลเชิงบวกเพื่อคงความเข้าใจตามธรรมชาติ

## 4. Motion

Motion ใช้เพื่อ feedback เท่านั้น: hover ยกขึ้นเล็กน้อย, active กลับเข้าที่, focus ring ชัดเจน ระยะเวลา 150-220ms และต้องเคารพ `prefers-reduced-motion`

## 5. Don'ts

- ห้ามใช้ gradient text, glassmorphism หนัก, shadow หนา หรือ decoration ที่ไม่ช่วยงานจริง
- ห้ามถมสีแดง/แสดทั้งหน้า เพราะจะทำให้ระบบดูตึงและอ่านรายงานยาก
- ห้ามใช้สีประจำโรงเรียนแทน semantic status ทั้งหมด
- ห้ามใช้มุมโค้งใหญ่เกินไปกับ card/form เพราะระบบต้องดูเป็นทางการ

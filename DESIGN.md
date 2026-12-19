---
name: NCSS 2026
description: NCSS 2026 — Campus Workspace B for login, PWA shell/offline fallback, the authenticated shell, role home pages, screen reports, and Milestone 6 operational workflows.
colors:
  campus-background: "#eef1fc"
  campus-foreground: "#182238"
  campus-primary: "#3454cf"
  campus-primary-foreground: "#ffffff"
  campus-muted: "#eef1f7"
  campus-muted-foreground: "#56627a"
  campus-accent: "#e9efff"
  campus-accent-foreground: "#2542b0"
  campus-brand-soft-hover: "#dce5ff"
  campus-brand-border: "#c3cff5"
  campus-border: "#e6eaf3"
  campus-input: "#8997b1"
  campus-destructive: "#b4233c"
  campus-destructive-hover: "#8f1830"
  campus-table-header: "#edf1f8"
  campus-table-row-stripe: "#f8faff"
  campus-table-row-hover: "#edf1ff"
  chart-axis: "#56627a"
  chart-grid: "#e6eaf3"
  chart-hover: "#edf1ff"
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
  campus-panel: "16px"
  campus-control: "10px"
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
  campus-panel:
    backgroundColor: "{colors.card}"
    textColor: "{colors.campus-foreground}"
    rounded: "{rounded.campus-panel}"
  campus-desktop-navigation-item:
    rounded: "{rounded.campus-control}"
    padding: "8px 20px"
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

## Campus Workspace B — phased production implementation

The user approved direction B and the Milestone 3 catalog. Milestones 4–5 implement that world in the authenticated shell, role home pages and screen reports on Local; this is not a claim that the whole application redesign or release is complete. The prototype remains a separate mock-data reference, not production business logic.

### Scope and authority

- `src/app/campus-workspace.css` scopes B overrides to `.campus-workspace`; `src/app/globals.css` retains the legacy `:root` defaults and maps semantic utilities through `@theme inline`, including `--destructive-hover` (`#8f1830` under B, `#7d0b04` legacy), `--success` (`#2f855a`), and `caret-color: var(--brand)` on inputs and textareas.
- Frontmatter keys prefixed `campus-` describe that scoped implementation. Unprefixed tokens and the legacy sections below describe the retained defaults, not the blue authenticated shell. White cards/surfaces and Kanit remain shared.
- `/login` (using `.campus-workspace.campus-workspace-auth`), the PWA manifest (`#3454cf` / `#eef1fc`), viewport `themeColor`, and `public/offline.html` now share the Campus Workspace B identity. Print keeps its own white-background/hidden-navigation rules.
- Screen reports use the B report header, filter, summary, table and chart foundations; operational forms, home panels, notices, and info banners use semantic B tokens (`brand-soft`, `brand-border`, `surface-strong`, `muted`) instead of ad-hoc `sky-*`/`slate-*` classes. Default `Card` radius is `12px` (`rounded-xl`), while home panels use `16px`. Print/PDF and the approved student ID card remain separately governed.
- High-traffic admin operational pages (`/admin/people`, `/admin/data-health`, `/admin/settings`) now follow the same Campus Workspace B patterns: unified `FilterToolbar` with flat non-nested `divide-y` mobile lists, solid `SectionNav` (`min-h-11`, `rounded-xl`), `CardHeader` icon chips on `bg-surface-strong/70`, `MetricStrip` with semantic tones/units and drill-down links, and Thai Buddhist date formatting.
- `prototypes/campus-workspace/DESIGN.md` records the approved prototype. Production CSS is authoritative for implemented values: for example, production active tint is `campus-accent`, rather than assuming every prototype value was copied unchanged.

### Visual rules

Campus B uses cobalt primary actions and focus, a light lavender canvas, dark blue-black text, muted blue-gray supporting text, and white working surfaces. Danger is distinct from primary action: `campus-destructive` is the destructive fill and `campus-destructive-hover` is its darker hover. Existing attendance/status meanings remain intact; never recolor every status as brand blue.

Report charts consume semantic CSS variables through `reportChartTheme`; they do not own raw palette literals. Axes, grids and hover use neutral Campus B tokens while attendance/SDQ series preserve status meaning. Every graph states its unit, and standalone KPI values display a visible unit unless the value already contains a percentage.

Charts below the initial viewport or inside a collapsed disclosure defer their Recharts code until they approach the viewport. Their loading state reserves the same computed height as the rendered chart so deferred loading does not cause layout shift; chart data and text summaries remain available from the server-rendered page.

Keep Kanit through the existing `--font-kanit`/sans mapping; the prototype heading scale is not a new global type override. The home summary uses 14px labels and 24px semibold, tabular figures. Scoped panels use the soft shadow `0 6px 24px rgb(35 54 114 / 7%)`. Home panels, summary and disclosures have 16px corners; desktop navigation controls have 10px corners. These do not imply that every inherited report card or form control has already changed radius. Retain readable fields, visible focus and existing reduced-motion support; do not add glass, gradients or decorative texture.

Motion in Campus Workspace explains state instead of decorating page load. Centered dialogs arrive through a short depth transition, while navigation and editing sheets move from the right edge that owns them. Routine controls acknowledge a press within 120ms. Entrances stay within 160–220ms, use no new runtime dependency, and collapse to effectively zero duration under `prefers-reduced-motion: reduce`. Do not add repeated card entrances, scroll reveals, bounce, or motion that delays daily work.

PWA updates activate in the background without showing a technical update prompt or forcing the current page to reload. Present only actionable connection state in one compact status surface above mobile navigation, with plain-language consequences and a direct recovery action. Cache only versioned application assets and the public offline fallback; never store authenticated HTML, API responses, student data, reports, or submitted form data for offline use.

### Shell and responsive behavior

The white header is sticky. On staff desktop (`≥1024px`), the utility cluster groups `QuickJump` (`Ctrl+K` / `⌘K` command palette with multi-token Thai/English menu search and people-search shortcut), `NotificationBell`, and `AccountMenu` (profile, password, notifications, and sign-out in one popover with `data-sensitive-identity` markers). Navigation shows 6 role-tailored links plus the searchable all-menu drawer on desktop, while preserving the 5-slot fixed bottom bar with safe-area padding below `1024px`. Nested staff routes render clickable `DashboardBreadcrumb` links above page content with zero added height on top-level/home pages. The container is capped at 90rem with fluid 1rem–2.5rem side padding. Summary cells change from two to four columns at 640px.

`WorkspaceHeaderMetrics` measures the actual header height with `ResizeObserver` and shares `--campus-header-height` with sticky consumers; CSS heights are fallbacks, not fixed assumptions for enlarged text. Sticky submenus/editors sit below the measured shell. Mobile page-bottom actions and content reserve space above navigation; dialog footers keep their own top-layer bottom edge. Home daily-operation lists use normal page scrolling rather than a nested scroll region.

### Milestone boundaries

Role home pages prioritize each role's existing work: teacher recording/check-in, student actions, and administrative summaries with access to complete lists. Screen reports use full-row zebra stripes, right-aligned tabular numeric columns, horizontally scrollable wide tables without nested vertical page traps, grouped headings where units differ, and compact mobile representations. Preserve authorization, data contracts, server actions, status calculations and all existing business states. Do not import prototype delays, mock data or demonstration controls. See `docs/ui-overhaul-milestone-4.md` and `docs/ui-overhaul-milestone-5.md` for implementation and QA status; acceptance/release is a separate decision.

## Legacy defaults — outside the Campus Workspace scope

The following retained guidance applies to the legacy identity. Where an authenticated surface inherits B tokens, the scoped rules above take precedence; component-specific redesign remains phased.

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
- ปฏิทินมีข้อยกเว้นด้านความหนาแน่น: ชื่อกิจกรรมบนจอเล็กใช้ตัวอักษร 9px และบนจอกว้างใช้ 11px พร้อมตัดบรรทัดเพื่อให้เห็นหลายงานในวันเดียว ปุ่มกดคงขนาดสัมผัสอย่างน้อย 44px บนมือถือ และชื่อเต็มอ่านได้จากรายละเอียด/รายการทั้งหมด ไม่ควรแก้ด้วยการขยายทั้ง grid
- สี `#0284C7` เป็น semantic info ที่สงวนไว้สำหรับ “ขออนุญาตเข้าสาย” ในกราฟและรายละเอียด ไม่ใช่สี brand ใหม่
- การปรับ design รอบถัดไปต้องแก้ token และเอกสารนี้พร้อมกัน แล้วตรวจ responsive, focus, reduced-motion และ contrast ก่อนนำไปใช้ในทุกบทบาท

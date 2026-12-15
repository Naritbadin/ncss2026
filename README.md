# NCSS 2026

ระบบสารสนเทศโรงเรียนสำหรับโรงเรียนนาจานศึกษา ครอบคลุมข้อมูลนักเรียน บุคลากร ปีการศึกษา ห้องเรียน ครูที่ปรึกษา การมาเรียน การมาปฏิบัติงาน งานติดตามและหนังสือเข้า ปฏิทิน ประกาศ รูปทะเบียนบุคคล SDQ ระบบดูแลช่วยเหลือนักเรียน การแจ้งเตือน PWA และรายงานสำหรับผู้บริหาร

Production: [https://2026.ncss.ac.th](https://2026.ncss.ac.th) (รุ่นปัจจุบันที่ deploy: `v2.10.1`)

## เทคโนโลยีหลัก

- Next.js `15.5.28` App Router, React `19.2.4` และ TypeScript
- Tailwind CSS 4 และ component ภายในโปรเจกต์ (Campus Workspace B สำหรับพื้นที่หลังเข้าสู่ระบบ)
- MySQL ผ่าน `mysql2/promise`
- `pdf-lib` และ TH Sarabun สำหรับรายงาน PDF ทางการ 7 แบบ
- `recharts` (โหลดแบบ deferred), `@dnd-kit/*` (จัดลำดับเลขที่นักเรียน), `sharp` (ประมวลผลรูปทะเบียนบุคคล), `read-excel-file` (นำเข้า DMC) และ `web-push` (แจ้งเตือน PWA)
- Playwright, Axe และ Node test runner สำหรับการตรวจสอบระบบ
- Oracle Cloud VPS เป็น production เพียงระบบเดียว โดยใช้ Nginx, systemd และ Docker MySQL 8.4

## บทบาทผู้ใช้

- `admin`: จัดการข้อมูลและงานปฏิบัติการของโรงเรียน
- `teacher`: ดูข้อมูลนักเรียนทั้งหมดทั้งโรงเรียน รวมข้อมูลอ่อนไหว สุขภาพ ครอบครัว และ student-care แต่แก้ไขข้อมูลได้เฉพาะขอบเขตที่รับผิดชอบ (เช่น ห้องที่ปรึกษา)
- `trainee` (นักศึกษาฝึกสอน): บุคลากรชั่วคราวที่ใช้งานได้เฉพาะช่วงวันเริ่ม–สิ้นสุดการฝึกสอน มีสิทธิ์เทียบเท่าครูรวมถึงการเป็นครูที่ปรึกษา
- `executive`: ดู dashboard และรายงานทั้งโรงเรียน และจัดการปฏิทิน ประกาศ งานติดตาม และหนังสือเข้าได้ตามสิทธิ์ โดยไม่มีสิทธิ์แก้ไขข้อมูลทะเบียนนักเรียน/บุคลากร/การเช็กชื่อ/SDQ/ดูแลช่วยเหลือ
- `student`: ดู portal, การมาเรียน, บัตรนักเรียน, SDQ, กล่องแจ้งเตือน และแก้ข้อมูลโปรไฟล์ส่วนที่อนุญาตของตนเอง

สิทธิ์ของ route และ mutation ต้องตรวจบนเซิร์ฟเวอร์เสมอ การซ่อนปุ่มหรือเมนูไม่ถือเป็นการควบคุมสิทธิ์

## เริ่มใช้งานในเครื่อง

ต้องมี Node.js รุ่น LTS ที่ยังได้รับการสนับสนุน (แนะนำ Node.js 24), npm และ MySQL ที่เข้าถึงได้ (เช่น ผ่าน PuTTY SSH tunnel ไปยัง `127.0.0.1:13306`)

```powershell
npm ci
Copy-Item .env.example .env.local
```

หลังคัดลอก `.env.example` ให้กำหนดค่าจริงใน `.env.local` โดยไม่ commit ไฟล์ดังกล่าวขึ้น Git แล้วจึงรัน:

```powershell
npm run db:migrate
npm run dev
```

เปิด [http://127.0.0.1:3000](http://127.0.0.1:3000)

ตัวแปรสำคัญประกอบด้วย `DATABASE_URL`, `INTEGRATION_DATABASE_URL` (สำหรับฐานทดสอบที่ลงท้าย `_test`), `AUTH_SECRET`, `CRON_SECRET`, `UPLOAD_ROOT` และชุด `PUSH_VAPID_*` สำหรับแจ้งเตือน PWA ดูรายการทั้งหมดได้ใน `.env.example` หากเปิด TLS ระหว่างแอปกับ MySQL บน VPS ให้กำหนด `DATABASE_CA_CERT` หรือ `DATABASE_CA_CERT_PATH` เพิ่มเติม

## คำสั่งที่ใช้บ่อย

```powershell
npm run lint               # ESLint
npm run typecheck          # TypeScript
npm run test:unit          # unit tests และ migration manifest tests
npm run test:migrations    # ตรวจ migration และ checksum (001-036)
npm run test:integration   # smoke test กับฐานทดสอบ (_test)
npm run test:e2e           # Playwright
npm run test:ux:roles      # QA หน้าจอตามบทบาท
npm run perf:ui:check      # ตรวจงบประสิทธิภาพ UI จาก production build
npm run build              # production build (ควรปิด npm run dev ก่อน)
npm run verify             # ชุดตรวจสอบหลัก (static, unit, migration, integration, build, assets)
npm run verify:release     # release gate บังคับฐาน _test (ไม่อนุญาตให้ข้าม integration)
npm run verify:workflows   # ชุด browser workflow QA แยกบนฐาน _test
```

การตรวจที่ใช้ฐานข้อมูลต้องชี้ไปยังฐานทดสอบหรือฐานที่ได้รับอนุญาต ห้ามรัน reset, cleanup หรือ migration แบบทำลายข้อมูลกับ production โดยไม่ได้รับอนุมัติอย่างชัดเจน

## โครงสร้างโปรเจกต์

```text
src/app/                  routes, layouts, API และ route handlers
src/actions/              server actions และ mutation
src/components/           shared UI และฟอร์ม
src/lib/                  authentication, domain rules, queries, notifications และ PDF
database/migrations/      migration ตามลำดับ 001-036
database/scripts/         migration runners, imports และ integration checks
assets/pdf/               แม่แบบ PDF และฟอนต์ฝั่งเซิร์ฟเวอร์
assets/profile-images/    สินทรัพย์รูปอ้างอิง
ops/                      systemd units และ monitoring config สำหรับ VPS
scripts/                  QA, performance, asset checks, backup และ VPS deployment
e2e/                      Playwright tests
docs/                     เอกสารการออกแบบโมดูล release readiness และงานปฏิบัติการ
```

## ฐานข้อมูลและ deployment

- ใช้ `npm run db:migrate` เพื่อรัน migration ที่ยังไม่เคยใช้ ห้ามแก้ migration ที่ deploy แล้ว
- Production ใช้ MySQL 8.4 ใน Docker บน VPS และรับการเชื่อมต่อเฉพาะ `127.0.0.1:3306`
- แอปรันด้วย systemd service `ncss2026` หลัง Nginx ที่ `https://2026.ncss.ac.th` และเก็บไฟล์อัปโหลดถาวรที่ `/opt/ncss2026/shared/uploads`
- Deploy เฉพาะ Git tag ด้วย `sudo ncss-deploy vMAJOR.MINOR.PATCH` เมื่อการตรวจสอบในเครื่องผ่านและได้รับคำสั่งให้ deploy และใช้ `scripts/rollback-vps.sh <tag>` เมื่อต้องย้อนเฉพาะโค้ด
- Deployment script ไม่รัน migration; ต้องสำรองฐานข้อมูลคู่กับ uploads (`scripts/backup-vps-release-data.sh`), เปิด maintenance mode และรัน migration เป็นขั้นตอนแยกที่ได้รับการยืนยัน
- VPS มี systemd timers 9 ตัว ครอบคลุมการสำรองฐาน (`ncss-mysql-backup.timer`), `ncss-system-monitor.timer`, `health-check`, `audit-retention` และแจ้งเตือน PWA 5 รอบ (`notify-deliver`, `notify-check-in`, `notify-homeroom`, `notify-morning-summary`, `notify-check-out`)
- หลัง deploy ให้ตรวจ `/api/health`, บทบาทผู้ใช้หลัก และ `/admin/data-health`

รายละเอียด backup, restore, monitoring และ incident response อยู่ที่ [`docs/operations.md`](docs/operations.md)

## เอกสารสำคัญ

- [`ncss2026-handoff.md`](ncss2026-handoff.md): สรุปสถานะปัจจุบัน แนวทางพัฒนา และความเสี่ยงสำหรับเริ่ม session ใหม่
- [`PRODUCT.md`](PRODUCT.md): เป้าหมาย ผู้ใช้ และหลักการผลิตภัณฑ์
- [`DESIGN.md`](DESIGN.md): design system (Campus Workspace B และค่าพื้นฐาน) และข้อกำหนด UI
- [`CONTEXT.md`](CONTEXT.md): ภาษากลางและความหมายของ domain
- [`AGENTS.md`](AGENTS.md): ข้อกำหนดสำหรับการแก้โค้ด Next.js ใน repository นี้
- [`assets/pdf/README.md`](assets/pdf/README.md): โครงสร้างและข้อควรระวังของ PDF assets
- [`docs/current-system-feature-readiness-matrix.md`](docs/current-system-feature-readiness-matrix.md): ตารางความพร้อมโมดูลและงานคงค้าง
- [`docs/push-notifications-rollout.md`](docs/push-notifications-rollout.md): รายละเอียดการตั้งค่าและ rollout ระบบแจ้งเตือน PWA
- [`docs/vps-deployment.md`](docs/vps-deployment.md): release deployment และ rollback บน Oracle VPS
- [`docs/ux-ui-release-checklist.md`](docs/ux-ui-release-checklist.md): local usability, responsive evidence และ release gate ก่อนขึ้น VPS

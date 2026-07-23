# NCSS 2026

ระบบสารสนเทศโรงเรียนสำหรับโรงเรียนนาจานศึกษา ครอบคลุมข้อมูลนักเรียน บุคลากร ปีการศึกษา ห้องเรียน การมาเรียน การมาปฏิบัติงาน ปฏิทิน SDQ ระบบดูแลช่วยเหลือนักเรียน และรายงานสำหรับผู้บริหาร

Production: [https://2026.ncss.ac.th](https://2026.ncss.ac.th)

## เทคโนโลยีหลัก

- Next.js 15.5.19 App Router, React 19 และ TypeScript
- Tailwind CSS 4 และ component ภายในโปรเจกต์
- MySQL ผ่าน `mysql2/promise`
- `pdf-lib` และ TH Sarabun สำหรับรายงาน PDF ทางการ
- Playwright, Axe และ Node test runner สำหรับการตรวจสอบระบบ
- Vercel สำหรับ production ระหว่างการย้ายระบบ และ Oracle VPS สำหรับ staging ก่อน cutover

## บทบาทผู้ใช้

- `admin`: จัดการข้อมูลและงานปฏิบัติการของโรงเรียน
- `teacher`: ดูข้อมูลทั่วไปทั้งโรงเรียน และแก้ไขข้อมูลเฉพาะขอบเขตที่รับผิดชอบ
- `executive`: ดู dashboard และรายงานโดยไม่มีสิทธิ์แก้ไขข้อมูล
- `student`: ดู portal, การมาเรียน, บัตรนักเรียน, SDQ และโปรไฟล์ของตนเอง

สิทธิ์ของ route และ mutation ต้องตรวจบนเซิร์ฟเวอร์เสมอ การซ่อนปุ่มหรือเมนูไม่ถือเป็นการควบคุมสิทธิ์

## เริ่มใช้งานในเครื่อง

ต้องมี Node.js รุ่น LTS ที่ยังได้รับการสนับสนุน (แนะนำ Node.js 24), npm และ MySQL ที่เข้าถึงได้

```powershell
npm ci
Copy-Item .env.example .env
```

หลังคัดลอก `.env.example` ให้กำหนดค่าจริงใน `.env` โดยไม่ commit ไฟล์ดังกล่าวขึ้น Git แล้วจึงรัน:

```powershell
npm run db:migrate
npm run dev
```

เปิด [http://127.0.0.1:3000](http://127.0.0.1:3000)

ตัวแปรสำคัญประกอบด้วย `DATABASE_URL`, `AUTH_SECRET`, `CRON_SECRET` และ `AIVEN_CA_CERT` หรือ `AIVEN_CA_CERT_PATH` ดูรายการทั้งหมดได้ใน `.env.example`

## คำสั่งที่ใช้บ่อย

```powershell
npm run lint               # ESLint
npm run typecheck          # TypeScript
npm run test:unit          # unit tests และ migration manifest tests
npm run test:migrations    # ตรวจ migration และ checksum
npm run test:integration   # smoke test ที่ใช้ฐานข้อมูล
npm run test:e2e           # Playwright
npm run test:ux:roles      # QA หน้าจอตามบทบาท
npm run build              # production build
npm run verify             # ชุดตรวจสอบหลักก่อน deploy
```

การตรวจที่ใช้ฐานข้อมูลต้องชี้ไปยังฐานทดสอบหรือฐานที่ได้รับอนุญาต ห้ามรัน reset, cleanup หรือ migration แบบทำลายข้อมูลกับ production โดยไม่ได้รับอนุมัติอย่างชัดเจน

## โครงสร้างโปรเจกต์

```text
src/app/                  routes, layouts, API และ route handlers
src/actions/              server actions และ mutation
src/components/           shared UI และฟอร์ม
src/lib/                  authentication, domain rules, queries และ PDF
database/migrations/      migration ตามลำดับ 001-018
database/scripts/         migration runners, imports และ integration checks
assets/pdf/               แม่แบบ PDF และฟอนต์ฝั่งเซิร์ฟเวอร์
scripts/                  QA, performance และ asset checks
e2e/                      Playwright tests
docs/                     เอกสารการออกแบบโมดูลและงานปฏิบัติการ
```

## ฐานข้อมูลและ deployment

- ใช้ `npm run db:migrate` เพื่อรัน migration ที่ยังไม่เคยใช้ ห้ามแก้ migration ที่ deploy แล้ว
- `npm run vercel-build` จะรัน migration ก่อน production build
- Deploy เฉพาะเมื่อการตรวจสอบในเครื่องผ่านและได้รับคำสั่งให้ deploy
- หลัง deploy ให้ตรวจ `/api/health`, บทบาทผู้ใช้หลัก และ `/admin/data-health`

รายละเอียด backup, restore, monitoring และ incident response อยู่ที่ [`docs/operations.md`](docs/operations.md)

## เอกสารสำคัญ

- [`PRODUCT.md`](PRODUCT.md): เป้าหมาย ผู้ใช้ และหลักการผลิตภัณฑ์
- [`DESIGN.md`](DESIGN.md): design system และข้อกำหนด UI
- [`CONTEXT.md`](CONTEXT.md): ภาษากลางและความหมายของ domain
- [`AGENTS.md`](AGENTS.md): ข้อกำหนดสำหรับการแก้โค้ด Next.js ใน repository นี้
- [`assets/pdf/README.md`](assets/pdf/README.md): โครงสร้างและข้อควรระวังของ PDF assets
- [`docs/vps-deployment.md`](docs/vps-deployment.md): release deployment และ rollback บน Oracle VPS

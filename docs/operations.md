# คู่มือดูแลระบบ NCSS 2026

อัปเดตล่าสุด: 2026-08-11 (Asia/Bangkok)

Production ปัจจุบันอยู่ที่ `https://2026.ncss.ac.th` บน Oracle Cloud VPS ไม่ได้ให้บริการผ่าน Vercel แล้ว แอปและฐานข้อมูลอยู่บน VPS เครื่องเดียวกัน จึงต้องตรวจทั้ง service, container และพื้นที่ดิสก์เมื่อเกิดเหตุขัดข้อง

## 1. โครงสร้าง production

- Nginx รับ HTTPS ที่พอร์ต 443 และส่งต่อไปยัง Next.js ที่ `127.0.0.1:3000`
- systemd service `ncss2026` รัน release ที่ `/opt/ncss2026/current`
- release จริงอยู่ใต้ `/opt/ncss2026/releases/<version>`
- environment กลางอยู่ที่ `/opt/ncss2026/shared/.env.production`
- Docker container `ncss2026-mysql` รัน MySQL 8.4.10 ที่ `127.0.0.1:3306`
- Production database คือ `ncss2026_prod` และแอปใช้บัญชี `ncss_prod`
- phpMyAdmin อยู่ที่ `127.0.0.1:8080` บน VPS และต้องเข้าผ่าน SSH tunnel เท่านั้น

ห้ามเปิดพอร์ต 3306 หรือ 8080 สู่อินเทอร์เน็ต และห้ามนำ `.env`, database dump, token, CA certificate หรือรหัสผ่านขึ้น Git

## 2. ตรวจสถานะระบบ

```bash
sudo systemctl is-active ncss2026
sudo readlink -f /opt/ncss2026/current
sudo docker inspect ncss2026-mysql \
  --format 'Status={{.State.Status}} Health={{.State.Health.Status}}'
curl -sS http://127.0.0.1:3000/api/health
curl -sS https://2026.ncss.ac.th/api/health
sudo df -h /
```

ผลปกติคือ service เป็น `active`, container เป็น `running/healthy`, health endpoint ตอบ HTTP 200 พร้อม `"ok":true` และดิสก์ยังมีพื้นที่เพียงพอ

## 3. Checklist ก่อน deploy

1. รัน `npm ci`
2. รัน `npm run verify`
3. รัน `npm run test:e2e` เมื่อการเปลี่ยนแปลงกระทบ workflow บนหน้าเว็บ
4. ตรวจว่า GitHub CI ผ่าน
5. หากมี migration ให้ทดสอบกับ `ncss2026_test` และสำรอง `ncss2026_prod` ก่อน
6. Commit, push และสร้าง Git tag รูปแบบ `vMAJOR.MINOR.PATCH`
7. บน VPS รัน `sudo ncss-deploy <tag>`
8. ตรวจ `/api/health`, login, บทบาทที่ได้รับผลกระทบ และ `/admin/data-health`

Deployment script ไม่รัน database migration และ rollback ได้เฉพาะโค้ด รายละเอียดอยู่ที่ [`vps-deployment.md`](vps-deployment.md)

## 4. Backup อัตโนมัติ

systemd timer `ncss-mysql-backup.timer` สำรองฐาน `ncss2026_dev`, `ncss2026_test` และ `ncss2026_prod` เป็นไฟล์บีบอัดพร้อม SHA-256 ใต้:

```text
/opt/ncss2026/mysql/backups/automatic/<UTC timestamp>/
```

ตรวจรอบล่าสุดและเวลารอบถัดไป:

```bash
sudo systemctl show ncss-mysql-backup.service \
  --property=Result \
  --property=ExecMainStatus

sudo systemctl list-timers \
  ncss-mysql-backup.timer \
  --all \
  --full \
  --no-pager

sudo journalctl -u ncss-mysql-backup.service -n 30 --no-pager
```

สั่งสำรองทันที:

```bash
sudo systemctl start ncss-mysql-backup.service
```

ตรวจไฟล์รอบล่าสุด:

```bash
sudo bash <<'BASH'
set -Eeuo pipefail

latest_directory="$(
  find /opt/ncss2026/mysql/backups/automatic \
    -mindepth 1 -maxdepth 1 -type d ! -name '.partial-*' |
  sort |
  tail -n 1
)"

cd "${latest_directory}"
sha256sum -c -- *.sha256
gzip -t -- *.sql.gz
BASH
```

ปัจจุบัน backup อยู่บนดิสก์เดียวกับ VPS ตามขอบเขตที่ยอมรับไว้ จึงช่วยกรณีข้อมูลผิดพลาด แต่ไม่ป้องกันดิสก์หรือ VPS สูญหายทั้งเครื่อง หากระบบเริ่มมีผู้ใช้จริงควรเพิ่มสำเนานอก VPS

## 5. Restore drill

ห้าม restore ทับ `ncss2026_prod` เพื่อทดลอง ให้สร้างฐานชั่วคราวแล้วเทียบจำนวนตาราง, migration และข้อมูลสำคัญกับต้นทาง

Restore drill ล่าสุดเมื่อ 2026-08-10 ผ่านด้วย 51 ตารางและ migration 18 รายการ หลังตรวจเสร็จได้ลบฐาน `ncss2026_restore_check` แล้ว

ควรทำ restore drill อีกครั้งหลังแก้ backup script, เปลี่ยน MySQL image, เปลี่ยน schema ครั้งใหญ่ หรืออย่างน้อยทุก 3 เดือน

## 6. phpMyAdmin ผ่าน SSH tunnel

phpMyAdmin ไม่เปิดเป็น URL สาธารณะ ให้ PuTTY forward local port `18080` ไปที่ `127.0.0.1:8080` บน VPS แล้วเปิด:

```text
http://127.0.0.1:18080
```

ใช้บัญชีฐานข้อมูลตามงาน หลีกเลี่ยงการใช้ root และอย่าแก้ schema production แบบ manual แทน migration

## 7. Maintenance mode

เปิดหน้า Maintenance:

```bash
sudo touch /var/www/ncss-maintenance/enabled
```

ปิดหน้า Maintenance และเปิดเว็บทันที:

```bash
sudo rm -f /var/www/ncss-maintenance/enabled
```

ตรวจสถานะสาธารณะ:

```bash
curl -sS -o /dev/null -w 'HTTP %{http_code}\n' \
  https://2026.ncss.ac.th/login
```

เมื่อเปิด Maintenance ควรได้ HTTP 503 แต่แอปภายในที่ `127.0.0.1:3000` ยังต้องตอบ health ได้

## 8. Incident เบื้องต้น

เมื่อ `/api/health` ผิดปกติ:

1. เปิด Maintenance mode หากมีความเสี่ยงต่อการเขียนข้อมูล
2. ตรวจ `systemctl status ncss2026` และ `journalctl -u ncss2026`
3. ตรวจ container ด้วย `docker compose -f /opt/ncss2026/mysql/compose.yaml ps`
4. ตรวจพื้นที่ดิสก์, backup ล่าสุด และ MySQL logs
5. หยุด import, reset และ migration เพิ่มเติมจนทราบสาเหตุ
6. หากต้องย้อน release ให้จำไว้ว่าการ rollback โค้ดไม่ย้อน schema หรือข้อมูล
7. หลังแก้แล้วตรวจ health, login และ workflow ที่เกี่ยวข้องก่อนปิด Maintenance

Vercel และ Aiven เป็นระบบเดิมหลัง cutover ไม่ใช่ production ที่รับข้อมูลใหม่ การย้อนกลับไป Aiven หลังมีการเขียนข้อมูลบน VPS จะทำให้ข้อมูลใหม่สูญหาย เว้นแต่จะทำ data migration กลับอย่างเป็นขั้นตอน

## 9. งานปฏิบัติการที่ยังควรเพิ่ม

- uptime monitor ภายนอกสำหรับ `https://2026.ncss.ac.th/api/health`
- alert เมื่อ backup timer ล้มเหลวหรือดิสก์ใกล้เต็ม
- สำเนา backup นอก VPS ก่อนเริ่มใช้งานจริงในวงกว้าง
- บันทึกและทบทวนขั้นตอนกู้คืนหลังการเปลี่ยนแปลงโครงสร้างระบบ

## Backup และ disk alerts

ไฟล์สำหรับ monitoring อยู่ใน `scripts/ncss-send-alert.sh`,
`scripts/ncss-system-monitor.sh` และ `ops/systemd/` ตัวตรวจจะตรวจทุกชั่วโมงว่า:

- `ncss-mysql-backup.service` จบด้วยผล `success`
- มีไฟล์ backup ของ `ncss2026_prod` ที่ใหม่ไม่เกิน 36 ชั่วโมง
- filesystem ที่เก็บระบบใช้พื้นที่ต่ำกว่า 85%

ตั้งค่า webhook ในไฟล์ root-only `/etc/ncss2026/monitoring.env`:

```bash
sudo install -d -o root -g root -m 0700 /etc/ncss2026
sudoedit /etc/ncss2026/monitoring.env
sudo chmod 0600 /etc/ncss2026/monitoring.env
```

เนื้อหาไฟล์:

```dotenv
ALERT_WEBHOOK_URL=https://example.invalid/private-webhook
```

หลังติดตั้ง script และ unit ให้ทดสอบ fail-path ด้วย threshold ชั่วคราวก่อนเปิด timer:

```bash
sudo env DISK_USAGE_THRESHOLD=1 /usr/local/sbin/ncss-system-monitor
sudo journalctl -t ncss-monitor -n 20 --no-pager
sudo systemctl enable --now ncss-system-monitor.timer
sudo systemctl list-timers ncss-system-monitor.timer --all --no-pager
```

ถ้าไม่มี webhook ตัวตรวจยังทำงานได้ แต่เมื่อพบปัญหา script จะเขียนเหตุการณ์ลง system
journal และออกด้วยสถานะล้มเหลวแทนการทิ้ง alert เงียบ ๆ การแจ้งเตือนออกนอก VPS จะเริ่ม
หลังตั้งค่า webhook และทดสอบว่าปลายทางรับ JSON ได้จริง

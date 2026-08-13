# การ Deploy NCSS 2026 บน VPS

เอกสารนี้ใช้กับโครงสร้าง release บน Oracle VPS:

```text
/opt/ncss2026/
├── releases/
├── shared/
│   └── .env.production
└── current -> releases/<version>
```

Production ปัจจุบันคือ `https://2026.ncss.ac.th` แอปรันด้วย systemd service `ncss2026` หลัง Nginx และใช้ Docker MySQL ที่ `127.0.0.1:3306`

## หลักการ

- พัฒนาและทดสอบโค้ดบนเครื่อง local
- Deploy เฉพาะ Git tag รูปแบบ `vMAJOR.MINOR.PATCH` เช่น `v2.0.4`
- แต่ละ release ถูก build ใน directory ใหม่ จึงไม่เขียนทับแอปที่กำลังทำงาน
- เปลี่ยน `current` หลัง build สำเร็จเท่านั้น
- หาก health check ของ release ใหม่ไม่ผ่าน script จะเปลี่ยน `current` กลับ release ก่อนหน้า
- Script ไม่รัน database migration และไม่ rollback ฐานข้อมูล

## ติดตั้ง deployment script บน VPS

หลัง clone release ที่มี script นี้แล้ว ให้รัน:

```bash
sudo install \
  -o root \
  -g root \
  -m 0755 \
  /opt/ncss2026/current/scripts/deploy-vps.sh \
  /usr/local/sbin/ncss-deploy
```

ตรวจ syntax บน VPS:

```bash
sudo bash -n /usr/local/sbin/ncss-deploy
```

## Deploy release

ก่อน deploy ต้องผ่านการทดสอบบน local และ push tag ขึ้น GitHub แล้ว จากนั้นรันบน VPS:

```bash
sudo ncss-deploy v2.0.4
```

Repository เป็น private ดังนั้น Git อาจถาม GitHub username และ Personal Access Token ที่มีสิทธิ์ `Contents: Read-only`

เมื่อสำเร็จ script จะแสดง:

```text
Deployment v2.0.4 is healthy.
Current release: /opt/ncss2026/releases/v2.0.4
```

ตรวจซ้ำ:

```bash
sudo systemctl status ncss2026 --no-pager
sudo readlink -f /opt/ncss2026/current
curl -sS https://2026.ncss.ac.th/api/health
```

ตรวจฐานข้อมูลและ backup timer เพิ่มเติม:

```bash
sudo docker inspect ncss2026-mysql \
  --format 'Status={{.State.Status}} Health={{.State.Health.Status}}'
sudo systemctl list-timers ncss-mysql-backup.timer --all --full --no-pager
```

หลัง deploy release แรกที่ย้าย scheduled maintenance มายัง VPS ให้ติดตั้ง timer แล้วตรวจ health task:

```bash
sudo /opt/ncss2026/current/scripts/install-vps-maintenance.sh
sudo systemctl start ncss2026-maintenance@health-check.service
sudo journalctl -u ncss2026-maintenance@health-check.service -n 20 --no-pager
```

## Database migration

ห้ามเพิ่ม `npm run db:migrate` เข้า deployment script โดยตรง การเปลี่ยน schema ต้องทำเป็นขั้นตอนแยก:

1. ทดสอบ migration กับฐาน local หรือฐาน staging
2. สั่ง `sudo systemctl start ncss-mysql-backup.service` และตรวจ checksum ของ backup production
3. ตรวจว่าโค้ดเก่าและใหม่ใช้ร่วมกับ schema ระหว่างเปลี่ยนรุ่นได้
4. รัน migration โดยได้รับการยืนยัน
5. Deploy แอปและตรวจ health

การ rollback `current` ย้อนเฉพาะโค้ด ไม่สามารถย้อนข้อมูลหรือ schema ที่เปลี่ยนไปแล้ว

หาก release ผ่าน health check แต่ภายหลังพบปัญหาที่ต้องย้อนโค้ด และไม่มี migration/data change ที่ทำให้โค้ดเดิมใช้ไม่ได้ ให้ใช้ tag ก่อนหน้าที่ยังอยู่ใต้ `releases/`:

```bash
sudo /opt/ncss2026/current/scripts/rollback-vps.sh v2.2.2
```

เปลี่ยน `v2.2.2` เป็น tag ที่บันทึกไว้ก่อน deploy Script ใช้ lock เดียวกับ deploy, ตรวจว่า release เป้าหมายมีอยู่, restart service และตรวจ local health หาก target ไม่ healthy จะคืน release เดิมโดยอัตโนมัติ

## Maintenance ระหว่างงานเสี่ยง

เปิด Maintenance ก่อน migration, restore หรือการเปลี่ยน environment ที่อาจกระทบฐานข้อมูล:

```bash
sudo touch /var/www/ncss-maintenance/enabled
```

เมื่อ health check และการทดสอบ login ผ่านแล้วจึงเปิดเว็บ:

```bash
sudo rm -f /var/www/ncss-maintenance/enabled
```

รายละเอียด backup, restore, phpMyAdmin และ incident response อยู่ที่ [`operations.md`](operations.md)

# การ Deploy NCSS 2026 บน VPS

เอกสารนี้ใช้กับโครงสร้าง release บน Oracle VPS:

```text
/opt/ncss2026/
├── releases/
├── shared/
│   └── .env.production
└── current -> releases/<version>
```

## หลักการ

- พัฒนาและทดสอบโค้ดบนเครื่อง local
- Deploy เฉพาะ Git tag รูปแบบ `vMAJOR.MINOR.PATCH` เช่น `v2.0.1`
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
sudo ncss-deploy v2.0.1
```

Repository เป็น private ดังนั้น Git อาจถาม GitHub username และ Personal Access Token ที่มีสิทธิ์ `Contents: Read-only`

เมื่อสำเร็จ script จะแสดง:

```text
Deployment v2.0.1 is healthy.
Current release: /opt/ncss2026/releases/v2.0.1
```

ตรวจซ้ำ:

```bash
sudo systemctl status ncss2026 --no-pager
sudo readlink -f /opt/ncss2026/current
curl -sS https://vps-2026.ncss.ac.th/api/health
```

## Database migration

ห้ามเพิ่ม `npm run db:migrate` เข้า deployment script โดยตรง การเปลี่ยน schema ต้องทำเป็นขั้นตอนแยก:

1. ทดสอบ migration กับฐาน local หรือฐาน staging
2. สำรองฐาน production และตรวจว่า restore ได้
3. ตรวจว่าโค้ดเก่าและใหม่ใช้ร่วมกับ schema ระหว่างเปลี่ยนรุ่นได้
4. รัน migration โดยได้รับการยืนยัน
5. Deploy แอปและตรวจ health

การ rollback `current` ย้อนเฉพาะโค้ด ไม่สามารถย้อนข้อมูลหรือ schema ที่เปลี่ยนไปแล้ว

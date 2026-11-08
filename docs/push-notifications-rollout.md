# PWA notifications: local validation and future VPS rollout

This feature is **not enabled by code deployment alone**. Schema migration 036, one VAPID key pair, and the five systemd timers are all required. Do not use a production database for Local tests.

## Behavior

- School days (Asia/Bangkok): 08:00 check-in, 08:30 homeroom to every active advisor of an unsubmitted room, 09:00 school snapshot to active admin/executive accounts, 18:00 check-out for staff who checked in but have no check-out. Calendar school-day/holiday overrides weekends.
- Announcements are delivered only when an admin or executive explicitly checks “ส่งแจ้งเตือนเมื่อเริ่มเผยแพร่.” They go out once, at or after the publication start, to the selected audience.
- Inbox entries exist independently of browser Push permission. Push requires a supported browser and per-device opt-in. On iPhone, open the installed Home Screen PWA and opt in there.
- The 18:00 reminder does not change the existing 16:00 earliest self-check-out rule.

## Local test

1. Confirm `INTEGRATION_DATABASE_URL` targets a disposable test database, not `ncss2026_prod` or `ncss2026_dev`. Keep the PuTTY 13306 tunnel open.
2. Run the project migration workflow against that **test** database first. Check that migration 036 and all four new tables exist, then confirm a second run skips 036. After that passes, the same additive migration may be applied to `ncss2026_dev` for Local testing with existing accounts; never point Local migration commands to `ncss2026_prod`.
3. Generate a VAPID key pair with the installed `web-push` package. Set `PUSH_VAPID_PUBLIC_KEY`, `PUSH_VAPID_PRIVATE_KEY`, and `PUSH_VAPID_SUBJECT=mailto:<school-contact>` in the ignored `.env.local`. Never commit or paste the private key into chat. Use a different key pair for VPS.
4. Run the Local app over `http://127.0.0.1:3000`. Sign in as each role, open the notification center, enable Push on a test device, then exercise the protected maintenance endpoint with `CRON_SECRET` on a test date/time. The scheduler only sends within each 15-minute slot; use an isolated test harness to test other times.
5. Verify no cross-account delivery on the same device: sign out, sign in as another account, and verify the old account's subscription is disabled. Verify an announcement to students is not delivered to staff, and vice versa.

## Future VPS rollout (after Local acceptance)

1. Take a coordinated database-and-uploads snapshot and test its integrity. Keep maintenance enabled while applying migration 036. Apply it once with `npm run db:migrate`; verify a second run skips all migrations.
2. Put one long-lived VAPID key pair and a school contact subject into `/opt/ncss2026/shared/.env.production` with restricted permissions. Never rotate the pair casually: existing browser subscriptions would need renewal.
3. Deploy the release, restart the app, verify `/api/health`, then run `sudo bash /opt/ncss2026/current/scripts/install-vps-maintenance.sh`. Confirm all five notification timers are listed in `systemctl list-timers` and that the service can read `CRON_SECRET`.
4. Test one opted-in Android device and one installed iOS PWA (if available). Check inbox, device Push, audience separation, and `journalctl -u 'ncss2026-maintenance@notify-*.service'` without exposing subscription endpoints or VAPID keys.
5. Open maintenance only after health and migration checks pass. Keep the previous release and the coordinated snapshot for rollback. Rolling back code across migration 036 requires compatibility verification; do not automatically restore an old database over newly written data.

If Push keys are absent, the inbox still works, but device Push is explicitly shown as unavailable. Do not enable the timers before completing the server configuration and test.

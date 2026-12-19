# CTS — Client tracking slice

Implemented: auth + RBAC (Admin / permission-based employees), companies as leads (dynamic statuses, sources, categories), contacts (one primary), follow-ups (10 outcomes, optional auto-next, in-app reminders), meetings, activity timeline, round-robin assignment, archive / 90-day Recycle Bin, bulk actions (API), notifications, audit log.
Not yet: WhatsApp/Gmail/Calendar integrations, Excel import & merge, documents, dashboards/reports, employee targets & performance, password reset email.

## Run locally
1. `cd backend && cp .env.example .env && npm i`
2. `npx prisma migrate dev --name init && npm run seed` (seeds statuses, sources and an admin: admin@example.com / ChangeMe@123 — change it)
3. `npm run dev` (API on :4000), then `cd ../frontend && npm i && npm run dev` (:3000)

## Deploy (2 vCPU / 4 GB VPS)
`cp .env.example .env`, edit, run `docker compose up -d --build`; run `npx prisma migrate dev --name init` once locally and commit `prisma/migrations` first. Daily gzipped pg_dump lands in `./backups` (14-day retention).

## Employee permissions
`company.view` `company.viewAll` `company.add` `company.edit` `company.delete` `company.export` `followup.manage` `meeting.manage` `activity.add`. Without `company.viewAll`, employees see only companies assigned to them.

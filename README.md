# EMS browser demo

Run `npm start` in this folder, then open [the login screen](http://127.0.0.1:3100/login/). This command serves the prebuilt files in `out/` over loopback. It uses Node.js only. Stop it with Ctrl+C. A static host with directory indexes can also serve the contents of `out/` at its root.

Select a shortcut, then choose **Sign In to Portal**. The shortcuts fill both fields. The initial fictional password is `Demo123!`. If you change a password, enter the new one manually. The login screen has a **Reset demo data** action that clears local changes, attachments and password overrides.

| Account | Try this |
| --- | --- |
| Demo Student | Confirm course registration, refresh, then check the timetable. Inspect a published result or register for a repeat. |
| Demo Lecturer | Select Database Systems in Marks Registry. Review Web Engineering as department head. |
| Exam Staff | Review Computer Networks, mark it received, then approve it. Check the student results after switching roles. |
| Administrator | Edit sample accounts and academic records, view the audit log and download a local JSON snapshot. |

You can switch roles from Overview. Tabs on the same origin share records and have separate sign-ins. Refresh to see edits from another tab. The [external marking example](http://127.0.0.1:3100/second-marking-portal/?token=demo) opens Database Systems.

## Scope

All records are fictional. Use only dummy passwords, records and attachments. Browser storage has a size limit and clearing site data removes changes. Sign-in, permissions, password recovery, email links and approval workflows are simulations. The demo sends no mail and connects to no database. Grading, progression, validation, audit records and PDF layouts are simplified. Use the full EMS for official processing.

## Development

Use Node.js 22.12 or later. If you copy the source without its prebuilt output or the parent workspace dependencies, run the following inside this directory.

```sh
npm ci --legacy-peer-deps
npm run check
npm run build
npm start
```

Run `npm run dev` for live editing. Run `node workflows.mjs` to check the data model. After building, run `npx playwright install chromium` once if needed and `npm test` for the model and browser checks. The demo has its own copy of shared types and validation in `src/shared`. The production apps and their configuration are independent.

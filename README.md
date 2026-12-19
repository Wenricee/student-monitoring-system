# Student Attendance Monitoring System with SMS-Based Parent Notification

Web-based attendance monitoring system built with React.js, Bootstrap 5, Supabase PostgreSQL (with Row Level Security), Google Sign-In (OAuth 2.0), and Supabase Edge Functions for SMS alerts.

## Folder Structure

- `src/pages/`: One file per screen (Teacher, Student, Parent/Guardian, Login, Profile, Access Denied).
- `src/components/`: Reusable UI building blocks (navbar shell, status badges, modals, tables, pagination).
- `src/data/`: Supabase queries, Edge Function calls, report calculations, and Local Sandbox persistence.
- `supabase/migrations/`: Versioned SQL scghema, RPC functions, and RLS policies.
- `supabase/functions/`: Server-side Edge Functions (`send-sms`, `retry-sms`, `textbee-webhook`) using TextBee so SMS API keys stay off the browser.
- `postman/`: Postman API collection covering REST, RPC, and Edge Function success and failure tests.

## Setup (8 Steps)

1. Install Node.js 20+ and run `npm install` in the repository root.
2. Start right away in **Local Sandbox Mode** (no Supabase keys needed) with `npm run dev` to test Teacher, Student, and Parent workflows locally.
3. For cloud deployment, create a Supabase project and run `supabase/migrations/001_initial_schema.sql`, `002_functions_and_rls.sql`, and `003_rls_and_triggers.sql` in order.
4. Load initial school accounts, classes, enrollments, and parent links using `supabase/seed.sql` (updated with real Google email addresses).
5. Configure Google OAuth 2.0 in Google Cloud Console and enable the Google provider in Supabase Auth.
6. Deploy `supabase/functions/send-sms`, `supabase/functions/retry-sms`, and `supabase/functions/textbee-webhook` with TextBee secrets (`SMS_PROVIDER=textbee`, `TEXTBEE_API_KEY`, optional `TEXTBEE_DEVICE_ID`, and optional `TEXTBEE_WEBHOOK_SECRET`; see `supabase/functions/.env.example`), then point your TextBee webhook to `/functions/v1/textbee-webhook`.
7. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
8. Run `npm run build` to verify the production bundle, and import `postman/Attendance_Monitoring_API.postman_collection.json` in Postman to run API verification tests.

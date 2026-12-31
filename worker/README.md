# PulseWA Linked-Devices Worker

This persistent Node.js worker runs `@whiskeysockets/baileys` so each user can link their own WhatsApp mobile account (via 8-digit phone-number pairing code or QR code) and send messages + files **from their actual WhatsApp account** to **selected WhatsApp Groups and phone numbers**.

## Deploy (Railway / Render / Fly.io / VPS)

1. Set Root Directory to `worker` (or run `npm install && npm start` inside `worker/`).
2. Set these environment variables on the worker:
   - `WA_WORKER_SECRET` (random 32+ char secret)
   - `SUPABASE_URL` (`https://yxelmlwtggjgbvjpkmrx.supabase.co`)
   - `SUPABASE_SERVICE_ROLE_KEY` (from Supabase `Qore` Settings -> API)
3. Set these two environment variables in **Vercel (`qoreide/pulsewa`)**:
   - `WA_WORKER_URL` (your deployed worker URL, e.g. `https://pulsewa-worker.up.railway.app`)
   - `WA_WORKER_SECRET` (the same secret)
4. Redeploy Vercel.

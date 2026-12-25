# LivingSync

Society management app (web + mobile). Multi-building, with a platform super admin.

- **Super admin** - confirms the Rs 5,000 building registration fee, edits fee and fee-payment numbers.
- **Building admin** - invoices, members (add admins / residents), complaints, parking, payment numbers.
- **Resident** - pays maintenance (Cash / EasyPaisa / JazzCash), downloads PDF invoice / receipt, files complaints with a photo, sees parking slot.

Stack: Expo (React Native Web) frontend, Node/Express backend, Postgres (Neon).

```
backend/    Express API (deploys to Vercel as a serverless function)
frontend/   Expo app (deploys to Vercel as a static web app)
```

## Run locally

Backend:
```
cd backend
copy .env.example .env     (then fill in the values)
npm install
npm start                  -> http://localhost:8001
```

Frontend:
```
cd frontend
npm install --legacy-peer-deps
npx expo start --web
```

## Environment variables (backend)

| Name | What |
|---|---|
| `DATABASE_URL` | Neon Postgres connection string (remove `&channel_binding=require` if present) |
| `JWT_SECRET` | long random string |
| `SUPER_EMAIL` / `SUPER_PASSWORD` | super admin login. Applied when the value changes, so if the super admin forgets the password: change `SUPER_PASSWORD` and redeploy |
| `SEED_DEMO` | optional, `true` creates a demo building (testing only) |

## Deploy on Vercel (two projects from this one repo)

1. Push this repo to GitHub.
2. **Backend:** Vercel > Add New > Project > pick the repo > *Root Directory* = `backend` > add the 4 environment variables above > Deploy. Open `https://<backend>.vercel.app/api/health` - it should show `{"ok":true}`.
3. **Frontend:** Add New > Project > same repo > *Root Directory* = `frontend` > add `EXPO_PUBLIC_API_URL` = the backend URL from step 2 (no trailing slash) > Deploy.
4. Open the frontend URL and sign in with the super admin email and password.

Changing an environment variable needs a redeploy. Never commit `.env`.

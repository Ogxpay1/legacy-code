# OGX Pay Admin Setup

The admin panel is served separately at `/admin`. Admin sign-in uses the regular authentication endpoint, but the API only grants admin data/actions when the authenticated account has `role: "admin"`. Admin bearer tokens stay in browser memory and are not written to localStorage.

## Provision an administrator

Set a strong, unique password in the environment before running the provisioning script. The script never uses a default password; it hashes the new password with bcrypt and promotes or updates the configured account.

PowerShell:

```powershell
$env:ADMIN_EMAIL = 'admin@ogxpay.com'
$env:ADMIN_PASSWORD = 'use-a-unique-password-at-least-12-characters'
npm run admin:setup --prefix backend
Remove-Item Env:ADMIN_PASSWORD
```

For repeatable local setup, put `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optionally `ADMIN_NAME` in `backend/.env` (keep that file out of version control), then run:

```powershell
npm run admin:setup --prefix backend
```

Open `http://localhost:5173/admin` while the full-stack development command is running. If Vite selected another port because the default is occupied, use the URL printed by Vite.

## Security boundaries

- `/api/admin/*` endpoints require a valid bearer token and an administrator role on the server.
- User status changes, transaction reviews, wallet-adjustment requests, demo settings, and admin sign-ins are written to the server-side `adminAuditLogs` collection.
- Wallet adjustment is request-only; it does not modify a user's balance.
- Provider transaction statuses cannot be changed by the admin UI. Paystack secrets and provider credentials belong only in the backend environment.
- Notification delivery, platform settings persistence, two-factor authentication, and session revocation are visibly marked as demo or unavailable until a corresponding backend/provider workflow is implemented.
- Admin password changes validate the current password and store a bcrypt hash; passwords are never stored by the frontend.

The application currently uses a local JSON database for development. Use a durable database, strong `JWT_SECRET`, HTTPS, rate limiting, and managed secrets before production deployment.

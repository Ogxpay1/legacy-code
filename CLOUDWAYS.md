# Deploying OGXpay to Cloudways

The frontend and API can run together as one Node.js application. The frontend
uses same-origin `/api` requests, so a separate API URL or Vite proxy is not
needed in production.

## Cloudways setup

1. Create a Cloudways account, launch a server, and add a Node.js application
   using a supported Node.js runtime (Node.js 22 or newer).
2. Deploy this project to the application directory using Git or SFTP. This
   workspace is not connected to a Git remote, so it must first be pushed to a
   repository or uploaded to the server.
3. From the project root, install dependencies and build the frontend:

   ```sh
   npm install
   npm run install:backend
   npm run build
   ```

4. Configure the application start command as:

   ```sh
   npm start
   ```

   The backend listens on the `PORT` supplied by the hosting platform.
5. Set the application environment variables in Cloudways:
   - `NODE_ENV=production`
   - `JWT_SECRET` to a new, long, random secret
   - `APP_URL` to the final HTTPS application URL
   - Paystack keys only if payment processing is configured
6. Assign a fully qualified domain you own (for example, `ogxpay.com`) in
   Cloudways and enable HTTPS. `ogxpay` by itself is not a public domain.

Do not upload `backend/.env` or put secrets in the repository. The backend
currently stores application data in `backend/data/db.json`; ensure that file
is backed up and remains on persistent server storage. This JSON storage is
intended for a prototype, not concurrent production financial transactions.

# DropZone

DropZone is a temporary file-sharing app. Create an account, upload a file, and share a link that works on any device. Recipients can download without signing in. Share links can expire, have a download limit, and be protected with a password.

## Stack

- **Frontend:** React, Vite
- **API:** Node.js 20+, Express
- **Database:** MongoDB with Mongoose
- **File storage:** Cloudinary (private, authenticated raw files)
- **Authentication and share passwords:** bcryptjs password hashes and signed, HTTP-only session cookies

Files are uploaded to Cloudinary rather than kept on the API server. A share link is a cryptographically random token. The API checks its expiry, password, and download limit, then streams the download from Cloudinary without exposing its temporary download URL. Expired shares are cleaned up from Cloudinary and MongoDB hourly.

## Requirements

- Node.js 20 or newer and npm
- A MongoDB database (local or MongoDB Atlas)
- A Cloudinary account

## Set up the services

### MongoDB Atlas

1. Create a free cluster at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas).
2. In **Database Access**, create a database user and save its password.
3. In **Network Access**, allow the IP address of the computer running the API. Avoid allowing access from every IP except for a temporary local test.
4. Choose **Connect → Drivers → Node.js** and copy the connection string. Replace `<password>` with the database user's password (URL-encode special characters). Add `/dropzone` before the query string, for example:

   ```text
   mongodb+srv://my-user:my-password@cluster0.example.mongodb.net/dropzone?retryWrites=true&w=majority
   ```

   For a local MongoDB server, use `mongodb://127.0.0.1:27017/dropzone`.

### Cloudinary

1. Create a free account at [cloudinary.com](https://cloudinary.com/).
2. Open the **Dashboard**. Copy **Cloud name**, **API Key**, and **API Secret**.
3. Keep the API secret private. The app uploads files as **authenticated** assets; do not make the `dropzone` Cloudinary folder public.

## Install and configure

From the repository root, install each app's dependencies:

```bash
cd server
npm install
cp -n .env.example .env
```

Edit `server/.env` and set `MONGODB_URI` (or `MONGO_URI`), `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` to the values from the services above. Generate a unique session-signing secret with:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Put its output in `JWT_SECRET` in `server/.env`. Use a different secret in production. The example file documents every server setting; `.env` is ignored by Git.

In another terminal:

```bash
cd client
npm install
```

For local development, the client defaults to `http://localhost:5000/api`, so no client environment file is needed. To use another API address, copy `client/.env.example` to `client/.env` and set `VITE_API_URL` to the API's base URL including `/api`.

## Run locally

Start the API:

```bash
cd server
npm run dev
```

Start the frontend in a second terminal:

```bash
cd client
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). Create an account, choose a file (up to 100 MB), set its expiry and optional download limit/password, then copy the generated link. Open that link in another browser or device to download the file.

Other useful commands:

```bash
# Production API
cd server && npm start

# Check/build the frontend
cd client && npm run lint && npm run build
```

The API listens on port `5000` by default. Change `PORT` in `server/.env` if needed and set the matching `VITE_API_URL` in the client. During development, the API accepts either `localhost` or `127.0.0.1` for the frontend origin.

## Deploying

To make links available to other devices, deploy the frontend and API to public HTTPS addresses; `localhost` links only work on the computer running the app.

- Set the frontend host's `VITE_API_URL` **at build time**, for example `https://api.example.com/api`.
- Set the API's `CLIENT_URL` to the exact frontend origin (scheme and host, no path), `MONGODB_URI`, Cloudinary values, a fresh `JWT_SECRET`, `PORT`, and `NODE_ENV=production`.
- Configure the API host to listen on its assigned `PORT`, allow its outbound connection to MongoDB and Cloudinary, and use HTTPS.
- Configure the frontend host to serve `index.html` for `/s/<token>` paths so direct share-link visits load the React app.
- Prefer deploying the frontend and API on the same site (for example `app.example.com` and `api.example.com`) so browsers allow the secure authentication cookie. If using different sites, confirm that the target browsers allow cross-site cookies.
- In MongoDB Atlas **Network Access**, allow the API host's outbound IP addresses.

## Security and limits

- Account passwords and optional share passwords are hashed with bcrypt (12 rounds); the original passwords are never saved.
- Login cookies are HTTP-only, signed, and seven days long. Authenticated mutations check the browser origin. Login, uploads, and public downloads are rate-limited.
- Share tokens contain 256 bits of randomness. Cloudinary assets are private/authenticated; short-lived download URLs are only used by the API to stream files.
- Uploads are limited to 100 MB each. Link expiry options are 1 hour, 1 day, 7 days, or 30 days; optional download limits range from 1 to 100.
- Use HTTPS for deployed services. Do not commit `.env` files or expose Cloudinary credentials in the frontend.

## API overview

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create an account |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/auth/me` | Get the current account |
| `GET` | `/api/shares` | List the signed-in user's active links |
| `POST` | `/api/shares` | Upload a file and create a share |
| `DELETE` | `/api/shares/:id` | Delete a share and its Cloudinary file |
| `GET` | `/api/public/:token` | Get public share details |
| `POST` | `/api/public/:token/download` | Validate a share and stream its download |
| `GET` | `/api/health` | API health check |

## Project layout

```text
client/       React application
server/       Express API and configuration
server/models MongoDB user and share models
```

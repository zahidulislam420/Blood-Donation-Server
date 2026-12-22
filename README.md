# Blood Donation Server

## Features

- Public health and database health checks.
- User profile management and admin user/role/status management.
- Donation request creation, browsing, updates, status changes, and donation pledges.
- Admin and volunteer statistics summaries and request charts.
- Public donor search by blood group, district, and upazila.

## API Endpoints

| Method | Path | Access level | Description |
| --- | --- | --- | --- |
| GET | `/` | Public | Confirm that the LifeDrop API is running. |
| GET | `/health` | Public | Check that the server is running. |
| GET | `/health/db` | Public | Check the server's database connection. |
| POST | `/api/chat` | Public (20 requests/minute per IP) | Request: `{"messages":[{"role":"user","content":"..."}]}`; messages must be non-empty, roles are `user` or `assistant`, each content is a non-empty string of at most 500 characters, and the last role must be `user`. Keeps the last 10 messages. Response: `{"reply":"..."}`. |
| GET | `/api/users/me` | Active account | Retrieve the current user's profile. |
| PATCH | `/api/users/me` | Logged in | Update the current user's profile (account must be active). |
| GET | `/api/users` | Active admin | List users with pagination and optional status filtering. |
| PATCH | `/api/users/:id/status` | Active admin | Activate or block a user. |
| PATCH | `/api/users/:id/role` | Active admin | Change a user's role. |
| POST | `/api/donation-requests` | Logged in | Create a donation request (account must be active). |
| GET | `/api/donation-requests/public` | Public | List pending donation requests. |
| GET | `/api/donation-requests/mine` | Active account | List the current user's donation requests. |
| GET | `/api/donation-requests` | Active admin / volunteer | List all donation requests with pagination and optional status filtering. |
| GET | `/api/donation-requests/:id` | Requester, active admin, or active volunteer | Retrieve a donation request by ID. |
| PATCH | `/api/donation-requests/:id/status` | Active account | Change status as the requester, an admin, or a volunteer. |
| PATCH | `/api/donation-requests/:id` | Logged in | Update a request as its requester or an admin (account must be active). |
| DELETE | `/api/donation-requests/:id` | Logged in | Delete a request as its requester or an admin (account must be active). |
| POST | `/api/donation-requests/:id/donate` | Logged in | Pledge to donate to a pending request (account must be active). |
| GET | `/api/stats` | Active admin / volunteer | Retrieve the statistics summary. |
| GET | `/api/stats/chart` | Active admin / volunteer | Retrieve request chart data for the requested range. |
| GET | `/api/donors/search` | Public | Search active donors by blood group, district, and/or upazila. |
| POST | `/api/funding/checkout` | Logged in (account must be active) | Start an SSLCommerz donation payment. |
| POST | `/api/funding/success` | Public | Validate a completed SSLCommerz payment and record successful funding. |
| POST | `/api/funding/fail` | Public | Mark a pending payment as failed. |
| POST | `/api/funding/cancel` | Public | Mark a pending payment as canceled. |
| GET | `/api/funding` | Active account | List successful funding records with pagination. |

## Environment Variables

- `PORT`
- `MONGODB_URI`
- `DB_NAME`
- `CLIENT_URL`
- `SERVER_URL`
- `SSLCOMMERZ_STORE_ID`
- `SSLCOMMERZ_STORE_PASSWORD`
- `SSLCOMMERZ_IS_LIVE`
- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- `GEMINI_FALLBACK_MODEL`

## Deployment

Vercel serves the Express app through `api/index.ts`; `vercel.json` rewrites incoming paths to that function. Configure the environment variables above in Vercel. `CLIENT_URL` accepts comma-separated client origins; the first origin is used for payment-result redirects. Locally, use `npm run dev`; `npm run build` compiles the Vercel handler and the local server.

# Deploy the backend to Railway

The production frontend forwards `/api/*` to [the Railway service](https://classroom-backend-production-85b0970d.up.railway.app/). The API connects to Neon PostgreSQL. For a new deployment, use the Railway hostname assigned to your service.

1. In Railway, create a project and choose **Deploy from GitHub repo**. Select `DontBeknown/classroom-backend`, or your fork. The backend repository root contains `package.json`. [Deploy an Express app on Railway](https://railway.com/guides/express)
2. In the service settings, generate a public HTTPS domain under **Networking**. Use Node.js 22 or later and set the commands below in the build and deploy settings. Keep development dependencies available in the build and pre-deploy image, since TypeScript and Drizzle Kit are development dependencies. [Railway pre-deploy commands](https://docs.railway.com/deployments/pre-deploy-command)

   | Setting | Value |
   | --- | --- |
   | Build command | `npm run build` |
   | Pre-deploy command | `npm run db:migrate` |
   | Start command | `npm start` |
   | Healthcheck path | `/` |

3. Add variables on the backend service. The public domains for Railway and Vercel are known before you finish configuring both services, so you can update these values and redeploy once both URLs are available.

   | Variable | Production value |
   | --- | --- |
   | `DATABASE_URL` | Neon pooled connection string |
   | `DATABASE_URL_UNPOOLED` | Neon direct connection string for the same database and branch |
   | `BETTER_AUTH_SECRET` | A stable, randomly generated production secret |
   | `BETTER_AUTH_URL` | Public Railway origin, including `https://` |
   | `FRONTEND_URL` | Public Vercel origin, including `https://`, with no trailing slash |
   | `ARCJET_KEY` | Production Arcjet key |

   The server listens on Railway's injected `PORT`. Migrations run before the new release starts. Use the intended database branch for the environment and check the migration logs before troubleshooting application startup.

4. Deploy the service and open its root URL. Expect HTTP 200 and `Classroom API is running.` This endpoint checks that Express responds. To verify database access and authentication, open the Vercel app, sign in with a test account, reload, and confirm that the account's class list or dashboard loads. [Railway healthchecks](https://docs.railway.com/deployments/healthchecks)
5. If the Railway hostname changed, update the API rewrite in the frontend's `vercel.json` and redeploy Vercel. [Frontend deployment guide](https://github.com/DontBeknown/classroom-frontend/blob/HEAD/docs/deployment.md)

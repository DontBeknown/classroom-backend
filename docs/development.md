# Local development

Use Node.js 22 or later and npm. The Neon driver uses the runtime WebSocket implementation for database connections. Create a Neon development database or branch and copy the pooled and direct connection strings for that same database. [Neon serverless driver](https://neon.com/docs/serverless/serverless-driver)

1. Clone the repository and enter it.

   ```sh
   git clone https://github.com/DontBeknown/classroom-backend.git
   cd classroom-backend
   npm ci
   ```

2. Create `.env.local` in the backend root and replace the placeholders with your development values.

   ```dotenv
   DATABASE_URL=your_neon_pooled_connection_string
   DATABASE_URL_UNPOOLED=your_neon_direct_connection_string
   BETTER_AUTH_SECRET=your_random_auth_secret
   BETTER_AUTH_URL=http://localhost:8000
   FRONTEND_URL=http://localhost:5173
   ARCJET_KEY=your_arcjet_key
   ```

   Keep the origin values free of trailing slashes. `PORT` optionally overrides the default port of 8000. If you change it, update the backend URL and the frontend API URL. Keep database and authentication secrets in your local environment or hosting service.

3. Apply migrations, check the database connection, and run the API.

   ```sh
   npm run db:migrate
   npm run db:check
   npm run dev
   ```

   Open `http://localhost:8000/` to check the server. Follow the [frontend setup guide](https://github.com/DontBeknown/classroom-frontend#local-development) to start the UI. Use `localhost` for both services.

4. In the UI, choose **Create a student account**. To give that account admin access, run the following against the development database and sign in again.

   ```sh
   npm run admin:grant -- you@example.com
   ```

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the API with file watching |
| `npm run build` | Compile TypeScript into `dist/` |
| `npm start` | Run the compiled server |
| `npm test` | Run the backend permission tests |
| `npm run db:generate` | Generate migration files after a schema change |
| `npm run db:migrate` | Apply committed migrations using the direct Neon connection |
| `npm run db:check` | Check the configured application database connection |
| `npm run admin:grant -- email` | Promote an existing account and invalidate its sessions |

## Folder structure

```text
src/
  index.ts          Server startup and APM initialization
  app.ts            Express app, middleware, and route mounting
  routes/           Classroom routes, role checks, and API error handling
  middleware/       Arcjet request protection
  config/           Arcjet configuration
  lib/              Better Auth configuration
  db/               Neon connection, Drizzle client, and table definitions
  check-db.ts       Database connectivity check
  make-admin.ts     Administrator bootstrap command
drizzle/            SQL migrations and migration metadata
tests/              Permission tests
docs/               Project documentation
```

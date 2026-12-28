# Classroom Management

The frontend lives in `classroom-frontend`. The API and PostgreSQL migrations live in `classroom-backend`.

1. Configure the backend with `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for Neon, a `BETTER_AUTH_SECRET`, `ARCJET_KEY`, `BETTER_AUTH_URL=http://localhost:8000`, and `FRONTEND_URL=http://localhost:5173`. Put these values in `classroom-backend/.env.local`.
2. In `classroom-backend`, install dependencies, run `npm run db:migrate`, then run `npm run dev`. Use Node.js 22 or later for the Neon WebSocket connection.
3. Set `VITE_BACKEND_BASE_URL=http://localhost:8000/api` in `classroom-frontend/.env`, then install dependencies and run `npm run dev` in that directory. Use the frontend origin configured in step 1.
4. Open Classroom and choose **Create a student account**. In the backend directory, run `npm run admin:grant -- you@example.com` with that account's email. Sign in again to open the admin dashboard.

Serve frontend and API on the same site so browsers can send the Better Auth session cookie. The Cloudinary banner uploader is enabled when `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` are configured.

Admins manage the catalog and all rosters. Teachers can view their assigned classes, manage their rosters and invite codes, and browse departments and subjects. Students can join active classes with an invite code and view their own classes. Classes at 80% occupancy show a warning. Full or inactive classes reject new enrollments.

Deleting a class, subject, department, or user requires clearing its teaching, enrollment, or catalog dependencies first. Enrollment trends and activity begin when this feature is deployed. Enrollment dates for existing records are unknown.

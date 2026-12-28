# Classroom API

The local API base is `http://localhost:8000/api`. The production frontend uses `https://classroom-frontend-peach-delta.vercel.app/api` through the Vercel rewrite. Use JSON for request bodies and include the Better Auth session cookie with protected requests. The frontend uses `credentials: "include"` for its fetch calls.

## Service and authentication

| Method and path | Purpose |
| --- | --- |
| `GET /` | Public service check. Returns the text `Classroom API is running.` on the backend host. |
| `POST /api/auth/sign-up/email` | Create a student account with `name`, `email`, and `password`. |
| `POST /api/auth/sign-in/email` | Sign in with `email` and `password` and receive a session cookie. |
| `GET /api/auth/get-session` | Read the current Better Auth session and user. Returns `null` for a signed-out visitor. |
| `POST /api/auth/sign-out` | End the current session. |
| `GET /api/me` | Return the current classroom actor as `{ data: { id, role } }`. |

Better Auth defines the auth request and response formats. The remaining tables use paths relative to `/api`. [Better Auth email and password documentation](https://www.better-auth.com/docs/authentication/email-password)

## Catalog

Replace `:resource` with `departments`, `subjects`, `classes`, or `users`.

| Method and path | Access | Result |
| --- | --- | --- |
| `GET /:resource` | See read permissions below | List records with pagination |
| `GET /:resource/:id` | Same scope as the list | Return one record or 404 |
| `POST /:resource` | Admin | Create a record and return 201 |
| `PUT /:resource/:id` | Admin | Update a record using the resource's required fields |
| `DELETE /:resource/:id` | Admin | Delete an unused record and return 204 |

Admins can read all four resources. Teachers can read departments, subjects, and their assigned classes. Students can read classes they are enrolled in. Class responses include subject, department, teacher, enrollment count, and capacity band. The roster and invite code are available to class managers.

### List parameters

| Parameter | Behavior |
| --- | --- |
| `page`, `limit` | Page defaults to 1. Page size defaults to 10 and is capped at 100. |
| `search` | Case-insensitive text search. Matches names and resource-specific fields such as email, code, or teacher name. |
| `from`, `to` | Inclusive creation-date bounds in `YYYY-MM-DD` format. |
| `sort`, `order` | All lists accept `name` and `createdAt`. Departments and subjects also accept `code`, users accept `email` and `role`, and classes accept `status`, `capacity`, and `enrolledCount`. Defaults to newest first. Use `order=asc` for ascending order. |
| `departmentId` | Filter subjects, users, or classes by department. |
| `department` | Filter subjects by department name. |
| `role` | Filter users by `student`, `teacher`, or `admin`. |
| `status`, `capacity` | Filter classes by `active`, `inactive`, or `archived` and by `available`, `near`, or `full`. |

A list such as `GET /api/classes?status=active&sort=name&order=asc` returns `{ data: [...], pagination: { page, limit, total, totalPages } }`. A detail request returns `{ data: record }`.

### Catalog request bodies

| Resource | Fields |
| --- | --- |
| Departments | `name`, `code`, optional `description` |
| Subjects | `name`, `code`, `departmentId`, optional `description` |
| Classes | `name`, `subjectId`, `teacherId`, `capacity`, `status`, optional `description`, `schedules`, `bannerUrl`, and `bannerCldPubId` |
| Users | `name`, `email`, `role`, optional `departmentId` (nullable), and `password` on create only (8–128 characters) |

Class capacity is a positive integer. `teacherId` must identify a teacher. Each schedule entry has `day` (for example, `Monday`), `startTime`, and `endTime` in 24-hour `HH:mm` format. A class supports up to 30 entries without overlaps. A create or update wraps the saved record or its ID and name in `data`.

## Enrollment, search, and dashboard

Class managers are admins and the teacher assigned to the class.

| Method and path | Access | Behavior |
| --- | --- | --- |
| `POST /classes/join` | Student | Join an active class with `{ "code": "INVITE_CODE" }`. Returns 201 and the class ID in `data.id`. |
| `GET /classes/:id/enrollments` | Class manager | List the roster. |
| `POST /classes/:id/enrollments` | Class manager | Add a student by `studentId`. Returns 201 and the class ID in `data.id`. |
| `DELETE /classes/:id/enrollments/:studentId` | Class manager | Remove a student. Returns 204. |
| `GET /classes/:id/students?search=...` | Class manager | Find up to 30 student accounts outside the class roster. |
| `POST /classes/:id/invite` | Class manager | Replace the previous invite code and return the new code in `data.inviteCode`. |
| `GET /search?q=...` | Signed in | Return up to six matches per readable resource. |
| `GET /dashboard` | Admin | Return counts, a six-month enrollment trend, class and user distributions, capacity bands, and recent activity. |

An active class is near capacity when it reaches at least 80% occupancy and still has open seats. Full or inactive classes reject new enrollments, including enrollments initiated by a class manager. Duplicate enrollments also return a conflict.

Classroom errors generally return `{ error: "..." }`. Common statuses are 400 for invalid input, 401 for a missing session, 403 for denied access, 404 for a missing or out-of-scope record on a catalog detail route, and 409 for conflicts such as full classes or linked records. Arcjet can return 429 with `Retry-After` when a request exceeds a rate limit.

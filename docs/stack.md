# Backend technology stack

| Tool | What it does in Classroom |
| --- | --- |
| ![Node.js](https://img.shields.io/badge/Node.js-245b32?logo=nodedotjs&logoColor=white) | Runs the API and CLI scripts. |
| ![TypeScript](https://img.shields.io/badge/TypeScript-2563a0?logo=typescript&logoColor=white) | Types application code and compiles it for production. |
| ![Express](https://img.shields.io/badge/Express-333333?logo=express&logoColor=white) | Serves REST routes and runs the middleware chain. |
| ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-336791?logo=postgresql&logoColor=white) | Persists catalog data, enrollments, activity, and authentication records. |
| [Neon](https://neon.com/docs/serverless/serverless-driver) | Hosts PostgreSQL. Its serverless driver provides the application connection pool. |
| ![Drizzle](https://img.shields.io/badge/Drizzle-405326?logo=drizzle&logoColor=white) | Defines the schema and queries. Drizzle Kit generates and applies SQL migrations. |
| [Better Auth](https://www.better-auth.com/) | Handles email and password sign-in, sign-up, and cookie sessions. |
| [Arcjet](https://arcjet.com/) | Applies bot detection, request protection, and rate limits to API traffic. |
| [Site24x7 APM Insight](https://www.site24x7.com/apm/) | The Node.js agent initializes when the server starts and provides application performance instrumentation when configured. |
| ![Railway](https://img.shields.io/badge/Railway-27223a?logo=railway&logoColor=white) | Hosts the production Express process and exposes it over HTTPS. |
| ![npm](https://img.shields.io/badge/npm-a72c2c?logo=npm&logoColor=white) | Installs dependencies from the lockfile and runs project scripts. |
| tsx, Node.js test runner | Run TypeScript directly in development and execute the backend tests. |
| dotenv, cors | Load local environment variables and allow credentialed requests from the configured frontend origin. |

Logo badges use [Shields.io](https://shields.io/badges/static-badge) and [Simple Icons](https://simpleicons.org/).

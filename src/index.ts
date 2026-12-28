import AgentAPI from "apminsight";
AgentAPI.config();

import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 8000);

if (!process.env.FRONTEND_URL) {
  console.error("FRONTEND_URL is not defined in the environment variables.");
}

createApp().listen(port, () => {
  console.log(`Server started at http://localhost:${port}`);
});

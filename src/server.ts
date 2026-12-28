import http from "node:http";
import app from "@/app.js";
import { env } from "@/config/env.js";

const server = http.createServer(app);

server.listen(env.PORT, () => {
  console.info(
    `MediNexus server listening on http://localhost:${env.PORT}${env.API_PREFIX} (${env.NODE_ENV})`
  );
});

function shutdown(signal: string): void {
  console.info(`Received ${signal}. Shutting down gracefully...`);
  server.close((err) => {
    if (err) {
      console.error("Error during server shutdown:", err);
      process.exit(1);
    }
    console.info("HTTP server closed.");
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

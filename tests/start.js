import "../server.js";
import { takeCoverage } from "node:v8";
process.on("message", (message) => {
  if (message === "stop") {
    if (process.env.NODE_V8_COVERAGE) takeCoverage();
    process.exit(0);
  }
});

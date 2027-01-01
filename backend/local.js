// Serve the compiled client and API on one local port.
const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
process.env.DB_MODE = "sqlite";
process.env.JWT_SECRET ||= crypto.randomBytes(32).toString("hex");
const api = require("./server");
const site = express();
site.use(express.static(path.resolve(__dirname, "../frontend/dist")));
site.use(api);
const server = site.listen(0, "127.0.0.1", () => {
  const url = "http://127.0.0.1:" + server.address().port;
  console.log("Open QuietFit at " + url);
  console.log("Keep this window open while training. Press Ctrl+C to stop.");
  if (process.platform === "win32" && process.argv.includes("--open")) {
    require("node:child_process").execFile("rundll32.exe", ["url.dll,FileProtocolHandler", url], error => {
      if (error) console.log("Open the address above in your browser.");
    });
  }
});

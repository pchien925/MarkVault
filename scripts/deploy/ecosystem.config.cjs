// PM2 config, shipped inside every release: <APP_DIR>/releases/<ts>/ecosystem.config.cjs
// Everything app-specific comes from the server, so several apps can share one VPS:
//   - the PM2 name is the app folder name (<APP_DIR> = /var/www/markvault → "markvault")
//   - PORT and secrets live in <APP_DIR>/shared/.env, read by Node itself
//     (--env-file), so a plain `pm2 restart <name>` picks up edits to that file.
const path = require("path");

const appDir = path.resolve(__dirname, "../..");

module.exports = {
  apps: [
    {
      name: path.basename(appDir),
      script: "server.js",
      cwd: __dirname,
      node_args: `--env-file=${path.join(appDir, "shared/.env")}`,
      // Data is stored in JSON files: never run more than one process.
      instances: 1,
      exec_mode: "fork",
      max_memory_restart: "400M",
      // No PORT here: --env-file never overrides a variable that is already set.
      env: {
        NODE_ENV: "production",
        // Only nginx talks to the app.
        HOSTNAME: "127.0.0.1",
      },
    },
  ],
};

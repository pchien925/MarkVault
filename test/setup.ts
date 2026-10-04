import "@testing-library/jest-dom/vitest";
import os from "node:os";
import path from "node:path";

// `src/config/env.ts` parses process.env once at import, so these must be set
// before any test file pulls it in. One data dir per worker; tests wipe it
// with `resetDataDir()`.
process.env.ADMIN_PASSWORD ??= "test-admin-password";
process.env.DATA_DIR ??= path.join(os.tmpdir(), `markdown-reader-test-${process.pid}`);

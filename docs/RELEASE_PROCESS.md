# Release Process & Cleanup Checklist

Every version milestone (`v0.1.0`, `v0.2.0`, … `v1.0.0`) must pass this checklist before tagging and pushing to GitHub.

1. **Scope Check:** Confirm every checkbox for the target version in `ROADMAP.md` is complete and working end-to-end.
2. **Fluff Cleanup Pass:**
   - Remove unused files, dead code, leftover debug `console.log`s, and temporary scratch artifacts.
   - Verify `.gitignore` keeps `node_modules/`, `dist/`, `data/`, and `.env` out of Git.
3. **Build & Test Verification:**
   - Clean TypeScript build for `server/` and `client/`.
   - Run automated tests (`npm test`).
   - Local smoke test of server boot, SQLite init, health endpoint, and UI rendering.
4. **Documentation Sync:**
   - Update `CHANGELOG.md` with the new version section and release date.
   - Check off completed items in `ROADMAP.md` and update the status table in `README.md`.
   - Add/update any version-specific guides in `docs/`.
5. **Git & GitHub Release:**
   - Clean commit(s), create annotated tag `vX.Y.Z`, push `main` + tags, and publish a GitHub Release with concise notes.
   - Update homelab container via `git pull && docker compose up -d --build`.

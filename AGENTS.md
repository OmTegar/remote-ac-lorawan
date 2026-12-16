# Project Notes for AI Agents

- This repository is RUANG Remote Operations: Express.js, PostgreSQL on Neon, Passport sessions in PostgreSQL, static frontend in `public/`.
- Keep the existing modular boundaries: routes, controllers, services, middleware, validators, migrations, and seed code.
- Use Node.js 20+. Run `npm test` and `npm run check` for relevant changes; `npm audit` should remain clean.
- Never read, print, commit, or expose `.env` values. Use `.env.example` for variable names only.
- Device controls currently persist database state and audit logs; they do not send physical IR, MQTT, or LoRaWAN signals.

## Branch and Deployment Policy

- `development` is the working branch for implementation and verification; it deploys to Vercel Preview only. `main` is the sole production branch.
- Vercel's ignored build step in `vercel.json` must allow `main` and allow `development` only when its Preview `DATABASE_URL` is configured; skip every other ref and unconfigured development previews. Preserve and test this guard when changing deployment configuration.
- Production is deployed automatically by Vercel only after reviewed work is promoted/merged to `main`. The Vercel project's Production Branch must be set to `main`.
- GitHub branch protection for `main` must require pull requests, at least one approval where available, and the `CI / test` status check; disable direct pushes and force pushes. These repository settings are external to this workspace and must be configured by a maintainer.
- Do not run `vercel deploy`, `vercel --prod`, or otherwise publish a deployment unless the user explicitly approves the change for production. A clean test run on `development` is not production approval.
- Do not merge, push, or commit changes unless the user asks. Keep work on `development` and report any required manual Vercel/GitHub setup.
- Database migrations are not run automatically during Vercel deployment. Review and apply them deliberately before promoting schema-dependent code.

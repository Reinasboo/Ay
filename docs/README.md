# Project documentation

Use the guides below to configure, test, and operate Evayoung Photography.

## Guides

- [Deployment](deployment.md) — local preview, Web3Forms setup, and Vercel deployment.
- [Private client workspace](private-workspace.md) — Supabase setup, owner access, client collections, and verification.

## Before launch

1. Run `npm.cmd run build` and `npm.cmd test` from the repository root.
2. Apply the workspace migration and configure the required Vercel environment variables as described in the workspace guide.
3. Verify the private flows on a Vercel Preview deployment before using Production.
4. Configure the Web3Forms access key in `dist/web3forms-config.js` before expecting enquiries.

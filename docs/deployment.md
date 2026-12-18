# Deploy Evayoung Photography to Vercel

The public photography site is static and served from `dist/`; the private photographer workspace adds Vercel Node API functions in `api/` and uses Supabase for authentication, database, and private photo storage. The build validates the public site and workspace assets. No npm dependencies are required. The workspace needs server-side Supabase environment variables before it can be used; see [Private client workspace](./private-workspace.md) for setup.

## Verify locally

From this project directory:

```powershell
npm.cmd run build
python -m http.server 4173 --directory dist
```

Open http://localhost:4173. Check the intro, gallery filters, Gallery/Index switch, image viewer, About tabs, mobile menu, and contact dialog. This static server cannot run `/api/*`; use `vercel dev` with Supabase environment variables to test workspace flows locally. Stop the local server with Ctrl+C.

## Booking and enquiry submissions

The public enquiry forms submit directly from the browser to [Web3Forms](https://web3forms.com/). Copy `.env.example` to `.env` and set `WEB3FORMS_ACCESS_KEY` from the Web3Forms dashboard, or set it as a Vercel environment variable for the deployment. The build writes that value to `dist/web3forms-config.js`; it is designed for browser use and is visible to visitors, so it is not a server secret. Where your Web3Forms plan allows it, restrict the key to your website’s domain. The forms collect a name, reply email, photography type, and message; phone, preferred date, and location are optional.

The homepage and service/category enquiry dialogs share the same config and AJAX handler. A missing key is reported in the form and reveals a direct email link instead of sending a broken request. To verify the integration without sending a real enquiry, use a browser test with the Web3Forms request mocked. A real submission requires a configured key and should only be used when you are ready to receive enquiries. The form privacy copy links to Web3Forms’ privacy policy; avoid collecting sensitive information in enquiry messages.

## Favicon and social previews

The Evayoung mark is used as the site favicon. Public pages include Open Graph and large-image Twitter card metadata, backed by the 1200 × 630 `dist/assets/evayoung-social-v2.jpg` preview. Vercel deployment URLs are detected during the build. If the site uses a custom domain or another host, set `APP_ORIGIN` to its canonical HTTPS origin (for example, `https://www.example.com`) in `.env` or the deployment environment so share links and image URLs are absolute.

## Deploy from Git

1. Put this project in your own GitHub, GitLab, or Bitbucket repository and push the latest files.
2. In Vercel, choose **Add New → Project**, then import that repository.
3. Select the directory containing `vercel.json` as the Root Directory:
   - If the repository contains `still-stories/`, choose `still-stories`.
   - If this project's contents are at the repository root, use `.`.
4. Use these settings. The included `vercel.json` supplies them automatically:

| Setting | Value |
| --- | --- |
| Framework Preset | Other |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | Empty / skip |
| Environment Variables | Required for workspace; see `private-workspace.md` |

5. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `OWNER_USER_ID`, and `WORKSPACE_SESSION_SECRET` to the Vercel project before testing the private workspace. Set `WEB3FORMS_ACCESS_KEY` to configure the enquiry forms. Choose **Deploy** only when ready. Open the deployment URL and repeat the interaction checks.

Do not set the Root Directory to `dist`: the configuration and validation script live one directory above it. The prior `.openai` configuration is unrelated to Vercel and is excluded from CLI uploads.

## Deploy using the CLI

Run these commands from the project root (the directory containing `vercel.json`). Use your own Vercel account when the CLI requests authentication:

```powershell
npx.cmd vercel@latest
```

This creates a preview deployment. After reviewing it, deploy production:

```powershell
npx.cmd vercel@latest --prod
```

macOS/Linux users can use `npx` instead of `npx.cmd`. The first run may ask you to link or create a Vercel project. `.vercel/` contains the local project link and is ignored by Git.

## Content to personalize

- Update curated gallery sources in `scripts/photo-catalog.json` and their descriptions/categories in `dist/app.js`; the current public gallery contains 37 photographs.
- Replace `dist/assets/evayoung-social-v2.jpg` if the branded social preview should feature a different photograph.
- Replace the concept branding and About copy in `dist/index.html`.
- Change the recipient associated with the Web3Forms access key in the Web3Forms dashboard if the booking inbox changes.
- Lottie license and source-attribution files are included in `dist/assets/lottie/`; retain them when deploying.
- Typography loads from Google Fonts; photography, animation data, and playback runtimes are served locally.

The supplied `404.html` handles missing pages. Section navigation uses URL fragments such as `/#about`, so no SPA catch-all rewrite is needed. Unknown file paths should return 404 rather than homepage HTML.

The private owner workspace is at `/workspace`. Client links use `/collection/<unguessable-token>` and are rewritten to the password-protected gallery. These routes send `noindex`, `no-store`, and restrictive content-security headers. Keep the project root (including `api/`, `supabase/`, and `vercel.json`) in the Vercel deployment; do not deploy `dist/` as the project root.

## Updating the site

Edit the files in `dist/`, run `npm.cmd run build` and `npm.cmd test`, then push to your connected repository. Vercel's Git integration deploys the updated project. With CLI deployments, rerun the preview or production command.

Official references: [Vercel project configuration](https://vercel.com/docs/project-configuration/vercel-json), [configuring a build](https://vercel.com/docs/builds/configure-a-build), [Vercel CLI](https://vercel.com/docs/cli).

# cPanel Node.js App Deployment Guide for VDOWN

VDOWN uses the **two-directory cPanel deployment method** so CloudLinux/Passenger files (`node_modules` symlink, `.htaccess`, `package-lock.json`, `tmp/`, `dist/`, `server.js`) **never dirty the Git repository**.

- **Git Repository Path** (clean clone only): `/home/vdownone/repositories/Vdown`
- **Node.js Application Root (`DEPLOYPATH`)**: `/home/vdownone/vdownapp`

---

## Step 1: Fix Any Dirty Files or `server.cjs` Merge Conflict in the Git Repo (One-Time)

If cPanel previously ran **Setup Node.js App** inside `/home/vdownone/repositories/Vdown` or gives:
- `The system cannot deploy`
- `error: The following untracked working tree files would be overwritten by merge: server.cjs`

Open **cPanel -> Terminal** and clean `/home/vdownone/repositories/Vdown`:
```bash
cd /home/vdownone/repositories/Vdown
rm -f server.cjs .htaccess package-lock.json stderr.log
rm -rf node_modules tmp dist data bin
git fetch origin
git reset --hard origin/main
git clean -fd
```

Then in **cPanel -> Git Version Control -> Manage -> Pull or Deploy**:
1. Click **Update from Remote**
2. Click **Deploy HEAD Commit** (`.cpanel.yml` will automatically copy the app files into `/home/vdownone/vdownapp`)

---

## Step 2: Configure Setup Node.js App (Separate Root)

1. Go to **cPanel -> Software -> Setup Node.js App** (edit your existing app or click **Create Application**):
   - **Node.js version**: `20.x` or `22.x`
   - **Application mode**: `Production`
   - **Application root**: `vdownapp` (resolves to `/home/vdownone/vdownapp`)
   - **Application URL**: Your domain or subdomain
   - **Application startup file**: `server.cjs`
2. Click **Save** / **Create**.
3. Copy the virtual environment command shown in the blue banner at the top of **Setup Node.js App**, open **cPanel -> Terminal**, paste it, and run:
   ```bash
   npm install --include=dev && npm run build
   ```
   *(`--include=dev` is required in Production mode so `esbuild` and `tailwindcss` build tools are installed.)*
4. Return to **Setup Node.js App** and click **Restart**.

---

## Future Updates
1. In **Git Version Control -> Manage -> Pull or Deploy**, click **Update from Remote** -> **Deploy HEAD Commit**.
2. In **cPanel -> Terminal**, enter the `vdownapp` virtual environment and run `npm install --include=dev && npm run build` (only needed when dependencies or code changed), then click **Restart** in **Setup Node.js App**.

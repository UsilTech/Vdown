# cPanel Node.js App Deployment Guide for VDOWN

This guide provides step-by-step instructions to deploy your VDOWN Video Downloader application on a cPanel hosting account using **Git Version Control** and **Setup Node.js App**.

---

## Why `.cpanel.yml` Is Required
cPanel **Git Version Control** keeps the **Deploy HEAD Commit** button disabled (grey) unless a valid `.cpanel.yml` file exists in the **root directory** of the checked-out branch.

This repository includes `.cpanel.yml` at the project root so once you push all files and click **Update from Remote**, **Deploy HEAD Commit** becomes active.

---

## Step 1: Push All Files (Including Hidden Dotfiles)
Make sure `.cpanel.yml` and `.gitignore` are committed and pushed to the branch your cPanel repository tracks (`main` or `master`):
```bash
git add .
git commit -m "Add .cpanel.yml for cPanel Git deployment"
git push origin main
```

---

## Step 2: Pull & Deploy in cPanel Git Version Control
1. Open cPanel -> **Files** -> **Git Version Control** -> **Manage** -> **Pull or Deploy**.
2. Click **Update from Remote** to pull the commit containing `.cpanel.yml`.
3. Click **Deploy HEAD Commit** (if your checked-out branch still shows dirty working tree changes from earlier server files, run `git status` in Terminal or reset local tracked changes first).

*(Note: If cPanel shows the commit was already auto-deployed immediately after **Update from Remote**, **Deploy HEAD Commit** also appears grey because HEAD is already equal to the deployed commit — check the **Last Deployment Information** section below the buttons.)*

---

## Step 3: Create / Configure Node.js App in cPanel
1. In cPanel, navigate to **Software** -> **Setup Node.js App**.
2. Click **Create Application** (or edit existing):
   - **Node.js version**: `20.x` or `22.x` (LTS).
   - **Application mode**: `Production`.
   - **Application root**: Path to your repository folder (e.g., `vdown` or `repositories/vdown`).
   - **Application URL**: Your domain or subdomain (e.g., `vdown.yourdomain.com`).
   - **Application startup file**: `server.js`
3. Click **Create** / **Save**.

---

## Step 4: Install Dependencies & Build
Open cPanel **Terminal** (or SSH) and enter the virtual environment shown at the top of **Setup Node.js App**, then run:
```bash
npm install
npm run build
```
`npm run build` compiles the React frontend into `dist/` and bundles the backend into `server.js`.

---

## Step 5: Restart the App
Go back to **Setup Node.js App** in cPanel and click **Restart**.

# cPanel Node.js App Deployment Guide for VDOWN

This guide explains how to deploy VDOWN via **cPanel Git Version Control** and **Setup Node.js App**.

---

## Fixing "The system cannot deploy" in cPanel

cPanel blocks **Deploy HEAD Commit** whenever either condition below fails:
1. **A valid `.cpanel.yml` file exists** at the root of the checked-out branch.
2. **No uncommitted changes exist** on the checked-out branch (`git status` on cPanel must be clean).

### 1. Commit & Push `.cpanel.yml` and `.gitignore`
Make sure hidden dotfiles (`.cpanel.yml`, `.gitignore`) are pushed to the branch your cPanel repo tracks (`main` or `master`):
```bash
git rm -r --cached data bin package-lock.json .htaccess 2>/dev/null || true
git add -A
git commit -m "Configure .cpanel.yml and .gitignore for cPanel deployment"
git push origin main
```
*(Running `git rm -r --cached data bin package-lock.json .htaccess` removes any previously tracked runtime/cPanel files from Git history without deleting them on disk.)*

### 2. Clean Any Dirty Files on the cPanel Server (One-Time Fix)
If cPanel already had local changes from running `npm install`, `.htaccess`, or `data/store.json`, open cPanel **Terminal**, `cd` into your repository folder (e.g. `cd ~/vdown`), and reset the working tree once:
```bash
git fetch origin
git reset --hard origin/main
git clean -fd
```
Now return to **cPanel -> Git Version Control -> Manage -> Pull or Deploy**, click **Update from Remote**, and **Deploy HEAD Commit** will be enabled and succeed.

---

## Setting Up the Node.js App in cPanel
1. Go to **Software -> Setup Node.js App -> Create Application**:
   - **Node.js version**: `20.x` or `22.x`
   - **Application mode**: `Production`
   - **Application root**: Path to your repository folder (e.g., `vdown`)
   - **Application URL**: Your domain or subdomain
   - **Application startup file**: `server.cjs`
2. Open cPanel **Terminal**, enter the Node.js virtual environment shown at the top of the **Setup Node.js App** page, and run:
   ```bash
   npm install
   npm run build
   ```
3. Click **Restart** in **Setup Node.js App**.

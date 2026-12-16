# cPanel Node.js App Deployment Guide for VDOWN

VDOWN deploys directly inside whichever repository directory you choose when cloning in **cPanel Git Version Control**, using `app.js` as the Application startup file.

---

## Step 1: Fix Any Existing Conflict / Dirty Branch Error (One-Time)

If cPanel previously had a leftover `server.cjs` or untracked files causing **Update from Remote** or **Deploy HEAD Commit** to fail, open **cPanel -> Terminal**, `cd` into your chosen repository folder, and reset it once:
```bash
cd <your-repository-path>
rm -f server.cjs
git fetch origin
git reset --hard origin/main
git clean -fd
```

Then in **cPanel -> Git Version Control -> Manage -> Pull or Deploy**:
1. Click **Update from Remote**
2. Click **Deploy HEAD Commit**

---

## Step 2: Configure Setup Node.js App

1. Go to **cPanel -> Software -> Setup Node.js App**:
   - **Node.js version**: `20.x` or `22.x`
   - **Application mode**: `Production`
   - **Application root**: Your chosen repository path from Git Version Control
   - **Application URL**: Your domain or subdomain
   - **Application startup file**: `app.js`
2. Click **Save** / **Create**, then click **Run NPM Install** (only needed on initial setup or when `package.json` changes).
3. Click **Restart** in **Setup Node.js App**. (`app.js` automatically rebuilds `dist/` and `server-dist.cjs` whenever Git pulls newer source files.)

---

## Step 3: Enforce `https://vdown.one` Redirects at Apache/LiteSpeed Level (cPanel)

Node.js (`server.ts`) permanently `301`-redirects all `http://` and `www.vdown.one` requests to `https://vdown.one`. However, on some cPanel servers, Apache/LiteSpeed handles `www.vdown.one` before forwarding to Node.js.

1. Make sure **www.vdown.one** points to the same Node.js app (not a separate static folder), or add these lines **at the very top** of your domain's `public_html/.htaccess` (above the `# DO NOT REMOVE. CLOUDLINUX PASSENGER CONFIGURATION BEGIN` block):
```apache
RewriteEngine On
RewriteCond %{HTTPS} !=on [OR]
RewriteCond %{HTTP_HOST} ^www\.vdown\.one$ [NC]
RewriteRule ^(.*)$ https://vdown.one/$1 [R=301,L]
```
2. Verify from Terminal that `www.` returns `301` (not `200`):
```bash
curl -I https://www.vdown.one/
# Expected: HTTP/2 301 ... location: https://vdown.one/
```
3. In **Google Search Console** (under the `https://vdown.one` property), submit `https://vdown.one/sitemap.xml` and click **Validate Fix** / **Request Indexing** on `https://vdown.one/`.


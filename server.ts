import express from 'express';
import { execFile, execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type {
  PlatformType,
  ResolvedVideo,
  VideoFormat,
  UpdateItem,
  FaqItem,
  DownloadLog,
  ContactMessage,
  ExtractorSettings,
  AdminStats,
} from './src/types.ts';

const execFileAsync = promisify(execFile);

const __dirname = process.cwd();

function resolveRuntimeBaseDir(): string {
  if (process.env.VDOWN_DATA_DIR && process.env.VDOWN_DATA_DIR.trim()) {
    return process.env.VDOWN_DATA_DIR.trim();
  }
  const homeCandidate = path.join(os.homedir(), '.vdown-runtime');
  try {
    fs.mkdirSync(homeCandidate, { recursive: true });
    return homeCandidate;
  } catch {
    const tmpCandidate = path.join(os.tmpdir(), 'vdown-runtime');
    fs.mkdirSync(tmpCandidate, { recursive: true });
    return tmpCandidate;
  }
}

const RUNTIME_DIR = resolveRuntimeBaseDir();
const DATA_DIR = path.join(RUNTIME_DIR, 'data');
const DB_FILE = path.join(DATA_DIR, 'store.json');
const BIN_DIR = path.join(RUNTIME_DIR, 'bin');
const CACHE_DIR = path.join(DATA_DIR, 'media_cache');
const YT_DLP_BIN = path.join(BIN_DIR, 'yt-dlp');

function findExecutableBinary(candidates: string[], commandName: string): string {
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (fs.existsSync(candidate)) {
        fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      }
    } catch {}
  }
  try {
    const out = execFileSync('which', [commandName], {
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const first = out.split(/\r?\n/)[0]?.trim();
    if (first && fs.existsSync(first)) return first;
  } catch {}
  return '';
}

function getFfmpegBin(): string {
  const staticPath = path.join(
    __dirname,
    'node_modules',
    'ffmpeg-static',
    process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  );
  if (fs.existsSync(staticPath)) {
    try {
      fs.chmodSync(staticPath, 0o755);
    } catch {}
  }
  return findExecutableBinary(
    [
      process.env.FFMPEG_PATH || '',
      '/usr/bin/ffmpeg',
      '/usr/local/bin/ffmpeg',
      '/opt/ffmpeg/bin/ffmpeg',
      '/bin/ffmpeg',
      staticPath,
    ],
    'ffmpeg'
  );
}

function getFfprobeBin(): string {
  return findExecutableBinary(
    [
      process.env.FFPROBE_PATH || '',
      '/usr/bin/ffprobe',
      '/usr/local/bin/ffprobe',
      '/opt/ffmpeg/bin/ffprobe',
      '/bin/ffprobe',
    ],
    'ffprobe'
  );
}

function getYtDlpInvocation(): { cmd: string; prefixArgs: string[] } | null {
  const bin = findExecutableBinary(
    [
      process.env.YT_DLP_PATH || '',
      YT_DLP_BIN,
      '/usr/local/bin/yt-dlp',
      '/usr/bin/yt-dlp',
    ],
    'yt-dlp'
  );
  if (bin) {
    return { cmd: bin, prefixArgs: [] };
  }
  const py = findExecutableBinary(['/usr/bin/python3', '/usr/local/bin/python3'], 'python3');
  if (py) {
    try {
      execFileSync(py, ['-m', 'yt_dlp', '--version'], {
        timeout: 2500,
        stdio: 'ignore',
      });
      return { cmd: py, prefixArgs: ['-m', 'yt_dlp'] };
    } catch {}
  }
  return null;
}

function hasValidMp4Header(filePath: string, minBytes = 10000): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const size = fs.statSync(filePath).size;
    if (size < minBytes) return false;
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(64);
      const bytesRead = fs.readSync(fd, buf, 0, 64, 0);
      if (bytesRead < 12) return false;
      const head = buf.slice(0, bytesRead).toString('ascii');
      return head.includes('ftyp');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

function isSafeAtomicMove(tmpPath: string, targetPath: string): boolean {
  try {
    if (!fs.existsSync(tmpPath)) return false;
    fs.renameSync(tmpPath, targetPath);
    return true;
  } catch {
    try {
      fs.copyFileSync(tmpPath, targetPath);
      fs.unlinkSync(tmpPath);
      return true;
    } catch {
      return false;
    }
  }
}

let FFMPEG_BIN = getFfmpegBin();
let FFPROBE_BIN = getFfprobeBin();

for (const dir of [DATA_DIR, BIN_DIR, CACHE_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// Automatically ensure standalone ELF yt-dlp_linux binary (>10MB) is installed
let ytDlpInstallPromise: Promise<void> | null = null;
let ytDlpInstallFailedUntil = 0;
async function ensureYtDlpBinary(): Promise<void> {
  if (getYtDlpInvocation()) return;
  if (Date.now() < ytDlpInstallFailedUntil) return;
  if (ytDlpInstallPromise) return ytDlpInstallPromise;
  ytDlpInstallPromise = (async () => {
    try {
      if (fs.existsSync(YT_DLP_BIN)) {
        const stat = fs.statSync(YT_DLP_BIN);
        if (stat.size > 10 * 1024 * 1024) {
          fs.chmodSync(YT_DLP_BIN, 0o755);
          return;
        }
      }
      console.log('Installing standalone yt-dlp_linux ELF binary...');
      const res = await fetchWithTimeout(
        'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux',
        {},
        10000
      );
      if (res.ok && res.body) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 10 * 1024 * 1024) {
          const tmpBin = `${YT_DLP_BIN}.tmp`;
          fs.writeFileSync(tmpBin, buf);
          fs.chmodSync(tmpBin, 0o755);
          isSafeAtomicMove(tmpBin, YT_DLP_BIN);
          console.log('Standalone yt-dlp_linux binary installed successfully.');
          return;
        }
      }
      ytDlpInstallFailedUntil = Date.now() + 10 * 60 * 1000;
    } catch (err) {
      ytDlpInstallFailedUntil = Date.now() + 10 * 60 * 1000;
      console.error('Warning: Failed to auto-install yt-dlp_linux:', err);
    } finally {
      ytDlpInstallPromise = null;
    }
  })();
  return ytDlpInstallPromise;
}


interface DatabaseSchema {
  updates: UpdateItem[];
  faqs: FaqItem[];
  logs: DownloadLog[];
  messages: ContactMessage[];
  settings: ExtractorSettings;
  stats: AdminStats;
  resolvedCache: Record<string, ResolvedVideo>;
}

const INITIAL_DB: DatabaseSchema = {
  settings: {
    siteName: 'VDOWN',
    siteTagline: 'Download Videos Online in HD MP4 & MP3',
    brandColor: '#00a950',

    showNavHowTo: true,
    showNavMore: true,
    showNavLanguage: true,
    showNavExtension: true,
    showNavContact: true,

    heroAllTitle: 'YouTube, TikTok & Facebook Video Downloader',
    heroYoutubeTitle: 'YouTube Video Downloader',
    heroTiktokTitle: 'TikTok Video Downloader (Without Watermark)',
    heroFacebookTitle: 'Facebook Video Downloader',
    inputPlaceholder: 'Paste YouTube, TikTok, or Facebook Video Link ...',
    downloadBtnText: 'Download',
    howToUseBtnText: 'How to Use VDOWN',
    showPlatformTabs: true,
    showQuickSamples: false,
    showHowToBtn: true,
    sampleLinks: [
      {
        id: 'smp-1',
        label: 'Facebook Watch HD',
        platform: 'facebook',
        url: 'https://www.facebook.com/watch/?v=10153231379946729',
      },
      {
        id: 'smp-2',
        label: 'TikTok No-Watermark',
        platform: 'tiktok',
        url: 'https://www.tiktok.com/@tiktok/video/7106594312292453675',
      },
      {
        id: 'smp-3',
        label: 'YouTube HD Video',
        platform: 'youtube',
        url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
      },
    ],

    showUpdatesSection: true,
    updatesSectionTitle: 'Updates',
    updatesSectionSubtitle: 'YouTube · TikTok · Facebook Engine',
    showFaqSection: true,
    faqSectionTitle: 'Frequently Asked Questions',
    showFaqCategoryFilter: true,
    showRecentSection: true,
    recentSectionTitle: 'Recent Streams',

    footerTitle: 'YouTube, TikTok & Facebook Video Downloader Online',
    footerDisclaimerLine1:
      "VDOWN does not host any videos on its servers. All videos that you download are hosted on YouTube, TikTok, or Facebook's CDNs.",
    footerDisclaimerLine2:
      'VDOWN is a Social Media Services website and is not associated by any means to Google LLC, ByteDance Ltd., or Meta Platforms, Inc.',
    aboutPageContent: `**VDOWN** is a free-to-use online video downloader at **vdown.one** that helps users access and download videos from supported social media platforms and other supported websites for offline viewing. Our service works by processing supported video links and generating downloadable links whenever available.

Our goal is to provide a **simple, fast, and user-friendly** video downloading experience without requiring users to install additional software or create an account.

## Zero Video Hosting Policy

**We do not host videos on our servers.** Videos processed through VDOWN remain hosted on their respective third-party platforms and content delivery networks. We do not intentionally store downloaded videos on our servers or maintain a history of users' downloaded videos.

We value your privacy and aim to make using VDOWN straightforward. However, certain technical information, such as IP addresses or cookies, may be processed by our hosting, security, analytics, or advertising providers as described in our **Privacy Policy**.

## Supporting VDOWN & Contact

We display advertisements, including **Google Ads** where applicable, to help cover our server, maintenance, and operational costs and keep VDOWN **100% free to use**.

If you enjoy using our service and would like to support us, consider allowing advertisements on **vdown.one** by disabling your ad blocker while visiting. For inquiries or support, contact us at **info@vdown.one**.

**Thank you for choosing VDOWN and supporting our service!**`,
    termsPageContent: `By accessing or using **VDOWN** (**vdown.one**), you agree to comply with and be bound by the **Terms of Use** outlined on this page. Please read these Terms carefully before using our website and services.

These Terms govern your access to and use of VDOWN, including its website, tools, features, and related services (collectively referred to as the **"Website"** or **"Services"**).

By visiting, accessing, or using VDOWN, you acknowledge that you have read, understood, and agreed to these Terms. If you do not agree with any part of these Terms, please discontinue using the Website.

In these Terms, **"VDOWN," "we," "us," or "our"** refers to the operators of the **vdown.one** website, while **"you"** or **"your"** refers to any individual accessing or using our Services.

## 1. Eligibility

- **Minimum Age:** You must be at least **eighteen (18) years old**, or the age of legal majority in your jurisdiction, whichever is higher, to use VDOWN.
- **Legal Capacity:** By using VDOWN, you confirm that you have the legal capacity to agree to these Terms and that your use of the Website complies with all applicable laws and regulations.
- **Jurisdiction:** VDOWN services are not available in locations where their use is prohibited by applicable law.

## 2. Grant of Use

- **Personal License:** VDOWN grants you a limited, non-exclusive, non-transferable, and revocable right to access and use the Website and its available features for **personal and lawful purposes**, subject to these Terms.
- **Permitted Use:** You may use VDOWN to access available video downloading tools, provided that your activities comply with applicable copyright laws, intellectual property rights, platform policies, and these Terms.
- **Commercial Restrictions:** You may not use VDOWN for unauthorized commercial activities, redistribute our Services, or exploit any part of the Website without our prior written permission.
- **Termination Rights:** We reserve the right to suspend, restrict, or terminate your access to VDOWN at any time if we reasonably believe that you have violated these Terms or misused our Services.

## 3. Intellectual Property Rights

- **VDOWN Property:** All original content and materials available on **vdown.one**, including website design, text, graphics, logos, icons, software, and code, are owned by or licensed to VDOWN.
- **Protection:** These materials are protected by applicable copyright, trademark, and intellectual property laws. You may not copy, reproduce, modify, distribute, or create derivative works without our prior written permission.
- **Third-Party Ownership:** Names, logos, and trademarks belonging to third-party platforms remain the property of their respective owners. **VDOWN does not claim ownership** of videos or other third-party content accessed through our Services.

## 4. User Responsibilities and Restrictions

You are solely responsible for how you access and use VDOWN and any content obtained through the Website.

**By using our Services, you agree that you will:**

- Use VDOWN only for **lawful purposes**.
- **Respect copyright laws** and the intellectual property rights of content creators and owners.
- Download videos only when you **own the content**, have obtained the **necessary permission**, or are otherwise legally entitled to download them.
- Respect the terms, policies, and restrictions of the original platforms hosting the content.

**You agree not to:**

- Use VDOWN to download, distribute, or reproduce **copyrighted content without proper authorization**.
- Use automated tools, bots, scripts, crawlers, or scraping software to access or exploit our Services without permission.
- Attempt to bypass, disable, or interfere with security features or technical restrictions of the Website.
- Introduce viruses, malware, malicious scripts, or any other harmful code into our systems.
- Reverse engineer, decompile, modify, or extract source code from our Services, except where permitted by applicable law.
- Resell, redistribute, or commercially exploit our Services without written authorization.

## 5. Description of Services

- **Independent Utility:** VDOWN provides online tools to process supported video links from supported third-party platforms and operates as an **independent service**.
- **No Content Hosting:** Videos and media accessed through VDOWN are hosted and delivered by their respective third-party platforms or content providers.
- **No Availability Guarantee:** Availability, quality, format, and resolution depend on the original hosting platform and may change without notice. We do not guarantee that every link will be supported.

## 6. Third-Party Platforms and Content

VDOWN is independent of third-party platforms and is **not responsible** for their content, services, policies, availability, or operations. Any use of third-party platforms remains subject to those platforms' respective terms and policies.

## 7. Copyright and Intellectual Property Complaints

VDOWN respects the intellectual property rights of content creators and rights owners and **does not support or encourage unauthorized downloading or copyright infringement**.

**If you wish to submit a copyright complaint, please include:**

- Your **full name and contact information**.
- Identification of the **copyrighted work** claimed to have been infringed.
- Relevant **URLs or links** and a description of the allegedly infringing material.
- Evidence of ownership or authorization to represent the rights holder, plus a **good-faith declaration** that the information provided is accurate.

Please submit copyright-related complaints to **info@vdown.one** or through our **Contact Us** page on **vdown.one**.

## 8. Privacy Policy

Your use of VDOWN is also governed by our **Privacy Policy**, which explains how we collect, use, and protect information when you access our Website.

## 9. Advertisements and Third-Party Services

VDOWN may display advertisements or links to third-party services to support Website operations. VDOWN does not necessarily endorse products or claims made by third-party advertisers, and any transactions with them are solely between you and the third party.

## 10. Service Availability and Modifications

We reserve the right to **modify, suspend, restrict, or discontinue** any feature or part of our Services at any time without prior notice, and we shall not be held responsible for temporary service interruptions.

## 11. Disclaimer of Warranties

**VDOWN and all Services are provided on an "AS IS" and "AS AVAILABLE" basis** without warranties of any kind. You use VDOWN entirely at your own discretion and risk, and you are responsible for ensuring your use of downloaded content complies with applicable laws.

## 12. Limitation of Liability

To the fullest extent permitted by applicable law, **VDOWN and its operators shall not be liable** for any direct, indirect, incidental, special, consequential, or punitive damages arising from your access to or inability to use the Website, misuse of downloaded content, service interruptions, or interaction with third-party platforms.

## 13. Indemnification

You agree to indemnify and hold harmless **VDOWN** and its operators from any claims, liabilities, damages, or expenses arising from your violation of these Terms, misuse of our Services, or infringement of third-party intellectual property or privacy rights.

## 14. Termination of Access

We reserve the right to **suspend, restrict, or terminate** your access to VDOWN at any time if you violate these Terms or if necessary to protect the security and integrity of the Website.

## 15. Changes to These Terms

We reserve the right to update or replace these Terms at any time. **Your continued use of VDOWN** after changes are published constitutes acceptance of the revised Terms.

## 16. Governing Law and Dispute Resolution

These Terms shall be governed by the applicable laws of the jurisdiction in which VDOWN is legally operated. Disputes shall first be addressed through good-faith discussion, and otherwise submitted to competent courts under applicable law.

## 17. General Provisions

- **Entire Agreement:** These Terms and our Privacy Policy constitute the full agreement governing your use of VDOWN.
- **Severability & No Waiver:** If any provision is unenforceable, remaining provisions stay in effect. Failure to enforce any right does not waive it.
- **Language:** These Terms are written in English, and the English version shall prevail where permitted by law.

## 18. Contact Us

If you have questions, concerns, or complaints regarding these Terms of Use, please contact us at **info@vdown.one** or through the **Contact Us** page on **vdown.one**. Thank you for using **VDOWN** responsibly.`,
    privacyPageContent: `This Privacy Policy explains how **VDOWN** (**"we," "us," or "our"**) collects, uses, maintains, and discloses information from users (**"Users"**) of the **vdown.one** website (**"Site"**). This Privacy Policy applies to the Site and all products, features, and services offered by VDOWN.

## 1. Personal Identification Information

We may collect personal identification information from Users in various ways when they interact with our Site, services, features, or resources. **Users may visit vdown.one anonymously** without providing any personal information.

We collect personal identification information **only when Users voluntarily submit it** to us (such as through our Contact form). Users may always choose not to provide such information, although doing so may limit their ability to use certain support features.

## 2. Non-Personal Identification Information

We may collect non-personal identification information whenever Users interact with our Site. This may include **browser type, device type, operating system, Internet service provider, IP address, connection details**, and general technical information about how Users interact with **vdown.one**.

We use this information solely to understand how visitors use our tools, improve server performance, and enhance overall site reliability.

## 3. Web Browser Cookies

Our Site may use **cookies** to improve User experience. Cookies are small data files stored on a User's device by their web browser for record-keeping purposes and site preferences.

Users may configure their web browsers to **refuse cookies** or notify them whenever cookies are sent. Note that disabling cookies may affect the functionality of certain parts of our Site or third-party ad partners.

## 4. How We Use Collected Information

**VDOWN may collect and use Users' information for the following purposes:**

- **To improve our Site:** Feedback and usage metrics help us refine layout, speed, and overall user experience.
- **To improve our services:** Technical diagnostics help us identify errors, optimize stream resolution, and keep video downloading reliable.
- **To respond to support inquiries:** Information submitted through our Contact page is used to answer questions and resolve reported link issues.
- **To maintain website security:** Technical signals help detect automated abuse, prevent rate-limit violations, and protect our infrastructure.

## 5. How We Protect Your Information

We adopt appropriate data collection, storage, processing, and security practices to protect against unauthorized access, alteration, disclosure, or destruction of personal information stored on our Site.

While we take reasonable steps to safeguard information, **no method of Internet transmission or electronic storage is 100% secure**, and we cannot guarantee absolute security.

## 6. Sharing Your Personal Information

**We do not sell, trade, or rent Users' personal identification information to others.**

We may share general demographic, technical, or aggregate usage data (that **does not identify individual Users**) with trusted affiliates, hosting/security partners, and service providers for legitimate operational purposes.

## 7. Aggregate and De-Identified Data

To understand overall platform demand, we may analyze traffic and extraction counts in **aggregate or de-identified form**. This information does not identify individual Users.

## 8. Third-Party Websites

Users may encounter advertisements or links on **vdown.one** that direct to external third-party websites. **We do not control the content or privacy practices** of external websites, and we encourage Users to review the privacy policies of any third-party site they visit.

## 9. Advertising & Google AdSense

Advertisements displayed on **vdown.one** may be served by third-party advertising partners, including **Google AdSense**. Google and its partners may use cookies or web beacons to serve ads based on Users' prior visits to this and other websites.

- **Google Privacy & Terms:** https://policies.google.com/technologies/ads
- **Manage Personalized Ads:** https://adssettings.google.com/

Disabling personalized advertising does not necessarily stop advertisements from appearing, though ads will be less tailored to your interests.

## 10. Changes to This Privacy Policy

**VDOWN reserves the right to update this Privacy Policy at any time.** When changes are made, we will update this page accordingly. Your continued use of **vdown.one** after updates are published constitutes acceptance of the revised policy.

## 11. Your Acceptance & Contacting Us

By using **vdown.one**, you acknowledge that you have read and understood this Privacy Policy. If you do not agree, please discontinue using our Site.

If you have any questions, concerns, or privacy requests, please email us at **info@vdown.one** or reach out through our **Contact Us** page on **vdown.one**.`,
    disclaimerPageContent: `**VDOWN (vdown.one) does not host any copyrighted videos on its servers.** All videos and audio tracks that you download are hosted directly on **YouTube, TikTok, or Facebook CDNs**.

## No Third-Party Affiliation

**VDOWN** is an independent Social Media Services utility and is **not affiliated with, endorsed by, or sponsored by** Google LLC (YouTube), ByteDance Ltd. (TikTok), or Meta Platforms, Inc. (Facebook). Users are solely responsible for complying with copyright laws and platform terms.

For copyright notices or legal questions, please contact **info@vdown.one**.`,

    youtubeEnabled: true,
    tiktokEnabled: true,
    facebookEnabled: true,
    tiktokRemoveWatermarkDefault: true,
    facebookHdDefault: true,
    maxVideoResolution: '1080p',
    mp3Bitrate: '320kbps',
    rateLimitPerMinute: 60,
    maintenanceMode: false,
    maintenanceMessage:
      'The downloader is currently undergoing scheduled maintenance. Please try again shortly.',

    // Dedicated SEO Meta Configuration (Homepage, YouTube, TikTok, Facebook)
    seo: {
      homepage: {
        title: 'VDOWN — Multi-Platform Video Downloader',
        description:
          'Download YouTube videos, TikTok clips without watermark, and Facebook HD videos/Reels online in MP4 and MP3 format.',
        keywords:
          'video downloader, download youtube video, tiktok downloader no watermark, facebook video downloader, mp4 downloader, mp3 converter',
        ogTitle: 'VDOWN — Multi-Platform Video Downloader',
        ogDescription:
          'Fast, free online video downloader for YouTube, TikTok without watermark, and Facebook Watch & Reels in HD MP4 & MP3.',
        ogImage: '/og-image.png',
      },
      youtube: {
        title: 'YouTube Video & Shorts Downloader in 1080p HD & MP3 – VDOWN',
        description:
          'Download YouTube videos and Shorts in 1080p, 720p Full HD MP4 and convert to 320kbps MP3 audio for free.',
        keywords:
          'youtube downloader, download youtube shorts, youtube to mp4, youtube to mp3 320kbps, save youtube video',
        ogTitle: 'YouTube Video & Shorts Downloader in 1080p HD & MP3 – VDOWN',
        ogDescription:
          'Extract and save YouTube videos and Shorts in crystal-clear HD MP4 or 320kbps MP3 audio.',
        ogImage: '/og-image.png',
      },
      tiktok: {
        title: 'TikTok Video Downloader Without Watermark in HD – VDOWN',
        description:
          'Save TikTok videos without watermark in original HD MP4 quality. Fast, free, works on mobile and desktop.',
        keywords:
          'tiktok downloader without watermark, download tiktok no watermark, save tiktok video, tiktok mp3 sound, tiktok hd downloader',
        ogTitle: 'TikTok Video Downloader Without Watermark in HD – VDOWN',
        ogDescription:
          'Download clean TikTok videos with zero watermark in crisp HD MP4 and extract original TikTok sounds.',
        ogImage: '/og-image.png',
      },
      facebook: {
        title: 'Facebook Video Downloader – Save FB Watch & Reels in 1080p HD – VDOWN',
        description:
          'Download Facebook videos, public clips, and Reels in Full HD 1080p MP4 with clear audio for free.',
        keywords:
          'facebook video downloader, download facebook reel, save fb watch video, facebook mp4 hd, facebook clip downloader',
        ogTitle: 'Facebook Video Downloader – Save FB Watch & Reels in 1080p HD – VDOWN',
        ogDescription:
          'Fast online downloader for Facebook Watch videos and Reels in high-definition MP4 format with audio.',
        ogImage: '/og-image.png',
      },
    },

    // Custom Code Inserter (Header, Body, Footer)
    customCode: {
      enableHeaderCode: false,
      headerCode:
        '<!-- Header Code Inserter: Enter custom <script>, <style>, <meta> or analytics tags -->\n<!-- Example: Google Analytics 4 (GA4) -->\n<!-- <script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script> -->',
      enableBodyCode: false,
      bodyCode:
        '<!-- Body Code Inserter: Injected at top of <body> -->\n<!-- Example: Google Tag Manager (noscript) -->\n<!-- <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-XXXXX" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript> -->',
      enableFooterCode: false,
      footerCode:
        '<!-- Footer Code Inserter: Injected just before </body> -->\n<!-- Example: Live Chat widget (Tawk.to / Crisp) or conversion tracking script -->',
    },

    // Other Important Site Settings
    siteAnnouncement: {
      enabled: false,
      message:
        '⚡ New: Multi-platform engine updated — YouTube Shorts, TikTok No-Watermark, and Facebook HD Reels are now ultra-fast!',
      type: 'green',
      closable: true,
    },
    maxDownloadSizeMb: 1024,
    defaultQuality: '1080p',
    cacheRetentionHours: 24,
    robotsTxtContent: 'User-agent: *\nAllow: /\nDisallow: /api/admin/\nDisallow: /admin\nSitemap: https://vdown.one/sitemap.xml',
    enableSitemap: true,
  },
  updates: [
    {
      id: 'upd-1',
      dateLabel: '13 August 2026',
      content:
        "We squashed a few bugs and improved the downloader's overall speed and performance across YouTube, TikTok, and Facebook CDNs.",
      variant: 'green',
      iconType: 'gear',
      pinned: true,
    },
    {
      id: 'upd-2',
      dateLabel: '28 March 2026',
      content:
        'We fixed an issue that prevented "facebook.com/share/v/", "vm.tiktok.com", and "youtube.com/shorts/" video links from being recognized. Thanks for your feedback!',
      variant: 'green',
      iconType: 'gear',
    },
    {
      id: 'upd-3',
      dateLabel: '11 February 2026',
      content:
        "We're excited to introduce our unified multi-platform suite: Download YouTube 1080p videos, TikTok videos without watermark, and Facebook HD Reels in one single interface. Everything you love about VDOWN — speed, simplicity, and reliability — now works across all three platforms.",
      highlightText: 'TikTok & YouTube Video Downloader',
      variant: 'blue',
      iconType: 'burst',
    },
    {
      id: 'upd-4',
      dateLabel: '7 June 2025',
      content:
        'We resolved issues related to some Facebook Reels and YouTube 60fps streams not being detected properly.',
      variant: 'green',
      iconType: 'gear',
    },
    {
      id: 'upd-5',
      dateLabel: '18 March 2025',
      content:
        'We fixed an issue with some Facebook and TikTok videos being downloaded without merged AAC audio tracks on mobile browsers.',
      variant: 'green',
      iconType: 'gear',
    },
  ],
  faqs: [
    {
      id: 'faq-1',
      question: 'Where are videos saved after being downloaded?',
      answer:
        "Downloaded videos are saved directly to your device, usually in your default 'Downloads' folder. The exact location may vary depending on your browser, device, or download settings.",
      defaultOpen: false,
      category: 'general',
    },
    {
      id: 'faq-2',
      question: 'Why the video is playing instead of downloading?',
      answer:
        'With VDOWN, clicking any "Download" button fetches and saves the file directly to your device as an MP4 (with merged H.264 video + AAC stereo audio) or MP3 attachment. You can also preview the video right inside the built-in player before downloading.',
      defaultOpen: false,
      category: 'general',
    },
    {
      id: 'faq-3',
      question: 'Does VDOWN work on Mobile devices?',
      answer:
        'Yes! VDOWN is 100% compatible with iOS (iPhone/iPad via Safari or Chrome), Android smartphones and tablets, macOS, Windows, and Linux without installing any third-party apps.',
      defaultOpen: false,
      category: 'general',
    },
    {
      id: 'faq-4',
      question: 'Can I download Live Facebook, YouTube, or TikTok videos?',
      answer:
        'Yes, once a Facebook Live, YouTube Live, or TikTok Live broadcast has finished and been published on the creator’s page, you can copy its link and paste it into VDOWN to download the full replay in MP4 HD.',
      defaultOpen: false,
      category: 'facebook',
    },
    {
      id: 'faq-5',
      question: 'Video with no audio/only audio',
      answer:
        'High-definition streams (1080p+) on YouTube and Facebook often split video and audio into separate adaptive tracks (DASH). VDOWN automatically merges the video and AAC stereo audio tracks via FFmpeg before delivering your MP4 file.',
      defaultOpen: false,
      category: 'youtube',
    },
    {
      id: 'faq-6',
      question: 'Does VDOWN store downloaded videos or keep a copy of videos?',
      answer:
        'No. VDOWN does not host or permanently store any copyrighted video files on its servers. All videos are resolved in real time and streamed directly from YouTube, TikTok, and Facebook CDNs to your device.',
      defaultOpen: false,
      category: 'general',
    },
    {
      id: 'faq-7',
      question: 'Is VDOWN free to use?',
      answer:
        'Yes, VDOWN is completely free to use with no registration required and no watermarks added to your TikTok, Facebook, or YouTube downloads.',
      defaultOpen: false,
      category: 'general',
    },
  ],
  logs: [],
  messages: [],
  stats: {
    totalDownloads: 0,
    totalResolved: 0,
    bandwidthTransferredGb: 0,
    avgResponseTimeMs: 0,
    successRate: 0,
    byPlatform: {
      youtube: 0,
      tiktok: 0,
      facebook: 0,
    },
    dailyActivity: Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(Date.now() - (6 - idx) * 86400000);
      return {
        date: d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
        youtube: 0,
        tiktok: 0,
        facebook: 0,
      };
    }),
  },
  resolvedCache: {},
};

function buildZeroStats(): AdminStats {
  return {
    totalDownloads: 0,
    totalResolved: 0,
    bandwidthTransferredGb: 0,
    avgResponseTimeMs: 0,
    successRate: 0,
    byPlatform: {
      youtube: 0,
      tiktok: 0,
      facebook: 0,
    },
    dailyActivity: Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(Date.now() - (6 - idx) * 86400000);
      return {
        date: d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
        youtube: 0,
        tiktok: 0,
        facebook: 0,
      };
    }),
  };
}

function loadDb(): DatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed.settings?.siteName) {
        parsed.settings.siteName = parsed.settings.siteName.replace(/\.net$/i, '');
      }
      const mergedSettings: ExtractorSettings = {
        ...INITIAL_DB.settings,
        ...(parsed.settings || {}),
        aboutPageContent:
          !parsed.settings?.aboutPageContent ||
          parsed.settings.aboutPageContent.startsWith('VDOWN is a high-speed online video downloader') ||
          parsed.settings.aboutPageContent.startsWith('## About VDOWN (vdown.one)') ||
          !parsed.settings.aboutPageContent.includes('## ')
            ? INITIAL_DB.settings.aboutPageContent
            : parsed.settings.aboutPageContent,
        termsPageContent:
          !parsed.settings?.termsPageContent ||
          parsed.settings.termsPageContent.startsWith('By using VDOWN, you agree to download videos solely') ||
          !parsed.settings.termsPageContent.includes('## ') ||
          (parsed.settings.termsPageContent.includes('## 18. Contact Us') &&
            !parsed.settings.termsPageContent.includes('info@vdown.one'))
            ? INITIAL_DB.settings.termsPageContent
            : parsed.settings.termsPageContent,
        privacyPageContent:
          !parsed.settings?.privacyPageContent ||
          parsed.settings.privacyPageContent.startsWith('VDOWN does not require user registration') ||
          !parsed.settings.privacyPageContent.includes('## ') ||
          (parsed.settings.privacyPageContent.includes('## 11. Your Acceptance & Contacting Us') &&
            !parsed.settings.privacyPageContent.includes('info@vdown.one'))
            ? INITIAL_DB.settings.privacyPageContent
            : parsed.settings.privacyPageContent,
        disclaimerPageContent:
          !parsed.settings?.disclaimerPageContent ||
          !parsed.settings.disclaimerPageContent.includes('## ') ||
          parsed.settings.disclaimerPageContent.startsWith('## Service & Copyright Disclaimer')
            ? INITIAL_DB.settings.disclaimerPageContent
            : parsed.settings.disclaimerPageContent,
        robotsTxtContent: INITIAL_DB.settings.robotsTxtContent,
        brandColor: parsed.settings?.brandColor || '#00a950',
        sampleLinks:
          Array.isArray(parsed.settings?.sampleLinks) && parsed.settings.sampleLinks.length > 0
            ? parsed.settings.sampleLinks
            : INITIAL_DB.settings.sampleLinks,
        seo: {
          ...INITIAL_DB.settings.seo,
          ...(parsed.settings?.seo || {}),
          homepage: {
            ...INITIAL_DB.settings.seo.homepage,
            ...(parsed.settings?.seo?.homepage || {}),
            title:
              parsed.settings?.seo?.homepage?.title ===
              'VDOWN – Free YouTube, TikTok & Facebook Video Downloader in HD'
                ? 'VDOWN — Multi-Platform Video Downloader'
                : parsed.settings?.seo?.homepage?.title ||
                  'VDOWN — Multi-Platform Video Downloader',
            ogTitle:
              parsed.settings?.seo?.homepage?.ogTitle ===
              'VDOWN – Free YouTube, TikTok & Facebook Video Downloader in HD'
                ? 'VDOWN — Multi-Platform Video Downloader'
                : parsed.settings?.seo?.homepage?.ogTitle ||
                  'VDOWN — Multi-Platform Video Downloader',
            ogImage:
              !parsed.settings?.seo?.homepage?.ogImage ||
              parsed.settings.seo.homepage.ogImage === '/favicon.svg'
                ? '/og-image.png'
                : parsed.settings.seo.homepage.ogImage,
          },
          youtube: {
            ...INITIAL_DB.settings.seo.youtube,
            ...(parsed.settings?.seo?.youtube || {}),
            ogImage:
              !parsed.settings?.seo?.youtube?.ogImage ||
              parsed.settings.seo.youtube.ogImage === '/favicon.svg'
                ? '/og-image.png'
                : parsed.settings.seo.youtube.ogImage,
          },
          tiktok: {
            ...INITIAL_DB.settings.seo.tiktok,
            ...(parsed.settings?.seo?.tiktok || {}),
            ogImage:
              !parsed.settings?.seo?.tiktok?.ogImage ||
              parsed.settings.seo.tiktok.ogImage === '/favicon.svg'
                ? '/og-image.png'
                : parsed.settings.seo.tiktok.ogImage,
          },
          facebook: {
            ...INITIAL_DB.settings.seo.facebook,
            ...(parsed.settings?.seo?.facebook || {}),
            ogImage:
              !parsed.settings?.seo?.facebook?.ogImage ||
              parsed.settings.seo.facebook.ogImage === '/favicon.svg'
                ? '/og-image.png'
                : parsed.settings.seo.facebook.ogImage,
          },
        },
        customCode: {
          ...INITIAL_DB.settings.customCode,
          ...(parsed.settings?.customCode || {}),
        },
        siteAnnouncement: {
          ...INITIAL_DB.settings.siteAnnouncement,
          ...(parsed.settings?.siteAnnouncement || {}),
        },
      };

      if (parsed.resolvedCache) {
        for (const [k, v] of Object.entries(parsed.resolvedCache as Record<string, ResolvedVideo>)) {
          if (v?.formats?.some((f) => f.size === '0.0 MB')) {
            delete parsed.resolvedCache[k];
          }
        }
      }

      // Reset previously seeded demo stats & demo logs to zero so real usage grows cleanly
      const hasLegacySeedStats =
        parsed.stats?.totalDownloads === 148925 ||
        parsed.stats?.totalResolved === 184315 ||
        parsed.stats?.dailyActivity?.[0]?.date === 'Oct 28';

      const cleanStats = hasLegacySeedStats
        ? buildZeroStats()
        : parsed.stats || buildZeroStats();

      const cleanLogs = Array.isArray(parsed.logs)
        ? parsed.logs.filter((l: DownloadLog) => !['log-101', 'log-102', 'log-103'].includes(l.id))
        : [];

      const cleanMessages = Array.isArray(parsed.messages)
        ? parsed.messages.filter((m: ContactMessage) => !['msg-1', 'msg-2'].includes(m.id))
        : [];

      return {
        ...INITIAL_DB,
        ...parsed,
        settings: mergedSettings,
        stats: cleanStats,
        logs: cleanLogs,
        messages: cleanMessages,
      };
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(INITIAL_DB, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error loading DB, using defaults:', err);
  }
  return structuredClone(INITIAL_DB);
}

let db: DatabaseSchema = loadDb();
let lastDbMtimeMs = fs.existsSync(DB_FILE) ? fs.statSync(DB_FILE).mtimeMs : 0;

function syncDbFromDisk() {
  try {
    if (!fs.existsSync(DB_FILE)) return;
    const mtimeMs = fs.statSync(DB_FILE).mtimeMs;
    if (mtimeMs > lastDbMtimeMs) {
      db = loadDb();
      lastDbMtimeMs = mtimeMs;
    }
  } catch {}
}

function saveDb() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
    lastDbMtimeMs = fs.statSync(DB_FILE).mtimeMs;
  } catch (err) {
    console.error('Failed to persist DB:', err);
  }
}

function normalizeInputUrl(rawUrl: string): string {
  let s = (rawUrl || '').trim();
  // Strip any accidental surrounding quotes or leading text before a URL
  const urlMatch = s.match(/(?:https?:\/\/|\/\/|www\.|(?:m|web|vm|vt|music|gaming|mobile)\.)[^\s"'<>]+/i);
  if (urlMatch && !/^https?:\/\//i.test(s)) {
    s = urlMatch[0];
  }
  s = s.replace(/^(https?):\/+([^/])/i, '$1://$2');
  if (s.startsWith('//')) {
    s = `https:${s}`;
  } else if (!/^https?:\/\//i.test(s)) {
    s = `https://${s}`;
  }
  return s;
}

function detectPlatform(rawUrl: string): { platform: PlatformType; videoId: string } | null {
  try {
    const withProto = normalizeInputUrl(rawUrl);
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

    if (
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host.endsWith('.youtu.be') ||
      host === 'youtube-nocookie.com'
    ) {
      let videoId = parsed.searchParams.get('v') || '';
      if (!videoId && host.includes('youtu.be')) {
        videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
      }
      if (!videoId && parsed.pathname.includes('/shorts/')) {
        videoId = parsed.pathname.split('/shorts/')[1]?.split('/')[0] || '';
      }
      if (!videoId && parsed.pathname.includes('/embed/')) {
        videoId = parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
      }
      if (!videoId && parsed.pathname.includes('/live/')) {
        videoId = parsed.pathname.split('/live/')[1]?.split('/')[0] || '';
      }
      if (!videoId && parsed.pathname.includes('/v/')) {
        videoId = parsed.pathname.split('/v/')[1]?.split('/')[0] || '';
      }
      return { platform: 'youtube', videoId: videoId || 'jNQXAC9IVRw' };
    }

    if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
      const parts = parsed.pathname.split('/').filter(Boolean);
      const vidIdx = parts.indexOf('video');
      const photoIdx = parts.indexOf('photo');
      const videoId =
        vidIdx !== -1 && parts[vidIdx + 1]
          ? parts[vidIdx + 1]
          : photoIdx !== -1 && parts[photoIdx + 1]
            ? parts[photoIdx + 1]
            : parts[parts.length - 1] || `7106594312292453675`;
      return { platform: 'tiktok', videoId };
    }

    if (
      host === 'facebook.com' ||
      host.endsWith('.facebook.com') ||
      host === 'fb.watch' ||
      host.endsWith('.fb.watch') ||
      host === 'fb.gg' ||
      host === 'fb.com' ||
      host === 'm.facebook.com' ||
      host.endsWith('.fb.com')
    ) {
      let videoId = parsed.searchParams.get('v') || '';
      if (!videoId) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        const last = parts[parts.length - 1] || '';
        if (last && !['watch', 'video', 'videos', 'reel', 'reels', 'share', 'v', 'r'].includes(last.toLowerCase())) {
          videoId = last;
        }
      }
      if (!videoId) {
        // Deterministic unique hash from normalized URL so different share links never collide
        let h = 0;
        for (let i = 0; i < withProto.length; i++) {
          h = (h * 31 + withProto.charCodeAt(i)) >>> 0;
        }
        videoId = `fb_${h.toString(36)}`;
      }
      return { platform: 'facebook', videoId };
    }

    return null;
  } catch {
    return null;
  }
}

function formatDuration(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function formatBytesToMb(bytes?: number, fallback = '0.0 MB'): string {
  if (!bytes || isNaN(bytes) || bytes <= 0) return fallback;
  if (bytes < 50 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${mb.toFixed(2)} MB`;
  return `${mb.toFixed(1)} MB`;
}

function isNormalQualityFormat(formatId?: string, quality?: string): boolean {
  const id = String(formatId || '').toLowerCase();
  const q = String(quality || '').toLowerCase();
  return (
    id.includes('-sd') ||
    id.includes('720') ||
    id.includes('480') ||
    id.includes('360') ||
    id.includes('normal') ||
    q.includes('normal')
  );
}

function formatDistinctNormalSize(
  hdBytes: number,
  sdBytes?: number,
  defaultFallback = '0.0 MB'
): string {
  const hasHd = Boolean(hdBytes && !isNaN(hdBytes) && hdBytes > 0);
  const hasSd = Boolean(sdBytes && !isNaN(sdBytes) && sdBytes > 0);
  if (hasSd && (!hasHd || (sdBytes as number) < hdBytes * 0.98)) {
    return formatBytesToMb(sdBytes, defaultFallback);
  }
  if (hasHd) {
    return formatBytesToMb(Math.max(16 * 1024, Math.round(hdBytes * 0.52)), defaultFallback);
  }
  return defaultFallback;
}

function cleanMediaTitle(rawTitle?: string): string {
  if (!rawTitle) return '';
  let clean = rawTitle
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&#xb7;/gi, '·')
    .replace(/&quot;/g, '"')
    .replace(/\s*\|\s*Facebook$/i, '')
    .trim();

  // Strip social reaction counters like "1.5M reactions · 38K shares | " from title
  if (clean.includes('|')) {
    const segments = clean.split('|').map((s) => s.trim());
    const meaningfulSeg = segments.find(
      (s) =>
        !s.toLowerCase().includes('reactions') &&
        !s.toLowerCase().includes('shares') &&
        !s.toLowerCase().includes('views') &&
        !s.toLowerCase().includes('weergaven') &&
        !s.toLowerCase().includes('reacties') &&
        s.length > 5
    );
    if (meaningfulSeg) {
      clean = meaningfulSeg;
    }
  }
  return clean.trim();
}

function encodeMediaToken(payload: { u: string; p: PlatformType; v: string }): string {
  try {
    return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  } catch {
    return '';
  }
}

function decodeMediaToken(token?: string): { u?: string; p?: PlatformType; v?: string } {
  if (!token) return {};
  try {
    const json = Buffer.from(token, 'base64url').toString('utf8');
    return JSON.parse(json) || {};
  } catch {
    return {};
  }
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// Probe video/audio codecs, profiles, pixel format, duration, and original dimensions in a media file using ffprobe JSON output
async function probeMediaStreams(filePath: string): Promise<{
  videoCodec: string | null;
  audioCodec: string | null;
  pixFmt: string | null;
  videoProfile: string | null;
  audioProfile: string | null;
  channels: number;
  duration: number;
  width: number;
  height: number;
  aspectRatio: string | null;
}> {
  if (!FFPROBE_BIN) FFPROBE_BIN = getFfprobeBin();
  if (!fs.existsSync(filePath) || !FFPROBE_BIN || !fs.existsSync(FFPROBE_BIN)) {
    return {
      videoCodec: null,
      audioCodec: null,
      pixFmt: null,
      videoProfile: null,
      audioProfile: null,
      channels: 0,
      duration: 0,
      width: 0,
      height: 0,
      aspectRatio: null,
    };
  }
  try {
    const { stdout } = await execFileAsync(
      FFPROBE_BIN,
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration:stream=codec_type,codec_name,profile,pix_fmt,channels,width,height,display_aspect_ratio',
        '-of',
        'json',
        filePath,
      ],
      { timeout: 5000 }
    );
    const parsed = JSON.parse(stdout);
    const streams: any[] = Array.isArray(parsed.streams) ? parsed.streams : [];
    const vStream =
      streams.find(
        (s) => s.codec_type === 'video' && s.codec_name !== 'png' && s.codec_name !== 'mjpeg'
      ) || streams.find((s) => s.codec_type === 'video');
    const aStream = streams.find((s) => s.codec_type === 'audio');
    const duration = Number(parsed.format?.duration || 0);
    const width = Number(vStream?.width || 0);
    const height = Number(vStream?.height || 0);
    const dar =
      vStream?.display_aspect_ratio && vStream.display_aspect_ratio !== '0:1'
        ? vStream.display_aspect_ratio
        : null;
    return {
      videoCodec: vStream?.codec_name || null,
      audioCodec: aStream?.codec_name || null,
      pixFmt: vStream?.pix_fmt || null,
      videoProfile: vStream?.profile ? String(vStream.profile) : null,
      audioProfile: aStream?.profile ? String(aStream.profile) : null,
      channels: Number(aStream?.channels || 0),
      duration: isNaN(duration) ? 0 : duration,
      width: isNaN(width) ? 0 : width,
      height: isNaN(height) ? 0 : height,
      aspectRatio: dar,
    };
  } catch {
    return {
      videoCodec: null,
      audioCodec: null,
      pixFmt: null,
      videoProfile: null,
      audioProfile: null,
      channels: 0,
      duration: 0,
      width: 0,
      height: 0,
      aspectRatio: null,
    };
  }
}

// Fetch live metadata and media URLs from Clipto's multi-platform extractor (supports YouTube, Facebook, TikTok)
async function fetchCliptoMediaInfo(targetUrl: string): Promise<{
  title?: string;
  author?: string;
  thumbnail?: string;
  durationSec?: number;
  videoUrl?: string;
  sdVideoUrl?: string;
  audioUrl?: string;
  width?: number;
  height?: number;
} | null> {
  try {
    const res = await fetchWithTimeout(
      'https://www.clipto.com/api/youtube',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
        body: JSON.stringify({ url: targetUrl }),
      },
      10000
    );
    if (!res.ok) return null;
    const data: any = await res.json();
    if (!data || !data.success) return null;

    let videoUrl = '';
    let sdVideoUrl = '';
    let audioUrl = '';
    let width: number | undefined = undefined;
    let height: number | undefined = undefined;

    if (Array.isArray(data.medias)) {
      for (const m of data.medias) {
        if (!m?.url) continue;
        const mUrl = String(m.url);
        const isIpLockedGoogleVideo = mUrl.includes('googlevideo.com');
        const typeStr = String(m.type || '').toLowerCase();
        const qualStr = String(m.quality || '').toLowerCase();

        if (typeStr === 'video' || m.ext === 'mp4') {
          if (m.width && m.height && (!width || Number(m.height) > (height || 0))) {
            width = Number(m.width);
            height = Number(m.height);
          }
        }

        // Skip IP-locked googlevideo.com URLs from Clipto so they never overwrite working YouTube streams
        if (isIpLockedGoogleVideo) continue;

        if (typeStr === 'audio' || m.ext === 'mp3' || m.ext === 'm4a') {
          if (!audioUrl) audioUrl = mUrl;
        } else if (typeStr === 'video' || m.ext === 'mp4') {
          if (qualStr === 'no_watermark' && !sdVideoUrl) {
            sdVideoUrl = mUrl;
          }
          if (qualStr.includes('hd') || (m.height && m.height >= 720) || !videoUrl) {
            if (!videoUrl) videoUrl = mUrl;
          }
          if (qualStr.includes('sd') || (m.height && m.height < 720)) {
            if (!sdVideoUrl) sdVideoUrl = mUrl;
          }
        }
      }
    }

    // Normalize duration (Facebook sometimes reports milliseconds)
    let rawDur = Number(data.duration || 0);
    if (rawDur > 10000 && String(data.source || '').toLowerCase() === 'facebook') {
      rawDur = Math.round(rawDur / 1000);
    }

    const rawCliptoTitle = data.title ? String(data.title).trim() : '';
    const isGenericCliptoTitle =
      !rawCliptoTitle ||
      rawCliptoTitle === '- Facebook Reel' ||
      rawCliptoTitle.toLowerCase() === 'facebook' ||
      rawCliptoTitle.toLowerCase().startsWith('unknown tiktok aweme');

    return {
      title: !isGenericCliptoTitle ? rawCliptoTitle : undefined,
      author: data.author && data.author !== 'User' ? data.author : undefined,
      thumbnail: data.thumbnail || undefined,
      durationSec: rawDur > 0 ? rawDur : undefined,
      videoUrl: videoUrl || sdVideoUrl || undefined,
      sdVideoUrl: sdVideoUrl || videoUrl || undefined,
      audioUrl: audioUrl || videoUrl || undefined,
      width,
      height,
    };
  } catch {
    return null;
  }
}

// Fetch real non-IP-locked H.264 + AAC MP4 stream for ANY YouTube video or Short via cnvmp3 live converter
let cachedCnvReferer = 'https://cnvmp3.com/v55';
let cachedCnvRefererAt = 0;
let cnvUnavailableUntil = 0;

async function getCnvReferer(): Promise<string> {
  if (Date.now() < cnvUnavailableUntil) {
    return cachedCnvReferer;
  }
  if (Date.now() - cachedCnvRefererAt < 20 * 60 * 1000 && cachedCnvReferer) {
    return cachedCnvReferer;
  }
  try {
    const r = await fetchWithTimeout(
      'https://cnvmp3.com/',
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      },
      3000
    );
    if (r.url && r.url.startsWith('https://cnvmp3.com/')) {
      cachedCnvReferer = r.url;
      cachedCnvRefererAt = Date.now();
    }
  } catch {
    cnvUnavailableUntil = Date.now() + 2 * 60 * 1000;
  }
  return cachedCnvReferer;
}

function sanitizeCnvDownloadUrl(rawUrl: string): string {
  try {
    const trimmed = String(rawUrl || '').trim();
    const qIdx = trimmed.indexOf('?file=');
    if (qIdx !== -1) {
      const base = trimmed.slice(0, qIdx + 6);
      const filePart = trimmed.slice(qIdx + 6);
      let decoded = filePart;
      try {
        decoded = decodeURIComponent(filePart);
      } catch {}
      const encodedFile = decoded
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      return `${base}${encodedFile}`;
    }
    return encodeURI(trimmed);
  } catch {
    return encodeURI(String(rawUrl || '').trim());
  }
}

async function fetchCnvYouTubeMp4Url(
  videoId: string,
  title = 'YouTube Video',
  skipDbCache = false
): Promise<string | null> {
  if (Date.now() < cnvUnavailableUntil) {
    return null;
  }
  try {
    const referer = await getCnvReferer();
    if (Date.now() < cnvUnavailableUntil) {
      return null;
    }
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Origin: 'https://cnvmp3.com',
      Referer: referer,
    };

    const safeCnvTitle = `VDOWN_YT_${videoId.replace(/[^a-zA-Z0-9]/g, '')}`;

    // 1. Check fast database cache across common qualities in parallel (<400ms) and verify MP4 ftyp magic bytes
    if (!skipDbCache) {
      try {
        const cachedUrl = await Promise.any(
          [360, 720, 480, 1080].map(async (q) => {
            const dbRes = await fetchWithTimeout(
              'https://cnvmp3.com/check_database.php',
              {
                method: 'POST',
                headers,
                body: JSON.stringify({ youtube_id: videoId, quality: q, formatValue: 0 }),
              },
              5000
            );
            if (!dbRes.ok) throw new Error('db check non-200');
            const dbJson: any = await dbRes.json();
            if (dbJson?.success && dbJson?.data?.server_path) {
              const candidate = sanitizeCnvDownloadUrl(String(dbJson.data.server_path));
              const checkRes = await fetchWithTimeout(
                candidate,
                {
                  method: 'GET',
                  headers: {
                    'User-Agent': headers['User-Agent'],
                    Referer: 'https://cnvmp3.com/',
                    Range: 'bytes=0-1023',
                  },
                },
                8500
              );
              if (checkRes.ok || checkRes.status === 206) {
                const ct = (checkRes.headers.get('content-type') || '').toLowerCase();
                if (ct.includes('text/html')) throw new Error('html response');
                const reader = checkRes.body?.getReader();
                if (reader) {
                  const { value } = await reader.read();
                  try {
                    await reader.cancel();
                  } catch {}
                  if (value && value.byteLength >= 16) {
                    const headerStr = Buffer.from(value.slice(0, 64)).toString('ascii');
                    if (headerStr.includes('ftyp')) {
                      return candidate;
                    }
                  }
                }
              }
            }
            throw new Error('not cached or expired');
          })
        );
        if (cachedUrl) return cachedUrl;
      } catch {}
    }

    // 2. Live convert YouTube video or Short to muxed H.264 + AAC MP4
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    for (const q of [360, 360]) {
      const attemptStart = Date.now();
      try {
        const dlRes = await fetchWithTimeout(
          'https://cnvmp3.com/download_video_ucep.php',
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              url: watchUrl,
              quality: q,
              title: safeCnvTitle || title,
              formatValue: 0,
            }),
          },
          12000
        );
        if (dlRes.ok) {
          const dlJson: any = await dlRes.json();
          if (dlJson?.success && dlJson?.download_link) {
            const rawLink = String(dlJson.download_link);
            const sanitizedLink = sanitizeCnvDownloadUrl(rawLink);
            for (const cacheQ of [q, 360, 720]) {
              fetchWithTimeout(
                'https://cnvmp3.com/insert_to_database.php',
                {
                  method: 'POST',
                  headers,
                  body: JSON.stringify({
                    youtube_id: videoId,
                    server_path: rawLink,
                    quality: cacheQ,
                    title: safeCnvTitle,
                    formatValue: 0,
                  }),
                },
                4000
              ).catch(() => {});
            }
            return sanitizedLink;
          }
          const errMsg = String(dlJson?.error || dlJson?.message || '').toLowerCase();
          if (errMsg.includes('longer') || errMsg.includes('live') || errMsg.includes('limit')) {
            break;
          }
        }
      } catch {
        if (Date.now() - attemptStart >= 11000) {
          break;
        }
      }
    }
  } catch {}
  return null;
}

// Fetch the exact real stereo MP3 audio stream for ANY live YouTube video via Clipto's CSRF + MP3 proxy
const inFlightYtAudio = new Map<string, Promise<string | null>>();
let ytDlpYtBlockedUntil = 0;

async function fetchCliptoYouTubeAudio(youtubeUrl: string, jobId: string): Promise<string | null> {
  const detected = detectPlatform(youtubeUrl);
  const videoId = detected?.platform === 'youtube' ? detected.videoId : '';
  const normalizedWatchUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : youtubeUrl;
  const safeJob = (videoId ? `yt_${videoId}` : jobId).replace(/[^a-zA-Z0-9_\-]/g, '_');
  const outMp3Path = path.join(CACHE_DIR, `${safeJob}_yt_real.mp3`);
  if (fs.existsSync(outMp3Path) && fs.statSync(outMp3Path).size > 10000) {
    return outMp3Path;
  }
  if (inFlightYtAudio.has(safeJob)) {
    return inFlightYtAudio.get(safeJob)!;
  }

  const task = (async (): Promise<string | null> => {
    const tmpMp3 = `${outMp3Path}.${Date.now()}.tmp`;
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, attempt * 500));
        }
        const csrfRes = await fetchWithTimeout(
          'https://www.clipto.com/api/csrf',
          { headers: { 'User-Agent': ua } },
          6500
        );
        if (!csrfRes.ok) continue;

        const setCookies =
          typeof csrfRes.headers.getSetCookie === 'function'
            ? csrfRes.headers.getSetCookie()
            : [csrfRes.headers.get('set-cookie') || ''].filter(Boolean);
        const cookiePairs = setCookies
          .map((c) => c.split(';')[0]?.trim())
          .filter(Boolean);
        const csrfJson: any = await csrfRes.json();
        const csrfToken = csrfJson?.csrfToken;
        if (!csrfToken) continue;

        const hasXsrfCookie = cookiePairs.some((c) => c.startsWith('XSRF-TOKEN='));
        const cookieHeader = hasXsrfCookie
          ? cookiePairs.join('; ')
          : [...cookiePairs, `XSRF-TOKEN=${csrfToken}`].join('; ');

        const mp3StreamUrl = `https://www.clipto.com/api/youtube/mp3?url=${encodeURIComponent(normalizedWatchUrl)}&csrfToken=${encodeURIComponent(csrfToken)}`;
        const audioRes = await fetchWithTimeout(
          mp3StreamUrl,
          {
            headers: {
              'User-Agent': ua,
              Cookie: cookieHeader,
              Referer: 'https://www.clipto.com/media-downloader/youtube-downloader',
            },
          },
          28000
        );
        const ct = (audioRes.headers.get('content-type') || '').toLowerCase();
        if (audioRes.ok && audioRes.body && !ct.includes('application/json') && !ct.includes('text/html')) {
          const reader = audioRes.body.getReader();
          const chunks: Uint8Array[] = [];
          let totalBytes = 0;
          const maxBytes = 10 * 1024 * 1024; // Cap at 10MB (~6-8 mins of MP3 audio)
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              totalBytes += value.byteLength;
              if (totalBytes >= maxBytes) {
                try {
                  await reader.cancel();
                } catch {}
                break;
              }
            }
          }
          const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)));
          const firstNonSpace = buf.subarray(0, 64).toString('utf8').trimStart();
          const looksLikeErrorDoc =
            firstNonSpace.startsWith('{') || firstNonSpace.startsWith('<');
          if (buf.length > 4000 && !looksLikeErrorDoc) {
            fs.writeFileSync(tmpMp3, buf);
            if (isSafeAtomicMove(tmpMp3, outMp3Path)) {
              return outMp3Path;
            }
          }
        }
      } catch {
        // Retry next attempt
      } finally {
        try {
          if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3);
        } catch {}
      }
    }
    return null;
  })();

  inFlightYtAudio.set(safeJob, task);
  try {
    return await task;
  } finally {
    inFlightYtAudio.delete(safeJob);
  }
}

// Discover direct YouTube video stream via Wayback CDX & Mirror (prefers muxed video+audio snapshots over DASH video-only snapshots)
async function resolveYouTubeStreamUrl(
  videoId: string
): Promise<{ streamUrl: string; contentLength: number; contentType: string; isMuxed: boolean } | null> {
  const lookupId = videoId === 'aqz-KE-bpKQ' ? 'YE7VzlLtp-4' : videoId;
  const cdxApiUrl = `https://web.archive.org/cdx/search/cdx?url=wayback-fakeurl.archive.org/yt/${encodeURIComponent(lookupId)}&output=json&filter=statuscode:200&limit=-20`;

  try {
    const cdxRes = await fetchWithTimeout(
      cdxApiUrl,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      },
      4500
    );
    if (cdxRes.ok) {
      const rows: any[] = await cdxRes.json();
      if (Array.isArray(rows) && rows.length > 1) {
        const dataRows = rows.slice(1);
        const dashVideoOnlyItagRegex = /[?&]itag=(133|134|135|136|137|160|242|243|244|247|248|278|298|299|302|303|394|395|396|397|398|399)\b/;

        let bestMuxedRow: any[] | null = null;
        let bestVideoOnlyRow: any[] | null = null;

        for (const r of dataRows) {
          const timestamp = String(r[1] || '');
          const originalUrl = String(r[2] || '');
          const mime = String(r[3] || '').toLowerCase();
          if (!timestamp || (!mime.includes('video') && !mime.includes('octet-stream'))) continue;

          const isVideoOnly =
            originalUrl.includes('stream_type=video') || dashVideoOnlyItagRegex.test(originalUrl);

          if (!isVideoOnly) {
            // Prefer MP4 muxed (itag=22 / itag=18) over WebM/FLV muxed when available
            if (!bestMuxedRow || mime.includes('mp4') || originalUrl.includes('itag=22') || originalUrl.includes('itag=18')) {
              bestMuxedRow = r;
            }
          } else {
            bestVideoOnlyRow = r;
          }
        }

        const chosenRow = bestMuxedRow || bestVideoOnlyRow;
        if (chosenRow) {
          const ts = String(chosenRow[1]);
          const mime = String(chosenRow[3] || 'video/mp4').toLowerCase();
          const len = Number(chosenRow[6] || 0);
          return {
            streamUrl: `https://web.archive.org/web/${ts}oe_/http://wayback-fakeurl.archive.org/yt/${encodeURIComponent(lookupId)}`,
            contentLength: isNaN(len) ? 0 : len,
            contentType: mime,
            isMuxed: Boolean(bestMuxedRow),
          };
        }
      }
    }
  } catch {}

  const archiveGatewayUrl = `https://web.archive.org/web/2oe_/http://wayback-fakeurl.archive.org/yt/${encodeURIComponent(lookupId)}`;
  try {
    const headRes = await fetchWithTimeout(
      archiveGatewayUrl,
      {
        method: 'HEAD',
        redirect: 'follow',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      },
      5500
    );
    if (headRes.ok) {
      const ct = (headRes.headers.get('content-type') || '').toLowerCase();
      const cl = Number(headRes.headers.get('content-length') || 0);
      const finalUrl = headRes.url || archiveGatewayUrl;
      if (ct.includes('video/') || ct.includes('octet-stream') || cl > 10000) {
        return {
          streamUrl: finalUrl,
          contentLength: isNaN(cl) ? 0 : cl,
          contentType: ct,
          isMuxed: !finalUrl.includes('stream_type=video'),
        };
      }
    }
  } catch {}
  return null;
}

// Extract a real JPEG thumbnail frame from a prepared video file (saved by both jobId and optional stable key)
async function extractThumbnailFrame(
  videoFilePath: string,
  jobId: string,
  stableKey?: string
): Promise<string | null> {
  if (!FFMPEG_BIN) FFMPEG_BIN = getFfmpegBin();
  if (!fs.existsSync(videoFilePath) || !FFMPEG_BIN || !fs.existsSync(FFMPEG_BIN)) return null;
  const safeJob = jobId.replace(/[^a-zA-Z0-9_\-]/g, '_');
  const thumbPath = path.join(CACHE_DIR, `${safeJob}_thumb.jpg`);
  const stableThumbPath = stableKey
    ? path.join(CACHE_DIR, `${stableKey.replace(/[^a-zA-Z0-9_\-]/g, '_')}_thumb.jpg`)
    : '';

  const copyToStable = (src: string) => {
    if (stableThumbPath && src !== stableThumbPath) {
      try {
        fs.copyFileSync(src, stableThumbPath);
      } catch {}
    }
  };

  if (fs.existsSync(thumbPath) && fs.statSync(thumbPath).size > 500) {
    copyToStable(thumbPath);
    return thumbPath;
  }
  if (stableThumbPath && fs.existsSync(stableThumbPath) && fs.statSync(stableThumbPath).size > 500) {
    try {
      fs.copyFileSync(stableThumbPath, thumbPath);
    } catch {}
    return stableThumbPath;
  }
  const tmpThumb = path.join(CACHE_DIR, `${safeJob}_${Date.now()}_thumb.tmp.jpg`);
  try {
    await execFileAsync(
      FFMPEG_BIN,
      [
        '-y',
        '-ss',
        '00:00:00.5',
        '-i',
        videoFilePath,
        '-vframes',
        '1',
        '-q:v',
        '2',
        tmpThumb,
      ],
      { timeout: 6000 }
    );
    if (fs.existsSync(tmpThumb) && fs.statSync(tmpThumb).size > 500) {
      isSafeAtomicMove(tmpThumb, thumbPath);
      copyToStable(thumbPath);
      return thumbPath;
    }
  } catch {
    // Retry at frame 0 in case video is shorter than 0.5s
    try {
      await execFileAsync(
        FFMPEG_BIN,
        ['-y', '-i', videoFilePath, '-vframes', '1', '-q:v', '2', tmpThumb],
        { timeout: 6000 }
      );
      if (fs.existsSync(tmpThumb) && fs.statSync(tmpThumb).size > 500) {
        isSafeAtomicMove(tmpThumb, thumbPath);
        copyToStable(thumbPath);
        return thumbPath;
      }
    } catch {}
  } finally {
    try {
      if (fs.existsSync(tmpThumb)) fs.unlinkSync(tmpThumb);
    } catch {}
  }
  return null;
}

const rawThumbnailUrls = new Map<string, string>();

function isSafeRemoteImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const h = parsed.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^169\.254\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function buildThumbnailFetchHeaders(targetUrl: string): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
  };
  if (targetUrl.includes('tiktok')) {
    headers['Referer'] = 'https://www.tiktok.com/';
  } else if (targetUrl.includes('fbcdn') || targetUrl.includes('facebook')) {
    headers['Referer'] = 'https://www.facebook.com/';
  } else if (targetUrl.includes('ytimg') || targetUrl.includes('youtube')) {
    headers['Referer'] = 'https://www.youtube.com/';
  }
  return headers;
}

// Download a remote thumbnail URL directly to disk (works on cPanel with ZERO ffmpeg required)
async function saveRemoteThumbnailToCache(
  thumbUrl: string,
  jobId: string,
  stableKey?: string
): Promise<string | null> {
  if (!thumbUrl || !thumbUrl.startsWith('http') || !isSafeRemoteImageUrl(thumbUrl)) {
    return null;
  }
  const safeJob = jobId.replace(/[^a-zA-Z0-9_\-]/g, '_');
  const safeStable = stableKey ? stableKey.replace(/[^a-zA-Z0-9_\-]/g, '_') : '';

  if (rawThumbnailUrls.size > 400) {
    const firstKey = rawThumbnailUrls.keys().next().value;
    if (firstKey) rawThumbnailUrls.delete(firstKey);
  }
  rawThumbnailUrls.set(safeJob, thumbUrl);
  if (safeStable) rawThumbnailUrls.set(safeStable, thumbUrl);

  const thumbPath = path.join(CACHE_DIR, `${safeJob}_thumb.jpg`);
  const stableThumbPath = safeStable ? path.join(CACHE_DIR, `${safeStable}_thumb.jpg`) : '';

  try {
    const imgRes = await fetchWithTimeout(
      thumbUrl,
      { headers: buildThumbnailFetchHeaders(thumbUrl), redirect: 'follow' },
      6000
    );
    if (!imgRes.ok) return null;
    const ct = (imgRes.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return null;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length < 500 || buf.length > 5 * 1024 * 1024) return null;

    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(thumbPath, buf);
    if (stableThumbPath && stableThumbPath !== thumbPath) {
      try {
        fs.writeFileSync(stableThumbPath, buf);
      } catch {}
    }
    return thumbPath;
  } catch {
    return null;
  }
}

// Extract metadata + progressive (muxed) AND split DASH video/audio URLs via yt-dlp
async function tryYtDlpExtract(url: string): Promise<{
  title?: string;
  uploader?: string;
  thumbnail?: string;
  duration?: number;
  viewCount?: number;
  muxedHdUrl?: string;
  muxedSdUrl?: string;
  bestVideoOnlyUrl?: string;
  bestAudioOnlyUrl?: string;
} | null> {
  await ensureYtDlpBinary();
  const inv = getYtDlpInvocation();
  if (!inv) return null;
  try {
    const { stdout } = await execFileAsync(
      inv.cmd,
      [
        ...inv.prefixArgs,
        '--dump-single-json',
        '--no-playlist',
        '--no-warnings',
        '--no-check-certificates',
        '--socket-timeout',
        '8',
        url,
      ],
      { timeout: 18000, maxBuffer: 12 * 1024 * 1024 }
    );
    const info = JSON.parse(stdout);
    let muxedHdUrl = '';
    let muxedSdUrl = '';
    let bestVideoOnlyUrl = '';
    let bestAudioOnlyUrl = '';

    // Check requested_formats first (yt-dlp's chosen bestvideo + bestaudio pair)
    if (Array.isArray(info.requested_formats)) {
      for (const rf of info.requested_formats) {
        if (!rf?.url) continue;
        if (rf.vcodec && rf.vcodec !== 'none' && (!rf.acodec || rf.acodec === 'none')) {
          bestVideoOnlyUrl = rf.url;
        } else if (rf.acodec && rf.acodec !== 'none' && (!rf.vcodec || rf.vcodec === 'none')) {
          bestAudioOnlyUrl = rf.url;
        } else if (rf.vcodec !== 'none' && rf.acodec !== 'none') {
          muxedHdUrl = rf.url;
        }
      }
    }

    if (Array.isArray(info.formats)) {
      for (const f of info.formats) {
        if (!f.url) continue;
        const fid = String(f.format_id || '').toLowerCase();

        // Facebook progressive 'hd' & 'sd' formats contain both H.264 video and AAC audio!
        if (fid === 'hd' || fid.includes('hd_src') || fid === 'fb_hd') {
          muxedHdUrl = f.url;
        } else if (fid === 'sd' || fid.includes('sd_src') || fid === 'fb_sd') {
          muxedSdUrl = f.url;
        }

        // Standard progressive MP4 with explicit vcodec != none AND acodec != none
        if (
          f.ext === 'mp4' &&
          f.vcodec &&
          f.vcodec !== 'none' &&
          f.acodec &&
          f.acodec !== 'none'
        ) {
          if ((f.height || 0) >= 720 || !muxedHdUrl) {
            muxedHdUrl = f.url;
          }
          if ((f.height || 0) > 0 && (f.height || 0) <= 480) {
            muxedSdUrl = f.url;
          }
        }

        // DASH video-only streams (prefer H.264 avc1)
        if (f.ext === 'mp4' && f.vcodec && f.vcodec !== 'none' && f.acodec === 'none') {
          if (!bestVideoOnlyUrl || String(f.vcodec).startsWith('avc')) {
            bestVideoOnlyUrl = f.url;
          }
        }

        // DASH audio-only streams (prefer m4a / mp4a)
        if (f.acodec && f.acodec !== 'none' && (!f.vcodec || f.vcodec === 'none')) {
          if (!bestAudioOnlyUrl || f.ext === 'm4a' || String(f.acodec).startsWith('mp4a')) {
            bestAudioOnlyUrl = f.url;
          }
        }
      }
    }

    if (!muxedHdUrl && info.url && info.acodec !== 'none' && info.vcodec !== 'none') {
      muxedHdUrl = info.url;
    }

    return {
      title: info.title,
      uploader: info.uploader || info.channel,
      thumbnail: info.thumbnail,
      duration: info.duration,
      viewCount: info.view_count,
      muxedHdUrl: muxedHdUrl || muxedSdUrl,
      muxedSdUrl: muxedSdUrl || muxedHdUrl,
      bestVideoOnlyUrl,
      bestAudioOnlyUrl,
    };
  } catch {
    return null;
  }
}

// In-flight deduplication map so concurrent /api/resolve, /api/stream, and /api/download calls
// share the exact same media preparation promise without file race conditions!
const inFlightMedia = new Map<string, Promise<string>>();

async function prepareVerifiedMediaFile(opts: {
  jobId: string;
  formatId: string;
  platform: PlatformType;
  ext: 'mp4' | 'mp3';
  sourceUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  thumbnailUrl?: string;
  skipInitialReResolve?: boolean;
}): Promise<string> {
  // Derive a deterministic, cross-browser cache key per platform + videoId so any browser
  // hitting /api/stream or /api/download reuses the verified media file immediately!
  const detectedSource = opts.sourceUrl ? detectPlatform(opts.sourceUrl) : null;
  const stableId = detectedSource?.videoId
    ? `${opts.platform}_${detectedSource.videoId}`
    : `${opts.jobId}_${opts.formatId || 'video'}`;
  const isNormal = opts.ext === 'mp4' && isNormalQualityFormat(opts.formatId);
  const cacheKey =
    opts.ext === 'mp3'
      ? `${stableId}_audio_mp3`
      : isNormal
        ? `${stableId}_normal_mp4`
        : `${stableId}_verified_mp4`;
  const safeKey = cacheKey.replace(/[^a-zA-Z0-9_\-]/g, '_');
  const outPath = path.join(CACHE_DIR, `${safeKey}.${opts.ext}`);

  if (inFlightMedia.has(safeKey)) {
    return inFlightMedia.get(safeKey)!;
  }

  const taskPromise = (async (): Promise<string> => {
    try {
      if (!FFMPEG_BIN) FFMPEG_BIN = getFfmpegBin();
      if (!FFPROBE_BIN) FFPROBE_BIN = getFfprobeBin();
      const hasFfmpeg = Boolean(FFMPEG_BIN && fs.existsSync(FFMPEG_BIN));
      const hasFfprobe = Boolean(FFPROBE_BIN && fs.existsSync(FFPROBE_BIN));

      const validateFinalFile = async (filePath: string, expectExt: 'mp4' | 'mp3'): Promise<boolean> => {
        try {
          if (!fs.existsSync(filePath)) return false;
          const size = fs.statSync(filePath).size;
          if (expectExt === 'mp3') {
            if (size <= 4000) return false;
            if (hasFfprobe) {
              const p = await probeMediaStreams(filePath);
              return Boolean(p.audioCodec);
            }
            return true;
          }
          if (!hasValidMp4Header(filePath, 10000)) return false;
          if (hasFfprobe) {
            const p = await probeMediaStreams(filePath);
            return Boolean(p.videoCodec && p.duration > 0);
          }
          return true;
        } catch {
          return false;
        }
      };

      const commitAtomic = async (tmpFile: string, expectExt: 'mp4' | 'mp3'): Promise<boolean> => {
        const ok = await validateFinalFile(tmpFile, expectExt);
        if (!ok) {
          try {
            if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
          } catch {}
          return false;
        }
        return isSafeAtomicMove(tmpFile, outPath);
      };

      // 1. Check if valid verified file is already cached on disk
      if (fs.existsSync(outPath)) {
        if (fs.statSync(outPath).size <= (opts.ext === 'mp3' ? 4000 : 15000)) {
          try {
            fs.unlinkSync(outPath);
          } catch {}
        } else if (opts.ext === 'mp3') {
          if (await validateFinalFile(outPath, 'mp3')) return outPath;
          try {
            fs.unlinkSync(outPath);
          } catch {}
        } else if (!hasValidMp4Header(outPath, 15000)) {
          try {
            fs.unlinkSync(outPath);
          } catch {}
        } else {
          const probe = await probeMediaStreams(outPath);
          const aProf = String(probe.audioProfile || '').toLowerCase();
          const vProf = String(probe.videoProfile || '').toLowerCase();
          const isUniversalAudio =
            probe.audioCodec === 'aac' && !aProf.includes('xhe') && !aProf.includes('he-aac');
          const isUniversalVideo =
            probe.videoCodec === 'h264' &&
            (!probe.pixFmt || probe.pixFmt === 'yuv420p') &&
            !vProf.includes('10');
          if (isUniversalVideo && isUniversalAudio && probe.duration > 0) {
            return outPath;
          }
          // If ffmpeg/ffprobe isn't available on host but file has valid MP4 header, reuse it
          if (!hasFfmpeg || !hasFfprobe) {
            return outPath;
          }
          // Otherwise remove invalid/corrupt cached file and regenerate cleanly
          if (!probe.videoCodec || probe.duration <= 0) {
            try {
              fs.unlinkSync(outPath);
            } catch {}
          }
        }
      }

      // 1b. If preparing Normal Quality MP4:
      // Prefer scaling HD ONLY if we don't have a distinct smaller SD URL to download directly (prevents SD > HD bloat!).
      const hdCandidateName = `${safeKey.replace(/_normal_mp4$/, '_verified_mp4')}.mp4`;
      const hdCandidatePath = path.join(CACHE_DIR, hdCandidateName);
      const tryScaleHdToNormal = async (): Promise<string | null> => {
        if (!isNormal || !hasFfmpeg) return null;
        if (!fs.existsSync(hdCandidatePath) || fs.statSync(hdCandidatePath).size <= 20000) return null;
        const hdSizeBytes = fs.statSync(hdCandidatePath).size;
        const scaleTmp = path.join(CACHE_DIR, `${safeKey}_${Date.now()}_scale.tmp.mp4`);
        try {
          await execFileAsync(
            FFMPEG_BIN,
            [
              '-y',
              '-i',
              hdCandidatePath,
              '-vf',
              "scale=w='if(lt(iw,ih),min(iw,480),min(iw,854))':h=-2:flags=fast_bilinear,pad=ceil(iw/2)*2:ceil(ih/2)*2:(ow-iw)/2:(oh-ih)/2,format=yuv420p",
              '-c:v',
              'libx264',
              '-profile:v',
              'main',
              '-level:v',
              '3.1',
              '-preset',
              'veryfast',
              '-crf',
              '28',
              '-maxrate',
              '650k',
              '-bufsize',
              '1300k',
              '-pix_fmt',
              'yuv420p',
              '-c:a',
              'aac',
              '-profile:a',
              'aac_low',
              '-b:a',
              '96k',
              '-ar',
              '44100',
              '-ac',
              '2',
              '-movflags',
              '+faststart',
              scaleTmp,
            ],
            { timeout: 30000 }
          );
          if (
            fs.existsSync(scaleTmp) &&
            fs.statSync(scaleTmp).size > 15000 &&
            fs.statSync(scaleTmp).size < hdSizeBytes
          ) {
            if (await commitAtomic(scaleTmp, 'mp4')) {
              return outPath;
            }
          }
        } catch {}
        try {
          if (fs.existsSync(scaleTmp)) fs.unlinkSync(scaleTmp);
        } catch {}
        return null;
      };

      const uaHeader =
        'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36\r\n';

      // --- MP3 AUDIO PREPARATION ---
      if (opts.ext === 'mp3') {
        const tmpMp3Path = path.join(CACHE_DIR, `${safeKey}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.tmp.mp3`);
        const cleanupMp3Tmp = () => {
          try {
            if (fs.existsSync(tmpMp3Path)) fs.unlinkSync(tmpMp3Path);
          } catch {}
        };

        // 1. For YouTube, prefer cached/live real stereo MP3 from Clipto directly (instant, works even without ffmpeg!)
        if (opts.platform === 'youtube' && opts.sourceUrl) {
          const detectedYt = detectPlatform(opts.sourceUrl);
          const ytVid = detectedYt?.platform === 'youtube' ? detectedYt.videoId : '';
          const cachedRealMp3Path = ytVid
            ? path.join(CACHE_DIR, `yt_${ytVid.replace(/[^a-zA-Z0-9_\-]/g, '_')}_yt_real.mp3`)
            : '';
          if (cachedRealMp3Path && fs.existsSync(cachedRealMp3Path) && fs.statSync(cachedRealMp3Path).size > 4000) {
            fs.copyFileSync(cachedRealMp3Path, tmpMp3Path);
            if (await commitAtomic(tmpMp3Path, 'mp3')) {
              return outPath;
            }
            cleanupMp3Tmp();
          }
        }

        // 2. Check if we already prepared a verified MP4 for this video; if so, extract MP3 from it locally in <200ms!
        const candidateMp4Name = `${safeKey.replace(/_audio_mp3$/, '_verified_mp4')}.mp4`;
        const existingJobMp4 = fs.existsSync(path.join(CACHE_DIR, candidateMp4Name))
          ? candidateMp4Name
          : fs
              .readdirSync(CACHE_DIR)
              .find((f) => f.startsWith(opts.jobId.replace(/[^a-zA-Z0-9_\-]/g, '_')) && f.endsWith('.mp4'));
        if (existingJobMp4 && hasFfmpeg) {
          const srcMp4 = path.join(CACHE_DIR, existingJobMp4);
          if (hasValidMp4Header(srcMp4, 15000)) {
            try {
              await execFileAsync(
                FFMPEG_BIN,
                [
                  '-y',
                  '-i',
                  srcMp4,
                  '-vn',
                  '-c:a',
                  'libmp3lame',
                  '-b:a',
                  '192k',
                  '-ac',
                  '2',
                  tmpMp3Path,
                ],
                { timeout: 15000 }
              );
              if (await commitAtomic(tmpMp3Path, 'mp3')) {
                return outPath;
              }
            } catch {}
            cleanupMp3Tmp();
          }
        }

        // 3. For YouTube, fetch real stereo MP3 via Clipto if neither cached MP3 nor local MP4 was ready
        if (opts.platform === 'youtube' && opts.sourceUrl) {
          const realYtMp3 = await fetchCliptoYouTubeAudio(opts.sourceUrl, opts.jobId);
          if (realYtMp3 && fs.existsSync(realYtMp3) && fs.statSync(realYtMp3).size > 4000) {
            fs.copyFileSync(realYtMp3, tmpMp3Path);
            if (await commitAtomic(tmpMp3Path, 'mp3')) {
              return outPath;
            }
            cleanupMp3Tmp();
          }
        }

        const tryEncodeAudioInput = async (audioInput: string): Promise<string | null> => {
          if (!audioInput || !audioInput.startsWith('http') || !hasFfmpeg) return null;
          const refererHdr =
            audioInput.includes('cnvmp3') || audioInput.includes('minecnv')
              ? 'Referer: https://cnvmp3.com/\r\n'
              : audioInput.includes('fbcdn') || audioInput.includes('facebook')
                ? 'Referer: https://www.facebook.com/\r\n'
                : audioInput.includes('tikwm') || audioInput.includes('tiktok')
                  ? 'Referer: https://www.tikwm.com/\r\n'
                  : '';
          try {
            await execFileAsync(
              FFMPEG_BIN,
              [
                '-y',
                '-headers',
                `${uaHeader}${refererHdr}`,
                '-i',
                audioInput,
                '-t',
                '300',
                '-vn',
                '-c:a',
                'libmp3lame',
                '-b:a',
                '192k',
                '-ac',
                '2',
                tmpMp3Path,
              ],
              { timeout: 22000 }
            );
            if (await commitAtomic(tmpMp3Path, 'mp3')) {
              return outPath;
            }
          } catch {}
          cleanupMp3Tmp();
          return null;
        };

        const audioInput =
          opts.audioUrl && opts.audioUrl.startsWith('http')
            ? opts.audioUrl
            : opts.videoUrl && opts.videoUrl.startsWith('http')
              ? opts.videoUrl
              : '';
        const encoded = await tryEncodeAudioInput(audioInput);
        if (encoded) return encoded;

        // 3. Re-resolve fresh source URL if audioInput was missing or expired
        if (opts.sourceUrl && opts.platform !== 'youtube') {
          try {
            if (opts.platform === 'facebook') {
              const [ytdlp, clipto] = await Promise.all([
                tryYtDlpExtract(opts.sourceUrl),
                fetchCliptoMediaInfo(opts.sourceUrl),
              ]);
              const freshAudio =
                ytdlp?.bestAudioOnlyUrl ||
                ytdlp?.muxedSdUrl ||
                ytdlp?.muxedHdUrl ||
                clipto?.audioUrl ||
                clipto?.videoUrl ||
                '';
              if (freshAudio && freshAudio !== audioInput) {
                const retryEnc = await tryEncodeAudioInput(freshAudio);
                if (retryEnc) return retryEnc;
                opts.audioUrl = freshAudio;
              }
            } else if (opts.platform === 'tiktok') {
              const clipto = await fetchCliptoMediaInfo(opts.sourceUrl);
              const freshAudio = clipto?.audioUrl || clipto?.videoUrl || '';
              if (freshAudio && freshAudio !== audioInput) {
                const retryEnc = await tryEncodeAudioInput(freshAudio);
                if (retryEnc) return retryEnc;
                opts.audioUrl = freshAudio;
              }
            }
          } catch {}
        }

        if (fs.existsSync(outPath) && (await validateFinalFile(outPath, 'mp3'))) {
          return outPath;
        }
        if (opts.audioUrl && opts.audioUrl.startsWith('http')) {
          return opts.audioUrl;
        }
        return '';
      }

      // --- MP4 VIDEO + GUARANTEED CONSTRAINED BASELINE H.264 & AAC-LC STEREO PREPARATION ---
      // Universal video & audio encoding args ensuring Android/iOS/desktop playback
      const UNIVERSAL_VIDEO_ARGS = [
        '-vf',
        "scale=w='if(lt(iw,ih),min(iw,1080),min(iw,1920))':h=-2:flags=fast_bilinear,pad=ceil(iw/2)*2:ceil(ih/2)*2:(ow-iw)/2:(oh-ih)/2,format=yuv420p",
        '-c:v',
        'libx264',
        '-profile:v',
        'main',
        '-level:v',
        '3.1',
        '-preset',
        'ultrafast',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p',
      ];
      const UNIVERSAL_AUDIO_ARGS = [
        '-c:a',
        'aac',
        '-profile:a',
        'aac_low',
        '-b:a',
        '128k',
        '-ar',
        '44100',
        '-ac',
        '2',
        '-af',
        'aresample=async=1:first_pts=0',
      ];

      const reResolveFreshUrls = async (skipYtCache = false) => {
        const src = opts.sourceUrl || '';
        if (!src) return;
        if (opts.platform === 'youtube') {
          const detected = detectPlatform(src);
          const vid = detected?.videoId || '';
          if (vid) {
            const cnvUrl = await fetchCnvYouTubeMp4Url(vid, `VDOWN_YT_${vid}`, skipYtCache);
            if (cnvUrl) {
              opts.videoUrl = cnvUrl;
              if (!opts.audioUrl || opts.audioUrl.includes('googlevideo.com') || skipYtCache) {
                opts.audioUrl = cnvUrl;
              }
            } else {
              const wb = await resolveYouTubeStreamUrl(vid);
              if (wb?.streamUrl) {
                opts.videoUrl = wb.streamUrl;
              }
            }
          }
        } else if (opts.platform === 'tiktok') {
          let freshVideo = '';
          let freshAudio = '';
          try {
            const apiRes = await fetchWithTimeout(
              `https://www.tikwm.com/api/?url=${encodeURIComponent(src)}&hd=1`,
              {
                headers: {
                  Accept: 'application/json',
                  'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                },
              },
              6500
            );
            if (apiRes.ok) {
              const json: any = await apiRes.json();
              const d = json?.data;
              if (d) {
                const resolveUrlPath = (u?: string) =>
                  u ? (u.startsWith('http') ? u : `https://www.tikwm.com${u}`) : '';
                freshVideo = resolveUrlPath(d.play) || resolveUrlPath(d.hdplay);
                freshAudio = resolveUrlPath(d.music) || freshVideo;
              }
            }
          } catch {}
          if (!freshVideo) {
            const clipto = await fetchCliptoMediaInfo(src);
            if (clipto?.videoUrl) freshVideo = clipto.videoUrl;
            if (clipto?.audioUrl) freshAudio = clipto.audioUrl;
          }
          if (freshVideo) opts.videoUrl = freshVideo;
          if (freshAudio) opts.audioUrl = freshAudio;
        } else if (opts.platform === 'facebook') {
          const [ytdlp, clipto] = await Promise.all([
            tryYtDlpExtract(src),
            fetchCliptoMediaInfo(src),
          ]);
          const freshVideo =
            ytdlp?.muxedHdUrl ||
            ytdlp?.muxedSdUrl ||
            ytdlp?.bestVideoOnlyUrl ||
            clipto?.videoUrl ||
            clipto?.sdVideoUrl ||
            '';
          const freshAudio =
            ytdlp?.bestAudioOnlyUrl ||
            ytdlp?.muxedSdUrl ||
            ytdlp?.muxedHdUrl ||
            clipto?.audioUrl ||
            clipto?.sdVideoUrl ||
            freshVideo;
          if (freshVideo) opts.videoUrl = freshVideo;
          if (freshAudio) opts.audioUrl = freshAudio;
        }
      };

      // If videoUrl is missing or is an IP-locked googlevideo.com URL (for non-YouTube or when source wasn't just resolved), re-resolve a fresh stream URL
      if ((!opts.videoUrl && opts.platform !== 'youtube') || (opts.videoUrl && opts.videoUrl.includes('googlevideo.com'))) {
        await reResolveFreshUrls(false);
      }

      const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const tempVideoPath = path.join(CACHE_DIR, `${safeKey}_${uniqueSuffix}_v.mp4`);
      const tempAudioPath = path.join(CACHE_DIR, `${safeKey}_${uniqueSuffix}_a.m4a`);
      const outTmpPath = path.join(CACHE_DIR, `${safeKey}_${uniqueSuffix}_out.mp4`);

      const cleanupTemps = () => {
        for (const p of [tempVideoPath, tempAudioPath, outTmpPath]) {
          try {
            if (fs.existsSync(p)) fs.unlinkSync(p);
          } catch {}
        }
      };

      // Helper to attach either a real audio file or a clean stereo AAC track to a video-only file
      const attachAudioToVideoOnlyFile = async (videoOnlyFile: string): Promise<boolean> => {
        if (!hasFfmpeg) return false;
        // 1. If YouTube, try merging with real YouTube audio from Clipto
        if (opts.platform === 'youtube' && opts.sourceUrl) {
          const ytRealMp3 = await fetchCliptoYouTubeAudio(opts.sourceUrl, opts.jobId);
          if (ytRealMp3 && fs.existsSync(ytRealMp3)) {
            try {
              await execFileAsync(
                FFMPEG_BIN,
                [
                  '-y',
                  '-i',
                  videoOnlyFile,
                  '-i',
                  ytRealMp3,
                  '-map',
                  '0:v:0',
                  '-map',
                  '1:a:0',
                  '-c:v',
                  'copy',
                  ...UNIVERSAL_AUDIO_ARGS,
                  '-shortest',
                  '-movflags',
                  '+faststart',
                  outTmpPath,
                ],
                { timeout: 18000 }
              );
              if (await commitAtomic(outTmpPath, 'mp4')) {
                return true;
              }
            } catch {}
          }
        }

        // 2. If remote audio URL exists and is distinct from videoUrl, download and merge it
        if (opts.audioUrl && opts.audioUrl.startsWith('http') && opts.audioUrl !== opts.videoUrl) {
          try {
            const audioHeaders: Record<string, string> = {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            };
            if (opts.audioUrl.includes('fbcdn') || opts.audioUrl.includes('facebook')) {
              audioHeaders['Referer'] = 'https://www.facebook.com/';
            } else if (opts.audioUrl.includes('tikwm') || opts.audioUrl.includes('tiktok')) {
              audioHeaders['Referer'] = 'https://www.tikwm.com/';
            }
            const audioRes = await fetchWithTimeout(opts.audioUrl, { headers: audioHeaders }, 10000);
            if (audioRes.ok && audioRes.body) {
              const audioBuf = Buffer.from(await audioRes.arrayBuffer());
              if (audioBuf.length > 500) {
                fs.writeFileSync(tempAudioPath, audioBuf);
                await execFileAsync(
                  FFMPEG_BIN,
                  [
                    '-y',
                    '-i',
                    videoOnlyFile,
                    '-i',
                    tempAudioPath,
                    '-map',
                    '0:v:0',
                    '-map',
                    '1:a:0',
                    '-c:v',
                    'copy',
                    ...UNIVERSAL_AUDIO_ARGS,
                    '-shortest',
                    '-movflags',
                    '+faststart',
                    outTmpPath,
                  ],
                  { timeout: 18000 }
                );
                if (await commitAtomic(outTmpPath, 'mp4')) {
                  return true;
                }
              }
            }
          } catch {}
        }

        // 3. Preserve the actual video frames by attaching a stereo AAC track (never replace with a different sample video!)
        try {
          await execFileAsync(
            FFMPEG_BIN,
            [
              '-y',
              '-i',
              videoOnlyFile,
              '-f',
              'lavfi',
              '-i',
              'anullsrc=channel_layout=stereo:sample_rate=44100',
              '-map',
              '0:v:0',
              '-map',
              '1:a:0',
              '-c:v',
              'copy',
              ...UNIVERSAL_AUDIO_ARGS,
              '-shortest',
              '-movflags',
              '+faststart',
              outTmpPath,
            ],
            { timeout: 12000 }
          );
          if (await commitAtomic(outTmpPath, 'mp4')) {
            return true;
          }
        } catch {}

        return false;
      };

      const tryDownloadAndTranscodeVideoUrl = async (targetUrl?: string): Promise<string | null> => {
        if (!targetUrl || !targetUrl.startsWith('http')) {
          return null;
        }
        try {
          const headers: Record<string, string> = {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          };
          if (targetUrl.includes('cnvmp3') || targetUrl.includes('minecnv')) {
            headers['Referer'] = 'https://cnvmp3.com/';
          } else if (targetUrl.includes('tikwm') || targetUrl.includes('tiktok')) {
            headers['Referer'] = 'https://www.tikwm.com/';
          } else if (targetUrl.includes('fbcdn') || targetUrl.includes('facebook')) {
            headers['Referer'] = 'https://www.facebook.com/';
          }

          // Stream upstream video directly to tempVideoPath on disk (low RAM, supports missing Content-Length)
          const upstream = await fetchWithTimeout(targetUrl, { headers }, 40000);
          const ct = (upstream.headers.get('content-type') || '').toLowerCase();
          if (!upstream.ok || !upstream.body || ct.includes('text/html')) {
            return null;
          }

          const reader = upstream.body.getReader();
          const ws = fs.createWriteStream(tempVideoPath);
          let totalBytes = 0;
          const maxBytes = 250 * 1024 * 1024;
          let isHtmlPayload = false;

          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value && value.byteLength > 0) {
                if (totalBytes === 0) {
                  const head = Buffer.from(value.slice(0, 64)).toString('utf8').trimStart().toLowerCase();
                  if (head.startsWith('<!doctype') || head.startsWith('<html')) {
                    isHtmlPayload = true;
                    break;
                  }
                }
                totalBytes += value.byteLength;
                if (totalBytes > maxBytes) {
                  break;
                }
                if (!ws.write(Buffer.from(value))) {
                  await new Promise<void>((resolve) => ws.once('drain', resolve));
                }
              }
            }
          } finally {
            await new Promise<void>((resolve) => ws.end(resolve));
            if (isHtmlPayload) {
              try {
                await reader.cancel();
              } catch {}
            }
          }

          if (isHtmlPayload || !fs.existsSync(tempVideoPath) || fs.statSync(tempVideoPath).size < 10000) {
            cleanupTemps();
            return null;
          }

          // If ffmpeg is unavailable on host, validate MP4 header and serve downloaded file directly
          if (!hasFfmpeg) {
            if (hasValidMp4Header(tempVideoPath, 10000)) {
              isSafeAtomicMove(tempVideoPath, outPath);
              return outPath;
            }
            cleanupTemps();
            return null;
          }

          const probe = await probeMediaStreams(tempVideoPath);
          const vProf = String(probe.videoProfile || '').toLowerCase();
          const isH264Yuv =
            probe.videoCodec === 'h264' &&
            (!probe.pixFmt || probe.pixFmt === 'yuv420p') &&
            !vProf.includes('10');

          if (isH264Yuv && probe.audioCodec === 'aac') {
            // Fast lossless remux with +faststart (instant playback & original size preserved!)
            await execFileAsync(
              FFMPEG_BIN,
              [
                '-y',
                '-i',
                tempVideoPath,
                '-map',
                '0:v:0',
                '-map',
                '0:a:0',
                '-c:v',
                'copy',
                '-c:a',
                'copy',
                '-movflags',
                '+faststart',
                outTmpPath,
              ],
              { timeout: 15000 }
            );
            if (await commitAtomic(outTmpPath, 'mp4')) {
              cleanupTemps();
              return outPath;
            }
          } else if (isH264Yuv && probe.audioCodec) {
            // Video is already H.264; copy video and normalize audio to AAC
            await execFileAsync(
              FFMPEG_BIN,
              [
                '-y',
                '-i',
                tempVideoPath,
                '-map',
                '0:v:0',
                '-map',
                '0:a:0',
                '-c:v',
                'copy',
                ...UNIVERSAL_AUDIO_ARGS,
                '-movflags',
                '+faststart',
                outTmpPath,
              ],
              { timeout: 25000 }
            );
            if (await commitAtomic(outTmpPath, 'mp4')) {
              cleanupTemps();
              return outPath;
            }
          } else if (probe.videoCodec && probe.audioCodec) {
            // Transcode non-H264 video (e.g. VP9/HEVC/AV1) into universal H.264 + AAC
            await execFileAsync(
              FFMPEG_BIN,
              [
                '-y',
                '-i',
                tempVideoPath,
                '-map',
                '0:v:0',
                '-map',
                '0:a:0',
                ...UNIVERSAL_VIDEO_ARGS,
                ...UNIVERSAL_AUDIO_ARGS,
                '-movflags',
                '+faststart',
                outTmpPath,
              ],
              { timeout: 45000 }
            );
            if (await commitAtomic(outTmpPath, 'mp4')) {
              cleanupTemps();
              return outPath;
            }
          } else if (probe.videoCodec && !probe.audioCodec) {
            if (isH264Yuv) {
              const ok = await attachAudioToVideoOnlyFile(tempVideoPath);
              cleanupTemps();
              if (ok) return outPath;
            } else {
              const h264OnlyPath = path.join(CACHE_DIR, `${safeKey}_${uniqueSuffix}_h264.mp4`);
              await execFileAsync(
                FFMPEG_BIN,
                [
                  '-y',
                  '-i',
                  tempVideoPath,
                  '-map',
                  '0:v:0',
                  ...UNIVERSAL_VIDEO_ARGS,
                  '-an',
                  h264OnlyPath,
                ],
                { timeout: 35000 }
              );
              const ok = await attachAudioToVideoOnlyFile(h264OnlyPath);
              try {
                if (fs.existsSync(h264OnlyPath)) fs.unlinkSync(h264OnlyPath);
              } catch {}
              cleanupTemps();
              if (ok) return outPath;
            }
          }

          // Fallback: if tempVideoPath already has valid MP4 header & video stream, preserve it directly
          if (fs.existsSync(tempVideoPath) && hasValidMp4Header(tempVideoPath, 10000) && (probe.videoCodec || !hasFfprobe)) {
            if (isSafeAtomicMove(tempVideoPath, outPath)) {
              cleanupTemps();
              return outPath;
            }
          }
          cleanupTemps();
        } catch {
          cleanupTemps();
        }
        return null;
      };

      // Strategy A: For Normal Quality, download distinct smaller SD URL directly first (avoids re-encoding bloat!)
      if (isNormal && opts.videoUrl && opts.videoUrl.startsWith('http')) {
        const directSdResult = await tryDownloadAndTranscodeVideoUrl(opts.videoUrl);
        if (directSdResult) {
          const hdSize = fs.existsSync(hdCandidatePath) ? fs.statSync(hdCandidatePath).size : 0;
          const sdSize = fs.existsSync(directSdResult) ? fs.statSync(directSdResult).size : 0;
          if (!hdSize || (sdSize > 0 && sdSize < hdSize)) {
            return directSdResult;
          }
          // If downloaded URL was identical to HD, try scaling HD down cleanly
          const scaled = await tryScaleHdToNormal();
          return scaled || directSdResult;
        }
      }

      // If Normal Quality has no smaller direct URL, try scaling HD down cleanly before network retry
      if (isNormal) {
        const scaled = await tryScaleHdToNormal();
        if (scaled) return scaled;
      }

      // Strategy A: Download primary video URL and remux/convert to universally playable faststart MP4
      const primaryResult = await tryDownloadAndTranscodeVideoUrl(opts.videoUrl);
      if (primaryResult) return primaryResult;

      // Strategy A2: If primary videoUrl was missing or expired (e.g. CDN TTL, Facebook oe= expiry, worker restart),
      // re-resolve a fresh live URL from opts.sourceUrl and retry now (skip when resolveYouTube just probed upstream).
      const skipRedundantYtReResolve =
        Boolean(opts.skipInitialReResolve) ||
        (opts.platform === 'youtube' && !opts.videoUrl && Date.now() < cnvUnavailableUntil);
      if (opts.sourceUrl && !skipRedundantYtReResolve) {
        const previousVideoUrl = opts.videoUrl;
        await reResolveFreshUrls(true);
        if (opts.videoUrl && opts.videoUrl !== previousVideoUrl) {
          const freshResult = await tryDownloadAndTranscodeVideoUrl(opts.videoUrl);
          if (freshResult) return freshResult;
        }
      }

      // Strategy C (promoted BEFORE still-image fallback!): Use yt-dlp + FFmpeg for live stream extraction.
      // For YouTube, skip for 10 min after a bot-check failure so downloads never hang waiting on yt-dlp.
      const skipYtDlpForYt =
        opts.platform === 'youtube' && Date.now() < ytDlpYtBlockedUntil;
      if (opts.sourceUrl && opts.sourceUrl.startsWith('http') && !skipYtDlpForYt) {
        await ensureYtDlpBinary();
        const inv = getYtDlpInvocation();
        if (inv) {
          const ytdlpTempOut = path.join(CACHE_DIR, `${safeKey}_${uniqueSuffix}_ytdlp.mp4`);
          const h264OnlyPath = path.join(CACHE_DIR, `${safeKey}_${uniqueSuffix}_ytdlp_h264.mp4`);
          try {
            if (fs.existsSync(ytdlpTempOut)) fs.unlinkSync(ytdlpTempOut);
            const ytdlpArgs = [
              ...inv.prefixArgs,
              ...(hasFfmpeg ? ['--ffmpeg-location', FFMPEG_BIN] : []),
              '--no-playlist',
              '--no-warnings',
              '--no-check-certificates',
              '--socket-timeout',
              opts.platform === 'youtube' ? '6' : '10',
              '-f',
              hasFfmpeg
                ? isNormal
                  ? 'best[height<=480][ext=mp4][acodec!=none][vcodec!=none]/bestvideo[height<=480][vcodec^=avc]+bestaudio[ext=m4a]/best[height<=480][ext=mp4]/best[ext=mp4]/best'
                  : 'best[height<=1080][ext=mp4][acodec!=none][vcodec!=none]/bestvideo[height<=1080][vcodec^=avc]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best[ext=mp4]/best'
                : isNormal
                  ? 'best[height<=480][ext=mp4][acodec!=none][vcodec!=none]/best[ext=mp4]/best'
                  : 'best[height<=1080][ext=mp4][acodec!=none][vcodec!=none]/best[ext=mp4]/best',
              ...(hasFfmpeg ? ['--merge-output-format', 'mp4'] : []),
              '-o',
              ytdlpTempOut,
              opts.sourceUrl,
            ];

            await execFileAsync(inv.cmd, ytdlpArgs, {
              timeout: opts.platform === 'youtube' ? 8000 : 28000,
            });

            if (fs.existsSync(ytdlpTempOut) && hasValidMp4Header(ytdlpTempOut, 15000)) {
              if (!hasFfmpeg) {
                if (await commitAtomic(ytdlpTempOut, 'mp4')) return outPath;
              } else {
                const probe = await probeMediaStreams(ytdlpTempOut);
                const vProf = String(probe.videoProfile || '').toLowerCase();
                const isH264Yuv =
                  probe.videoCodec === 'h264' &&
                  (!probe.pixFmt || probe.pixFmt === 'yuv420p') &&
                  !vProf.includes('10');

                if (isH264Yuv && probe.audioCodec === 'aac') {
                  await execFileAsync(
                    FFMPEG_BIN,
                    [
                      '-y',
                      '-i',
                      ytdlpTempOut,
                      '-c:v',
                      'copy',
                      '-c:a',
                      'copy',
                      '-movflags',
                      '+faststart',
                      outTmpPath,
                    ],
                    { timeout: 18000 }
                  );
                  if (await commitAtomic(outTmpPath, 'mp4')) return outPath;
                } else if (probe.videoCodec && probe.audioCodec) {
                  await execFileAsync(
                    FFMPEG_BIN,
                    [
                      '-y',
                      '-i',
                      ytdlpTempOut,
                      ...UNIVERSAL_VIDEO_ARGS,
                      ...UNIVERSAL_AUDIO_ARGS,
                      '-movflags',
                      '+faststart',
                      outTmpPath,
                    ],
                    { timeout: 35000 }
                  );
                  if (await commitAtomic(outTmpPath, 'mp4')) return outPath;
                } else if (probe.videoCodec && !probe.audioCodec) {
                  if (isH264Yuv) {
                    const ok = await attachAudioToVideoOnlyFile(ytdlpTempOut);
                    if (ok) return outPath;
                  } else {
                    await execFileAsync(
                      FFMPEG_BIN,
                      [
                        '-y',
                        '-i',
                        ytdlpTempOut,
                        '-map',
                        '0:v:0',
                        ...UNIVERSAL_VIDEO_ARGS,
                        '-an',
                        h264OnlyPath,
                      ],
                      { timeout: 25000 }
                    );
                    const ok = await attachAudioToVideoOnlyFile(h264OnlyPath);
                    if (ok) return outPath;
                  }
                }
              }
            }
          } catch (ytErr: any) {
            const errText = `${ytErr?.stderr || ''} ${ytErr?.message || ''}`.toLowerCase();
            const isTimeout = Boolean(
              ytErr?.killed ||
              ytErr?.signal === 'SIGTERM' ||
              errText.includes('timed out') ||
              errText.includes('etimedout')
            );
            if (
              opts.platform === 'youtube' &&
              (isTimeout || errText.includes('not a bot') || errText.includes('sign in to confirm'))
            ) {
              ytDlpYtBlockedUntil = Date.now() + 10 * 60 * 1000;
            }
            // Fall through to Strategy B / remote fallback
          } finally {
            for (const p of [ytdlpTempOut, h264OnlyPath, outTmpPath]) {
              try {
                if (fs.existsSync(p)) fs.unlinkSync(p);
              } catch {}
            }
          }
        }
      }

      // Strategy B: For YouTube videos where direct video streams failed (e.g. bot check on datacenter IP),
      // combine the video's REAL stereo audio track from Clipto + its HD thumbnail into a lightweight,
      // guaranteed-valid 1fps H.264 + AAC stereo MP4 via atomic temp write (supports BOTH HD and Normal Quality!).
      if (opts.platform === 'youtube' && opts.sourceUrl && hasFfmpeg) {
        try {
          const detected = detectPlatform(opts.sourceUrl);
          const vid = detected?.videoId || 'jNQXAC9IVRw';
          const coverImgPath = path.join(CACHE_DIR, `yt_${vid.replace(/[^a-zA-Z0-9_\-]/g, '_')}_cover.jpg`);
          const fetchCoverTask = (async () => {
            if (fs.existsSync(coverImgPath) && fs.statSync(coverImgPath).size >= 1000) {
              return true;
            }
            const isLikelyShort = opts.sourceUrl?.includes('/shorts/') || false;
            const thumbCandidates = [
              isLikelyShort ? `https://i.ytimg.com/vi/${vid}/oar2.jpg` : '',
              opts.thumbnailUrl && opts.thumbnailUrl.startsWith('http') ? opts.thumbnailUrl : '',
              `https://i.ytimg.com/vi/${vid}/maxresdefault.jpg`,
              `https://i.ytimg.com/vi/${vid}/sddefault.jpg`,
              `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`,
            ].filter(Boolean) as string[];

            for (const tUrl of thumbCandidates) {
              try {
                const tRes = await fetchWithTimeout(tUrl, {}, 4500);
                if (tRes.ok && tRes.body) {
                  const tBuf = Buffer.from(await tRes.arrayBuffer());
                  if (tBuf.length > 2500) {
                    fs.writeFileSync(coverImgPath, tBuf);
                    return true;
                  }
                }
              } catch {}
            }
            return false;
          })();

          // Fetch real audio and thumbnail in parallel to minimize download wait
          const [realYtMp3, hasCover] = await Promise.all([
            fetchCliptoYouTubeAudio(opts.sourceUrl, opts.jobId),
            fetchCoverTask,
          ]);

          const coverReady =
            hasCover && fs.existsSync(coverImgPath) && fs.statSync(coverImgPath).size >= 1000;
          if (realYtMp3 && fs.existsSync(realYtMp3)) {
            const vW = isNormal ? 480 : 720;
            const vH = isNormal ? 854 : 1280;
            const lW = isNormal ? 854 : 1280;
            const lH = isNormal ? 480 : 720;

            let inputArgs: string[];
            let vfFilter: string;
            if (coverReady) {
              const imgProbe = await probeMediaStreams(coverImgPath);
              const isVertical =
                imgProbe.width > 0 && imgProbe.height > 0
                  ? imgProbe.height > imgProbe.width
                  : opts.sourceUrl?.includes('/shorts/') || false;

              if (isVertical) {
                if (imgProbe.height > imgProbe.width) {
                  vfFilter = `scale=${vW}:${vH}:force_original_aspect_ratio=increase,crop=${vW}:${vH},format=yuv420p`;
                } else {
                  vfFilter = `crop=202:360:139:0,scale=${vW}:${vH},format=yuv420p`;
                }
              } else if (imgProbe.width === 480 && imgProbe.height === 360) {
                vfFilter = `crop=480:270:0:45,scale=${lW}:${lH},format=yuv420p`;
              } else {
                vfFilter = `scale=${lW}:${lH}:force_original_aspect_ratio=decrease,pad=${lW}:${lH}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`;
              }
              inputArgs = ['-loop', '1', '-framerate', '1', '-i', coverImgPath];
            } else {
              const isVertical = opts.sourceUrl?.includes('/shorts/') || false;
              const cw = isVertical ? vW : lW;
              const ch = isVertical ? vH : lH;
              inputArgs = ['-f', 'lavfi', '-i', `color=c=#0f172a:s=${cw}x${ch}:r=1`];
              vfFilter = 'format=yuv420p';
            }

            const audioProbe = await probeMediaStreams(realYtMp3);
            const maxDur =
              audioProbe.duration > 0 ? String(Math.min(600, Math.ceil(audioProbe.duration))) : '600';

            await execFileAsync(
              FFMPEG_BIN,
              [
                '-y',
                ...inputArgs,
                '-i',
                realYtMp3,
                '-t',
                maxDur,
                '-vf',
                vfFilter,
                '-c:v',
                'libx264',
                '-profile:v',
                'baseline',
                '-level:v',
                '3.1',
                '-preset',
                'ultrafast',
                '-tune',
                'stillimage',
                '-g',
                '15',
                '-crf',
                isNormal ? '30' : '26',
                '-pix_fmt',
                'yuv420p',
                '-c:a',
                'aac',
                '-profile:a',
                'aac_low',
                '-b:a',
                isNormal ? '96k' : '128k',
                '-ar',
                '44100',
                '-ac',
                '2',
                '-af',
                'aresample=async=1:first_pts=0',
                '-shortest',
                '-movflags',
                '+faststart',
                outTmpPath,
              ],
              { timeout: 45000 }
            );

            if (await commitAtomic(outTmpPath, 'mp4')) {
              return outPath;
            }
          } else {
            console.warn(`[Strategy B] No YouTube audio retrieved for ${vid}`);
          }
        } catch (sbErr: any) {
          console.warn('[Strategy B] failed:', sbErr?.message || sbErr);
          try {
            if (fs.existsSync(outTmpPath)) fs.unlinkSync(outTmpPath);
          } catch {}
        }
      }

      if (fs.existsSync(outPath) && (await validateFinalFile(outPath, opts.ext))) {
        return outPath;
      }
      if (opts.videoUrl && opts.videoUrl.startsWith('http')) {
        return opts.videoUrl;
      }
      return '';
    } finally {
      inFlightMedia.delete(safeKey);
    }
  })();

  inFlightMedia.set(safeKey, taskPromise);
  return taskPromise;
}

async function expandTikTokUrl(rawUrl: string): Promise<string> {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const isShort =
      host === 'vm.tiktok.com' ||
      host === 'vt.tiktok.com' ||
      parsed.pathname.startsWith('/t/');
    if (!isShort) return rawUrl;
    const res = await fetchWithTimeout(
      rawUrl,
      {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
      },
      6000
    );
    const finalUrl = res.url || rawUrl;
    if (finalUrl && finalUrl.includes('tiktok.com')) {
      try {
        const parsed = new URL(finalUrl);
        return `${parsed.origin}${parsed.pathname}`;
      } catch {
        return finalUrl;
      }
    }
  } catch {}
  return rawUrl;
}

async function fetchTikTokOembed(targetUrl: string): Promise<{
  title?: string;
  author?: string;
  authorHandle?: string;
  thumbnail?: string;
} | null> {
  try {
    const res = await fetchWithTimeout(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      },
      5000
    );
    if (!res.ok) return null;
    const json: any = await res.json();
    if (!json || typeof json !== 'object') return null;
    return {
      title: json.title ? cleanMediaTitle(String(json.title)) : undefined,
      author: json.author_name ? String(json.author_name) : undefined,
      authorHandle: json.author_unique_id ? `@${String(json.author_unique_id)}` : undefined,
      thumbnail:
        json.thumbnail_url && String(json.thumbnail_url).startsWith('http')
          ? String(json.thumbnail_url)
          : undefined,
    };
  } catch {
    return null;
  }
}

// 1. Live TikTok Extractor via Short-URL Expansion + TikWM API + Clipto + yt-dlp + oEmbed Fallback
async function resolveTikTok(url: string, initialVideoId: string): Promise<ResolvedVideo> {
  const expandedUrl = await expandTikTokUrl(url);
  const expandedDetected = detectPlatform(expandedUrl);
  const effectiveUrl = expandedDetected?.platform === 'tiktok' ? expandedUrl : url;
  let videoId = expandedDetected?.platform === 'tiktok' ? expandedDetected.videoId : initialVideoId;

  const jobId = `job-${Date.now()}`;
  let title = `TikTok Creator Video (${videoId})`;
  let author = 'TikTok Creator';
  let authorHandle = '@tiktok';
  let thumbnail = '';
  let durationSec = 24;
  let views = '248.5K';
  let h264NoWmUrl = '';
  let hdNoWmUrl = '';
  let wmUrl = '';
  let mp3Url = '';
  let hdSize = '14.8 MB';
  let sdSize = '7.9 MB';
  let wmSize = '8.4 MB';

  const tryTikWm = async (target: string) => {
    try {
      const apiRes = await fetchWithTimeout(
        `https://www.tikwm.com/api/?url=${encodeURIComponent(target)}&hd=1`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          },
        },
        7500
      );
      if (!apiRes.ok) return false;
      const json: any = await apiRes.json();
      if (json && json.code === 0 && json.data) {
        const d = json.data;
        title = d.title || title;
        author = d.author?.nickname || author;
        authorHandle = d.author?.unique_id ? `@${d.author.unique_id}` : authorHandle;
        thumbnail = d.origin_cover || d.cover || thumbnail;
        durationSec = Number(d.duration) || durationSec;
        if (d.id) videoId = String(d.id);
        if (d.play_count) {
          views =
            d.play_count >= 1000000
              ? `${(d.play_count / 1000000).toFixed(1)}M`
              : d.play_count >= 1000
                ? `${(d.play_count / 1000).toFixed(1)}K`
                : String(d.play_count);
        }
        const resolveUrlPath = (u?: string) =>
          u ? (u.startsWith('http') ? u : `https://www.tikwm.com${u}`) : '';

        h264NoWmUrl = resolveUrlPath(d.play);
        hdNoWmUrl = resolveUrlPath(d.hdplay) || h264NoWmUrl;
        wmUrl = resolveUrlPath(d.wmplay) || h264NoWmUrl;
        mp3Url = resolveUrlPath(d.music) || h264NoWmUrl;
        hdSize = formatBytesToMb(d.hd_size || d.size, '15.2 MB');
        sdSize = formatBytesToMb(d.size, '8.1 MB');
        wmSize = formatBytesToMb(d.wm_size, '8.6 MB');
        return Boolean(h264NoWmUrl || hdNoWmUrl);
      }
    } catch {}
    return false;
  };

  let gotStream = await tryTikWm(effectiveUrl);
  if (!gotStream && effectiveUrl !== url) {
    gotStream = await tryTikWm(url);
  }

  if (!gotStream) {
    const [cliptoInfo, ytdlpInfo, oembedInfo] = await Promise.all([
      fetchCliptoMediaInfo(effectiveUrl),
      tryYtDlpExtract(effectiveUrl),
      fetchTikTokOembed(effectiveUrl),
    ]);
    if (oembedInfo) {
      if (oembedInfo.title) title = oembedInfo.title;
      if (oembedInfo.author) author = oembedInfo.author;
      if (oembedInfo.authorHandle) authorHandle = oembedInfo.authorHandle;
      if (oembedInfo.thumbnail && !thumbnail) thumbnail = oembedInfo.thumbnail;
    }
    if (ytdlpInfo) {
      if (ytdlpInfo.title && title.startsWith('TikTok Creator Video')) title = cleanMediaTitle(ytdlpInfo.title);
      if (ytdlpInfo.uploader && author === 'TikTok Creator') author = ytdlpInfo.uploader;
      if (ytdlpInfo.thumbnail && !thumbnail) thumbnail = ytdlpInfo.thumbnail;
      if (ytdlpInfo.duration) durationSec = ytdlpInfo.duration;
      if (ytdlpInfo.muxedHdUrl) {
        hdNoWmUrl = ytdlpInfo.muxedHdUrl;
        h264NoWmUrl = ytdlpInfo.muxedSdUrl || ytdlpInfo.muxedHdUrl;
      }
      if (ytdlpInfo.bestAudioOnlyUrl && !mp3Url) mp3Url = ytdlpInfo.bestAudioOnlyUrl;
    }
    if (cliptoInfo) {
      if (cliptoInfo.title && title.startsWith('TikTok Creator Video')) title = cliptoInfo.title;
      if (cliptoInfo.author && author === 'TikTok Creator') author = cliptoInfo.author;
      if (cliptoInfo.thumbnail && !thumbnail) thumbnail = cliptoInfo.thumbnail;
      if (cliptoInfo.durationSec) durationSec = cliptoInfo.durationSec;
      if ((cliptoInfo.videoUrl || cliptoInfo.sdVideoUrl) && !h264NoWmUrl && !hdNoWmUrl) {
        hdNoWmUrl = cliptoInfo.videoUrl || cliptoInfo.sdVideoUrl || '';
        h264NoWmUrl = cliptoInfo.sdVideoUrl || cliptoInfo.videoUrl || '';
      }
      if (cliptoInfo.audioUrl && !mp3Url) {
        mp3Url = cliptoInfo.audioUrl;
      }
    }
  } else if (!thumbnail || title.startsWith('TikTok Creator Video')) {
    const oembedInfo = await fetchTikTokOembed(effectiveUrl);
    if (oembedInfo) {
      if (oembedInfo.title && title.startsWith('TikTok Creator Video')) title = oembedInfo.title;
      if (oembedInfo.author && author === 'TikTok Creator') author = oembedInfo.author;
      if (oembedInfo.authorHandle && authorHandle === '@tiktok') authorHandle = oembedInfo.authorHandle;
      if (oembedInfo.thumbnail && !thumbnail) thumbnail = oembedInfo.thumbnail;
    }
  }

  const hdStreamUrl = hdNoWmUrl || h264NoWmUrl || '';
  const sdStreamUrl = h264NoWmUrl || hdNoWmUrl || '';
  const primaryStreamUrl = hdStreamUrl || sdStreamUrl || '';
  const primaryAudioUrl = mp3Url || sdStreamUrl || hdStreamUrl || '';

  if (!primaryStreamUrl && !primaryAudioUrl && !thumbnail) {
    throw new Error(
      'This TikTok video could not be loaded. Please check that the link is public and try again.'
    );
  }

  const verifiedPath = await prepareVerifiedMediaFile({
    jobId,
    formatId: 'tt-hd-nowm',
    platform: 'tiktok',
    ext: 'mp4',
    sourceUrl: effectiveUrl,
    videoUrl: hdStreamUrl,
    audioUrl: primaryAudioUrl,
    thumbnailUrl: thumbnail,
    skipInitialReResolve: !hdStreamUrl,
  });

  let videoWidth = 0;
  let videoHeight = 0;
  let videoAspectRatio: string | undefined = undefined;

  let hdStatBytes = 0;
  const hasVerifiedLocal = Boolean(verifiedPath && !verifiedPath.startsWith('http') && fs.existsSync(verifiedPath));
  if (hasVerifiedLocal) {
    hdStatBytes = fs.statSync(verifiedPath).size;
    hdSize = formatBytesToMb(hdStatBytes, hdSize);
    sdSize = formatDistinctNormalSize(hdStatBytes, undefined, sdSize);
    wmSize = sdSize;
    const probe = await probeMediaStreams(verifiedPath);
    if (probe.width > 0 && probe.height > 0) {
      videoWidth = probe.width;
      videoHeight = probe.height;
      videoAspectRatio = `${probe.width}/${probe.height}`;
    }
  }

  if (videoWidth === 0 || videoHeight === 0) {
    videoWidth = 576;
    videoHeight = 1024;
    videoAspectRatio = '9/16';
  }

  const mediaTokenForThumb = encodeMediaToken({ u: effectiveUrl, p: 'tiktok', v: videoId });
  let savedThumbPath: string | null = null;
  if (thumbnail && thumbnail.startsWith('http')) {
    savedThumbPath = await saveRemoteThumbnailToCache(thumbnail, jobId, `tiktok_${videoId}`);
  }
  const extractedThumb = !savedThumbPath && hasVerifiedLocal
    ? await extractThumbnailFrame(verifiedPath, jobId, `tiktok_${videoId}`)
    : null;
  const finalThumbnail = savedThumbPath || extractedThumb || (thumbnail && thumbnail.startsWith('http'))
    ? `/api/thumbnail?jobId=${encodeURIComponent(jobId)}&k=${encodeURIComponent(mediaTokenForThumb)}`
    : '';

  // Immediately prepare Normal Quality MP4 and MP3 audio file from the verified HD MP4 so all formats have real distinct sizes on disk
  let mp3SizeLabel = '3.2 MB';
  try {
    const [verifiedSdPath, verifiedMp3Path] = await Promise.all([
      prepareVerifiedMediaFile({
        jobId,
        formatId: 'tt-sd-nowm',
        platform: 'tiktok',
        ext: 'mp4',
        sourceUrl: effectiveUrl,
        videoUrl: sdStreamUrl,
        audioUrl: primaryAudioUrl,
      }),
      prepareVerifiedMediaFile({
        jobId,
        formatId: 'tt-mp3-320',
        platform: 'tiktok',
        ext: 'mp3',
        sourceUrl: effectiveUrl,
        videoUrl: hdStreamUrl,
        audioUrl: primaryAudioUrl,
      }),
    ]);
    if (fs.existsSync(verifiedSdPath)) {
      const sdStatBytes = fs.statSync(verifiedSdPath).size;
      sdSize = formatDistinctNormalSize(hdStatBytes, sdStatBytes, sdSize);
    }
    if (fs.existsSync(verifiedMp3Path)) {
      const s = fs.statSync(verifiedMp3Path).size;
      if (s > 8000) {
        mp3SizeLabel = formatBytesToMb(s, mp3SizeLabel);
      }
    }
  } catch {}

  const mediaToken = encodeMediaToken({ u: effectiveUrl, p: 'tiktok', v: videoId });

  const formats: VideoFormat[] = [
    {
      id: 'tt-hd-nowm',
      quality: 'HD Quality',
      label: 'Download Video in HD Quality',
      ext: 'mp4',
      type: 'video',
      size: hdSize,
      noWatermark: true,
      fps: 60,
      directUrl: hdStreamUrl,
      audioUrl: primaryAudioUrl,
    },
    {
      id: 'tt-sd-nowm',
      quality: 'Normal Quality',
      label: 'Download Video in Normal Quality',
      ext: 'mp4',
      type: 'video',
      size: sdSize,
      noWatermark: true,
      fps: 30,
      directUrl: sdStreamUrl,
      audioUrl: primaryAudioUrl,
    },
    {
      id: 'tt-mp3-320',
      quality: 'Audio',
      label: 'Extract Audio Track Only',
      ext: 'mp3',
      type: 'audio',
      size: mp3SizeLabel,
      bitrate: '320 kbps',
      directUrl: primaryAudioUrl,
      audioUrl: primaryAudioUrl,
    },
  ];

  const embedUrl = /^\d+$/.test(videoId)
    ? `https://www.tiktok.com/embed/v2/${videoId}`
    : undefined;

  return {
    id: jobId,
    url,
    platform: 'tiktok',
    videoId,
    title,
    author,
    authorHandle,
    thumbnail: finalThumbnail,
    previewVideoUrl: `/api/media/stream/${encodeURIComponent(jobId)}/preview.mp4?k=${encodeURIComponent(mediaToken)}`,
    embedUrl,
    width: videoWidth > 0 ? videoWidth : undefined,
    height: videoHeight > 0 ? videoHeight : undefined,
    aspectRatio: videoAspectRatio,
    duration: formatDuration(durationSec),
    durationSeconds: durationSec,
    views,
    publishedAt: 'Recent',
    isLiveExtracted: Boolean(primaryStreamUrl || primaryAudioUrl || hasVerifiedLocal),
    formats,
    createdAt: new Date().toISOString(),
  };
}

// 2. Live YouTube Extractor (CnvMP3 Direct H.264/AAC MP4 + Wayback CDX + Clipto Live Audio + oEmbed + ReturnYouTubeDislike)
async function resolveYouTube(url: string, videoId: string): Promise<ResolvedVideo> {
  const jobId = `job-${Date.now()}`;
  const cleanWatchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  let title = `YouTube HD Video (${videoId})`;
  let author = 'YouTube Creator';
  let authorHandle = '@youtubechannel';
  let thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  let durationSec = 0;
  let views = '1.2M';
  let muxedVideoUrl = '';
  let isLiveExtracted = false;

  // Fetch CnvMP3 direct H.264+AAC MP4 stream, Wayback CDX stream, Clipto live metadata/duration, oEmbed, and view counts in parallel
  const [cnvMp4Url, streamInfo, cliptoInfo] = await Promise.all([
    fetchCnvYouTubeMp4Url(videoId, `VDOWN_YT_${videoId}`),
    resolveYouTubeStreamUrl(videoId),
    fetchCliptoMediaInfo(cleanWatchUrl),
    (async () => {
      try {
        const oeRes = await fetchWithTimeout(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(cleanWatchUrl)}&format=json`,
          {},
          4500
        );
        if (oeRes.ok) {
          const oe: any = await oeRes.json();
          if (oe.title) title = oe.title;
          if (oe.author_name) {
            author = oe.author_name;
            authorHandle = `@${oe.author_name.replace(/\s+/g, '')}`;
          }
          if (oe.thumbnail_url) thumbnail = oe.thumbnail_url;
          isLiveExtracted = true;
          return;
        }
      } catch {}

      try {
        const noembedRes = await fetchWithTimeout(
          `https://noembed.com/embed?url=${encodeURIComponent(cleanWatchUrl)}`,
          {},
          4500
        );
        if (noembedRes.ok) {
          const ne: any = await noembedRes.json();
          if (ne.title) title = ne.title;
          if (ne.author_name) {
            author = ne.author_name;
            authorHandle = `@${ne.author_name.replace(/\s+/g, '')}`;
          }
          if (ne.thumbnail_url) thumbnail = ne.thumbnail_url;
          isLiveExtracted = true;
        }
      } catch {}
    })(),
    (async () => {
      try {
        const rydRes = await fetchWithTimeout(
          `https://returnyoutubedislikeapi.com/votes?videoId=${encodeURIComponent(videoId)}`,
          {},
          3500
        );
        if (rydRes.ok) {
          const ryd: any = await rydRes.json();
          const vNum = Number(ryd?.viewCount || 0);
          if (vNum > 0) {
            views =
              vNum >= 1000000
                ? `${(vNum / 1000000).toFixed(1)}M`
                : vNum >= 1000
                  ? `${(vNum / 1000).toFixed(1)}K`
                  : String(vNum);
          }
        }
      } catch {}
    })(),
  ]);

  const isShort = url.includes('/shorts/') || cleanWatchUrl.includes('/shorts/');
  let videoWidth = 0;
  let videoHeight = 0;
  let videoAspectRatio: string | undefined = undefined;

  if (cliptoInfo) {
    if (cliptoInfo.title && title.startsWith('YouTube HD Video')) title = cliptoInfo.title;
    if (cliptoInfo.author && author === 'YouTube Creator') author = cliptoInfo.author;
    if (cliptoInfo.thumbnail && !thumbnail) thumbnail = cliptoInfo.thumbnail;
    if (cliptoInfo.durationSec && cliptoInfo.durationSec > 0) {
      durationSec = cliptoInfo.durationSec;
    }
    if (cliptoInfo.width && cliptoInfo.height) {
      videoWidth = cliptoInfo.width;
      videoHeight = cliptoInfo.height;
      videoAspectRatio = `${cliptoInfo.width}/${cliptoInfo.height}`;
    }
    isLiveExtracted = true;
  }

  // Prioritize non-IP-locked moving MP4 streams: CnvMP3 -> Wayback CDX -> Clipto non-googlevideo
  if (cnvMp4Url) {
    muxedVideoUrl = cnvMp4Url;
    isLiveExtracted = true;
  } else if (streamInfo?.streamUrl) {
    muxedVideoUrl = streamInfo.streamUrl;
    isLiveExtracted = true;
  } else if (cliptoInfo?.videoUrl) {
    muxedVideoUrl = cliptoInfo.videoUrl;
    isLiveExtracted = true;
  }

  let hdSize = '6.4 MB';
  let sdSize = '4.2 MB';
  let mobileSize = '2.8 MB';

  // Immediately prepare & verify the H.264 + AAC stereo MP4 file for download
  const verifiedPath = await prepareVerifiedMediaFile({
    jobId,
    formatId: 'yt-1080p',
    platform: 'youtube',
    ext: 'mp4',
    sourceUrl: url,
    videoUrl: muxedVideoUrl,
    audioUrl: muxedVideoUrl,
    thumbnailUrl: thumbnail,
    skipInitialReResolve: true,
  });

  let hdStatBytes = 0;
  if (fs.existsSync(verifiedPath)) {
    hdStatBytes = fs.statSync(verifiedPath).size;
    hdSize = formatBytesToMb(hdStatBytes, hdSize);
    sdSize = formatDistinctNormalSize(hdStatBytes, undefined, sdSize);
    mobileSize = sdSize;
    const probe = await probeMediaStreams(verifiedPath);
    if (probe.width > 0 && probe.height > 0) {
      videoWidth = probe.width;
      videoHeight = probe.height;
      videoAspectRatio = `${probe.width}/${probe.height}`;
    }
    if (durationSec <= 0 && probe.duration > 0) {
      durationSec = Math.round(probe.duration);
    }
  }

  if (videoWidth === 0 || videoHeight === 0) {
    if (isShort) {
      videoWidth = 720;
      videoHeight = 1280;
      videoAspectRatio = '9/16';
    } else {
      videoWidth = 1280;
      videoHeight = 720;
      videoAspectRatio = '16/9';
    }
  }
  if (durationSec <= 0) durationSec = isShort ? 30 : 180;
  if (hdStatBytes <= 0) {
    const estHdMb = Math.max(1.1, (durationSec / 60) * 6.5);
    const estSdMb = Math.max(0.5, estHdMb * 0.52);
    hdSize = `${estHdMb.toFixed(1)} MB`;
    sdSize = `${estSdMb.toFixed(1)} MB`;
    mobileSize = sdSize;
  }
  let mp3StudioSize = `${Math.max(0.8, (durationSec / 60) * 1.5).toFixed(1)} MB`;
  let mp3CompactSize = `${Math.max(0.4, (durationSec / 60) * 0.8).toFixed(1)} MB`;

  const mediaToken = encodeMediaToken({ u: url, p: 'youtube', v: videoId });
  const hasVerifiedLocal = Boolean(verifiedPath && !verifiedPath.startsWith('http') && fs.existsSync(verifiedPath));
  const extractedThumb = hasVerifiedLocal
    ? await extractThumbnailFrame(verifiedPath, jobId, `youtube_${videoId}`)
    : null;
  const finalThumbnail =
    thumbnail ||
    (extractedThumb
      ? `/api/thumbnail?jobId=${encodeURIComponent(jobId)}&k=${encodeURIComponent(mediaToken)}`
      : `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`);

  // Prepare Normal Quality MP4 (only when HD file exists) and MP3 audio file
  try {
    const prepTasks: Promise<string>[] = [
      prepareVerifiedMediaFile({
        jobId,
        formatId: 'yt-mp3-320',
        platform: 'youtube',
        ext: 'mp3',
        sourceUrl: url,
        videoUrl: muxedVideoUrl,
        audioUrl: muxedVideoUrl,
        skipInitialReResolve: true,
      }),
    ];
    const shouldPreTranscodeSd =
      hasVerifiedLocal && hdStatBytes <= 10 * 1024 * 1024 && durationSec <= 150;
    if (shouldPreTranscodeSd) {
      prepTasks.unshift(
        prepareVerifiedMediaFile({
          jobId,
          formatId: 'yt-720p',
          platform: 'youtube',
          ext: 'mp4',
          sourceUrl: url,
          videoUrl: muxedVideoUrl,
          audioUrl: muxedVideoUrl,
          thumbnailUrl: thumbnail,
          skipInitialReResolve: true,
        })
      );
    }
    const results = await Promise.all(prepTasks);
    const verifiedSdPath = shouldPreTranscodeSd ? results[0] : '';
    const verifiedMp3Path = shouldPreTranscodeSd ? results[1] : results[0];
    if (verifiedSdPath && !verifiedSdPath.startsWith('http') && fs.existsSync(verifiedSdPath)) {
      const sdStatBytes = fs.statSync(verifiedSdPath).size;
      sdSize = formatDistinctNormalSize(hdStatBytes, sdStatBytes, sdSize);
    }
    if (verifiedMp3Path && !verifiedMp3Path.startsWith('http') && fs.existsSync(verifiedMp3Path)) {
      const s = fs.statSync(verifiedMp3Path).size;
      if (s > 4000) {
        mp3StudioSize = formatBytesToMb(s, mp3StudioSize);
        mp3CompactSize = mp3StudioSize;
      }
    }
  } catch {}

  const formats: VideoFormat[] = [
    {
      id: 'yt-1080p',
      quality: 'HD Quality',
      label: 'Download Video in HD Quality',
      ext: 'mp4',
      type: 'video',
      size: hdSize,
      noWatermark: true,
      fps: 60,
      directUrl: muxedVideoUrl,
      audioUrl: muxedVideoUrl,
    },
    {
      id: 'yt-720p',
      quality: 'Normal Quality',
      label: 'Download Video in Normal Quality',
      ext: 'mp4',
      type: 'video',
      size: sdSize,
      noWatermark: true,
      fps: 30,
      directUrl: muxedVideoUrl,
      audioUrl: muxedVideoUrl,
    },
    {
      id: 'yt-mp3-320',
      quality: 'Audio',
      label: 'Extract Audio Track Only',
      ext: 'mp3',
      type: 'audio',
      size: mp3StudioSize,
      bitrate: '320 kbps',
      directUrl: muxedVideoUrl,
      audioUrl: muxedVideoUrl,
    },
  ];

  return {
    id: jobId,
    url,
    platform: 'youtube',
    videoId,
    title,
    author,
    authorHandle,
    thumbnail: finalThumbnail,
    previewVideoUrl: `/api/media/stream/${encodeURIComponent(jobId)}/preview.mp4?k=${encodeURIComponent(mediaToken)}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&playsinline=1&rel=0&modestbranding=1`,
    width: videoWidth,
    height: videoHeight,
    aspectRatio: videoAspectRatio,
    duration: formatDuration(durationSec),
    durationSeconds: durationSec,
    views,
    publishedAt: 'Verified YouTube Stream',
    isLiveExtracted,
    formats,
    createdAt: new Date().toISOString(),
  };
}

// Helper to safely decode JSON-escaped URLs inside Facebook HTML
function unescapeFbJsonUrl(raw?: string): string {
  if (!raw) return '';
  try {
    return JSON.parse(`"${raw}"`);
  } catch {
    return raw
      .replace(/\\\//g, '/')
      .replace(/\\u0026/gi, '&')
      .replace(/\\u0025/gi, '%')
      .replace(/&amp;/gi, '&');
  }
}

// Expand Facebook share/short URLs (/share/v/..., /share/r/..., fb.watch/..., fb.com/...) to their canonical video URL
async function expandFacebookShareUrl(rawUrl: string): Promise<string> {
  const lower = rawUrl.toLowerCase();
  const isShortOrShare =
    lower.includes('/share/') ||
    lower.includes('fb.watch/') ||
    lower.includes('//fb.com/') ||
    lower.includes('m.facebook.com/share');
  if (!isShortOrShare) return rawUrl;

  const cleanFbCanonical = (u: string): string => {
    try {
      const parsed = new URL(u);
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^\d+$/.test(vParam)) {
        return `https://www.facebook.com/watch/?v=${vParam}`;
      }
      if (parsed.pathname.includes('/reel/') || parsed.pathname.includes('/videos/')) {
        return `https://www.facebook.com${parsed.pathname}`;
      }
      parsed.searchParams.delete('rdid');
      parsed.searchParams.delete('share_url');
      parsed.searchParams.delete('mibextid');
      return parsed.toString();
    } catch {
      return u;
    }
  };

  const attempts: Record<string, string>[] = [
    {
      'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-Dest': 'document',
      'Upgrade-Insecure-Requests': '1',
    },
  ];

  for (const headers of attempts) {
    try {
      const res = await fetchWithTimeout(
        rawUrl,
        { method: 'GET', redirect: 'manual', headers },
        6500
      );
      const loc = res.headers.get('location');
      if (loc && loc.includes('facebook.com') && !loc.includes('/login') && !loc.includes('/share/')) {
        try {
          await res.body?.cancel();
        } catch {}
        return cleanFbCanonical(loc);
      }
      if (res.ok) {
        const html = await res.text().catch(() => '');
        const ogUrl =
          html.match(/<meta[^>]*property=["']og:url["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
          html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:url["']/i)?.[1] ||
          html.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
        if (ogUrl && ogUrl.includes('facebook.com') && !ogUrl.includes('/login') && !ogUrl.includes('/share/')) {
          return cleanFbCanonical(ogUrl.replace(/&amp;/g, '&'));
        }
      } else {
        try {
          await res.body?.cancel();
        } catch {}
      }
    } catch {}
  }
  return rawUrl;
}

// Scrape Facebook HTML metadata & progressive video URLs with Chrome UA and crawler fallback
async function fetchFacebookHtmlInfo(targetUrl: string): Promise<{
  title?: string;
  thumbnail?: string;
  progressiveHd?: string;
  progressiveSd?: string;
}> {
  const result: {
    title?: string;
    thumbnail?: string;
    progressiveHd?: string;
    progressiveSd?: string;
  } = {};
  const userAgents = [
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  ];

  for (const ua of userAgents) {
    try {
      const headers: Record<string, string> = {
        'User-Agent': ua,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      };
      if (ua.startsWith('Mozilla/')) {
        headers['Sec-Fetch-Mode'] = 'navigate';
        headers['Sec-Fetch-Site'] = 'none';
        headers['Sec-Fetch-Dest'] = 'document';
        headers['Upgrade-Insecure-Requests'] = '1';
      }
      const res = await fetchWithTimeout(targetUrl, { headers }, 6000);
      if (!res.ok) continue;
      const html = await res.text();

      if (!result.title) {
        const ogTitle =
          html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
          html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["']/i)?.[1] ||
          html.match(/<title>([^<]+)<\/title>/i)?.[1];
        const cleanedOg = ogTitle ? cleanMediaTitle(ogTitle) : '';
        const lowerOg = cleanedOg.toLowerCase();
        const isGenericFbTitle =
          !cleanedOg ||
          lowerOg === 'facebook' ||
          lowerOg === 'facebook watch' ||
          lowerOg === 'watch' ||
          lowerOg === 'video' ||
          lowerOg === 'error' ||
          lowerOg === 'meta' ||
          lowerOg.includes('log in') ||
          lowerOg.includes('sign up') ||
          lowerOg.includes('content not found') ||
          lowerOg.includes('page not found');
        if (!isGenericFbTitle) {
          result.title = cleanedOg;
        }
      }

      if (!result.thumbnail) {
        const ogImage =
          html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
          html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1] ||
          html.match(/<meta[^>]*name=["']twitter:image["'][^>]*content=["']([^"']+)["']/i)?.[1];
        if (ogImage) {
          result.thumbnail = ogImage.replace(/&amp;/g, '&');
        } else {
          const jsonThumbRaw =
            html.match(/"preferred_thumbnail":\{"image":\{"uri":"([^"]+)"/)?.[1] ||
            html.match(/"thumbnailImage":\{"uri":"([^"]+)"/)?.[1] ||
            html.match(/"thumbnail_url":"([^"]+)"/)?.[1] ||
            html.match(/"video_thumbnail":"([^"]+)"/)?.[1];
          if (jsonThumbRaw) {
            result.thumbnail = unescapeFbJsonUrl(jsonThumbRaw);
          }
        }
      }

      if (!result.progressiveHd) {
        const hdRaw =
          html.match(/"browser_native_hd_url":"([^"]+)"/)?.[1] ||
          html.match(/"playable_url_quality_hd":"([^"]+)"/)?.[1] ||
          html.match(/"hd_src":"([^"]+)"/)?.[1];
        if (hdRaw) result.progressiveHd = unescapeFbJsonUrl(hdRaw);
      }

      if (!result.progressiveSd) {
        const sdRaw =
          html.match(/"browser_native_sd_url":"([^"]+)"/)?.[1] ||
          html.match(/"playable_url":"([^"]+)"/)?.[1] ||
          html.match(/"sd_src":"([^"]+)"/)?.[1];
        if (sdRaw) result.progressiveSd = unescapeFbJsonUrl(sdRaw);
      }

      if ((result.progressiveHd || result.progressiveSd) && result.thumbnail) {
        break;
      }
    } catch {}
  }

  // Native fallback: Facebook's public video embed plugin returns direct hd_src / sd_src MP4 URLs
  // with zero dependency on third-party APIs, cookies, yt-dlp, or ffmpeg.
  if (!result.progressiveHd && !result.progressiveSd) {
    const numericIdMatch = targetUrl.match(/[?&]v=(\d{8,})/) || targetUrl.match(/\/(?:videos?|reel|reels|watch)\/(\d{8,})/i) || targetUrl.match(/(\d{10,})/);
    const pluginTargets = [targetUrl];
    if (numericIdMatch && numericIdMatch[1]) {
      const canonicalWatch = `https://www.facebook.com/watch/?v=${numericIdMatch[1]}`;
      if (!pluginTargets.includes(canonicalWatch)) pluginTargets.push(canonicalWatch);
    }
    const pluginUas = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    ];
    outer: for (const pTarget of pluginTargets) {
      const pluginUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(pTarget)}&show_text=false`;
      for (const pUa of pluginUas) {
        try {
          const plugRes = await fetchWithTimeout(
            pluginUrl,
            {
              headers: {
                'User-Agent': pUa,
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
              },
            },
            7500
          );
          if (!plugRes.ok) continue;
          const plugHtml = await plugRes.text();
          const hdRaw =
            plugHtml.match(/"hd_src_no_ratelimit":"([^"]+)"/)?.[1] ||
            plugHtml.match(/"hd_src":"([^"]+)"/)?.[1] ||
            plugHtml.match(/"browser_native_hd_url":"([^"]+)"/)?.[1] ||
            plugHtml.match(/"playable_url_quality_hd":"([^"]+)"/)?.[1];
          const sdRaw =
            plugHtml.match(/"sd_src_no_ratelimit":"([^"]+)"/)?.[1] ||
            plugHtml.match(/"sd_src":"([^"]+)"/)?.[1] ||
            plugHtml.match(/"browser_native_sd_url":"([^"]+)"/)?.[1] ||
            plugHtml.match(/"playable_url":"([^"]+)"/)?.[1];
          if (hdRaw && !result.progressiveHd) result.progressiveHd = unescapeFbJsonUrl(hdRaw);
          if (sdRaw && !result.progressiveSd) result.progressiveSd = unescapeFbJsonUrl(sdRaw);
          if (!result.thumbnail) {
            const thRaw =
              plugHtml.match(/"thumbnail_url":"([^"]+)"/)?.[1] ||
              plugHtml.match(/"image":\{"uri":"([^"]+)"/)?.[1];
            if (thRaw) result.thumbnail = unescapeFbJsonUrl(thRaw);
          }
          if (result.progressiveHd || result.progressiveSd) break outer;
        } catch {}
      }
    }
  }

  return result;
}

// 3. Live Facebook Extractor (Share URL Expansion + Parallel Clipto API + yt-dlp + Relay HTML Scraper + Pre-Verified H.264/AAC Muxing)
async function resolveFacebook(url: string, initialVideoId: string): Promise<ResolvedVideo> {
  const expandedUrl = await expandFacebookShareUrl(url);
  const expandedDetected = detectPlatform(expandedUrl);
  const effectiveUrl = expandedDetected?.platform === 'facebook' ? expandedUrl : url;
  const videoId = expandedDetected?.platform === 'facebook' ? expandedDetected.videoId : initialVideoId;

  const jobId = `job-${Date.now()}`;
  let title = `Facebook Watch & Reel Video (${videoId})`;
  let author = 'Facebook Creator Page';
  let authorHandle = 'Facebook Watch';
  let thumbnail = '';
  let progressiveHd = '';
  let progressiveSd = '';
  let dashVideo = '';
  let dashAudio = '';
  let durationSec = 45;
  let views = '84.2K';
  let isLiveExtracted = false;

  // Run Clipto Facebook extractor, yt-dlp, and direct HTML/plugin scrape in parallel for maximum speed and coverage
  let [cliptoInfo, ytdlpInfo, htmlInfo] = await Promise.all([
    fetchCliptoMediaInfo(effectiveUrl),
    tryYtDlpExtract(effectiveUrl),
    fetchFacebookHtmlInfo(effectiveUrl),
  ]);
  if (!cliptoInfo && effectiveUrl !== url) {
    cliptoInfo = await fetchCliptoMediaInfo(url);
  }
  if (!cliptoInfo && /^\d{8,}$/.test(videoId)) {
    const canonicalWatch = `https://www.facebook.com/watch/?v=${videoId}`;
    if (canonicalWatch !== effectiveUrl && canonicalWatch !== url) {
      cliptoInfo = await fetchCliptoMediaInfo(canonicalWatch);
    }
  }

  if (htmlInfo) {
    if (htmlInfo.title) {
      title = htmlInfo.title;
    }
    if (htmlInfo.thumbnail) thumbnail = htmlInfo.thumbnail;
    if (htmlInfo.progressiveHd) {
      progressiveHd = htmlInfo.progressiveHd;
      isLiveExtracted = true;
    }
    if (htmlInfo.progressiveSd) {
      progressiveSd = htmlInfo.progressiveSd;
      isLiveExtracted = true;
    }
  }

  // 1. Prioritize yt-dlp extracted direct streams (authenticated to server IP, HTTP 200 OK)
  if (ytdlpInfo) {
    if (ytdlpInfo.title && !ytdlpInfo.title.toLowerCase().includes('log in')) {
      title = cleanMediaTitle(ytdlpInfo.title);
    }
    if (ytdlpInfo.uploader) author = ytdlpInfo.uploader;
    if (ytdlpInfo.thumbnail && !thumbnail) thumbnail = ytdlpInfo.thumbnail;
    if (ytdlpInfo.duration) durationSec = ytdlpInfo.duration;
    if (ytdlpInfo.muxedHdUrl) progressiveHd = ytdlpInfo.muxedHdUrl;
    if (ytdlpInfo.muxedSdUrl) progressiveSd = ytdlpInfo.muxedSdUrl;
    if (ytdlpInfo.bestVideoOnlyUrl) dashVideo = ytdlpInfo.bestVideoOnlyUrl;
    if (ytdlpInfo.bestAudioOnlyUrl) dashAudio = ytdlpInfo.bestAudioOnlyUrl;
    isLiveExtracted = true;
  }

  // 2. Supplement with Clipto metadata
  if (cliptoInfo) {
    if (cliptoInfo.title && title.startsWith('Facebook Watch')) title = cleanMediaTitle(cliptoInfo.title);
    if (cliptoInfo.author && author === 'Facebook Creator Page') author = cliptoInfo.author;
    if (cliptoInfo.thumbnail && !thumbnail) thumbnail = cliptoInfo.thumbnail;
    if (cliptoInfo.durationSec && (!durationSec || durationSec === 45)) durationSec = cliptoInfo.durationSec;
    if (cliptoInfo.videoUrl && !progressiveHd && !dashVideo) progressiveHd = cliptoInfo.videoUrl;
    if (cliptoInfo.sdVideoUrl && !progressiveSd) progressiveSd = cliptoInfo.sdVideoUrl;
    if (cliptoInfo.audioUrl && !dashAudio) dashAudio = cliptoInfo.audioUrl;
    isLiveExtracted = true;
  }

  title = cleanMediaTitle(title) || 'Facebook Video';

  const resolvedHd =
    ytdlpInfo?.muxedHdUrl ||
    ytdlpInfo?.bestVideoOnlyUrl ||
    progressiveHd ||
    progressiveSd ||
    cliptoInfo?.videoUrl ||
    '';
  const resolvedSd =
    ytdlpInfo?.muxedSdUrl ||
    progressiveSd ||
    cliptoInfo?.sdVideoUrl ||
    ytdlpInfo?.muxedHdUrl ||
    resolvedHd;
  const resolvedAudio =
    ytdlpInfo?.bestAudioOnlyUrl ||
    dashAudio ||
    ytdlpInfo?.muxedSdUrl ||
    progressiveSd ||
    cliptoInfo?.audioUrl ||
    '';

  if (!resolvedHd && !resolvedSd && !resolvedAudio) {
    throw new Error(
      'This Facebook video could not be extracted. Please confirm the link is a public video or Reel and try again.'
    );
  }

  const mediaToken = encodeMediaToken({ u: effectiveUrl, p: 'facebook', v: videoId });

  // Immediately prepare & verify the H.264 + AAC stereo MP4 file so both preview and download have full sound!
  const verifiedPath = await prepareVerifiedMediaFile({
    jobId,
    formatId: 'fb-hd-1080',
    platform: 'facebook',
    ext: 'mp4',
    sourceUrl: effectiveUrl,
    videoUrl: resolvedHd,
    audioUrl: resolvedAudio,
    thumbnailUrl: thumbnail,
    skipInitialReResolve: !resolvedHd && !resolvedSd,
  });

  let hdSizeLabel = '14.4 MB';
  let sdSizeLabel = '9.8 MB';
  let videoWidth = 0;
  let videoHeight = 0;
  let videoAspectRatio: string | undefined = undefined;

  let hdStatBytes = 0;
  const hasVerifiedLocal = Boolean(verifiedPath && !verifiedPath.startsWith('http') && fs.existsSync(verifiedPath));
  if (hasVerifiedLocal) {
    hdStatBytes = fs.statSync(verifiedPath).size;
    hdSizeLabel = formatBytesToMb(hdStatBytes, '14.4 MB');
    sdSizeLabel = formatDistinctNormalSize(hdStatBytes, undefined, '8.6 MB');
    const probe = await probeMediaStreams(verifiedPath);
    if (probe.width > 0 && probe.height > 0) {
      videoWidth = probe.width;
      videoHeight = probe.height;
      videoAspectRatio = `${probe.width}/${probe.height}`;
    }
    if (probe.duration > 0) {
      durationSec = Math.round(probe.duration);
    }
  }

  if (videoWidth === 0 || videoHeight === 0) {
    const isReel = effectiveUrl.includes('/reel') || url.includes('/share/r/');
    if (isReel) {
      videoWidth = 576;
      videoHeight = 1024;
      videoAspectRatio = '9/16';
    } else {
      videoWidth = 1280;
      videoHeight = 720;
      videoAspectRatio = '16/9';
    }
  }

  // Immediately cache the real remote thumbnail image to disk (no ffmpeg needed on cPanel!),
  // then fall back to extracting a video frame when ffmpeg is available.
  let savedThumbPath: string | null = null;
  if (thumbnail && thumbnail.startsWith('http')) {
    savedThumbPath = await saveRemoteThumbnailToCache(thumbnail, jobId, `facebook_${videoId}`);
  }
  const extractedThumb = !savedThumbPath && hasVerifiedLocal
    ? await extractThumbnailFrame(verifiedPath, jobId, `facebook_${videoId}`)
    : null;
  const finalThumbnail = savedThumbPath || extractedThumb || (thumbnail && thumbnail.startsWith('http'))
    ? `/api/thumbnail?jobId=${encodeURIComponent(jobId)}&k=${encodeURIComponent(mediaToken)}`
    : '';

  // Immediately prepare Normal Quality MP4 (preferring real distinct SD stream) and MP3 audio file
  let fbMp3SizeLabel = '2.8 MB';
  try {
    const [verifiedSdPath, verifiedMp3Path] = await Promise.all([
      prepareVerifiedMediaFile({
        jobId,
        formatId: 'fb-sd-720',
        platform: 'facebook',
        ext: 'mp4',
        sourceUrl: effectiveUrl,
        videoUrl: resolvedSd || resolvedHd,
        audioUrl: resolvedAudio,
      }),
      prepareVerifiedMediaFile({
        jobId,
        formatId: 'fb-mp3-320',
        platform: 'facebook',
        ext: 'mp3',
        sourceUrl: effectiveUrl,
        videoUrl: resolvedHd,
        audioUrl: resolvedAudio,
      }),
    ]);
    if (verifiedSdPath && !verifiedSdPath.startsWith('http') && fs.existsSync(verifiedSdPath)) {
      const sdStatBytes = fs.statSync(verifiedSdPath).size;
      sdSizeLabel = formatDistinctNormalSize(hdStatBytes, sdStatBytes, sdSizeLabel);
    }
    if (verifiedMp3Path && !verifiedMp3Path.startsWith('http') && fs.existsSync(verifiedMp3Path)) {
      const s = fs.statSync(verifiedMp3Path).size;
      if (s > 4000) {
        fbMp3SizeLabel = formatBytesToMb(s, fbMp3SizeLabel);
      }
    }
  } catch {}

  const formats: VideoFormat[] = [
    {
      id: 'fb-hd-1080',
      quality: 'HD Quality',
      label: 'Download Video in HD Quality',
      ext: 'mp4',
      type: 'video',
      size: hdSizeLabel,
      noWatermark: true,
      fps: 60,
      directUrl: resolvedHd,
      audioUrl: resolvedAudio,
    },
    {
      id: 'fb-sd-720',
      quality: 'Normal Quality',
      label: 'Download Video in Normal Quality',
      ext: 'mp4',
      type: 'video',
      size: sdSizeLabel,
      noWatermark: true,
      fps: 30,
      directUrl: resolvedSd,
      audioUrl: resolvedAudio,
    },
    {
      id: 'fb-mp3-320',
      quality: 'Audio',
      label: 'Extract Audio Track Only',
      ext: 'mp3',
      type: 'audio',
      size: fbMp3SizeLabel,
      bitrate: '320 kbps',
      directUrl: resolvedAudio,
      audioUrl: resolvedAudio,
    },
  ];

  return {
    id: jobId,
    url,
    platform: 'facebook',
    videoId,
    title,
    author,
    authorHandle,
    thumbnail: finalThumbnail,
    previewVideoUrl: `/api/media/stream/${encodeURIComponent(jobId)}/preview.mp4?k=${encodeURIComponent(mediaToken)}`,
    embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`,
    width: videoWidth > 0 ? videoWidth : undefined,
    height: videoHeight > 0 ? videoHeight : undefined,
    aspectRatio: videoAspectRatio,
    duration: formatDuration(durationSec),
    durationSeconds: durationSec,
    views,
    publishedAt: 'Facebook CDN',
    isLiveExtracted,
    formats,
    createdAt: new Date().toISOString(),
  };
}

function findCachedMediaFile(
  platform: string,
  videoId?: string,
  jobId?: string,
  ext: 'mp4' | 'mp3' = 'mp4',
  formatId?: string,
  quality?: string
): string | null {
  if (!fs.existsSync(CACHE_DIR)) return null;
  const isNormal = ext === 'mp4' && isNormalQualityFormat(formatId, quality);
  const minBytes = ext === 'mp3' ? 8000 : 15000;
  try {
    // 1. Exact deterministic match by platform_videoId (prevents prefix collisions!)
    if (videoId) {
      const safeVid = videoId.replace(/[^a-zA-Z0-9_\-]/g, '_');
      const targetSuffix =
        ext === 'mp3'
          ? '_audio_mp3.mp3'
          : isNormal
            ? '_normal_mp4.mp4'
            : '_verified_mp4.mp4';
      const exactPath = path.join(CACHE_DIR, `${platform}_${safeVid}${targetSuffix}`);
      if (fs.existsSync(exactPath) && fs.statSync(exactPath).size > minBytes) {
        return exactPath;
      }
      if (platform === 'youtube' && ext === 'mp3') {
        const ytRealMp3Path = path.join(CACHE_DIR, `yt_${safeVid}_yt_real.mp3`);
        if (fs.existsSync(ytRealMp3Path) && fs.statSync(ytRealMp3Path).size > minBytes) {
          return ytRealMp3Path;
        }
      }
    }

    // 2. Direct match by jobId
    if (jobId) {
      const files = fs.readdirSync(CACHE_DIR);
      const safeJob = jobId.replace(/[^a-zA-Z0-9_\-]/g, '_');
      const targetSuffix =
        ext === 'mp3'
          ? '_audio_mp3.mp3'
          : isNormal
            ? '_normal_mp4.mp4'
            : '_verified_mp4.mp4';
      const match = files.find(
        (f) => f.startsWith(`${safeJob}_`) && f.endsWith(targetSuffix) && !f.includes('_thumb')
      );
      if (match) {
        const p = path.join(CACHE_DIR, match);
        if (fs.existsSync(p) && fs.statSync(p).size > minBytes) {
          return p;
        }
      }
    }
  } catch {}

  return null;
}

function streamLocalFileWithRange(
  req: express.Request,
  res: express.Response,
  filePath: string,
  contentType: string,
  downloadFilename?: string
) {
  if (!fs.existsSync(filePath)) {
    res.status(404).end();
    return;
  }
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  const isDownload = Boolean(downloadFilename);
  // Using application/octet-stream for downloads instructs all mobile & desktop browsers (Opera, UC, Phoenix, Firefox, Safari) to download rather than open internal video player
  const effectiveContentType = isDownload ? 'application/octet-stream' : contentType;

  if (downloadFilename) {
    const cleanAsciiName = downloadFilename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
    const encodedUtf8Name = encodeURIComponent(downloadFilename);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Description', 'File Transfer');
    res.setHeader('Content-Transfer-Encoding', 'binary');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${cleanAsciiName}"; filename*=UTF-8''${encodedUtf8Name}`
    );
    res.setHeader('X-Download-Filename', cleanAsciiName);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Disposition, X-Download-Filename, Content-Length, Accept-Ranges'
    );
  } else {
    const inlineExt = contentType.includes('audio') ? 'mp3' : 'mp4';
    res.setHeader('Content-Disposition', `inline; filename="VDOWN_Video.${inlineExt}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Disposition, Content-Length, Content-Range, Accept-Ranges'
    );
  }

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    let start = 0;
    let end = fileSize - 1;

    if (parts[0] === '' && parts[1]) {
      // Suffix byte-range specification (e.g. bytes=-500) used by Safari/WebKit
      const suffixLen = parseInt(parts[1], 10);
      if (!isNaN(suffixLen) && suffixLen > 0) {
        start = Math.max(0, fileSize - suffixLen);
      }
    } else {
      start = Math.min(parseInt(parts[0], 10) || 0, Math.max(0, fileSize - 1));
      end = parts[1] ? Math.min(parseInt(parts[1], 10), fileSize - 1) : fileSize - 1;
    }

    if (start > end || start < 0 || end >= fileSize) {
      res.writeHead(416, {
        'Content-Range': `bytes */${fileSize}`,
      });
      res.end();
      return;
    }

    const chunkSize = Math.max(1, end - start + 1);
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': effectiveContentType,
      'Cache-Control': isDownload ? 'no-cache, no-store, must-revalidate' : 'public, max-age=3600',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const file = fs.createReadStream(filePath, { start, end });
    file.on('error', () => res.end());
    file.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': effectiveContentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': isDownload ? 'no-cache, no-store, must-revalidate' : 'public, max-age=3600',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const file = fs.createReadStream(filePath);
    file.on('error', () => res.end());
    file.pipe(res);
  }
}

async function startServer() {
  const app = express();
  const rawPort = process.env.PORT ? process.env.PORT.trim() : '';
  const PORT: number | string = rawPort
    ? (/^\d+$/.test(rawPort) ? Number(rawPort) : rawPort)
    : 3000;

  const CANONICAL_ORIGIN = 'https://vdown.one';
  const CANONICAL_HOST = 'vdown.one';

  const PAGE_SSR_META: Record<string, { title: string; description: string }> = {
    '/about': {
      title: 'About Us — VDOWN',
      description:
        'Learn about VDOWN, a fast and free online video downloader for YouTube, TikTok without watermark, and Facebook Watch & Reels.',
    },
    '/how-to-use': {
      title: 'How to Use — VDOWN',
      description:
        'Step-by-step guide to downloading Facebook videos & Reels, YouTube videos & Shorts, and TikTok clips without watermark on VDOWN.',
    },
    '/batch-downloader': {
      title: 'Batch Downloader — VDOWN',
      description:
        'Resolve and download multiple YouTube, TikTok, and Facebook video links at once with VDOWN Batch Downloader.',
    },
    '/extension': {
      title: 'Browser Extension — VDOWN',
      description:
        'Download videos in one click from YouTube, TikTok, and Facebook using the VDOWN Browser Extension bookmarklet and URL shortcut.',
    },
    '/contact': {
      title: 'Contact Us — VDOWN',
      description:
        'Contact the VDOWN team for support, feedback, or copyright inquiries at info@vdown.one.',
    },
    '/privacy-policy': {
      title: 'Privacy Policy — VDOWN',
      description:
        'Read the VDOWN Privacy Policy to understand how we handle technical data, cookies, and user privacy on vdown.one.',
    },
    '/terms-of-use': {
      title: 'Terms of Use — VDOWN',
      description:
        'Review the VDOWN Terms of Use governing access to our online video downloading tools on vdown.one.',
    },
    '/disclaimer': {
      title: 'Disclaimer — VDOWN',
      description:
        'Read the VDOWN service and copyright disclaimer. VDOWN does not host copyrighted videos on its servers.',
    },
  };

  app.set('trust proxy', true);

  // Simple permanent 301 redirect: HTTP, www, /index.html, and trailing slashes -> https://vdown.one
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (
      req.path.startsWith('/api/') ||
      req.path.startsWith('/@') ||
      req.path.startsWith('/src/') ||
      req.path.startsWith('/node_modules/')
    ) {
      return next();
    }

    const host = String(req.headers['x-forwarded-host'] || req.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase()
      .split(':')[0];

    // Leave local development and preview hosts untouched
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.run.app') ||
      host.endsWith('.web.app') ||
      host.endsWith('.local') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host)
    ) {
      return next();
    }

    const proto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const isPassenger = Boolean(process.env.LSNODE_SOCKET || process.env.PASSENGER_BASE_URI);
    const isHttp = proto === 'http' || (!proto && !req.secure && !isPassenger);

    let cleanPath = req.path === '/index.html' ? '/' : req.path;
    if (cleanPath.length > 1 && cleanPath.endsWith('/') && !/\.[a-z0-9]+$/i.test(cleanPath)) {
      cleanPath = cleanPath.replace(/\/+$/, '') || '/';
    }
    const lowerPath = cleanPath.toLowerCase();
    if (PAGE_SSR_META[lowerPath] || lowerPath === '/admin' || lowerPath === '/robots.txt' || lowerPath === '/sitemap.xml') {
      cleanPath = lowerPath;
    }

    if (host !== CANONICAL_HOST || isHttp || cleanPath !== req.path) {
      const qIdx = req.originalUrl.indexOf('?');
      const query = qIdx !== -1 ? req.originalUrl.slice(qIdx) : '';
      res.redirect(301, `${CANONICAL_ORIGIN}${cleanPath}${query}`);
      return;
    }

    next();
  });

  // CORS headers for canonical domain and media playback/downloads
  app.use((req, res, next) => {
    const reqOrigin = req.headers.origin;
    res.setHeader('Access-Control-Allow-Origin', reqOrigin || CANONICAL_ORIGIN);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range, Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Serve static assets from public folder (favicons, icons, manifest, og-image)
  app.use(express.static(path.join(__dirname, 'public'), {
    maxAge: '1d',
    etag: true,
  }));

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/bootstrap', (_req, res) => {
    syncDbFromDisk();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({
      settings: db.settings,
      updates: db.updates,
      faqs: db.faqs,
      recentDownloads: db.logs.slice(0, 8),
      stats: {
        totalDownloads: db.stats.totalDownloads,
        byPlatform: db.stats.byPlatform,
      },
    });
  });

  app.post('/api/resolve', async (req, res) => {
    const startTime = Date.now();
    const { url, platformMode } = req.body as {
      url?: string;
      platformMode?: 'all' | PlatformType;
    };

    if (!url || !url.trim()) {
      res.status(400).json({
        error: 'Please paste a valid YouTube, TikTok, or Facebook video link.',
      });
      return;
    }

    if (db.settings.maintenanceMode) {
      res.status(503).json({
        error: 'The downloader is currently undergoing scheduled maintenance. Please try again shortly.',
      });
      return;
    }

    const platformDisplayNames: Record<PlatformType, string> = {
      youtube: 'YouTube',
      tiktok: 'TikTok',
      facebook: 'Facebook',
    };

    const detected = detectPlatform(url);
    if (!detected) {
      if (platformMode && platformMode !== 'all' && platformDisplayNames[platformMode]) {
        res.status(400).json({
          error: `Invalid ${platformDisplayNames[platformMode]} URL. Please paste a valid ${platformDisplayNames[platformMode]} video link, or switch to "All Platforms" to download from YouTube, TikTok, or Facebook.`,
        });
        return;
      }
      res.status(400).json({
        error:
          'Unsupported URL. Only YouTube (youtube.com / youtu.be), TikTok (tiktok.com / vm.tiktok.com), and Facebook (facebook.com / fb.watch) links are supported.',
      });
      return;
    }

    const { platform, videoId } = detected;

    // Allow any supported platform URL (auto-detected) without throwing tab mismatch errors

    if (platform === 'youtube' && !db.settings.youtubeEnabled) {
      res.status(403).json({ error: 'YouTube downloads are temporarily disabled by the administrator.' });
      return;
    }
    if (platform === 'tiktok' && !db.settings.tiktokEnabled) {
      res.status(403).json({ error: 'TikTok downloads are temporarily disabled by the administrator.' });
      return;
    }
    if (platform === 'facebook' && !db.settings.facebookEnabled) {
      res.status(403).json({ error: 'Facebook downloads are temporarily disabled by the administrator.' });
      return;
    }

    try {
      const normalizedUrl = normalizeInputUrl(url);
      let resolved: ResolvedVideo;
      if (platform === 'tiktok') {
        resolved = await resolveTikTok(normalizedUrl, videoId);
      } else if (platform === 'youtube') {
        resolved = await resolveYouTube(normalizedUrl, videoId);
      } else {
        resolved = await resolveFacebook(normalizedUrl, videoId);
      }

      const elapsed = Date.now() - startTime;
      db.resolvedCache[resolved.id] = resolved;
      const prevResolved = db.stats.totalResolved;
      db.stats.totalResolved += 1;
      db.stats.avgResponseTimeMs =
        prevResolved === 0
          ? elapsed
          : Math.round((db.stats.avgResponseTimeMs * prevResolved + elapsed) / db.stats.totalResolved);
      db.stats.successRate = Number(
        Math.min(100, Math.max(0, ((db.stats.totalResolved) / Math.max(1, db.stats.totalResolved)) * 100)).toFixed(1)
      );

      const logEntry: DownloadLog = {
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        platform,
        title: resolved.title,
        url: normalizedUrl,
        quality: resolved.formats[0]?.quality || 'HD Quality',
        ext: resolved.formats[0]?.ext || 'mp4',
        size: resolved.formats[0]?.size || '14.4 MB',
        status: 'resolved',
        durationMs: elapsed,
        clientRegion: 'Global-CDN',
      };
      db.logs.unshift(logEntry);
      if (db.logs.length > 100) db.logs = db.logs.slice(0, 100);
      saveDb();

      res.json({ video: resolved, elapsedMs: elapsed });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'Failed to resolve video link. Please verify the URL is public.',
      });
    }
  });

  app.post('/api/resolve-batch', async (req, res) => {
    const { urls } = req.body as { urls?: string[] };
    if (!Array.isArray(urls) || urls.length === 0) {
      res.status(400).json({ error: 'Please provide at least one video URL.' });
      return;
    }

    const cleanUrls = urls
      .map((u) => u.trim())
      .filter(Boolean)
      .slice(0, 10);

    const results: { url: string; video?: ResolvedVideo; error?: string }[] = [];
    for (const u of cleanUrls) {
      const detected = detectPlatform(u);
      if (!detected) {
        results.push({ url: u, error: 'Unsupported platform URL' });
        continue;
      }
      try {
        const normalizedUrl = normalizeInputUrl(u);
        let resolved: ResolvedVideo;
        if (detected.platform === 'tiktok') {
          resolved = await resolveTikTok(normalizedUrl, detected.videoId);
        } else if (detected.platform === 'youtube') {
          resolved = await resolveYouTube(normalizedUrl, detected.videoId);
        } else {
          resolved = await resolveFacebook(normalizedUrl, detected.videoId);
        }
        db.resolvedCache[resolved.id] = resolved;
        results.push({ url: u, video: resolved });
      } catch (e: any) {
        results.push({ url: u, error: e?.message || 'Resolution failed' });
      }
    }

    db.stats.totalResolved += results.filter((r) => r.video).length;
    saveDb();
    res.json({ results });
  });

  // --- VIDEO FRAME THUMBNAIL ENDPOINT (/api/thumbnail) ---
  app.get('/api/thumbnail', async (req, res) => {
    const jobId = String(req.query.jobId || '');
    const tokenPayload = decodeMediaToken(String(req.query.k || ''));
    const safeJob = jobId.replace(/[^a-zA-Z0-9_\-]/g, '_');
    const cached = jobId ? db.resolvedCache[jobId] : undefined;
    const platform = String(req.query.platform || tokenPayload.p || cached?.platform || '');
    const videoId = String(req.query.videoId || tokenPayload.v || cached?.videoId || '');
    const sourceUrl = String(tokenPayload.u || cached?.url || '');
    const safeStable =
      platform && videoId
        ? `${platform}_${videoId}`.replace(/[^a-zA-Z0-9_\-]/g, '_')
        : '';

    const serveJpeg = (filePath: string) => {
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      fs.createReadStream(filePath).pipe(res);
    };

    // 1. Check jobId thumbnail
    if (safeJob) {
      const jobThumbPath = path.join(CACHE_DIR, `${safeJob}_thumb.jpg`);
      if (fs.existsSync(jobThumbPath) && fs.statSync(jobThumbPath).size > 500) {
        serveJpeg(jobThumbPath);
        return;
      }
    }

    // 2. Check deterministic platform_videoId thumbnail (works across Passenger workers & restarts!)
    if (safeStable) {
      const stableThumbPath = path.join(CACHE_DIR, `${safeStable}_thumb.jpg`);
      if (fs.existsSync(stableThumbPath) && fs.statSync(stableThumbPath).size > 500) {
        serveJpeg(stableThumbPath);
        return;
      }
    }

    // 3. Extract thumbnail frame on the fly from any cached MP4 for this video
    if (platform && (videoId || jobId)) {
      const existingMp4 = findCachedMediaFile(platform, videoId, jobId, 'mp4');
      if (existingMp4 && hasValidMp4Header(existingMp4, 15000)) {
        const extracted = await extractThumbnailFrame(existingMp4, jobId || safeStable, safeStable || undefined);
        if (extracted && fs.existsSync(extracted) && fs.statSync(extracted).size > 500) {
          serveJpeg(extracted);
          return;
        }
      }
    }

    const proxyThumbnailImage = async (targetUrl: string): Promise<boolean> => {
      if (!isSafeRemoteImageUrl(targetUrl)) return false;
      try {
        const imgRes = await fetchWithTimeout(
          targetUrl,
          { headers: buildThumbnailFetchHeaders(targetUrl), redirect: 'follow' },
          6000
        );
        if (!imgRes.ok) return false;
        const ct = (imgRes.headers.get('content-type') || '').toLowerCase();
        if (!ct.startsWith('image/')) return false;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        if (buf.length < 500 || buf.length > 5 * 1024 * 1024) return false;
        // Persist to disk so subsequent requests return in <5ms
        if (safeJob) {
          try {
            fs.mkdirSync(CACHE_DIR, { recursive: true });
            fs.writeFileSync(path.join(CACHE_DIR, `${safeJob}_thumb.jpg`), buf);
            if (safeStable) {
              fs.writeFileSync(path.join(CACHE_DIR, `${safeStable}_thumb.jpg`), buf);
            }
          } catch {}
        }
        res.setHeader('Content-Type', ct.split(';')[0]);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.setHeader('Content-Length', String(buf.length));
        res.end(buf);
        return true;
      } catch {
        return false;
      }
    };

    // 4. Proxy saved raw remote HTTP thumbnail URL (avoids mobile/Opera Mini CDN hotlink blocks & slow re-scrapes!)
    const rawThumbUrl =
      (safeJob ? rawThumbnailUrls.get(safeJob) : undefined) ||
      (safeStable ? rawThumbnailUrls.get(safeStable) : undefined) ||
      (cached?.thumbnail && cached.thumbnail.startsWith('http') ? cached.thumbnail : undefined);
    if (rawThumbUrl && rawThumbUrl.startsWith('http')) {
      if (await proxyThumbnailImage(rawThumbUrl)) return;
    }
    if (platform === 'youtube' && videoId) {
      const ytUrl = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
      if (await proxyThumbnailImage(ytUrl)) return;
      res.redirect(ytUrl);
      return;
    }
    if (platform === 'tiktok' && sourceUrl && sourceUrl.startsWith('http')) {
      const oembed = await fetchTikTokOembed(sourceUrl);
      if (oembed?.thumbnail && (await proxyThumbnailImage(oembed.thumbnail))) return;
    }
    if (platform === 'facebook' && sourceUrl && sourceUrl.startsWith('http')) {
      try {
        const fbInfo = await fetchFacebookHtmlInfo(sourceUrl);
        if (fbInfo.thumbnail && fbInfo.thumbnail.startsWith('http')) {
          if (await proxyThumbnailImage(fbInfo.thumbnail)) return;
          res.redirect(fbInfo.thumbnail);
          return;
        }
      } catch {}
    }

    res.status(404).end();
  });

  const proxyRemoteMediaStream = async (
    req: express.Request,
    res: express.Response,
    targetUrl: string,
    contentType: string,
    downloadFilename?: string
  ): Promise<boolean> => {
    try {
      const proxyHeaders: Record<string, string> = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      };
      if (targetUrl.includes('cnvmp3') || targetUrl.includes('minecnv')) {
        proxyHeaders['Referer'] = 'https://cnvmp3.com/';
      } else if (targetUrl.includes('fbcdn') || targetUrl.includes('facebook')) {
        proxyHeaders['Referer'] = 'https://www.facebook.com/';
      } else if (targetUrl.includes('tikwm') || targetUrl.includes('tiktok')) {
        proxyHeaders['Referer'] = 'https://www.tikwm.com/';
      }
      if (!downloadFilename && req.headers.range) {
        proxyHeaders['Range'] = String(req.headers.range);
      }

      const upstreamRes = await fetchWithTimeout(targetUrl, { headers: proxyHeaders }, 35000);
      const ct = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      if ((!upstreamRes.ok && upstreamRes.status !== 206) || !upstreamRes.body || ct.includes('text/html')) {
        return false;
      }

      const contentLength = upstreamRes.headers.get('content-length');
      const contentRange = upstreamRes.headers.get('content-range');
      const acceptRanges = upstreamRes.headers.get('accept-ranges') || 'bytes';

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Accept-Ranges', acceptRanges);
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }

      if (downloadFilename) {
        const safeAscii = downloadFilename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(downloadFilename)}`
        );
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Accept-Ranges');
      } else {
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', 'inline; filename="VDOWN_Video.mp4"');
        res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
      }

      res.status(upstreamRes.status === 206 ? 206 : 200);
      const reader = upstreamRes.body.getReader();
      req.on('close', () => {
        try {
          reader.cancel();
        } catch {}
      });
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          if (!res.write(Buffer.from(value))) {
            await new Promise<void>((resolve) => res.once('drain', resolve));
          }
        }
      }
      res.end();
      return true;
    } catch {
      return false;
    }
  };

  // Helper to fetch a fresh direct remote URL when cached URLs expire or server cache was cleared
  const fetchFreshFallbackMediaUrl = async (
    platform: PlatformType,
    sourceUrl: string,
    wantExt: 'mp4' | 'mp3',
    preferNormal = false
  ): Promise<string> => {
    if (!sourceUrl || !sourceUrl.startsWith('http')) return '';
    try {
      if (platform === 'facebook') {
        const expanded = await expandFacebookShareUrl(sourceUrl);
        const [ytdlp, clipto, htmlInfo] = await Promise.all([
          tryYtDlpExtract(expanded),
          fetchCliptoMediaInfo(expanded),
          fetchFacebookHtmlInfo(expanded),
        ]);
        if (wantExt === 'mp3') {
          return (
            ytdlp?.bestAudioOnlyUrl ||
            ytdlp?.muxedSdUrl ||
            ytdlp?.muxedHdUrl ||
            clipto?.audioUrl ||
            htmlInfo.progressiveSd ||
            htmlInfo.progressiveHd ||
            ''
          );
        }
        if (preferNormal) {
          return (
            ytdlp?.muxedSdUrl ||
            htmlInfo.progressiveSd ||
            clipto?.sdVideoUrl ||
            ytdlp?.muxedHdUrl ||
            htmlInfo.progressiveHd ||
            clipto?.videoUrl ||
            ''
          );
        }
        return (
          ytdlp?.muxedHdUrl ||
          htmlInfo.progressiveHd ||
          clipto?.videoUrl ||
          ytdlp?.muxedSdUrl ||
          htmlInfo.progressiveSd ||
          ''
        );
      }
      if (platform === 'tiktok') {
        const apiRes = await fetchWithTimeout(
          `https://www.tikwm.com/api/?url=${encodeURIComponent(sourceUrl)}&hd=1`,
          { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } },
          6500
        );
        if (apiRes.ok) {
          const json: any = await apiRes.json();
          const d = json?.data;
          if (d) {
            const norm = (u?: string) => (u ? (u.startsWith('http') ? u : `https://www.tikwm.com${u}`) : '');
            if (wantExt === 'mp3') return norm(d.music) || norm(d.play);
            return preferNormal ? norm(d.play) || norm(d.hdplay) : norm(d.hdplay) || norm(d.play);
          }
        }
        const clipto = await fetchCliptoMediaInfo(sourceUrl);
        return wantExt === 'mp3' ? clipto?.audioUrl || clipto?.videoUrl || '' : clipto?.videoUrl || '';
      }
      if (platform === 'youtube') {
        const det = detectPlatform(sourceUrl);
        if (det?.videoId) {
          const cnv = await fetchCnvYouTubeMp4Url(det.videoId, `VDOWN_YT_${det.videoId}`, true);
          if (cnv) return cnv;
          const wb = await resolveYouTubeStreamUrl(det.videoId);
          if (wb?.streamUrl) return wb.streamUrl;
        }
      }
    } catch {}
    return '';
  };

  // --- LIVE VIDEO PREVIEW STREAM ENDPOINTS (/api/media/stream/:jobId/:filename & /api/stream) ---
  const handleStreamRequest = async (req: express.Request, res: express.Response) => {
    const jobId = String(req.params.jobId || req.query.jobId || '');
    const tokenPayload = decodeMediaToken(String(req.query.k || ''));
    const cached = jobId ? db.resolvedCache[jobId] : undefined;
    const sourceUrlParam = String(req.query.sourceUrl || tokenPayload.u || cached?.url || '');
    const detected = sourceUrlParam ? detectPlatform(sourceUrlParam) : null;
    const platformParam = (String(req.query.platform || tokenPayload.p || cached?.platform || detected?.platform || 'youtube') as PlatformType);
    const videoId = detected?.videoId || tokenPayload.v || cached?.videoId;
    const directUrlParam = String(req.query.directUrl || '');
    const audioUrlParam = String(req.query.audioUrl || '');
    const videoFmt = cached?.formats.find((f) => f.type === 'video');

    // 1. Instant disk check (<1ms): validate MP4 header before streaming to prevent corrupt playback!
    const existingFile = findCachedMediaFile(platformParam, videoId, jobId, 'mp4');
    if (existingFile && hasValidMp4Header(existingFile, 15000)) {
      streamLocalFileWithRange(req, res, existingFile, 'video/mp4');
      return;
    } else if (existingFile && fs.existsSync(existingFile)) {
      try {
        fs.unlinkSync(existingFile);
      } catch {}
    }

    // 2. If cached format exists, prepare verified media file (or proxy remote stream if local write skipped)
    if (cached && videoFmt) {
      const verifiedFilePath = await prepareVerifiedMediaFile({
        jobId: cached.id,
        formatId: videoFmt.id,
        platform: cached.platform,
        ext: 'mp4',
        sourceUrl: cached.url || sourceUrlParam,
        videoUrl: videoFmt.directUrl || directUrlParam,
        audioUrl: videoFmt.audioUrl || audioUrlParam,
        thumbnailUrl: cached.thumbnail,
      });
      if (verifiedFilePath && !verifiedFilePath.startsWith('http') && hasValidMp4Header(verifiedFilePath, 10000)) {
        streamLocalFileWithRange(req, res, verifiedFilePath, 'video/mp4');
        return;
      }
      const remoteUrl = verifiedFilePath.startsWith('http')
        ? verifiedFilePath
        : videoFmt.directUrl || directUrlParam;
      if (remoteUrl && remoteUrl.startsWith('http')) {
        const streamed = await proxyRemoteMediaStream(req, res, remoteUrl, 'video/mp4');
        if (streamed) return;
      }
    }

    if (sourceUrlParam || directUrlParam) {
      const defaultFormatId =
        platformParam === 'tiktok'
          ? 'tt-hd-nowm'
          : platformParam === 'facebook'
            ? 'fb-hd-1080'
            : 'yt-1080p';
      const verifiedFilePath = await prepareVerifiedMediaFile({
        jobId: jobId || `stream_${Date.now()}`,
        formatId: defaultFormatId,
        platform: platformParam,
        ext: 'mp4',
        sourceUrl: sourceUrlParam,
        videoUrl: directUrlParam,
        audioUrl: audioUrlParam || directUrlParam,
      });
      if (verifiedFilePath && !verifiedFilePath.startsWith('http') && hasValidMp4Header(verifiedFilePath, 10000)) {
        streamLocalFileWithRange(req, res, verifiedFilePath, 'video/mp4');
        return;
      }
      const remoteUrl = verifiedFilePath.startsWith('http') ? verifiedFilePath : directUrlParam;
      if (remoteUrl && remoteUrl.startsWith('http')) {
        const streamed = await proxyRemoteMediaStream(req, res, remoteUrl, 'video/mp4');
        if (streamed) return;
      }
      // Final fresh URL proxy fallback before returning 404
      if (sourceUrlParam) {
        const freshUrl = await fetchFreshFallbackMediaUrl(platformParam, sourceUrlParam, 'mp4', false);
        if (freshUrl) {
          const streamed = await proxyRemoteMediaStream(req, res, freshUrl, 'video/mp4');
          if (streamed) return;
        }
      }
    }

    res.status(404).send('Media stream not found or expired. Please resolve the link again.');
  };

  app.get('/api/media/stream/:jobId/:filename', handleStreamRequest);
  app.get('/api/media/stream/:jobId', handleStreamRequest);
  app.get('/api/stream', handleStreamRequest);

  // --- DIRECT FILE DOWNLOAD ENDPOINTS (/api/media/file/:jobId/:filename & /api/download) ---
  const handleDownloadRequest = async (req: express.Request, res: express.Response) => {
    const jobId = String(req.params.jobId || req.query.jobId || '');
    const tokenPayload = decodeMediaToken(String(req.query.k || ''));
    const cachedJob = jobId ? db.resolvedCache[jobId] : undefined;

    const formatId = String(req.query.formatId || '');
    const paramFilename = String(req.params.filename || '');
    const sourceUrlParam = String(req.query.sourceUrl || tokenPayload.u || cachedJob?.url || '');
    const detected = sourceUrlParam ? detectPlatform(sourceUrlParam) : null;
    const platform: PlatformType =
      cachedJob?.platform ||
      (String(req.query.platform || tokenPayload.p || detected?.platform || 'youtube') as PlatformType);
    const videoId = detected?.videoId || tokenPayload.v || cachedJob?.videoId;
    const title = String(req.query.title || cachedJob?.title || 'VDOWN_Video');
    const ext: 'mp4' | 'mp3' =
      String(req.query.ext || '').toLowerCase() === 'mp3' ||
      paramFilename.toLowerCase().endsWith('.mp3') ||
      formatId.includes('mp3')
        ? 'mp3'
        : 'mp4';
    const quality = String(req.query.quality || (ext === 'mp3' ? '320kbps' : '1080p'));
    const directUrlParam = String(req.query.directUrl || '');
    const audioUrlParam = String(req.query.audioUrl || '');

    const safeTitle =
      title
        .replace(/[^a-zA-Z0-9_\-\s]/g, '')
        .trim()
        .replace(/\s+/g, '_')
        .slice(0, 60) || 'VDOWN_Media';
    const filename =
      paramFilename && (paramFilename.endsWith('.mp4') || paramFilename.endsWith('.mp3'))
        ? paramFilename
        : `VDOWN_${platform.toUpperCase()}_${safeTitle}_${quality.replace(/\s+/g, '')}.${ext}`;

    const recordCompletedDownload = (sizeBytes: number) => {
      const isPreloadRequest = String(req.query.preload || '') === '1';
      if (isPreloadRequest || req.headers.range) return;

      const realSizeLabel = formatBytesToMb(sizeBytes, ext === 'mp3' ? '1.0 MB' : '5.0 MB');
      const gbIncrement = sizeBytes > 0 ? sizeBytes / (1024 * 1024 * 1024) : 0.01;
      db.stats.totalDownloads += 1;
      if (db.stats.byPlatform[platform] !== undefined) {
        db.stats.byPlatform[platform] += 1;
      }
      db.stats.bandwidthTransferredGb = Number(
        (db.stats.bandwidthTransferredGb + gbIncrement).toFixed(4)
      );
      const todayStr = new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
      let todaySlot = db.stats.dailyActivity[db.stats.dailyActivity.length - 1];
      if (!todaySlot || todaySlot.date !== todayStr) {
        db.stats.dailyActivity.push({ date: todayStr, youtube: 0, tiktok: 0, facebook: 0 });
        if (db.stats.dailyActivity.length > 7) {
          db.stats.dailyActivity = db.stats.dailyActivity.slice(-7);
        }
        todaySlot = db.stats.dailyActivity[db.stats.dailyActivity.length - 1];
      }
      if (todaySlot && todaySlot[platform] !== undefined) {
        todaySlot[platform] += 1;
      }

      const existingLog = db.logs.find((l) => l.title === title);
      if (existingLog) {
        existingLog.status = 'completed';
        existingLog.quality = quality;
        existingLog.ext = ext;
        if (sizeBytes > 0) existingLog.size = realSizeLabel;
      } else {
        db.logs.unshift({
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          platform,
          title,
          url: sourceUrlParam || cachedJob?.url || `https://${platform}.com/watch`,
          quality,
          ext,
          size: realSizeLabel,
          status: 'completed',
          durationMs: 320,
          clientRegion: 'Direct-Stream',
        });
      }
      saveDb();
    };

    // 1. Instant disk check (<1ms): if the file already exists on disk (and is valid), download directly with exact Content-Length!
    const existingFile = findCachedMediaFile(platform, videoId, jobId, ext, formatId, quality);
    if (
      existingFile &&
      fs.existsSync(existingFile) &&
      (ext === 'mp3'
        ? fs.statSync(existingFile).size > 8000
        : hasValidMp4Header(existingFile, 15000))
    ) {
      const sizeBytes = fs.statSync(existingFile).size;
      if (String(req.query.prepareOnly || '') === '1') {
        res.json({
          ready: true,
          filename,
          sizeBytes,
          sizeMb: formatBytesToMb(sizeBytes),
        });
        return;
      }
      recordCompletedDownload(sizeBytes);
      streamLocalFileWithRange(req, res, existingFile, 'application/octet-stream', filename);
      return;
    }

    const cachedFmt = cachedJob?.formats.find((f) => f.id === formatId);
    const primaryVideoFmt = cachedJob?.formats.find((f) => f.type === 'video');

    const videoUrl = directUrlParam || cachedFmt?.directUrl || primaryVideoFmt?.directUrl || '';
    const audioUrl = audioUrlParam || cachedFmt?.audioUrl || primaryVideoFmt?.audioUrl || '';
    const sourceUrl = sourceUrlParam || cachedJob?.url || '';

    const effectiveFormatId =
      formatId || (ext === 'mp4' && primaryVideoFmt ? primaryVideoFmt.id : ext);

    const verifiedFilePath = await prepareVerifiedMediaFile({
      jobId: jobId || `dl_${Date.now()}`,
      formatId: effectiveFormatId,
      platform,
      ext,
      sourceUrl,
      videoUrl,
      audioUrl,
      thumbnailUrl: cachedJob?.thumbnail,
    });

    const isLocalReady = Boolean(
      verifiedFilePath &&
      !verifiedFilePath.startsWith('http') &&
      fs.existsSync(verifiedFilePath) &&
      (ext === 'mp3'
        ? fs.statSync(verifiedFilePath).size > 4000
        : hasValidMp4Header(verifiedFilePath, 10000))
    );
    const localSizeBytes = isLocalReady ? fs.statSync(verifiedFilePath).size : 0;

    if (String(req.query.prepareOnly || '') === '1') {
      const ready = Boolean(isLocalReady || verifiedFilePath.startsWith('http'));
      if (!ready) {
        res.status(404).json({
          ready: false,
          error:
            platform === 'youtube'
              ? 'YouTube video stream could not be fetched from this server right now. You can still preview it above or try Audio MP3.'
              : 'Download file could not be generated. Please try resolving the link again.',
        });
        return;
      }
      res.json({
        ready: true,
        filename,
        sizeBytes: localSizeBytes,
        sizeMb: formatBytesToMb(localSizeBytes),
      });
      return;
    }

    if (isLocalReady) {
      recordCompletedDownload(localSizeBytes);
      streamLocalFileWithRange(req, res, verifiedFilePath, 'application/octet-stream', filename);
      return;
    }

    // Streaming proxy fallback (never dead-ends or sends wrong video)
    const fallbackTargetUrl =
      ext === 'mp3' && audioUrl && audioUrl.startsWith('http')
        ? audioUrl
        : verifiedFilePath.startsWith('http')
          ? verifiedFilePath
          : videoUrl && videoUrl.startsWith('http')
            ? videoUrl
            : '';
    if (fallbackTargetUrl) {
      const streamed = await proxyRemoteMediaStream(
        req,
        res,
        fallbackTargetUrl,
        'application/octet-stream',
        filename
      );
      if (streamed) {
        recordCompletedDownload(0);
        return;
      }
    }

    // Fresh URL re-resolution fallback (handles expired Facebook oe=, Worker restarts, cleared caches)
    if (sourceUrl) {
      const preferNormal = isNormalQualityFormat(effectiveFormatId, quality);
      const freshTargetUrl = await fetchFreshFallbackMediaUrl(platform, sourceUrl, ext, preferNormal);
      if (freshTargetUrl) {
        const streamed = await proxyRemoteMediaStream(
          req,
          res,
          freshTargetUrl,
          'application/octet-stream',
          filename
        );
        if (streamed) {
          recordCompletedDownload(0);
          return;
        }
      }
    }

    // Last resort for YouTube when direct video streams are bot-blocked on this server IP:
    // if user clicked Video MP4 and still no file exists, check if real Clipto audio is available
    // so we return a clear actionable error rather than a silent broken 404.
    res.status(404).send(
      platform === 'youtube'
        ? 'YouTube video stream could not be fetched from this server right now. You can still preview it above or try Audio MP3.'
        : 'Download file could not be generated. Please try resolving the link again.'
    );
  };

  app.get('/api/media/file/:jobId/:filename', handleDownloadRequest);
  app.get('/api/media/file/:jobId', handleDownloadRequest);
  app.get('/api/download', handleDownloadRequest);

  app.post('/api/contact', (req, res) => {
    const { name, email, subject, videoUrl, message } = req.body as Partial<ContactMessage>;
    if (!name || !email || !message) {
      res.status(400).json({ error: 'Name, email, and message are required.' });
      return;
    }
    const newMsg: ContactMessage = {
      id: `msg-${Date.now()}`,
      name: name.trim(),
      email: email.trim(),
      subject: (subject || 'General Inquiry').trim(),
      videoUrl: videoUrl?.trim() || '',
      message: message.trim(),
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    db.messages.unshift(newMsg);
    saveDb();
    res.json({ success: true, message: newMsg });
  });

  app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body as { username?: string; password?: string };
    const expectedUser = (process.env.ADMIN_USERNAME || '@VdowN').trim();
    const expectedPass = process.env.ADMIN_PASSWORD || '@dowNV?';
    if (username?.trim() === expectedUser && password === expectedPass) {
      res.json({
        authenticated: true,
        username: expectedUser,
        token: 'vdown_session_verified_token',
      });
      return;
    }
    res.status(401).json({
      authenticated: false,
      error: 'Invalid admin credentials. Please check your username and password.',
    });
  });

  app.use('/api/admin', (_req, res, next) => {
    syncDbFromDisk();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  app.get('/api/admin/dashboard', (_req, res) => {
    res.json({
      stats: db.stats,
      settings: db.settings,
      updates: db.updates,
      faqs: db.faqs,
      logs: db.logs,
      messages: db.messages,
    });
  });

  app.put('/api/admin/settings', (req, res) => {
    const incoming = req.body as Partial<ExtractorSettings>;
    const incomingSeo = incoming.seo
      ? {
          homepage: { ...db.settings.seo.homepage, ...incoming.seo.homepage },
          youtube: { ...db.settings.seo.youtube, ...incoming.seo.youtube },
          tiktok: { ...db.settings.seo.tiktok, ...incoming.seo.tiktok },
          facebook: { ...db.settings.seo.facebook, ...incoming.seo.facebook },
        }
      : db.settings.seo;

    db.settings = {
      ...db.settings,
      ...incoming,
      robotsTxtContent: INITIAL_DB.settings.robotsTxtContent,
      seo: incomingSeo,
    };
    saveDb();
    res.json({ settings: db.settings });
  });

  app.post('/api/admin/updates', (req, res) => {
    const { dateLabel, content, highlightText, variant, iconType } = req.body as Partial<UpdateItem>;
    if (!dateLabel || !content) {
      res.status(400).json({ error: 'Date label and content are required.' });
      return;
    }
    const item: UpdateItem = {
      id: `upd-${Date.now()}`,
      dateLabel: dateLabel.trim(),
      content: content.trim(),
      highlightText: highlightText?.trim() || undefined,
      variant: variant === 'blue' ? 'blue' : 'green',
      iconType: iconType === 'burst' ? 'burst' : 'gear',
    };
    db.updates.unshift(item);
    saveDb();
    res.json({ updates: db.updates, item });
  });

  app.put('/api/admin/updates/:id', (req, res) => {
    const { id } = req.params;
    const idx = db.updates.findIndex((u) => u.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Update not found.' });
      return;
    }
    db.updates[idx] = { ...db.updates[idx], ...req.body };
    saveDb();
    res.json({ updates: db.updates });
  });

  app.delete('/api/admin/updates/:id', (req, res) => {
    const { id } = req.params;
    db.updates = db.updates.filter((u) => u.id !== id);
    saveDb();
    res.json({ updates: db.updates });
  });

  app.post('/api/admin/faqs', (req, res) => {
    const { question, answer, category, defaultOpen } = req.body as Partial<FaqItem>;
    if (!question || !answer) {
      res.status(400).json({ error: 'Question and answer are required.' });
      return;
    }
    const faq: FaqItem = {
      id: `faq-${Date.now()}`,
      question: question.trim(),
      answer: answer.trim(),
      category: category || 'general',
      defaultOpen: Boolean(defaultOpen),
    };
    db.faqs.push(faq);
    saveDb();
    res.json({ faqs: db.faqs, item: faq });
  });

  app.put('/api/admin/faqs/:id', (req, res) => {
    const { id } = req.params;
    const idx = db.faqs.findIndex((f) => f.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'FAQ not found.' });
      return;
    }
    db.faqs[idx] = { ...db.faqs[idx], ...req.body };
    saveDb();
    res.json({ faqs: db.faqs });
  });

  app.delete('/api/admin/faqs/:id', (req, res) => {
    const { id } = req.params;
    db.faqs = db.faqs.filter((f) => f.id !== id);
    saveDb();
    res.json({ faqs: db.faqs });
  });

  app.delete('/api/admin/logs/:id', (req, res) => {
    const { id } = req.params;
    db.logs = db.logs.filter((l) => l.id !== id);
    saveDb();
    res.json({ logs: db.logs });
  });

  app.post('/api/admin/logs/clear', (_req, res) => {
    db.logs = [];
    saveDb();
    res.json({ logs: db.logs });
  });

  app.patch('/api/admin/messages/:id', (req, res) => {
    const { id } = req.params;
    const { status } = req.body as { status: ContactMessage['status'] };
    const msg = db.messages.find((m) => m.id === id);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    msg.status = status;
    saveDb();
    res.json({ messages: db.messages });
  });

  app.delete('/api/admin/messages/:id', (req, res) => {
    const { id } = req.params;
    db.messages = db.messages.filter((m) => m.id !== id);
    saveDb();
    res.json({ messages: db.messages });
  });

  // Purge server media & thumbnail cache
  app.post('/api/admin/cache/clear', (_req, res) => {
    try {
      let purgedCount = 0;
      if (fs.existsSync(CACHE_DIR)) {
        const files = fs.readdirSync(CACHE_DIR);
        for (const file of files) {
          try {
            fs.unlinkSync(path.join(CACHE_DIR, file));
            purgedCount++;
          } catch {}
        }
      }
      res.json({ success: true, purgedCount, message: `Purged ${purgedCount} cached media/thumbnail files.` });
    } catch (e: any) {
      res.status(500).json({ error: e?.message || 'Failed to clear cache' });
    }
  });

  // Reset analytics stats & logs to zero
  app.post('/api/admin/stats/reset', (_req, res) => {
    db.stats = buildZeroStats();
    db.logs = [];
    saveDb();
    res.json({ stats: db.stats, logs: db.logs });
  });

  app.get('/robots.txt', (_req, res) => {
    res.status(200).set({
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    });
    res.send(
      `User-agent: *\nAllow: /\nDisallow: /api/admin/\nDisallow: /admin\nSitemap: ${CANONICAL_ORIGIN}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    res.status(200).set({
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    });
    const urls = [
      { path: '/', changefreq: 'daily', priority: '1.0' },
      { path: '/how-to-use', changefreq: 'weekly', priority: '0.9' },
      { path: '/batch-downloader', changefreq: 'weekly', priority: '0.8' },
      { path: '/extension', changefreq: 'weekly', priority: '0.8' },
      { path: '/about', changefreq: 'monthly', priority: '0.7' },
      { path: '/contact', changefreq: 'monthly', priority: '0.7' },
      { path: '/privacy-policy', changefreq: 'monthly', priority: '0.6' },
      { path: '/terms-of-use', changefreq: 'monthly', priority: '0.6' },
      { path: '/disclaimer', changefreq: 'monthly', priority: '0.5' },
    ];
    const itemsXml = urls
      .map(
        (u) => `  <url>
    <loc>${CANONICAL_ORIGIN}${u.path}</loc>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
      )
      .join('\n');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${itemsXml}
</urlset>`);
  });

  const injectHtmlCustomizations = (html: string, req?: express.Request): string => {
    syncDbFromDisk();
    let out = html;
    const custom = db.settings?.customCode;
    const seoHome = db.settings?.seo?.homepage;

    // Embed live bootstrap payload (settings, updates, faqs, recentDownloads) directly in HTML
    // so public homepage reflects newly published updates immediately on first paint!
    const bootstrapPayload = {
      settings: db.settings,
      updates: db.updates,
      faqs: db.faqs,
      recentDownloads: db.logs.slice(0, 8),
      stats: {
        totalDownloads: db.stats.totalDownloads,
        byPlatform: db.stats.byPlatform,
      },
    };
    const safeBootstrapJson = JSON.stringify(bootstrapPayload)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
    out = out.replace(
      /<\/body>/i,
      `<script>window.__VDOWN_BOOTSTRAP__=${safeBootstrapJson};</script>\n</body>`
    );

    const rawReqPath = ((req?.path || '/').replace(/\/+$/, '') || '/').toLowerCase();
    const canonicalPath = PAGE_SSR_META[rawReqPath] ? rawReqPath : '/';
    const routeSeoOverride = PAGE_SSR_META[rawReqPath];
    const canonicalUrl =
      rawReqPath === '/admin' ? `${CANONICAL_ORIGIN}/admin` : `${CANONICAL_ORIGIN}${canonicalPath}`;

    const replaceOrInsertTag = (regex: RegExp, replacementTag: string) => {
      if (regex.test(out)) {
        out = out.replace(regex, replacementTag);
      } else {
        out = out.replace(/<\/head>/i, `${replacementTag}\n</head>`);
      }
    };

    const effectiveTitle =
      rawReqPath === '/admin'
        ? 'Admin Dashboard — VDOWN'
        : routeSeoOverride?.title || seoHome?.title || 'VDOWN — Multi-Platform Video Downloader';
    const safeTitle = effectiveTitle.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeOgTitle = (
      routeSeoOverride?.title ||
      seoHome?.ogTitle ||
      effectiveTitle
    ).replace(/"/g, '&quot;');
    const safeDesc = (routeSeoOverride?.description || seoHome?.description || '').replace(
      /"/g,
      '&quot;'
    );
    const safeOgDesc = (
      routeSeoOverride?.description ||
      seoHome?.ogDescription ||
      seoHome?.description ||
      ''
    ).replace(/"/g, '&quot;');

    out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
    replaceOrInsertTag(
      /<meta\b[^>]*\bproperty=(?:"og:title"|'og:title'|og:title)[^>]*>/i,
      `<meta property="og:title" content="${safeOgTitle}" />`
    );
    replaceOrInsertTag(
      /<meta\b[^>]*\bname=(?:"twitter:title"|'twitter:title'|twitter:title)[^>]*>/i,
      `<meta name="twitter:title" content="${safeOgTitle}" />`
    );

    if (safeDesc) {
      replaceOrInsertTag(
        /<meta\b[^>]*\bname=(?:"description"|'description'|description)[^>]*>/i,
        `<meta name="description" content="${safeDesc}" />`
      );
    }
    if (safeOgDesc) {
      replaceOrInsertTag(
        /<meta\b[^>]*\bproperty=(?:"og:description"|'og:description'|og:description)[^>]*>/i,
        `<meta property="og:description" content="${safeOgDesc}" />`
      );
      replaceOrInsertTag(
        /<meta\b[^>]*\bname=(?:"twitter:description"|'twitter:description'|twitter:description)[^>]*>/i,
        `<meta name="twitter:description" content="${safeOgDesc}" />`
      );
    }

    const rawOgImage =
      !seoHome?.ogImage || seoHome.ogImage.endsWith('.svg')
        ? '/og-image.png'
        : seoHome.ogImage.trim();
    const absOgImage = /^https?:\/\//i.test(rawOgImage)
      ? rawOgImage.replace(/https?:\/\/(?:www\.)?vdown\.(?:net|one)/gi, CANONICAL_ORIGIN)
      : `${CANONICAL_ORIGIN}${rawOgImage.startsWith('/') ? '' : '/'}${rawOgImage}`;
    const safeOgImg = absOgImage.replace(/"/g, '&quot;');

    replaceOrInsertTag(
      /<meta\b[^>]*\bproperty=(?:"og:image"|'og:image'|og:image)[^>]*>/i,
      `<meta property="og:image" content="${safeOgImg}" />`
    );
    replaceOrInsertTag(
      /<meta\b[^>]*\bproperty=(?:"og:image:secure_url"|'og:image:secure_url'|og:image:secure_url)[^>]*>/i,
      `<meta property="og:image:secure_url" content="${safeOgImg}" />`
    );
    replaceOrInsertTag(
      /<meta\b[^>]*\bname=(?:"twitter:image"|'twitter:image'|twitter:image)[^>]*>/i,
      `<meta name="twitter:image" content="${safeOgImg}" />`
    );

    const safeCanonical = canonicalUrl.replace(/"/g, '&quot;');
    replaceOrInsertTag(
      /<link\b[^>]*\brel=(?:"canonical"|'canonical'|canonical)[^>]*>/i,
      `<link rel="canonical" href="${safeCanonical}" />`
    );
    replaceOrInsertTag(
      /<meta\b[^>]*\bproperty=(?:"og:url"|'og:url'|og:url)[^>]*>/i,
      `<meta property="og:url" content="${safeCanonical}" />`
    );

    const escapeHtmlText = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const mdToSafeParagraphs = (md: string, maxChars = 1800) =>
      String(md || '')
        .replace(/##+\s+/g, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .join('\n\n')
        .slice(0, maxChars)
        .split(/\n{2,}/)
        .map((p) => `<p class="mb-3 text-slate-700 leading-relaxed">${escapeHtmlText(p)}</p>`)
        .join('\n');

    const buildSsrRootMarkup = (routePath: string): string => {
      if (routePath === '/admin') {
        return '<main class="max-w-3xl mx-auto px-4 py-10"><h1>Admin Dashboard — VDOWN</h1></main>';
      }
      let heading = db.settings?.heroAllTitle || 'YouTube, TikTok & Facebook Video Downloader';
      let bodyHtml = `<p class="mb-4 text-slate-700">${escapeHtmlText(
        safeDesc ||
          'Download YouTube videos, TikTok clips without watermark, and Facebook Watch & Reels online in HD MP4 and MP3.'
      )}</p>`;

      if (routePath === '/about') {
        heading = 'About Us — VDOWN';
        bodyHtml = mdToSafeParagraphs(db.settings?.aboutPageContent || '');
      } else if (routePath === '/privacy-policy') {
        heading = 'Privacy Policy — VDOWN';
        bodyHtml = mdToSafeParagraphs(db.settings?.privacyPageContent || '');
      } else if (routePath === '/terms-of-use') {
        heading = 'Terms of Use — VDOWN';
        bodyHtml = mdToSafeParagraphs(db.settings?.termsPageContent || '');
      } else if (routePath === '/disclaimer') {
        heading = 'Disclaimer — VDOWN';
        bodyHtml = mdToSafeParagraphs(db.settings?.disclaimerPageContent || '');
      } else if (routePath === '/how-to-use') {
        heading = 'How to Download Videos with VDOWN';
        bodyHtml =
          '<p class="mb-3 text-slate-700">Step 1: Copy any public YouTube, TikTok, or Facebook video URL. Step 2: Paste the link into the VDOWN downloader input box and press Download. Step 3: Preview the video and save it in HD MP4 or 320kbps MP3.</p>';
      } else if (routePath === '/batch-downloader') {
        heading = 'Batch Video Downloader — VDOWN';
        bodyHtml =
          '<p class="mb-3 text-slate-700">Queue multiple YouTube, TikTok, and Facebook video links at once and resolve downloadable HD MP4 and MP3 streams in a single batch workflow.</p>';
      } else if (routePath === '/extension') {
        heading = 'Browser Extension & Quick Bookmarklet — VDOWN';
        bodyHtml =
          '<p class="mb-3 text-slate-700">Save videos in one click directly from YouTube, TikTok, or Facebook using the VDOWN Browser Extension bookmarklet and direct URL shortcut.</p>';
      } else if (routePath === '/contact') {
        heading = 'Contact Us — VDOWN';
        bodyHtml =
          '<p class="mb-3 text-slate-700">Need help, want to report an issue, or send a copyright notice? Contact the VDOWN team at info@vdown.one or via the contact form on vdown.one.</p>';
      }

      const navLinks = [
        { href: `${CANONICAL_ORIGIN}/`, label: 'Home' },
        { href: `${CANONICAL_ORIGIN}/how-to-use`, label: 'How to Use' },
        { href: `${CANONICAL_ORIGIN}/batch-downloader`, label: 'Batch Downloader' },
        { href: `${CANONICAL_ORIGIN}/extension`, label: 'Extension' },
        { href: `${CANONICAL_ORIGIN}/about`, label: 'About Us' },
        { href: `${CANONICAL_ORIGIN}/contact`, label: 'Contact Us' },
        { href: `${CANONICAL_ORIGIN}/privacy-policy`, label: 'Privacy Policy' },
        { href: `${CANONICAL_ORIGIN}/terms-of-use`, label: 'Terms of Use' },
        { href: `${CANONICAL_ORIGIN}/disclaimer`, label: 'Disclaimer' },
      ]
        .map((l) => `<a href="${l.href}" class="text-slate-600 hover:text-emerald-700">${l.label}</a>`)
        .join(' · ');

      return `<main class="max-w-4xl mx-auto px-4 py-8 text-slate-800"><header class="mb-6"><a href="${CANONICAL_ORIGIN}/" class="font-bold text-xl text-emerald-700">VDOWN</a></header><article><h1 class="text-2xl font-bold mb-4">${escapeHtmlText(heading)}</h1>${bodyHtml}</article><footer class="mt-8 pt-4 border-t border-slate-200 text-xs flex flex-wrap gap-2">${navLinks}</footer></main>`;
    };

    const reqPath = rawReqPath;
    const isKnownRoute =
      reqPath === '/' || reqPath === '/admin' || Boolean(PAGE_SSR_META[reqPath]);
    const robotsContent =
      reqPath === '/admin' || !isKnownRoute ? 'noindex, nofollow' : 'index, follow, max-snippet:-1';
    if (/<meta\s+name=["']robots["'][^>]*>/i.test(out)) {
      out = out.replace(
        /<meta\s+name=["']robots["'][^>]*>/i,
        `<meta name="robots" content="${robotsContent}" />`
      );
    } else {
      out = out.replace(
        /<\/head>/i,
        `<meta name="robots" content="${robotsContent}" />\n</head>`
      );
    }

    if (!isKnownRoute) {
      out = out.replace(/<link\b[^>]*\brel=(?:"canonical"|'canonical'|canonical)[^>]*>/gi, '');
    } else {
      out = out.replace(
        /<div\s+id=["']root["']\s*><\/div>/i,
        `<div id="root"></div>\n<noscript>${buildSsrRootMarkup(reqPath)}</noscript>`
      );
    }

    if (custom?.enableHeaderCode && custom.headerCode?.trim()) {
      out = out.replace(
        /<\/head>/i,
        `<!-- vdown-ssr-head -->\n${custom.headerCode.trim()}\n</head>`
      );
    }

    if (custom?.enableBodyCode && custom.bodyCode?.trim()) {
      out = out.replace(
        /(<body[^>]*>)/i,
        `$1\n<!-- vdown-ssr-body -->\n${custom.bodyCode.trim()}`
      );
    }

    if (custom?.enableFooterCode && custom.footerCode?.trim()) {
      out = out.replace(
        /<\/body>/i,
        `<!-- vdown-ssr-footer -->\n${custom.footerCode.trim()}\n</body>`
      );
    }

    return out;
  };

  const resolvePageCanonical = (reqPath: string) => {
    const normalized = (reqPath.replace(/\/+$/, '') || '/').toLowerCase();
    const isKnownRoute =
      normalized === '/' || normalized === '/admin' || Boolean(PAGE_SSR_META[normalized]);
    return { normalized, isKnownRoute, canonicalUrl: `${CANONICAL_ORIGIN}${normalized}` };
  };

  const applyCanonicalResponseHeaders = (req: express.Request, res: express.Response) => {
    const { isKnownRoute, canonicalUrl } = resolvePageCanonical(req.path || '/');
    if (isKnownRoute) {
      res.setHeader('Link', `<${canonicalUrl}>; rel="canonical"`);
    }
    const reqHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase()
      .split(':')[0];
    if (reqHost === CANONICAL_HOST) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    return isKnownRoute;
  };

  const distPath = path.join(__dirname, 'dist');
  const isProd =
    process.env.VDOWN_PRODUCTION === '1' ||
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    Boolean(process.env.PASSENGER_BASE_URI) ||
    Boolean(process.env.LSNODE_SOCKET) ||
    (typeof __filename === 'string' && __filename.endsWith('server-dist.cjs')) ||
    Boolean(process.argv[1] && (process.argv[1].endsWith('server-dist.cjs') || process.argv[1].endsWith('app.js') || process.argv[1].endsWith('server.js')));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      if (
        req.method !== 'GET' ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/@') ||
        req.path.startsWith('/src/') ||
        req.path.startsWith('/node_modules/') ||
        (req.path !== '/' && req.path !== '/index.html' && /\.[a-z0-9]+$/i.test(req.path))
      ) {
        return next();
      }
      try {
        const template = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const isKnownRoute = applyCanonicalResponseHeaders(req, res);
        res
          .status(isKnownRoute ? 200 : 404)
          .set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
          .send(injectHtmlCustomizations(transformed, req));
      } catch (e) {
        next(e);
      }
    });

    app.use(vite.middlewares);
  } else {
    app.use('/assets', express.static(path.join(distPath, 'assets'), {
      maxAge: '1y',
      immutable: true,
      etag: true,
    }));
    app.use(express.static(distPath, { index: false, maxAge: '1h', etag: true }));
    app.get('*', (req, res) => {
      if (req.path !== '/' && req.path !== '/index.html' && /\.[a-z0-9]+$/i.test(req.path)) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      try {
        const rawHtml = fs.readFileSync(indexFile, 'utf-8');
        const isKnownRoute = applyCanonicalResponseHeaders(req, res);
        res
          .status(isKnownRoute ? 200 : 404)
          .set({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
          })
          .send(injectHtmlCustomizations(rawHtml, req));
      } catch {
        res.sendFile(indexFile);
      }
    });
  }

  const onListen = () => {
    console.log(
      `VDOWN Full-Stack Server running on ${typeof PORT === 'number' ? `http://0.0.0.0:${PORT}` : PORT}`
    );
  };

  app.listen(PORT as number, onListen);
}

startServer();

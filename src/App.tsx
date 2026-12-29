/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import {
  HelpCircle,
  MoreVertical,
  Download,
  Info,
  Bell,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Loader2,
  X,
  AlertCircle,
  CheckCircle2,
  Layers,
  History,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import type {
  PlatformType,
  ResolvedVideo,
  VideoFormat,
  UpdateItem,
  FaqItem,
  DownloadLog,
  ExtractorSettings,
} from './types';
import type { ActiveModalType } from './components/SiteModals';
import { VdownLogoIcon } from './components/VdownLogoIcon';
import {
  buildCleanDownloadUrl,
  buildSafeDownloadFilename,
} from './utils/mediaClient';

const VideoResultCard = lazy(() =>
  import('./components/VideoResultCard').then((m) => ({ default: m.VideoResultCard }))
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const SiteModals = lazy(() =>
  import('./components/SiteModals').then((m) => ({ default: m.SiteModals }))
);

const LazyViewFallback = () => (
  <div className="w-full py-10 flex items-center justify-center text-slate-500 gap-2 text-sm">
    <Loader2 className="w-5 h-5 animate-spin text-[#00a950]" />
    <span>Loading...</span>
  </div>
);

type LanguageCode = 'EN' | 'ES' | 'FR' | 'DE';

const TRANSLATIONS: Record<
  LanguageCode,
  {
    howTo: string;
    more: string;
    contactUs: string;
    allTitle: string;
    youtubeTitle: string;
    tiktokTitle: string;
    facebookTitle: string;
    subtitle: string;
    placeholderAll: string;
    placeholderYoutube: string;
    placeholderTiktok: string;
    placeholderFacebook: string;
    downloadBtn: string;
    howToUseBtn: string;
    updatesHeader: string;
    faqHeader: string;
  }
> = {
  EN: {
    howTo: 'How to?',
    more: 'More',
    contactUs: 'Contact us',
    allTitle: 'YouTube, TikTok & Facebook Video Downloader',
    youtubeTitle: 'YouTube Video Downloader',
    tiktokTitle: 'TikTok Video Downloader (Without Watermark)',
    facebookTitle: 'Facebook Video Downloader',
    subtitle: 'Download Videos Online in HD MP4 & MP3',
    placeholderAll: 'Paste YouTube, TikTok, or Facebook Video Link ...',
    placeholderYoutube: 'Paste YouTube Video or Shorts Link ...',
    placeholderTiktok: 'Paste TikTok Video Link (No Watermark) ...',
    placeholderFacebook: 'Paste Facebook Video Link ...',
    downloadBtn: 'Download',
    howToUseBtn: 'How to Use VDOWN',
    updatesHeader: 'Updates',
    faqHeader: 'Frequently Asked Questions',
  },
  ES: {
    howTo: '¿Cómo usar?',
    more: 'Más',
    contactUs: 'Contacto',
    allTitle: 'Descargador de Videos de YouTube, TikTok y Facebook',
    youtubeTitle: 'Descargador de Videos de YouTube HD',
    tiktokTitle: 'Descargador de TikTok Sin Marca de Agua',
    facebookTitle: 'Descargador de Videos de Facebook',
    subtitle: 'Descargar Videos Online en MP4 HD y MP3',
    placeholderAll: 'Pega el enlace de YouTube, TikTok o Facebook ...',
    placeholderYoutube: 'Pega el enlace del video de YouTube ...',
    placeholderTiktok: 'Pega el enlace del video de TikTok ...',
    placeholderFacebook: 'Pega el enlace del video de Facebook ...',
    downloadBtn: 'Descargar',
    howToUseBtn: 'Cómo usar VDOWN',
    updatesHeader: 'Actualizaciones',
    faqHeader: 'Preguntas Frecuentes',
  },
  FR: {
    howTo: 'Comment ?',
    more: 'Plus',
    contactUs: 'Contactez-nous',
    allTitle: 'Téléchargeur Vidéo YouTube, TikTok & Facebook',
    youtubeTitle: 'Téléchargeur Vidéo YouTube HD',
    tiktokTitle: 'Téléchargeur TikTok Sans Filigrane',
    facebookTitle: 'Téléchargeur Vidéo Facebook',
    subtitle: 'Télécharger des vidéos en ligne en MP4 HD et MP3',
    placeholderAll: 'Collez le lien vidéo YouTube, TikTok ou Facebook ...',
    placeholderYoutube: 'Collez le lien vidéo YouTube ...',
    placeholderTiktok: 'Collez le lien vidéo TikTok ...',
    placeholderFacebook: 'Collez le lien vidéo Facebook ...',
    downloadBtn: 'Télécharger',
    howToUseBtn: 'Comment utiliser VDOWN',
    updatesHeader: 'Mises à jour',
    faqHeader: 'Questions Fréquemment Posées',
  },
  DE: {
    howTo: 'Anleitung',
    more: 'Mehr',
    contactUs: 'Kontakt',
    allTitle: 'YouTube, TikTok & Facebook Video Downloader',
    youtubeTitle: 'YouTube Video & Shorts Downloader',
    tiktokTitle: 'TikTok Downloader (Ohne Wasserzeichen)',
    facebookTitle: 'Facebook Video Downloader',
    subtitle: 'Videos online in HD MP4 & MP3 herunterladen',
    placeholderAll: 'YouTube-, TikTok- oder Facebook-Link einfügen ...',
    placeholderYoutube: 'YouTube-Video-Link einfügen ...',
    placeholderTiktok: 'TikTok-Video-Link einfügen ...',
    placeholderFacebook: 'Facebook-Video-Link einfügen ...',
    downloadBtn: 'Download',
    howToUseBtn: 'Wie man VDOWN nutzt',
    updatesHeader: 'Neuigkeiten',
    faqHeader: 'Häufig gestellte Fragen (FAQ)',
  },
};

const DEFAULT_SETTINGS: ExtractorSettings = {
  siteName: 'VDOWN',
  siteTagline: 'Download Videos Online in HD MP4 & MP3',
  brandColor: '#00a950',

  showNavHowTo: true,
  showNavMore: true,
  showNavLanguage: true,
  showNavExtension: true,
  showNavContact: false,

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
- **Third-Party Ownership:** Names, logos, trademarks, and other intellectual property belonging to third-party platforms remain the property of their respective owners. **VDOWN does not claim ownership** of videos or other third-party content accessed through our Services.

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
};

const CANONICAL_ORIGIN = 'https://vdown.one';

const PAGE_CLIENT_META: Record<
  Exclude<ActiveModalType, null | 'admin-login'>,
  { title: string; description: string }
> = {
  about: {
    title: 'About Us — VDOWN',
    description:
      'Learn about VDOWN, a fast and free online video downloader for YouTube, TikTok without watermark, and Facebook Watch & Reels.',
  },
  howto: {
    title: 'How to Use — VDOWN',
    description:
      'Step-by-step guide to downloading Facebook videos & Reels, YouTube videos & Shorts, and TikTok clips without watermark on VDOWN.',
  },
  batch: {
    title: 'Batch Downloader — VDOWN',
    description:
      'Resolve and download multiple YouTube, TikTok, and Facebook video links at once with VDOWN Batch Downloader.',
  },
  extension: {
    title: 'Browser Extension — VDOWN',
    description:
      'Download videos in one click from YouTube, TikTok, and Facebook using the VDOWN Browser Extension bookmarklet and URL shortcut.',
  },
  contact: {
    title: 'Contact Us — VDOWN',
    description:
      'Contact the VDOWN team for support, feedback, or copyright inquiries at info@vdown.one.',
  },
  privacy: {
    title: 'Privacy Policy — VDOWN',
    description:
      'Read the VDOWN Privacy Policy to understand how we handle technical data, cookies, and user privacy on vdown.one.',
  },
  terms: {
    title: 'Terms of Use — VDOWN',
    description:
      'Review the VDOWN Terms of Use governing access to our online video downloading tools on vdown.one.',
  },
  disclaimer: {
    title: 'Disclaimer — VDOWN',
    description:
      'Read the VDOWN service and copyright disclaimer. VDOWN does not host copyrighted videos on its servers.',
  },
};

const PAGE_TO_PATH: Record<Exclude<ActiveModalType, null>, string> = {
  about: '/about',
  contact: '/contact',
  privacy: '/privacy-policy',
  terms: '/terms-of-use',
  disclaimer: '/disclaimer',
  howto: '/how-to-use',
  batch: '/batch-downloader',
  extension: '/extension',
  'admin-login': '/admin',
};

const PATH_TO_PAGE: Record<string, Exclude<ActiveModalType, null>> = {
  '/about': 'about',
  '/contact': 'contact',
  '/privacy-policy': 'privacy',
  '/terms-of-use': 'terms',
  '/disclaimer': 'disclaimer',
  '/how-to-use': 'howto',
  '/batch-downloader': 'batch',
  '/extension': 'extension',
  '/admin': 'admin-login',
};

function resolveRouteFromLocation(isAuthed: boolean): {
  viewMode: 'public' | 'admin';
  activeModal: ActiveModalType;
} {
  try {
    const rawPath = window.location.pathname.replace(/\/+$/, '') || '/';
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash.replace(/^#/, '').toLowerCase();

    if (rawPath === '/admin' || hash === 'admin' || params.get('admin') === '1') {
      return isAuthed
        ? { viewMode: 'admin', activeModal: null }
        : { viewMode: 'public', activeModal: 'admin-login' };
    }

    const byPath = PATH_TO_PAGE[rawPath.toLowerCase()];
    if (byPath) {
      return { viewMode: 'public', activeModal: byPath };
    }

    const byHash = PATH_TO_PAGE[`/${hash}`];
    if (byHash) {
      return { viewMode: 'public', activeModal: byHash };
    }
  } catch {}
  return { viewMode: 'public', activeModal: null };
}

export default function App() {
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() => {
    try {
      return (
        localStorage.getItem('vdown_admin_auth') === 'true' ||
        sessionStorage.getItem('vdown_admin_auth') === 'true'
      );
    } catch {
      return false;
    }
  });
  const initialRoute = resolveRouteFromLocation(isAdminAuthenticated);
  const [viewMode, setViewMode] = useState<'public' | 'admin'>(initialRoute.viewMode);
  const [lang, setLang] = useState<LanguageCode>('EN');
  const [selectedPlatformMode, setSelectedPlatformMode] = useState<
    'all' | PlatformType
  >('facebook');

  // Dropdown states
  const [openDropdown, setOpenDropdown] = useState<
    null | 'howto' | 'more' | 'lang'
  >(null);
  const [activeModal, setActiveModal] = useState<ActiveModalType>(initialRoute.activeModal);

  // Downloader input & resolution states
  const [videoUrl, setVideoUrl] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [resolvedVideo, setResolvedVideo] = useState<ResolvedVideo | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [downloadingFormatId, setDownloadingFormatId] = useState<string | null>(
    null
  );
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [downloadError, setDownloadError] = useState<{ formatId: string; message: string } | null>(null);
  const [completedFormatId, setCompletedFormatId] = useState<string | null>(
    null
  );

  const initialBootstrap = (() => {
    try {
      return (window as any).__VDOWN_BOOTSTRAP__ || null;
    } catch {
      return null;
    }
  })();

  // Public bootstrap data from backend (hydrated immediately from SSR bootstrap + refreshed live)
  const [settings, setSettings] = useState<ExtractorSettings>(() => {
    if (initialBootstrap?.settings) {
      return {
        ...DEFAULT_SETTINGS,
        ...initialBootstrap.settings,
        siteName: (initialBootstrap.settings.siteName || 'VDOWN').replace(/\.net$/i, ''),
      };
    }
    try {
      const cached = localStorage.getItem('vdown_custom_settings');
      if (cached) {
        const parsed = JSON.parse(cached);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          showQuickSamples: parsed.showQuickSamples ?? false,
        };
      }
    } catch {}
    return DEFAULT_SETTINGS;
  });
  const [updates, setUpdates] = useState<UpdateItem[]>(() =>
    Array.isArray(initialBootstrap?.updates) ? initialBootstrap.updates : []
  );
  const [faqs, setFaqs] = useState<FaqItem[]>(() =>
    Array.isArray(initialBootstrap?.faqs) ? initialBootstrap.faqs : []
  );
  const [recentDownloads, setRecentDownloads] = useState<DownloadLog[]>(() =>
    Array.isArray(initialBootstrap?.recentDownloads) ? initialBootstrap.recentDownloads : []
  );
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({});
  const [faqCategoryFilter, setFaqCategoryFilter] = useState<
    'all' | FaqItem['category']
  >('all');
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [cookieConsent, setCookieConsent] = useState<'accepted' | 'rejected' | null>(() => {
    try {
      const saved = localStorage.getItem('vdown_cookie_consent');
      return saved === 'accepted' || saved === 'rejected' ? saved : null;
    } catch {
      return null;
    }
  });
  const [cookieBannerDismissed, setCookieBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('vdown_cookie_consent_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const handleCookieConsent = (choice: 'accepted' | 'rejected') => {
    setCookieConsent(choice);
    try {
      localStorage.setItem('vdown_cookie_consent', choice);
    } catch {}
  };

  const handleDismissCookieBanner = () => {
    setCookieBannerDismissed(true);
    try {
      sessionStorage.setItem('vdown_cookie_consent_dismissed', '1');
    } catch {}
  };

  const t = TRANSLATIONS[lang];

  const pushAppHistory = (
    nextViewMode: 'public' | 'admin',
    nextModal: ActiveModalType,
    replace = false
  ) => {
    try {
      const targetPath =
        nextViewMode === 'admin' || nextModal === 'admin-login'
          ? '/admin'
          : nextModal
            ? PAGE_TO_PATH[nextModal] || '/'
            : '/';
      const currentPath = (window.location.pathname.replace(/\/+$/, '') || '/') + window.location.search;
      const curState = window.history.state as {
        viewMode?: string;
        activeModal?: ActiveModalType;
      } | null;
      const stateChanged =
        !curState ||
        curState.viewMode !== nextViewMode ||
        (curState.activeModal ?? null) !== (nextModal ?? null);

      if (!replace && currentPath === targetPath && !stateChanged) {
        return;
      }
      const nextState = { viewMode: nextViewMode, activeModal: nextModal };
      if (replace) {
        window.history.replaceState(nextState, '', targetPath);
      } else {
        window.history.pushState(nextState, '', targetPath);
      }
    } catch {}
  };

  const triggerAdminAccess = () => {
    if (isAdminAuthenticated) {
      setActiveModal(null);
      setViewMode('admin');
      pushAppHistory('admin', null);
    } else {
      setViewMode('public');
      setActiveModal('admin-login');
      pushAppHistory('public', 'admin-login');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const loadBootstrapData = async () => {
    try {
      const res = await fetch(`/api/bootstrap?_=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          const nextSettings: ExtractorSettings = {
            ...DEFAULT_SETTINGS,
            ...data.settings,
            siteName: (data.settings.siteName || 'VDOWN').replace(/\.net$/i, ''),
          };
          setSettings(nextSettings);
          try {
            localStorage.setItem('vdown_custom_settings', JSON.stringify(nextSettings));
          } catch {}
        }
        if (Array.isArray(data.updates)) setUpdates(data.updates);
        if (Array.isArray(data.faqs)) {
          setFaqs(data.faqs);
        }
        if (Array.isArray(data.recentDownloads)) {
          setRecentDownloads(data.recentDownloads);
        }
      }
    } catch (err) {
      console.error('Failed to fetch bootstrap data:', err);
    }
  };

  useEffect(() => {
    loadBootstrapData();

    const params = new URLSearchParams(window.location.search);
    const urlParam = params.get('url');
    if (urlParam) {
      setVideoUrl(urlParam);
      handleResolveUrl(urlParam);
    }

    // Ensure initial browser history entry carries the resolved route state
    // so Back/Forward navigation stays inside the app instead of exiting immediately
    try {
      const hasSavedAuth =
        localStorage.getItem('vdown_admin_auth') === 'true' ||
        sessionStorage.getItem('vdown_admin_auth') === 'true';
      const curRoute = resolveRouteFromLocation(hasSavedAuth);
      window.history.replaceState(
        { viewMode: curRoute.viewMode, activeModal: curRoute.activeModal },
        '',
        window.location.pathname + window.location.search + window.location.hash
      );
    } catch {}

    const handlePopState = (e: PopStateEvent) => {
      setOpenDropdown(null);
      const hasSavedAuth =
        localStorage.getItem('vdown_admin_auth') === 'true' ||
        sessionStorage.getItem('vdown_admin_auth') === 'true';

      const st = e.state as {
        viewMode?: 'public' | 'admin';
        activeModal?: ActiveModalType;
      } | null;

      if (st && typeof st === 'object' && 'viewMode' in st) {
        if (st.viewMode === 'admin') {
          if (hasSavedAuth) {
            setViewMode('admin');
            setActiveModal(null);
          } else {
            setViewMode('public');
            setActiveModal('admin-login');
          }
        } else {
          setViewMode('public');
          setActiveModal(st.activeModal ?? null);
        }
      } else {
        const resolved = resolveRouteFromLocation(hasSavedAuth);
        setViewMode(resolved.viewMode);
        setActiveModal(resolved.activeModal);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    // Keyboard shortcut Ctrl+Shift+A / Cmd+Shift+A to open Admin Login
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (
          localStorage.getItem('vdown_admin_auth') === 'true' ||
          sessionStorage.getItem('vdown_admin_auth') === 'true'
        ) {
          setActiveModal(null);
          setViewMode('admin');
          pushAppHistory('admin', null);
        } else {
          setViewMode('public');
          setActiveModal('admin-login');
          pushAppHistory('public', 'admin-login');
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);
    const handleFocusRefresh = () => {
      loadBootstrapData();
    };
    const handleVisibilityRefresh = () => {
      if (document.visibilityState === 'visible') {
        loadBootstrapData();
      }
    };
    const handleStorageRefresh = (e: StorageEvent) => {
      if (e.key === 'vdown_data_updated') {
        loadBootstrapData();
      }
    };
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);
    window.addEventListener('storage', handleStorageRefresh);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
      window.removeEventListener('storage', handleStorageRefresh);
    };
  }, []);

  // 1. Dynamic SEO & Meta Tags Synchronizer (Canonical domain locked to https://vdown.one)
  useEffect(() => {
    const seoKey =
      selectedPlatformMode === 'all' ? 'homepage' : selectedPlatformMode;
    const currentSeo =
      settings.seo?.[seoKey] || settings.seo?.homepage || DEFAULT_SETTINGS.seo.homepage;
    if (!currentSeo) return;

    const rawClientPath = (
      typeof window !== 'undefined' ? window.location.pathname.replace(/\/+$/, '') || '/' : '/'
    ).toLowerCase();
    const isAdminRoute = viewMode === 'admin' || activeModal === 'admin-login';
    const isKnownClientRoute =
      isAdminRoute ||
      rawClientPath === '/' ||
      Boolean(activeModal) ||
      Boolean(PATH_TO_PAGE[rawClientPath]);
    const subpageMeta =
      activeModal && activeModal !== 'admin-login' ? PAGE_CLIENT_META[activeModal] : null;
    const effectiveTitle = isAdminRoute
      ? 'Admin Dashboard — VDOWN'
      : subpageMeta?.title || currentSeo.title;
    const effectiveDesc = subpageMeta?.description || currentSeo.description;
    const effectiveOgTitle = subpageMeta?.title || currentSeo.ogTitle || currentSeo.title;
    const effectiveOgDesc = subpageMeta?.description || currentSeo.ogDescription || currentSeo.description;

    if (effectiveTitle) {
      document.title = effectiveTitle;
    }

    const setMeta = (name: string, content: string, isProperty = false) => {
      if (!content) return;
      const selector = isProperty ? `meta[property="${name}"]` : `meta[name="${name}"]`;
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement('meta');
        if (isProperty) el.setAttribute('property', name);
        else el.setAttribute('name', name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const rawImg =
      !currentSeo.ogImage || currentSeo.ogImage.endsWith('.svg')
        ? '/og-image.png'
        : currentSeo.ogImage;
    const absImg = /^https?:\/\//i.test(rawImg)
      ? rawImg.replace(/https?:\/\/(?:www\.)?vdown\.(?:net|one)/gi, CANONICAL_ORIGIN)
      : `${CANONICAL_ORIGIN}${rawImg.startsWith('/') ? '' : '/'}${rawImg}`;

    const canonicalPath = isAdminRoute
      ? '/admin'
      : activeModal
        ? PAGE_TO_PATH[activeModal] || '/'
        : '/';
    const canonicalUrl = `${CANONICAL_ORIGIN}${canonicalPath}`;

    setMeta('description', effectiveDesc);
    setMeta('keywords', currentSeo.keywords);
    setMeta(
      'robots',
      isAdminRoute || !isKnownClientRoute ? 'noindex, nofollow' : 'index, follow, max-snippet:-1'
    );
    setMeta('og:url', canonicalUrl, true);
    setMeta('og:title', effectiveOgTitle, true);
    setMeta('og:description', effectiveOgDesc, true);
    setMeta('og:image', absImg, true);
    setMeta('og:image:secure_url', absImg, true);
    setMeta('og:type', 'website', true);
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', effectiveOgTitle);
    setMeta('twitter:description', effectiveOgDesc);
    setMeta('twitter:image', absImg);

    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!isKnownClientRoute) {
      if (canonicalLink) canonicalLink.remove();
      return;
    }
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);
  }, [selectedPlatformMode, settings.seo, viewMode, activeModal]);

  const customCodeHydratedRef = useRef(false);

  // 2. Custom Code Inserter (Header, Body, Footer) with script evaluation
  useEffect(() => {
    const custom = settings.customCode;
    if (!custom) return;

    // On initial client hydration, skip duplicating tags already rendered server-side
    if (!customCodeHydratedRef.current) {
      customCodeHydratedRef.current = true;
      const headHtml = document.head.innerHTML;
      const bodyHtml = document.body.innerHTML;
      if (
        headHtml.includes('<!-- vdown-ssr-head -->') ||
        bodyHtml.includes('<!-- vdown-ssr-body -->') ||
        bodyHtml.includes('<!-- vdown-ssr-footer -->')
      ) {
        return;
      }
    }

    const injectHtmlWithExecutableScripts = (
      containerId: string,
      rawHtml: string,
      targetParent: HTMLElement,
      insertAtStart = false
    ) => {
      let container = document.getElementById(containerId);
      if (!container) {
        container = document.createElement('div');
        container.id = containerId;
        container.style.display = 'none';
        if (insertAtStart && targetParent.firstChild) {
          targetParent.insertBefore(container, targetParent.firstChild);
        } else {
          targetParent.appendChild(container);
        }
      }
      container.innerHTML = rawHtml || '';

      // Re-create scripts so the browser executes them
      const scripts = container.querySelectorAll('script');
      scripts.forEach((oldScript) => {
        const newScript = document.createElement('script');
        Array.from(oldScript.attributes).forEach((attr) => {
          newScript.setAttribute(attr.name, attr.value);
        });
        newScript.textContent = oldScript.textContent;
        oldScript.parentNode?.replaceChild(newScript, oldScript);
      });
    };

    // Header Code (<head>) - append elements directly into document.head (no <div> inside <head>)
    document.querySelectorAll('[data-vdown-custom-head="1"]').forEach((el) => el.remove());
    const legacyHeadContainer = document.getElementById('vdown-header-code-container');
    if (legacyHeadContainer) legacyHeadContainer.remove();

    if (custom.enableHeaderCode && custom.headerCode && custom.headerCode.trim()) {
      const tpl = document.createElement('template');
      tpl.innerHTML = custom.headerCode;
      Array.from(tpl.content.childNodes).forEach((node) => {
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const el = node as Element;
        const tag = el.tagName.toLowerCase();
        if (tag === 'meta') {
          const name = el.getAttribute('name');
          const content = el.getAttribute('content');
          if (
            name &&
            content &&
            document.head.querySelector(`meta[name="${CSS.escape(name)}"][content="${CSS.escape(content)}"]`)
          ) {
            return;
          }
        }
        if (tag === 'script') {
          const src = el.getAttribute('src');
          if (src && document.head.querySelector(`script[src="${CSS.escape(src)}"]`)) {
            return;
          }
          const newScript = document.createElement('script');
          Array.from(el.attributes).forEach((attr) => {
            newScript.setAttribute(attr.name, attr.value);
          });
          newScript.textContent = el.textContent;
          newScript.setAttribute('data-vdown-custom-head', '1');
          document.head.appendChild(newScript);
        } else {
          const cloned = el.cloneNode(true) as Element;
          cloned.setAttribute('data-vdown-custom-head', '1');
          document.head.appendChild(cloned);
        }
      });
    }

    // Body Code (Top of <body>)
    if (custom.enableBodyCode && custom.bodyCode && custom.bodyCode.trim()) {
      injectHtmlWithExecutableScripts(
        'vdown-body-code-container',
        custom.bodyCode,
        document.body,
        true
      );
    } else {
      const existing = document.getElementById('vdown-body-code-container');
      if (existing) existing.remove();
    }

    // Footer Code (Bottom of <body>)
    if (custom.enableFooterCode && custom.footerCode && custom.footerCode.trim()) {
      injectHtmlWithExecutableScripts(
        'vdown-footer-code-container',
        custom.footerCode,
        document.body,
        false
      );
    } else {
      const existing = document.getElementById('vdown-footer-code-container');
      if (existing) existing.remove();
    }
  }, [settings.customCode]);

  const normalizeInputUrl = (rawUrl: string): string => {
    let s = (rawUrl || '').trim();
    if (!s) return '';
    const urlMatch = s.match(
      /(?:https?:\/\/|\/\/|www\.|(?:m|web|vm|vt|music|gaming|mobile)\.)[^\s"'<>]+/i
    );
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
  };

  const detectPlatformFromUrl = (rawUrl: string): PlatformType | null => {
    try {
      const normalized = normalizeInputUrl(rawUrl);
      if (!normalized) return null;
      const parsed = new URL(normalized);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      if (
        host === 'youtube.com' ||
        host.endsWith('.youtube.com') ||
        host === 'youtu.be' ||
        host.endsWith('.youtu.be') ||
        host === 'youtube-nocookie.com'
      ) {
        return 'youtube';
      }
      if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
        return 'tiktok';
      }
      if (
        host === 'facebook.com' ||
        host.endsWith('.facebook.com') ||
        host === 'fb.watch' ||
        host.endsWith('.fb.watch') ||
        host === 'fb.gg' ||
        host === 'fb.com' ||
        host.endsWith('.fb.com')
      ) {
        return 'facebook';
      }
      return null;
    } catch {
      return null;
    }
  };

  const closeFullPage = (_smooth = true) => {
    setViewMode('public');
    setActiveModal(null);
    pushAppHistory('public', null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectPlatformMode = (mode: 'all' | PlatformType) => {
    if (activeModal !== null || viewMode !== 'public') {
      closeFullPage(false);
    }
    setSelectedPlatformMode(mode);
    setVideoUrl('');
    setResolveError(null);
    if (mode !== 'all' && resolvedVideo && resolvedVideo.platform !== mode) {
      setResolvedVideo(null);
    }
  };

  const openFullPage = (page: ActiveModalType) => {
    setViewMode('public');
    setActiveModal(page);
    pushAppHistory('public', page);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const preloadedBlobsRef = useRef<Record<string, string>>({});

  const clearPreloadedBlobs = () => {
    Object.values(preloadedBlobsRef.current).forEach((url: string) => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    });
    preloadedBlobsRef.current = {};
  };

  const handleResolveUrl = async (
    targetUrl?: string,
    modeOverride?: 'all' | PlatformType
  ) => {
    const rawToResolve = (targetUrl ?? videoUrl).trim();
    const activeMode = modeOverride ?? selectedPlatformMode;

    const platformDisplayNames: Record<PlatformType, string> = {
      youtube: 'YouTube',
      tiktok: 'TikTok',
      facebook: 'Facebook',
    };
    const enabledList: PlatformType[] = [
      ...(settings.facebookEnabled !== false ? (['facebook'] as PlatformType[]) : []),
      ...(settings.youtubeEnabled !== false ? (['youtube'] as PlatformType[]) : []),
      ...(settings.tiktokEnabled !== false ? (['tiktok'] as PlatformType[]) : []),
    ];
    const enabledLabel =
      enabledList.length > 0
        ? enabledList.map((p) => platformDisplayNames[p]).join(', ')
        : 'none';

    if (enabledList.length === 0) {
      setResolveError('All download services are currently paused. Please check back later.');
      return;
    }

    if (!rawToResolve) {
      if (activeMode !== 'all' && enabledList.includes(activeMode)) {
        setResolveError(
          `Please paste a valid ${platformDisplayNames[activeMode]} video link first.`
        );
      } else {
        setResolveError(
          `Please paste a valid ${enabledLabel} video link first.`
        );
      }
      return;
    }

    const urlToResolve = normalizeInputUrl(rawToResolve);
    const detectedPlatform = detectPlatformFromUrl(urlToResolve);
    if (!detectedPlatform) {
      setResolveError(
        `Unsupported URL. Supported links: ${enabledLabel}.`
      );
      return;
    }
    if (!enabledList.includes(detectedPlatform)) {
      setResolveError(
        `${platformDisplayNames[detectedPlatform]} downloads are currently disabled. Supported links: ${enabledLabel}.`
      );
      return;
    }

    // Automatically switch active tab to match the entered platform
    if (detectedPlatform !== selectedPlatformMode) {
      setSelectedPlatformMode(detectedPlatform);
    }

    clearPreloadedBlobs();
    setResolving(true);
    setResolveError(null);
    setResolvedVideo(null);
    setElapsedMs(null);
    setDownloadingFormatId(null);
    setCompletedFormatId(null);
    setDownloadError(null);
    setDownloadProgress(0);

    try {
      const res = await fetch('/api/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlToResolve, platformMode: detectedPlatform }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || 'Unable to resolve this video link. Please check the URL.'
        );
      }
      const resolved: ResolvedVideo = data.video;
      setResolvedVideo(resolved);
      setElapsedMs(data.elapsedMs);
      loadBootstrapData();
    } catch (err: any) {
      setResolveError(
        err.message || 'An unexpected error occurred while resolving the video.'
      );
    } finally {
      setResolving(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleResolveUrl();
  };

  const handlePasteClipboard = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          setVideoUrl(text.trim());
          setResolveError(null);
          return;
        }
      }
    } catch {
      // Fallback if clipboard permission is blocked in iframe
    }
    const fallbackPool = (
      Array.isArray(settings.sampleLinks) && settings.sampleLinks.length > 0
        ? settings.sampleLinks
        : DEFAULT_SETTINGS.sampleLinks
    ).filter((s) =>
      s.platform === 'youtube'
        ? settings.youtubeEnabled !== false
        : s.platform === 'tiktok'
          ? settings.tiktokEnabled !== false
          : settings.facebookEnabled !== false
    );
    const fallbackSample =
      fallbackPool.find((s) => s.platform === selectedPlatformMode)?.url ||
      fallbackPool[0]?.url ||
      '';
    if (!fallbackSample) return;
    setVideoUrl(fallbackSample);
    setResolveError(null);
  };

  const triggerNativeFileDownload = (url: string, filename: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        document.body.removeChild(link);
      } catch {}
    }, 3000);
  };

  const parseEstimatedBytes = (sizeLabel?: string): number => {
    if (!sizeLabel) return 0;
    const match = sizeLabel.match(/([\d.]+)\s*(kb|mb|gb)/i);
    if (!match) return 0;
    const num = parseFloat(match[1]);
    if (!Number.isFinite(num) || num <= 0) return 0;
    const unit = match[2].toLowerCase();
    if (unit === 'gb') return Math.round(num * 1024 * 1024 * 1024);
    if (unit === 'mb') return Math.round(num * 1024 * 1024);
    return Math.round(num * 1024);
  };

  const handleTriggerDownload = async (
    video: ResolvedVideo,
    format: VideoFormat
  ) => {
    setResolveError(null);
    setDownloadError(null);
    setDownloadingFormatId(format.id);
    setCompletedFormatId(null);
    setDownloadProgress(1);

    const fallbackFilename = buildSafeDownloadFilename(video, format);
    const downloadUrl = buildCleanDownloadUrl(video, format, fallbackFilename);

    const controller = new AbortController();
    const headerTimeout = window.setTimeout(() => controller.abort(), 120000);

    try {
      const res = await fetch(downloadUrl, { signal: controller.signal });
      window.clearTimeout(headerTimeout);

      if (!res.ok) {
        const rawText = await res.text().catch(() => '');
        let serverMessage = '';
        try {
          const parsed = JSON.parse(rawText);
          serverMessage = parsed?.error || '';
        } catch {
          if (rawText && rawText.trim().length < 240 && !rawText.trim().startsWith('<')) {
            serverMessage = rawText.trim();
          }
        }
        throw new Error(serverMessage || `Server returned HTTP ${res.status}`);
      }

      const contentLengthHeader = Number(res.headers.get('Content-Length') || 0);
      const totalBytes =
        contentLengthHeader > 0 ? contentLengthHeader : parseEstimatedBytes(format.size);

      if (!res.body || typeof res.body.getReader !== 'function') {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        triggerNativeFileDownload(blobUrl, fallbackFilename);
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        setDownloadProgress(100);
        setDownloadingFormatId(null);
        setCompletedFormatId(format.id);
        Promise.resolve(loadBootstrapData()).catch(() => {});
        return;
      }

      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let receivedBytes = 0;
      let lastPct = 1;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          chunks.push(value);
          receivedBytes += value.byteLength;
          let pct: number;
          if (totalBytes > 0) {
            pct = Math.min(99, Math.max(1, Math.round((receivedBytes / totalBytes) * 100)));
          } else {
            pct = Math.min(95, lastPct + 1);
          }
          if (pct !== lastPct) {
            lastPct = pct;
            setDownloadProgress(pct);
          }
        }
      }

      const blobParts = chunks.map((chunk) => chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength) as ArrayBuffer);
      const blob = new Blob(blobParts, { type: 'application/octet-stream' });
      const blobUrl = URL.createObjectURL(blob);
      triggerNativeFileDownload(blobUrl, fallbackFilename);
      window.setTimeout(() => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {}
      }, 60000);

      setDownloadProgress(100);
      setDownloadingFormatId(null);
      setCompletedFormatId(format.id);
      Promise.resolve(loadBootstrapData()).catch(() => {});
    } catch (err: any) {
      window.clearTimeout(headerTimeout);
      const message =
        err?.name === 'AbortError'
          ? 'Download timed out while fetching this video. Please try again.'
          : err?.message
            ? `Download failed: ${err.message}`
            : 'Download failed. Please try resolving the link again.';
      setResolveError(message);
      setDownloadError({ formatId: format.id, message });
      setDownloadingFormatId(null);
      setDownloadProgress(0);
    }
  };

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  useEffect(() => {
    const activePlatforms: PlatformType[] = [
      ...(settings.facebookEnabled !== false ? (['facebook'] as PlatformType[]) : []),
      ...(settings.youtubeEnabled !== false ? (['youtube'] as PlatformType[]) : []),
      ...(settings.tiktokEnabled !== false ? (['tiktok'] as PlatformType[]) : []),
    ];
    if (
      activePlatforms.length > 0 &&
      selectedPlatformMode !== 'all' &&
      !activePlatforms.includes(selectedPlatformMode)
    ) {
      setSelectedPlatformMode(activePlatforms[0]);
    }
    if (resolvedVideo && !activePlatforms.includes(resolvedVideo.platform)) {
      setResolvedVideo(null);
    }
  }, [
    settings.facebookEnabled,
    settings.youtubeEnabled,
    settings.tiktokEnabled,
    selectedPlatformMode,
    resolvedVideo,
  ]);

  // Protected Admin Dashboard View
  if (viewMode === 'admin' && isAdminAuthenticated) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#f4f7f9] flex items-center justify-center"><LazyViewFallback /></div>}>
        <AdminDashboard
          onBackToSite={() => {
            closeFullPage(true);
            loadBootstrapData();
          }}
          onLogout={() => {
            sessionStorage.removeItem('vdown_admin_auth');
            localStorage.removeItem('vdown_admin_auth');
            setIsAdminAuthenticated(false);
            setViewMode('public');
            setActiveModal('admin-login');
            pushAppHistory('public', 'admin-login', true);
          }}
          onTestUrlInDownloader={(testUrl) => {
            closeFullPage(true);
            setVideoUrl(testUrl);
            handleResolveUrl(testUrl);
          }}
          onDataMutated={() => {
            loadBootstrapData();
            try {
              localStorage.setItem('vdown_data_updated', String(Date.now()));
            } catch {}
          }}
        />
      </Suspense>
    );
  }

  const cleanBrandName =
    (settings.siteName || 'VDOWN')
      .replace(/\.net$/i, '')
      .split(/\s*[—–-]\s*/)[0]
      .trim() || 'VDOWN';

  const heroHeading =
    lang === 'EN'
      ? selectedPlatformMode === 'youtube'
        ? settings.heroYoutubeTitle || t.youtubeTitle
        : selectedPlatformMode === 'tiktok'
          ? settings.heroTiktokTitle || t.tiktokTitle
          : selectedPlatformMode === 'facebook'
            ? settings.heroFacebookTitle || t.facebookTitle
            : settings.heroAllTitle || t.allTitle
      : selectedPlatformMode === 'youtube'
        ? t.youtubeTitle
        : selectedPlatformMode === 'tiktok'
          ? t.tiktokTitle
          : selectedPlatformMode === 'facebook'
            ? t.facebookTitle
            : t.allTitle;

  const inputPlaceholder =
    lang === 'EN'
      ? selectedPlatformMode === 'youtube'
        ? t.placeholderYoutube
        : selectedPlatformMode === 'tiktok'
          ? t.placeholderTiktok
          : selectedPlatformMode === 'facebook'
            ? t.placeholderFacebook
            : settings.inputPlaceholder || t.placeholderAll
      : selectedPlatformMode === 'youtube'
        ? t.placeholderYoutube
        : selectedPlatformMode === 'tiktok'
          ? t.placeholderTiktok
          : selectedPlatformMode === 'facebook'
            ? t.placeholderFacebook
            : t.placeholderAll;

  const enabledPlatforms: PlatformType[] = [
    ...(settings.facebookEnabled !== false ? (['facebook'] as PlatformType[]) : []),
    ...(settings.youtubeEnabled !== false ? (['youtube'] as PlatformType[]) : []),
    ...(settings.tiktokEnabled !== false ? (['tiktok'] as PlatformType[]) : []),
  ];

  const filteredFaqs = faqs.filter((f) => {
    const categoryAllowed =
      f.category !== 'youtube' && f.category !== 'tiktok' && f.category !== 'facebook'
        ? true
        : enabledPlatforms.includes(f.category);
    return categoryAllowed && (faqCategoryFilter === 'all' || f.category === faqCategoryFilter);
  });

  const sampleLinks = (
    Array.isArray(settings.sampleLinks) && settings.sampleLinks.length > 0
      ? settings.sampleLinks
      : DEFAULT_SETTINGS.sampleLinks
  ).filter((s) => enabledPlatforms.includes(s.platform));

  const enabledEngineSummary =
    enabledPlatforms.length > 0
      ? `${enabledPlatforms
          .map((p) => (p === 'youtube' ? 'YouTube' : p === 'tiktok' ? 'TikTok' : 'Facebook'))
          .join(' · ')} Engine`
      : 'Services Paused';

  const isFullPageActive = Boolean(activeModal);

  return (
    <div
      className="min-h-screen w-full flex flex-col bg-white text-slate-800"
      onClick={() => {
        if (openDropdown) setOpenDropdown(null);
      }}
    >
      {/* =====================================================================
          TOP NAVIGATION BAR (Sticky to Top of Viewport, No Contact Link in Top Right)
         ===================================================================== */}
      <header
        className="bg-[#2c3e50] text-white border-b border-[#1f2d3a] sticky top-0 z-40 shadow-sm w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="max-w-5xl w-full mx-auto px-2.5 sm:px-4 h-14 flex items-center justify-between gap-2 sm:gap-6">
          {/* Brand Lockup (VDOWN) */}
          <a
            href="https://vdown.one/"
            onClick={(e) => {
              e.preventDefault();
              closeFullPage(true);
              setSelectedPlatformMode(enabledPlatforms[0] || 'all');
              setVideoUrl('');
              setResolvedVideo(null);
              setResolveError(null);
            }}
            className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0"
          >
            <VdownLogoIcon className="w-7 h-7 sm:w-9 sm:h-9 drop-shadow-xs" />
            <span className="text-lg sm:text-2xl font-bold tracking-tight text-white">
              {cleanBrandName}
            </span>
          </a>

          {/* Navigation Links (How to?, More, Language, Extension — No Top-Right Contact Link) */}
          <nav className="flex items-center gap-2 sm:gap-5 text-xs sm:text-sm font-semibold text-slate-100 min-w-0">
            {/* How to? Dropdown */}
            {settings.showNavHowTo && (
              <div className="relative">
                <button
                  onClick={() =>
                    setOpenDropdown(openDropdown === 'howto' ? null : 'howto')
                  }
                  className="flex items-center gap-1 hover:text-[#00a950] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
                >
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>{t.howTo}</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
                </button>

                {openDropdown === 'howto' && (
                  <div className="absolute right-0 sm:left-0 sm:right-auto mt-2 w-60 max-w-[90vw] bg-white text-slate-800 rounded shadow-lg border border-slate-200 py-1.5 z-40">
                    <a
                      href="https://vdown.one/how-to-use"
                      onClick={(e) => {
                        e.preventDefault();
                        setOpenDropdown(null);
                        openFullPage('howto');
                      }}
                      className="block w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      Step-by-Step Video Guide
                    </a>
                    {sampleLinks.map((smp) => (
                      <button
                        key={smp.id}
                        onClick={() => {
                          setOpenDropdown(null);
                          closeFullPage(true);
                          setSelectedPlatformMode(smp.platform);
                          setVideoUrl(smp.url);
                          handleResolveUrl(smp.url, smp.platform);
                        }}
                        className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer truncate"
                      >
                        Demo: {smp.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* More Dropdown */}
            {settings.showNavMore && (
              <div className="relative">
                <button
                  onClick={() =>
                    setOpenDropdown(openDropdown === 'more' ? null : 'more')
                  }
                  className="flex items-center gap-1 hover:text-[#00a950] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
                >
                  <MoreVertical className="w-4 h-4 shrink-0" />
                  <span>{t.more}</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
                </button>

                {openDropdown === 'more' && (
                  <div className="absolute right-0 mt-2 w-64 max-w-[90vw] bg-white text-slate-800 rounded shadow-lg border border-slate-200 py-1.5 z-40">
                    {enabledPlatforms.includes('youtube') && (
                      <button
                        onClick={() => {
                          handleSelectPlatformMode('youtube');
                          setOpenDropdown(null);
                        }}
                        className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                      >
                        YouTube Video &amp; MP3 Downloader
                      </button>
                    )}
                    {enabledPlatforms.includes('tiktok') && (
                      <button
                        onClick={() => {
                          handleSelectPlatformMode('tiktok');
                          setOpenDropdown(null);
                        }}
                        className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                      >
                        TikDown — TikTok No-Watermark
                      </button>
                    )}
                    {enabledPlatforms.includes('facebook') && (
                      <button
                        onClick={() => {
                          handleSelectPlatformMode('facebook');
                          setOpenDropdown(null);
                        }}
                        className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                      >
                        FDown — Facebook Reels &amp; Watch
                      </button>
                    )}
                    {enabledPlatforms.length > 0 && <div className="my-1 border-t border-slate-100" />}
                    <a
                      href="https://vdown.one/batch-downloader"
                      onClick={(e) => {
                        e.preventDefault();
                        setOpenDropdown(null);
                        openFullPage('batch');
                      }}
                      className="block w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-semibold text-[#00a950] cursor-pointer"
                    >
                      Batch Multi-URL Downloader
                    </a>
                    <a
                      href="https://vdown.one/extension"
                      onClick={(e) => {
                        e.preventDefault();
                        setOpenDropdown(null);
                        openFullPage('extension');
                      }}
                      className="block w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      Browser Extension
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Language Selector */}
            {settings.showNavLanguage && (
              <div className="relative">
                <button
                  onClick={() =>
                    setOpenDropdown(openDropdown === 'lang' ? null : 'lang')
                  }
                  className="flex items-center gap-1 hover:text-[#00a950] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
                >
                  <span className="hidden sm:inline font-mono text-[11px] bg-white/10 px-1.5 py-0.5 rounded">
                    US
                  </span>
                  <span>{lang}</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
                </button>

                {openDropdown === 'lang' && (
                  <div className="absolute right-0 mt-2 w-40 max-w-[85vw] bg-white text-slate-800 rounded shadow-lg border border-slate-200 py-1 z-40">
                    {(['EN', 'ES', 'FR', 'DE'] as LanguageCode[]).map((code) => (
                      <button
                        key={code}
                        onClick={() => {
                          setLang(code);
                          setOpenDropdown(null);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs sm:text-sm hover:bg-slate-100 cursor-pointer flex items-center justify-between ${
                          lang === code ? 'font-bold text-[#00a950]' : 'font-medium'
                        }`}
                      >
                        <span>
                          {code === 'EN'
                            ? 'English (EN)'
                            : code === 'ES'
                              ? 'Español (ES)'
                              : code === 'FR'
                                ? 'Français (FR)'
                                : 'Deutsch (DE)'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Chrome Extension Quick Trigger (visible on sm+; available in More menu on mobile) */}
            {settings.showNavExtension && (
              <button
                onClick={() => openFullPage('extension')}
                className="hidden sm:flex items-center gap-1 hover:text-[#00a950] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
                title="Browser Extension"
              >
                <Layers className="w-4 h-4 text-[#00a950] shrink-0" />
                <span>Extension</span>
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Site Announcement Notice Bar */}
      {settings.siteAnnouncement?.enabled && !announcementDismissed && (
        <aside
          role="alert"
          aria-label="Site announcement"
          className={`w-full py-2.5 px-4 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 shadow-xs transition-all border-b ${
            settings.siteAnnouncement.type === 'amber'
              ? 'bg-amber-500 text-white border-amber-600'
              : settings.siteAnnouncement.type === 'blue'
              ? 'bg-blue-600 text-white border-blue-700'
              : settings.siteAnnouncement.type === 'purple'
              ? 'bg-purple-600 text-white border-purple-700'
              : 'bg-[#00a950] text-white border-[#009647]'
          }`}
        >
          <div className="max-w-5xl mx-auto flex items-center justify-center gap-2 text-center flex-1 px-2">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="leading-snug">{settings.siteAnnouncement.message}</span>
          </div>
          {settings.siteAnnouncement.closable && (
            <button
              onClick={() => setAnnouncementDismissed(true)}
              className="text-white/80 hover:text-white p-1 cursor-pointer transition-colors shrink-0"
              title="Dismiss announcement"
              aria-label="Dismiss announcement"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </aside>
      )}

      {isFullPageActive ? (
        <main className="flex-1 w-full bg-[#f4f7f9]">
          <Suspense fallback={<LazyViewFallback />}>
            <SiteModals
              activeModal={activeModal}
              settings={settings}
              enabledPlatforms={enabledPlatforms}
              onClose={() => {
                closeFullPage(true);
              }}
              onSelectSampleUrl={(url) => {
                closeFullPage(true);
                setVideoUrl(url);
                handleResolveUrl(url);
              }}
              onTriggerDownload={handleTriggerDownload}
              onAdminAuthenticated={() => {
                setIsAdminAuthenticated(true);
                setActiveModal(null);
                setViewMode('admin');
                pushAppHistory('admin', null, true);
              }}
            />
          </Suspense>
        </main>
      ) : (
        <>
          {/* =====================================================================
              HERO DOWNLOADER SECTION (#f4f7f9 Background)
             ===================================================================== */}
          <section
            id="top"
            className="bg-[#f4f7f9] border-b border-[#e4e9ed] py-9 sm:py-11 px-3 sm:px-4 text-center w-full"
          >
            <div className="max-w-3xl w-full mx-auto">
              {/* Center Brand Lockup: VDOWN */}
              <div className="inline-flex items-center justify-center gap-3 mb-2">
                <VdownLogoIcon className="w-14 h-14 sm:w-16 sm:h-16 drop-shadow-sm" />
                <div className="text-left">
                  <span className="text-4xl sm:text-5xl font-black tracking-tight text-[#2c3e50]">
                    {cleanBrandName}
                  </span>
                </div>
              </div>

              {/* Main Downloader Title & Subtitle */}
              <h1
                className="text-xl sm:text-2xl md:text-[26px] font-bold text-[#2c3e50] mt-1.5 px-1"
                style={{ textWrap: 'balance' }}
              >
                {heroHeading}
              </h1>
              <p className="text-base sm:text-[17px] text-slate-500 mt-1 px-2">
                {lang === 'EN' ? settings.siteTagline || t.subtitle : t.subtitle}
              </p>

              {/* Interactive Platform Switcher Tabs (only shows enabled services) */}
              {settings.showPlatformTabs && enabledPlatforms.length > 0 && (
                <div className="mt-5 w-full max-w-2xl mx-auto flex flex-nowrap items-center gap-1 sm:gap-2 p-1 sm:p-1.5 bg-[#e6ecf1] rounded-md">
                  {(
                    [
                      { id: 'facebook', name: 'Facebook', note: '' },
                      { id: 'youtube', name: 'YouTube', note: '' },
                      { id: 'tiktok', name: 'TikTok', note: ' (no watermark)' },
                    ] as const
                  )
                    .filter((tab) => enabledPlatforms.includes(tab.id))
                    .map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => handleSelectPlatformMode(tab.id)}
                        className={`flex-auto text-center px-1.5 sm:px-5 py-2 sm:py-2.5 rounded text-[15px] sm:text-[18px] md:text-[20px] transition-colors cursor-pointer whitespace-nowrap ${
                          selectedPlatformMode === tab.id
                            ? 'bg-[#00a950] text-white shadow-xs'
                            : 'text-[#1a252f] hover:bg-white/60'
                        }`}
                      >
                        <span className="font-black tracking-tight">{tab.name}</span>
                        {tab.note && (
                          <span className="font-semibold text-[11.5px] sm:text-[15px] md:text-[17px] opacity-90">
                            {tab.note}
                          </span>
                        )}
                      </button>
                    ))}
                </div>
              )}
              {enabledPlatforms.length === 0 && (
                <div className="mt-5 max-w-2xl mx-auto px-4 py-3 rounded bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium">
                  All download services are temporarily paused. Please check back later.
                </div>
              )}

              {/* Main Input Bar (Dark #2c3e50 border + left clipboard icon + right Download button) */}
              <form
                onSubmit={handleFormSubmit}
                className="mt-4 max-w-2xl w-full mx-auto"
              >
                <div className="flex items-stretch bg-white border-2 border-[#2c3e50] rounded-md overflow-hidden shadow-xs focus-within:ring-2 focus-within:ring-[#00a950]/40 w-full">
                  {/* Left Paste / Clipboard Button */}
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    title="Paste video link from clipboard"
                    className="px-3 sm:px-3.5 text-[#2c3e50] hover:text-[#00a950] hover:bg-slate-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <ClipboardPaste className="w-5 h-5" />
                  </button>

                  {/* URL Input Field */}
                  <input
                    type="text"
                    value={videoUrl}
                    onChange={(e) => {
                      setVideoUrl(e.target.value);
                      if (resolveError) setResolveError(null);
                    }}
                    placeholder={inputPlaceholder}
                    className="flex-1 py-3.5 px-1.5 text-base sm:text-[17px] text-slate-800 placeholder:text-slate-400 focus:outline-none min-w-0"
                  />

                  {/* Clear Input Button when non-empty */}
                  {videoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setVideoUrl('');
                        setResolveError(null);
                      }}
                      title="Clear link"
                      className="px-2 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}

                  {/* Right Download Button */}
                  <button
                    type="submit"
                    disabled={resolving}
                    className="bg-[#2c3e50] hover:bg-[#00a950] text-white font-bold text-base sm:text-[17px] px-4 sm:px-6 py-3.5 flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {resolving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Loading...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4 shrink-0" />
                        <span>
                          {lang === 'EN'
                            ? settings.downloadBtnText || t.downloadBtn
                            : t.downloadBtn}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Instant 1-Click Sample Links for Quick Testing */}
              {settings.showQuickSamples && sampleLinks.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm sm:text-[15px] text-slate-500 px-1">
                  <span>Quick Test Samples:</span>
                  {sampleLinks
                    .filter(
                      (sample) =>
                        selectedPlatformMode === 'all' ||
                        sample.platform === selectedPlatformMode
                    )
                    .map((sample, idx) => (
                      <React.Fragment key={sample.id}>
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        <button
                          type="button"
                          onClick={() => {
                            setVideoUrl(sample.url);
                            handleResolveUrl(sample.url, selectedPlatformMode);
                          }}
                          className="text-[#00a950] hover:underline font-semibold cursor-pointer"
                        >
                          {sample.label}
                        </button>
                      </React.Fragment>
                    ))}
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => openFullPage('batch')}
                    className="text-[#3498db] hover:underline font-semibold cursor-pointer"
                  >
                    Batch URL Mode
                  </button>
                </div>
              )}

              {/* Error Alert */}
              {resolveError && (
                <div className="mt-4 max-w-2xl w-full mx-auto p-3.5 bg-red-50 border border-red-200 rounded text-red-700 text-sm sm:text-base flex items-center justify-between gap-2 text-left">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                    <span className="break-words">{resolveError}</span>
                  </div>
                  <button
                    onClick={() => setResolveError(null)}
                    className="text-red-500 hover:text-red-800 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Resolved Video Card */}
              {resolvedVideo && (
                <Suspense fallback={<LazyViewFallback />}>
                  <VideoResultCard
                    video={resolvedVideo}
                    elapsedMs={elapsedMs}
                    onTriggerDownload={handleTriggerDownload}
                    downloadingFormatId={downloadingFormatId}
                    downloadProgress={downloadProgress}
                    downloadError={downloadError}
                    completedFormatId={completedFormatId}
                    onReset={() => {
                      clearPreloadedBlobs();
                      setResolvedVideo(null);
                      setDownloadError(null);
                      setVideoUrl('');
                    }}
                  />
                </Suspense>
              )}

              {/* "How to Use VDOWN" Button */}
              {settings.showHowToBtn && (
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => openFullPage('howto')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-base font-bold rounded shadow-xs transition-colors cursor-pointer"
                  >
                    <Info className="w-4 h-4 fill-white text-[#00a950] shrink-0" />
                    <span>
                      {lang === 'EN'
                        ? settings.howToUseBtnText || t.howToUseBtn
                        : t.howToUseBtn}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* =====================================================================
              MAIN BODY: UPDATES BOX + FREQUENTLY ASKED QUESTIONS + RECENT DOWNLOADS
             ===================================================================== */}
          <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-4 py-8 space-y-6">
            {/* 1. UPDATES PANEL (#2c3e50 Header + Scrollable #00a950 / #3498db Cards) */}
            {settings.showUpdatesSection && (
              <section aria-labelledby="updates-heading" className="w-full [content-visibility:auto] [contain-intrinsic-size:auto_420px]">
                <div className="border border-[#2c3e50] rounded-t-sm bg-white shadow-xs overflow-hidden">
                  {/* Dark Header Bar */}
                  <div className="bg-[#2c3e50] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-base sm:text-lg font-bold">
                      <Bell className="w-4 h-4 fill-current shrink-0" />
                      <h2 id="updates-heading">
                        {lang === 'EN'
                          ? settings.updatesSectionTitle || t.updatesHeader
                          : t.updatesHeader}
                      </h2>
                    </div>
                    <span className="text-xs sm:text-sm text-slate-300">
                      {settings.updatesSectionSubtitle || enabledEngineSummary}
                    </span>
                  </div>

                  {/* Scrollable Updates List */}
                  <div className="p-3.5 sm:p-4 space-y-3 max-h-[390px] overflow-y-auto updates-scroll bg-white">
                    {updates.map((upd) => (
                      <div
                        key={upd.id}
                        className={`p-3.5 sm:p-4 rounded text-white text-base sm:text-[17px] leading-relaxed shadow-2xs [overflow-wrap:anywhere] ${
                          upd.variant === 'blue' ? 'bg-[#3498db]' : 'bg-[#00a950]'
                        }`}
                      >
                        <strong className="font-bold text-[#1e2b38] mr-1.5">
                          {upd.iconType === 'burst' ? '✸' : '⚙'}UPDATE ({upd.dateLabel}):
                        </strong>
                        <span>{upd.content}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* 2. FREQUENTLY ASKED QUESTIONS PANEL */}
            {settings.showFaqSection && (
              <section aria-labelledby="faq-heading" className="w-full [content-visibility:auto] [contain-intrinsic-size:auto_420px]">
                <div className="border border-[#2c3e50] rounded-sm bg-white shadow-xs overflow-hidden">
                  {/* Header Bar */}
                  <div className="bg-[#2c3e50] text-white px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-base sm:text-lg font-bold">
                      <HelpCircle className="w-4 h-4 shrink-0" />
                      <h2 id="faq-heading">
                        {lang === 'EN'
                          ? settings.faqSectionTitle || t.faqHeader
                          : t.faqHeader}
                      </h2>
                    </div>
                  </div>

                  {/* Accordion List */}
                  <div className="p-3.5 sm:p-4 space-y-2.5 bg-white">
                    {faqs.map((faq) => {
                      const isOpen = Boolean(openFaqIds[faq.id]);
                      return (
                        <div
                          key={faq.id}
                          className="border border-slate-200/90 rounded-xs overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => toggleFaq(faq.id)}
                            className="w-full px-4 py-3.5 bg-[#f5f7f9] hover:bg-[#edf1f5] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                          >
                            <span className="text-base sm:text-[17px] font-bold text-[#2c3e50] [overflow-wrap:anywhere] min-w-0">
                              {faq.question}
                            </span>
                            {isOpen ? (
                              <ChevronUp className="w-4 h-4 text-[#2c3e50] shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#2c3e50] shrink-0" />
                            )}
                          </button>

                          {isOpen && (
                            <div className="px-4 py-3.5 bg-white text-base sm:text-[17px] text-slate-600 leading-relaxed border-t border-slate-200/80 [overflow-wrap:anywhere]">
                              {faq.answer}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* 3. RECENT COMMUNITY EXTRACTIONS */}
            {settings.showRecentSection && recentDownloads.length > 0 && (
              <section className="border border-slate-200 rounded-sm bg-white overflow-hidden w-full [content-visibility:auto] [contain-intrinsic-size:auto_320px]">
                <div className="bg-slate-100 border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-base sm:text-lg font-bold text-[#2c3e50]">
                    <History className="w-4 h-4 text-[#00a950] shrink-0" />
                    <span>
                      {settings.recentSectionTitle === 'Recent Stream Resolutions'
                        ? 'Recent Streams'
                        : settings.recentSectionTitle || 'Recent Streams'}
                    </span>
                  </div>
                  <span className="text-xs sm:text-sm text-slate-500 shrink-0">
                    Live Multi-CDN Queue
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {recentDownloads.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-[15px] sm:text-base hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-bold uppercase text-xs sm:text-sm text-[#2c3e50] shrink-0">
                          {item.platform}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-700 truncate font-medium">
                          {item.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs sm:text-sm text-slate-500 font-mono tabular-nums hidden sm:inline">
                          {item.quality} · {item.size}
                        </span>
                        <button
                          onClick={() => {
                            setVideoUrl(item.url);
                            handleResolveUrl(item.url);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="text-sm sm:text-[15px] font-bold text-[#00a950] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Download Again
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </main>
        </>
      )}

      {/* =====================================================================
          FULL-WIDTH FOOTER SECTION
         ===================================================================== */}
      <footer className="w-full bg-[#f5f7f9] border-t border-[#e4e9ed] py-8 px-4 text-center text-sm sm:text-base leading-relaxed text-slate-700 mt-auto">
        <div className="max-w-4xl w-full mx-auto space-y-3.5">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[#00a950] font-semibold">
            <a
              href="https://vdown.one/about"
              onClick={(e) => {
                e.preventDefault();
                openFullPage('about');
              }}
              className="hover:underline cursor-pointer"
            >
              About Us
            </a>
            <span className="text-slate-400">|</span>
            <a
              href="https://vdown.one/contact"
              onClick={(e) => {
                e.preventDefault();
                openFullPage('contact');
              }}
              className="hover:underline cursor-pointer"
            >
              Contact Us
            </a>
            <span className="text-slate-400">|</span>
            <a
              href="https://vdown.one/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                openFullPage('privacy');
              }}
              className="hover:underline cursor-pointer"
            >
              Privacy Policy
            </a>
            <span className="text-slate-400">|</span>
            <a
              href="https://vdown.one/terms-of-use"
              onClick={(e) => {
                e.preventDefault();
                openFullPage('terms');
              }}
              className="hover:underline cursor-pointer"
            >
              Terms of Use
            </a>
            <span className="text-slate-400">|</span>
            <a
              href="https://vdown.one/how-to-use"
              onClick={(e) => {
                e.preventDefault();
                openFullPage('howto');
              }}
              className="hover:underline cursor-pointer"
            >
              How to Download Videos
            </a>
          </div>

          <p className="text-slate-600 break-words">
            {settings.footerDisclaimerLine1 ||
              `${cleanBrandName} does not host any videos on its servers. All videos that you download are hosted on YouTube, TikTok, or Facebook's CDNs.`}
          </p>

          <p className="font-bold text-[#2c3e50] break-words">
            {settings.footerDisclaimerLine2 ||
              `${cleanBrandName} is a Social Media Services website and is not associated by any means to Google LLC, ByteDance Ltd., or Meta Platforms, Inc.`}{' '}
            <a
              href="https://vdown.one/disclaimer"
              onClick={(e) => {
                e.preventDefault();
                openFullPage('disclaimer');
              }}
              className="text-[#00a950] hover:underline font-bold cursor-pointer"
            >
              Read the full Disclaimer
            </a>
            .
          </p>
        </div>
      </footer>

      {/* =====================================================================
          COOKIE CONSENT BANNER (Bottom Card)
         ===================================================================== */}
      {cookieConsent === null && !cookieBannerDismissed && activeModal !== 'privacy' && (
        <aside
          role="dialog"
          aria-label="Cookie consent"
          className="fixed bottom-3 sm:bottom-5 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-[440px] z-50 bg-white border border-slate-200 rounded-2xl shadow-[0_10px_35px_rgba(15,23,42,0.14)] p-4 sm:p-5 text-left"
        >
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-[#009944] shrink-0 stroke-[2.2]" />
              <h2 className="text-[17px] sm:text-lg font-extrabold text-slate-900 tracking-tight">
                Your Privacy Matters
              </h2>
            </div>
            <button
              type="button"
              onClick={handleDismissCookieBanner}
              aria-label="Close privacy banner"
              title="Close"
              className="p-1 -mr-1.5 -mt-1.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <p className="text-[15px] sm:text-base text-slate-800 leading-relaxed mb-4">
            We use cookies to improve your browsing experience and understand how visitors use our website.{' '}
            <a
              href="https://vdown.one/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                openFullPage('privacy');
              }}
              className="text-[#009944] font-semibold underline underline-offset-2 hover:text-[#007a36] cursor-pointer"
            >
              Learn More
            </a>
          </p>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleCookieConsent('accepted')}
              className="w-full py-2.5 px-4 rounded-full bg-[#009944] hover:bg-[#008239] text-white text-[15px] sm:text-base font-semibold transition-colors cursor-pointer"
            >
              Allow
            </button>
            <button
              type="button"
              onClick={() => handleCookieConsent('rejected')}
              className="w-full py-2.5 px-4 rounded-full bg-white border border-slate-300 hover:bg-slate-50 text-slate-600 text-[15px] sm:text-base font-semibold transition-colors cursor-pointer"
            >
              Reject
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}

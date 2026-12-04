/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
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
import { VideoResultCard } from './components/VideoResultCard';
import { AdminDashboard } from './components/AdminDashboard';
import { SiteModals, type ActiveModalType } from './components/SiteModals';
import { VdownLogoIcon } from './components/VdownLogoIcon';
import {
  buildCleanDownloadUrl,
  buildSafeDownloadFilename,
} from './utils/mediaClient';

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
  aboutPageContent: `VDOWN is a free-to-use online video downloader that helps users access and download videos from supported social media platforms and other supported websites for offline viewing. Our service works by processing supported video links and generating downloadable links whenever available.

Our goal is to provide a simple, fast, and user-friendly video downloading experience without requiring users to install additional software or create an account.

We do not host videos on our servers. Videos processed through VDOWN remain hosted on their respective third-party platforms and content delivery networks. We do not intentionally store downloaded videos on our servers or maintain a history of users' downloaded videos.

We value your privacy and aim to make using VDOWN straightforward. However, certain technical information, such as IP addresses or cookies, may be processed by our hosting, security, analytics, or advertising providers as described in our Privacy Policy.

Supporting VDOWN

We display advertisements, including Google Ads where applicable, to help cover our server, maintenance, and operational costs and keep VDOWN free to use.

If you enjoy using our service and would like to support us, consider allowing advertisements on our website by disabling your ad blocker while visiting VDOWN.

We strive to maintain a safe, user-friendly, and non-intrusive advertising experience while respecting our visitors.

Thank you for choosing VDOWN and supporting our service!`,
  termsPageContent: `By accessing or using VDOWN, you agree to comply with and be bound by the Terms of Use outlined on this page. Please read these Terms carefully before using our website and services.

These Terms govern your access to and use of VDOWN, including its website, tools, features, and related services (collectively referred to as the "Website" or "Services").

By visiting, accessing, or using VDOWN, you acknowledge that you have read, understood, and agreed to these Terms. If you do not agree with any part of these Terms, please discontinue using the Website.

In these Terms, "VDOWN," "we," "us," or "our" refers to the operators of the VDOWN website, while "you" or "your" refers to any individual accessing or using our Services.

1. Eligibility

a. You must be at least eighteen (18) years old, or the age of legal majority in your jurisdiction, whichever is higher, to use VDOWN. If you are below the required age, you are not permitted to use our Services.

b. By using VDOWN, you confirm that you have the legal capacity to agree to these Terms and that your use of the Website complies with all applicable laws and regulations.

c. VDOWN services are not available in locations where their use is prohibited by applicable law.

2. Grant of Use

a. VDOWN grants you a limited, non-exclusive, non-transferable, and revocable right to access and use the Website and its available features for personal and lawful purposes, subject to these Terms.

b. You may use VDOWN to access available video downloading tools and related functionalities, provided that your activities comply with applicable copyright laws, intellectual property rights, platform policies, and these Terms.

c. You may not use VDOWN for unauthorized commercial activities, redistribute our Services, or exploit any part of the Website without our prior written permission.

d. We reserve the right to suspend, restrict, or terminate your access to VDOWN at any time if we reasonably believe that you have violated these Terms, misused our Services, or engaged in unlawful activities.

3. Intellectual Property Rights

a. All original content and materials available on VDOWN, including website design, text, graphics, logos, icons, software, code, and other proprietary elements, are owned by or licensed to VDOWN, unless otherwise stated.

b. These materials are protected by applicable copyright, trademark, and intellectual property laws.

c. You may not copy, reproduce, modify, distribute, publish, sell, or create derivative works from any proprietary materials on VDOWN without our prior written permission.

d. The names, logos, trademarks, and other intellectual property belonging to third-party platforms and services remain the property of their respective owners.

e. VDOWN does not claim ownership of videos or other third-party content accessed or downloaded through our Services.

4. User Responsibilities and Restrictions

a. You are solely responsible for how you access and use VDOWN and any content obtained through the Website.

b. By using our Services, you agree that you will:

- Use VDOWN only for lawful purposes.
- Respect copyright laws and the intellectual property rights of content creators and owners.
- Download videos only when you own the content, have obtained the necessary permission, or are otherwise legally entitled to download them.
- Respect the terms, policies, and restrictions of the original platforms hosting the content.
- Avoid using downloaded content in ways that violate applicable laws or the rights of others.
- Provide accurate information whenever required to access our Services.

c. You agree not to:

- Use VDOWN to download, distribute, or reproduce copyrighted content without proper authorization.
- Use the Website to infringe upon the intellectual property, privacy, or other legal rights of any individual or organization.
- Use automated tools, bots, scripts, crawlers, or scraping software to access or exploit our Services without permission.
- Attempt to bypass, disable, or interfere with security features or technical restrictions of the Website.
- Introduce viruses, malware, malicious scripts, or any other harmful code into our systems.
- Interfere with the operation, performance, or availability of VDOWN.
- Reverse engineer, decompile, modify, or attempt to extract the source code of our Services, except where permitted by applicable law.
- Use VDOWN for fraud, harassment, abuse, or any other unlawful activity.
- Resell, redistribute, or commercially exploit our Services without written authorization.

d. We reserve the right to restrict or terminate access to users who violate these requirements.

5. Description of Services

a. VDOWN provides online tools that allow users to process supported video links and access available video downloading functionalities from supported third-party platforms.

b. VDOWN operates as an independent service and does not host, upload, or claim ownership of videos processed through its tools unless expressly stated otherwise.

c. Videos and other media accessed through VDOWN are generally hosted and delivered by their respective third-party platforms or content providers.

d. The availability, quality, format, resolution, and accessibility of downloadable content may depend on the original hosting platform and may change without notice.

e. We do not guarantee that every video link will be supported or that every download request will be successful.

f. VDOWN does not encourage, authorize, or condone copyright infringement, unauthorized distribution, or any other unlawful use of downloaded content.

g. Users are responsible for ensuring that they have the necessary rights or permissions before downloading, copying, sharing, or using any content obtained through VDOWN.

6. Third-Party Platforms and Content

a. VDOWN may interact with or provide tools for accessing content available on third-party websites and platforms.

b. We are independent of these platforms and are not responsible for their content, services, policies, availability, or operations.

c. We do not control third-party videos, advertisements, links, or other materials that may be accessed through our Website.

d. Any use of third-party platforms through VDOWN remains subject to the applicable terms, conditions, and policies of those platforms.

e. VDOWN is not responsible for any loss, damage, or dispute arising from your interaction with third-party websites or services.

f. Third-party trademarks, logos, names, and other identifying materials are used only for identification purposes and remain the property of their respective owners.

7. Copyright and Intellectual Property Complaints

a. VDOWN respects the intellectual property rights of content creators, copyright holders, and other rights owners.

b. We do not support or encourage the unauthorized downloading, copying, distribution, or commercial exploitation of copyrighted material.

c. If you believe that any material or functionality available through VDOWN infringes your copyright or other intellectual property rights, you may contact us with a complaint.

d. Your complaint should include:

- Your full name and contact information.
- Identification of the copyrighted work or material you believe has been infringed.
- A description of the allegedly infringing material and relevant URLs or links.
- Evidence that you own the rights or are authorized to represent the rights holder.
- A statement explaining why you believe the use is unauthorized.
- A declaration that the information provided is accurate and that you are acting in good faith.

e. We will review legitimate complaints and take appropriate action where necessary, which may include restricting access to relevant material or disabling affected functionality.

f. Where applicable, we may terminate access for users who repeatedly engage in copyright infringement.

g. Please submit copyright-related complaints through our official contact page or the email address published on our Website.

8. Privacy Policy

a. Your use of VDOWN is also governed by our Privacy Policy, which explains how we collect, use, process, and protect information when you access our Website.

b. By using VDOWN, you acknowledge that you have read and understood our Privacy Policy.

c. We may update our Privacy Policy from time to time to reflect changes in our practices, technology, or applicable legal requirements.

d. Any updates will be published on the Website. Your continued use of VDOWN after an updated Privacy Policy becomes effective constitutes acknowledgment of the revised policy, subject to applicable law.

9. Advertisements and Third-Party Services

a. VDOWN may display advertisements, sponsored content, or links to third-party products and services to support the operation and maintenance of the Website.

b. These advertisements may be provided by third-party advertising networks or service providers.

c. VDOWN does not necessarily endorse products, services, or claims made by third-party advertisers.

d. Any transactions, purchases, subscriptions, or interactions you undertake with third-party advertisers are solely between you and the relevant third party.

e. We are not responsible for the accuracy, availability, quality, or reliability of third-party products or services advertised on our Website.

10. Service Availability and Modifications

a. We aim to keep VDOWN available and operational; however, we do not guarantee uninterrupted or continuous access to the Website.

b. We reserve the right to modify, suspend, restrict, discontinue, or remove any feature or part of our Services at any time, with or without prior notice.

c. Maintenance, technical problems, server failures, updates, third-party restrictions, or other circumstances may temporarily affect the availability of VDOWN.

d. We shall not be held responsible for any inconvenience, loss, or damage resulting from temporary service interruptions or modifications, to the extent permitted by applicable law.

11. Disclaimer of Warranties

a. VDOWN and all its Services are provided on an "AS IS" and "AS AVAILABLE" basis without warranties or guarantees of any kind, whether express, implied, or statutory, except where such exclusions are prohibited by law.

b. We do not guarantee that:

- The Website will always be available, secure, or error-free.
- All video links or third-party platforms will be supported.
- Downloads will always be successful, complete, or available in a particular format or quality.
- The information or results provided through our Services will always be accurate or reliable.
- Any technical errors, bugs, or interruptions will be corrected within a particular period.

c. You use VDOWN entirely at your own discretion and risk.

d. We do not guarantee the legality, ownership, copyright status, or suitability of any content accessed through our Services.

e. You are responsible for ensuring that your use of downloaded content complies with applicable laws and the policies of the relevant content platforms.

12. Limitation of Liability

a. To the fullest extent permitted by applicable law, VDOWN and its operators, affiliates, employees, partners, and service providers shall not be liable for any direct, indirect, incidental, special, consequential, or punitive damages arising from or related to:

- Your access to or inability to use the Website.
- Your use or misuse of downloaded content.
- Copyright infringement or other violations committed by users.
- Errors, interruptions, delays, or failures affecting our Services.
- Loss of data, profits, business opportunities, or other information.
- Your interaction with third-party websites, platforms, or services.
- Unauthorized access to or alteration of your information, where liability may lawfully be excluded.

b. VDOWN shall not be responsible for any claims, disputes, or legal consequences resulting from your unauthorized downloading, reproduction, distribution, or commercial use of third-party content.

c. Nothing in these Terms excludes or limits liability that cannot legally be excluded or limited under applicable law.

13. Indemnification

a. You agree to indemnify and hold harmless VDOWN, its operators, affiliates, employees, partners, and service providers from and against reasonable claims, liabilities, damages, losses, costs, and expenses, including reasonable legal fees, arising from:

- Your violation of these Terms.
- Your misuse of VDOWN or its Services.
- Your infringement of copyright, intellectual property, privacy, or other rights belonging to third parties.
- Your violation of applicable laws or regulations.
- Any claim arising from content you access, download, distribute, or otherwise use through VDOWN.

b. This obligation shall apply to the extent permitted by applicable law.

14. Termination of Access

a. We reserve the right to suspend, restrict, or terminate your access to VDOWN at any time if we determine that you have violated these Terms or misused our Services.

b. We may also restrict access where necessary to protect the security, functionality, or integrity of the Website.

c. Upon termination, your right to use the affected Services will immediately cease.

d. Any provisions of these Terms that by their nature should survive termination shall remain in effect, including intellectual property provisions, disclaimers, limitations of liability, and indemnification obligations.

15. Changes to These Terms

a. We reserve the right to update, modify, or replace these Terms at any time.

b. Any changes will become effective when the revised Terms are published on this page, unless otherwise stated.

c. We may update the "Last Updated" date to reflect significant revisions.

d. Your continued use of VDOWN after changes are published constitutes your acceptance of the revised Terms, subject to applicable law.

e. We encourage users to review this page periodically to stay informed about our Terms of Use.

16. Governing Law and Dispute Resolution

a. These Terms shall be governed by and interpreted in accordance with the applicable laws of the jurisdiction in which VDOWN is legally operated, without regard to conflict-of-law principles.

b. Any dispute arising from or relating to your use of VDOWN shall, where possible, be resolved through good-faith discussions between the parties.

c. Where an amicable resolution cannot be reached, disputes shall be submitted to the competent courts with jurisdiction under applicable law.

d. Nothing in this section prevents either party from exercising any legal rights or remedies available under applicable consumer protection laws.

17. General Provisions

a. Entire Agreement: These Terms, together with our Privacy Policy and other applicable policies published on the Website, constitute the agreement governing your use of VDOWN.

b. Severability: If any provision of these Terms is found to be invalid or unenforceable, the remaining provisions shall continue in full force and effect.

c. No Waiver: Our failure to enforce any provision of these Terms shall not constitute a waiver of our right to enforce that provision in the future.

d. Assignment: You may not transfer or assign your rights or obligations under these Terms without our prior written consent. We may transfer our rights and obligations where permitted by applicable law.

e. Headings: Section headings are provided for convenience and do not affect the interpretation of these Terms.

f. Electronic Communications: By using VDOWN, you agree that we may communicate with you electronically where appropriate and legally permitted.

g. Language: These Terms are written in English. Where translations are provided, the English version shall prevail to the extent permitted by applicable law.

18. Contact Us

If you have questions, concerns, suggestions, or complaints regarding these Terms of Use or the operation of VDOWN, please contact us through our official Contact Us page or the contact email address published on our Website.

Thank you for using VDOWN.

We appreciate your trust and encourage you to use our Services responsibly and in accordance with applicable laws and regulations.`,
  privacyPageContent: `This Privacy Policy explains how VDOWN ("we," "us," or "our") collects, uses, maintains, and discloses information from users ("Users") of the VDOWN website ("Site"). This Privacy Policy applies to the Site and all products, features, and services offered by VDOWN.

Personal Identification Information

We may collect personal identification information from Users in various ways when they interact with our Site, services, features, or resources. Users may visit our Site anonymously without providing any personal information.

We collect personal identification information only when Users voluntarily submit it to us. Users may always choose not to provide such information, although doing so may limit their ability to access or use certain features or services on the Site.

Non-Personal Identification Information

We may collect non-personal identification information whenever Users interact with our Site. This information may include browser type, device type, operating system, Internet service provider, IP address, connection details, and other technical information about how Users access and interact with our Site.

We use this information to understand how visitors use our services, improve website performance, and enhance the overall user experience.

Web Browser Cookies

Our Site may use cookies to improve the User experience. Cookies are small data files stored on a User's device by their web browser for record-keeping purposes and, in some cases, to collect information about how the Site is used.

Users may configure their web browsers to refuse cookies or notify them whenever cookies are being sent. However, disabling cookies may affect the functionality of certain parts of our Site.

How We Use Collected Information

VDOWN may collect and use Users' information for the following purposes:

- To improve our Site: We may use feedback and usage information to improve our website, features, services, and overall user experience.
- To improve our services: Technical and usage information may help us identify problems, optimize performance, and make our video-downloading tools more reliable.
- To send periodic emails: If a User voluntarily subscribes to our mailing list, we may send emails containing website updates, announcements, news, and information about our services. Users may unsubscribe at any time by following the instructions provided in our emails or contacting us through our Site.
- To maintain website security: We may use technical information to detect suspicious activity, prevent abuse, and protect our Site against unauthorized access.

How We Protect Your Information

We adopt appropriate data collection, storage, processing, and security practices to protect against unauthorized access, alteration, disclosure, or destruction of personal information and other data stored on our Site.

Although we take reasonable steps to protect Users' information, no method of transmitting or storing information over the Internet is completely secure. Therefore, we cannot guarantee absolute security.

Sharing Your Personal Information

We do not sell, trade, or rent Users' personal identification information to others.

We may share general demographic, technical, and advertising-related information that does not identify individual Users with our business partners, trusted affiliates, advertisers, and service providers for legitimate business purposes.

We may also use third-party service providers to help operate our business and the Site, manage website activities, analyze traffic, deliver advertisements, or administer communications such as newsletters and surveys.

Where necessary, information may be shared with these third parties to perform specific services on our behalf, subject to applicable privacy requirements.

Information collected through your use of VDOWN may also be processed by third-party analytics, hosting, security, and advertising providers as described in this Privacy Policy.

Aggregate and/or De-Identified Data

To better understand how our Site is used, we may analyze information in aggregate or de-identified form. This information helps us operate, maintain, manage, and improve our website and services.

Aggregate and de-identified information does not directly identify individual Users. We may share such information with service providers, affiliates, business partners, agents, and other third parties for analytics, advertising, research, and other lawful business purposes.

Third-Party Websites

Users may encounter advertisements, links, or other content on our Site that direct them to the websites and services of our partners, suppliers, advertisers, sponsors, licensors, and other third parties.

We do not control the content, privacy practices, or policies of these external websites and are not responsible for their activities.

These third-party websites may have their own privacy policies and terms of service. Visiting or interacting with any external website is subject to its respective terms and privacy practices.

We encourage Users to review the privacy policies of third-party websites before providing them with personal information.

Advertising

Advertisements displayed on our Site may be delivered by third-party advertising partners. These advertising partners may use cookies, web beacons, or similar technologies to recognize Users' devices and collect information about their visits to this and other websites.

This information may be used to provide advertisements that are more relevant to Users' interests.

Our Privacy Policy does not govern the use of cookies or other tracking technologies by third-party advertisers. Users should consult the respective privacy policies of these advertising providers for more information about their data collection and advertising practices.

Google AdSense

Some advertisements on VDOWN may be served by Google AdSense.

Google and its advertising partners may use cookies and similar technologies to display advertisements based on Users' previous visits to our Site and other websites.

These technologies may help deliver personalized advertisements based on browsing activity and interests.

Users can learn more about how Google uses information from websites and applications that use its services by visiting Google's Privacy & Terms page:

https://policies.google.com/technologies/ads

Users may also manage or disable personalized advertising through Google's Ads Settings:

https://adssettings.google.com/

Please note that disabling personalized advertising does not necessarily mean that Users will stop seeing advertisements.

Changes to This Privacy Policy

VDOWN reserves the right to update this Privacy Policy at any time.

When changes are made, we will update the revision date on this page. We encourage Users to review this page periodically to stay informed about how we collect, use, and protect their information.

Your continued use of the Site after any changes to this Privacy Policy have been published constitutes your acceptance of those changes.

Your Acceptance of These Terms

By using VDOWN, you acknowledge that you have read and understood this Privacy Policy and agree to its terms.

If you do not agree with this Privacy Policy, please discontinue using our Site.

Your continued use of the Site following the publication of changes to this Privacy Policy will be considered acceptance of those changes.

Contacting Us

If you have any questions, concerns, or requests regarding this Privacy Policy, our website, or our privacy practices, please contact us through our Contact Page or the contact information provided on our Site.

By contacting us, you also acknowledge that your communication may be processed in accordance with our Privacy Policy.

We appreciate your trust in VDOWN and are committed to respecting your privacy while you use our services.`,
  disclaimerPageContent:
    'VDOWN does not host any copyrighted videos on its servers. All videos and audio tracks that you download are hosted directly on YouTube, TikTok, or Facebook CDNs. VDOWN is an independent Social Media Services utility and is not affiliated with or endorsed by Google LLC (YouTube), ByteDance Ltd. (TikTok), or Meta Platforms, Inc. (Facebook).',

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
      ogImage: '/favicon.svg',
      canonicalUrl: '',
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
      ogImage: '/favicon.svg',
      canonicalUrl: '',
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
      ogImage: '/favicon.svg',
      canonicalUrl: '',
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
      ogImage: '/favicon.svg',
      canonicalUrl: '',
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
  robotsTxtContent: 'User-agent: *\nAllow: /\nDisallow: /api/admin/\nSitemap: https://vdown.net/sitemap.xml',
  enableSitemap: true,
};

export default function App() {
  const [viewMode, setViewMode] = useState<'public' | 'admin'>('public');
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
  const [lang, setLang] = useState<LanguageCode>('EN');
  const [selectedPlatformMode, setSelectedPlatformMode] = useState<
    'all' | PlatformType
  >('facebook');

  // Dropdown states
  const [openDropdown, setOpenDropdown] = useState<
    null | 'howto' | 'more' | 'lang'
  >(null);
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);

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
  const [completedFormatId, setCompletedFormatId] = useState<string | null>(
    null
  );

  // Public bootstrap data from backend (with localStorage persistence fallback)
  const [settings, setSettings] = useState<ExtractorSettings>(() => {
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
  const [updates, setUpdates] = useState<UpdateItem[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [recentDownloads, setRecentDownloads] = useState<DownloadLog[]>([]);
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({});
  const [faqCategoryFilter, setFaqCategoryFilter] = useState<
    'all' | FaqItem['category']
  >('all');
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);

  const t = TRANSLATIONS[lang];

  const triggerAdminAccess = () => {
    if (isAdminAuthenticated) {
      setViewMode('admin');
    } else {
      setActiveModal('admin-login');
    }
  };

  const loadBootstrapData = async () => {
    try {
      const res = await fetch('/api/bootstrap');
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

    // Support direct /admin, #admin, or ?admin=1 entry for admin login
    const hasSavedAuth =
      localStorage.getItem('vdown_admin_auth') === 'true' ||
      sessionStorage.getItem('vdown_admin_auth') === 'true';

    if (
      window.location.pathname === '/admin' ||
      window.location.hash === '#admin' ||
      params.get('admin') === '1'
    ) {
      if (hasSavedAuth) {
        setViewMode('admin');
      } else {
        setActiveModal('admin-login');
      }
    }

    // Keyboard shortcut Ctrl+Shift+A / Cmd+Shift+A to open Admin Login
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (
          localStorage.getItem('vdown_admin_auth') === 'true' ||
          sessionStorage.getItem('vdown_admin_auth') === 'true'
        ) {
          setViewMode('admin');
        } else {
          setActiveModal('admin-login');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 1. Dynamic SEO & Meta Tags Synchronizer
  useEffect(() => {
    const seoKey =
      selectedPlatformMode === 'all' ? 'homepage' : selectedPlatformMode;
    const currentSeo =
      settings.seo?.[seoKey] || settings.seo?.homepage || DEFAULT_SETTINGS.seo.homepage;
    if (!currentSeo) return;

    if (currentSeo.title) {
      document.title = currentSeo.title;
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

    setMeta('description', currentSeo.description);
    setMeta('keywords', currentSeo.keywords);
    setMeta('og:title', currentSeo.ogTitle || currentSeo.title, true);
    setMeta('og:description', currentSeo.ogDescription || currentSeo.description, true);
    setMeta('og:image', currentSeo.ogImage || '/og-image.png', true);
    setMeta('og:type', 'website', true);
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', currentSeo.ogTitle || currentSeo.title);
    setMeta('twitter:description', currentSeo.ogDescription || currentSeo.description);
    setMeta('twitter:image', currentSeo.ogImage || '/og-image.png');

    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (currentSeo.canonicalUrl) {
      if (!canonicalLink) {
        canonicalLink = document.createElement('link');
        canonicalLink.setAttribute('rel', 'canonical');
        document.head.appendChild(canonicalLink);
      }
      canonicalLink.setAttribute('href', currentSeo.canonicalUrl);
    } else if (canonicalLink) {
      canonicalLink.remove();
    }
  }, [selectedPlatformMode, settings.seo]);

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

  const handleSelectPlatformMode = (mode: 'all' | PlatformType) => {
    setActiveModal(null);
    setSelectedPlatformMode(mode);
    setVideoUrl('');
    setResolveError(null);
    if (mode !== 'all' && resolvedVideo && resolvedVideo.platform !== mode) {
      setResolvedVideo(null);
    }
  };

  const openFullPage = (page: ActiveModalType) => {
    setActiveModal(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const preloadedBlobsRef = useRef<Record<string, string>>({});
  const inFlightPreloadsRef = useRef<Record<string, Promise<string | null>>>({});
  const [preloadedVideoBlobUrl, setPreloadedVideoBlobUrl] = useState<string | null>(null);

  const clearPreloadedBlobs = () => {
    Object.values(preloadedBlobsRef.current).forEach((url: string) => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    });
    preloadedBlobsRef.current = {};
    inFlightPreloadsRef.current = {};
    setPreloadedVideoBlobUrl(null);
  };

  const prefetchMediaBlobForFormat = (
    video: ResolvedVideo,
    format: VideoFormat,
    isPrimaryPreview = false
  ): Promise<string | null> => {
    const cacheKey = `${video.id}_${format.id}`;
    if (preloadedBlobsRef.current[cacheKey]) {
      return Promise.resolve(preloadedBlobsRef.current[cacheKey]);
    }
    if (cacheKey in inFlightPreloadsRef.current) {
      return inFlightPreloadsRef.current[cacheKey];
    }

    const filename = buildSafeDownloadFilename(video, format);
    const downloadUrl = `${buildCleanDownloadUrl(video, format, filename)}&preload=1`;

    const promise = (async (): Promise<string | null> => {
      try {
        const res = await fetch(downloadUrl);
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        // Never cache an HTML redirect or cookie-check page
        if (ct.includes('text/html')) return null;
        const buf = await res.arrayBuffer();
        // Ensure real media payload (>12KB) so 10.33KB cookie-check HTML is never saved
        if (buf.byteLength < 12000) return null;
        const mime = format.ext === 'mp3' ? 'audio/mpeg' : 'video/mp4';
        const blob = new Blob([buf], { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        preloadedBlobsRef.current[cacheKey] = blobUrl;
        if (format.ext === 'mp4' && isPrimaryPreview) {
          setPreloadedVideoBlobUrl(blobUrl);
        }
        return blobUrl;
      } catch {
        return null;
      } finally {
        delete inFlightPreloadsRef.current[cacheKey];
      }
    })();

    inFlightPreloadsRef.current[cacheKey] = promise;
    return promise;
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

    if (!rawToResolve) {
      if (activeMode !== 'all') {
        setResolveError(
          `Please paste a valid ${platformDisplayNames[activeMode]} video link first.`
        );
      } else {
        setResolveError(
          'Please paste a valid YouTube, TikTok, or Facebook video link first.'
        );
      }
      return;
    }

    const urlToResolve = normalizeInputUrl(rawToResolve);
    const detectedPlatform = detectPlatformFromUrl(urlToResolve);
    if (!detectedPlatform) {
      setResolveError(
        'Unsupported URL. Only YouTube, TikTok, and Facebook video links are supported.'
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

      // Immediately pre-load HD MP4, Normal MP4, and MP3 Blobs via proxied fetch in background
      // so clicking Download triggers an instant local Blob save on the very first click!
      const primaryVideoFmt = resolved.formats.find((f) => f.type === 'video');
      resolved.formats.forEach((fmt) => {
        void prefetchMediaBlobForFormat(
          resolved,
          fmt,
          Boolean(primaryVideoFmt && fmt.id === primaryVideoFmt.id)
        );
      });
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
    const fallbackSample =
      selectedPlatformMode === 'tiktok'
        ? settings.sampleLinks.find((s) => s.platform === 'tiktok')?.url ||
          'https://www.tiktok.com/@tiktok/video/7106594312292453675'
        : selectedPlatformMode === 'youtube'
          ? settings.sampleLinks.find((s) => s.platform === 'youtube')?.url ||
            'https://www.youtube.com/watch?v=jNQXAC9IVRw'
          : selectedPlatformMode === 'facebook'
            ? settings.sampleLinks.find((s) => s.platform === 'facebook')?.url ||
              'https://www.facebook.com/watch/?v=10153231379946729'
            : settings.sampleLinks[0]?.url ||
              'https://www.facebook.com/watch/?v=10153231379946729';
    setVideoUrl(fallbackSample);
    setResolveError(null);
  };

  const triggerBrowserBlobSave = (blobUrl: string, filename: string) => {
    const link = document.createElement('a');
    link.href = blobUrl;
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

  const handleTriggerDownload = async (
    video: ResolvedVideo,
    format: VideoFormat
  ) => {
    setDownloadingFormatId(format.id);
    setCompletedFormatId(null);
    setDownloadProgress(1);

    const fallbackFilename = buildSafeDownloadFilename(video, format);
    const cacheKey = `${video.id}_${format.id}`;
    const cachedBlobUrl = preloadedBlobsRef.current[cacheKey];

    // Case 1: Blob is already pre-loaded in memory -> trigger instant save on click!
    if (cachedBlobUrl) {
      triggerBrowserBlobSave(cachedBlobUrl, fallbackFilename);

      let pct = 1;
      const progressTimer = window.setInterval(() => {
        pct += Math.floor(Math.random() * 7) + 8;
        if (pct >= 100) {
          window.clearInterval(progressTimer);
          setDownloadProgress(100);
          setDownloadingFormatId(null);
          setCompletedFormatId(format.id);
          loadBootstrapData();
        } else {
          setDownloadProgress(pct);
        }
      }, 30);
      return;
    }

    // Case 2: Fetch via proxied window.fetch (bypasses 10.33KB __cookie_check.html on first click and Safari ITP)
    let currentPct = 1;
    const progressTimer = window.setInterval(() => {
      if (currentPct < 92) {
        currentPct += currentPct < 45 ? 4 : 2;
        setDownloadProgress(currentPct);
      }
    }, 60);

    try {
      const blobUrl = await prefetchMediaBlobForFormat(video, format);
      window.clearInterval(progressTimer);

      if (blobUrl) {
        setDownloadProgress(100);
        triggerBrowserBlobSave(blobUrl, fallbackFilename);
        setDownloadingFormatId(null);
        setCompletedFormatId(format.id);
        loadBootstrapData();
        return;
      }
    } catch {
      window.clearInterval(progressTimer);
    }

    setDownloadingFormatId(null);
    setDownloadProgress(0);
  };

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Protected Admin Dashboard View
  if (viewMode === 'admin' && isAdminAuthenticated) {
    return (
      <AdminDashboard
        onBackToSite={() => {
          setViewMode('public');
          loadBootstrapData();
        }}
        onLogout={() => {
          sessionStorage.removeItem('vdown_admin_auth');
          localStorage.removeItem('vdown_admin_auth');
          setIsAdminAuthenticated(false);
          setViewMode('public');
          setActiveModal('admin-login');
        }}
        onTestUrlInDownloader={(testUrl) => {
          setViewMode('public');
          setActiveModal(null);
          setVideoUrl(testUrl);
          handleResolveUrl(testUrl);
        }}
        onDataMutated={loadBootstrapData}
      />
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

  const filteredFaqs = faqs.filter(
    (f) => faqCategoryFilter === 'all' || f.category === faqCategoryFilter
  );

  const sampleLinks =
    Array.isArray(settings.sampleLinks) && settings.sampleLinks.length > 0
      ? settings.sampleLinks
      : DEFAULT_SETTINGS.sampleLinks;

  const isFullPageActive = Boolean(activeModal);

  return (
    <div
      className="min-h-screen w-full max-w-full pt-14 flex flex-col bg-white text-slate-800"
      onClick={() => {
        if (openDropdown) setOpenDropdown(null);
      }}
    >
      {/* =====================================================================
          TOP NAVIGATION BAR (Sticky/Fixed to Top of Viewport, No Contact Link in Top Right)
         ===================================================================== */}
      <header
        className="bg-[#2c3e50] text-white border-b border-[#1f2d3a] fixed top-0 left-0 right-0 z-40 shadow-sm w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="max-w-5xl w-full mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2 sm:gap-6">
          {/* Brand Lockup (VDOWN) */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveModal(null);
              setSelectedPlatformMode('facebook');
              setVideoUrl('');
              setResolvedVideo(null);
              setResolveError(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <VdownLogoIcon className="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-xs" />
            <span className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              {cleanBrandName}
            </span>
          </a>

          {/* Navigation Links (How to?, More, Language, Extension — No Top-Right Contact Link) */}
          <nav className="flex items-center gap-2.5 sm:gap-5 text-xs sm:text-sm font-semibold text-slate-100">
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
                    <button
                      onClick={() => {
                        setOpenDropdown(null);
                        openFullPage('howto');
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      Step-by-Step Video Guide
                    </button>
                    {sampleLinks.map((smp) => (
                      <button
                        key={smp.id}
                        onClick={() => {
                          setOpenDropdown(null);
                          setActiveModal(null);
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
                    <button
                      onClick={() => {
                        handleSelectPlatformMode('youtube');
                        setOpenDropdown(null);
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      YouTube Video &amp; MP3 Downloader
                    </button>
                    <button
                      onClick={() => {
                        handleSelectPlatformMode('tiktok');
                        setOpenDropdown(null);
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      TikDown — TikTok No-Watermark
                    </button>
                    <button
                      onClick={() => {
                        handleSelectPlatformMode('facebook');
                        setOpenDropdown(null);
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      FDown — Facebook Reels &amp; Watch
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      onClick={() => {
                        setOpenDropdown(null);
                        openFullPage('batch');
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-semibold text-[#00a950] cursor-pointer"
                    >
                      Batch Multi-URL Downloader
                    </button>
                    <button
                      onClick={() => {
                        setOpenDropdown(null);
                        openFullPage('extension');
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs sm:text-sm hover:bg-slate-100 font-medium cursor-pointer"
                    >
                      Chrome Extension &amp; Bookmarklet
                    </button>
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
                  <span className="font-mono text-[11px] bg-white/10 px-1.5 py-0.5 rounded">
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

            {/* Chrome Extension Quick Trigger */}
            {settings.showNavExtension && (
              <button
                onClick={() => openFullPage('extension')}
                className="flex items-center gap-1 hover:text-[#00a950] transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
                title="Browser Extension & 1-Click Helper"
              >
                <Layers className="w-4 h-4 text-[#00a950] shrink-0" />
                <span className="hidden sm:inline">Extension</span>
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
          <SiteModals
            activeModal={activeModal}
            settings={settings}
            onClose={() => {
              setActiveModal(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSelectSampleUrl={(url) => {
              setActiveModal(null);
              setVideoUrl(url);
              handleResolveUrl(url);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onTriggerDownload={handleTriggerDownload}
            onAdminAuthenticated={() => {
              setIsAdminAuthenticated(true);
              setActiveModal(null);
              setViewMode('admin');
            }}
          />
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
                className="text-lg sm:text-xl md:text-2xl font-bold text-[#2c3e50] mt-1.5 px-1"
                style={{ textWrap: 'balance' }}
              >
                {heroHeading}
              </h1>
              <p className="text-sm sm:text-base text-slate-500 mt-1 px-2">
                {lang === 'EN' ? settings.siteTagline || t.subtitle : t.subtitle}
              </p>

              {/* Interactive Platform Switcher Tabs (Facebook / YouTube / TikTok) */}
              {settings.showPlatformTabs && (
                <div className="mt-5 inline-flex items-center justify-center gap-1 sm:gap-2 p-1.5 bg-[#e6ecf1] rounded-md max-w-full mx-auto">
                  {(
                    [
                      { id: 'facebook', name: 'Facebook', note: '' },
                      { id: 'youtube', name: 'YouTube', note: '' },
                      { id: 'tiktok', name: 'TikTok', note: ' (no watermark)' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleSelectPlatformMode(tab.id)}
                      className={`px-2.5 sm:px-5 py-2 sm:py-2.5 rounded text-sm sm:text-base md:text-lg transition-colors cursor-pointer whitespace-nowrap ${
                        selectedPlatformMode === tab.id
                          ? 'bg-[#00a950] text-white shadow-xs'
                          : 'text-[#2c3e50] hover:bg-white/60'
                      }`}
                    >
                      <span className="font-extrabold sm:font-black tracking-tight">{tab.name}</span>
                      {tab.note && (
                        <span className="font-normal text-xs sm:text-sm md:text-base opacity-90">
                          {tab.note}
                        </span>
                      )}
                    </button>
                  ))}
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
                    className="flex-1 py-3.5 px-1.5 text-sm sm:text-base text-slate-800 placeholder:text-slate-400 focus:outline-none min-w-0"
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
                    className="bg-[#2c3e50] hover:bg-[#00a950] text-white font-bold text-sm sm:text-base px-4 sm:px-6 py-3.5 flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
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
                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-500 px-1">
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
                <div className="mt-4 max-w-2xl w-full mx-auto p-3.5 bg-red-50 border border-red-200 rounded text-red-700 text-xs sm:text-sm flex items-center justify-between gap-2 text-left">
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
                <VideoResultCard
                  video={resolvedVideo}
                  elapsedMs={elapsedMs}
                  preloadedVideoBlobUrl={preloadedVideoBlobUrl}
                  onTriggerDownload={handleTriggerDownload}
                  downloadingFormatId={downloadingFormatId}
                  downloadProgress={downloadProgress}
                  completedFormatId={completedFormatId}
                  onReset={() => {
                    clearPreloadedBlobs();
                    setResolvedVideo(null);
                    setVideoUrl('');
                  }}
                />
              )}

              {/* "How to Use VDOWN" Button */}
              {settings.showHowToBtn && (
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => openFullPage('howto')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-sm font-bold rounded shadow-xs transition-colors cursor-pointer"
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
              <section aria-labelledby="updates-heading" className="w-full">
                <div className="border border-[#2c3e50] rounded-t-sm bg-white shadow-xs overflow-hidden">
                  {/* Dark Header Bar */}
                  <div className="bg-[#2c3e50] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm sm:text-base font-bold">
                      <Bell className="w-4 h-4 fill-current shrink-0" />
                      <h2 id="updates-heading">
                        {lang === 'EN'
                          ? settings.updatesSectionTitle || t.updatesHeader
                          : t.updatesHeader}
                      </h2>
                    </div>
                    <span className="text-xs text-slate-300">
                      {settings.updatesSectionSubtitle ||
                        'YouTube · TikTok · Facebook Engine'}
                    </span>
                  </div>

                  {/* Scrollable Updates List */}
                  <div className="p-3.5 sm:p-4 space-y-3 max-h-[390px] overflow-y-auto updates-scroll bg-white">
                    {updates.map((upd) => (
                      <div
                        key={upd.id}
                        className={`p-3.5 sm:p-4 rounded text-white text-sm sm:text-[15px] leading-relaxed shadow-2xs break-words ${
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
              <section aria-labelledby="faq-heading" className="w-full">
                <div className="border border-[#2c3e50] rounded-sm bg-white shadow-xs overflow-hidden">
                  {/* Header Bar */}
                  <div className="bg-[#2c3e50] text-white px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm sm:text-base font-bold">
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
                            <span className="text-sm sm:text-[15px] font-bold text-[#2c3e50] break-words">
                              {faq.question}
                            </span>
                            {isOpen ? (
                              <ChevronUp className="w-4 h-4 text-[#2c3e50] shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#2c3e50] shrink-0" />
                            )}
                          </button>

                          {isOpen && (
                            <div className="px-4 py-3.5 bg-white text-sm sm:text-[15px] text-slate-600 leading-relaxed border-t border-slate-200/80 break-words">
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
              <section className="border border-slate-200 rounded-sm bg-white overflow-hidden w-full">
                <div className="bg-slate-100 border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#2c3e50]">
                    <History className="w-4 h-4 text-[#00a950] shrink-0" />
                    <span>
                      {settings.recentSectionTitle === 'Recent Stream Resolutions'
                        ? 'Recent Streams'
                        : settings.recentSectionTitle || 'Recent Streams'}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500 shrink-0">
                    Live Multi-CDN Queue
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {recentDownloads.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-sm hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-bold uppercase text-xs text-[#2c3e50] shrink-0">
                          {item.platform}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-700 truncate font-medium">
                          {item.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs text-slate-500 font-mono tabular-nums hidden sm:inline">
                          {item.quality} · {item.size}
                        </span>
                        <button
                          onClick={() => {
                            setVideoUrl(item.url);
                            handleResolveUrl(item.url);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="text-xs sm:text-sm font-bold text-[#00a950] hover:underline cursor-pointer whitespace-nowrap"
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
      <footer className="w-full bg-[#f5f7f9] border-t border-[#e4e9ed] py-8 px-4 text-center text-xs sm:text-sm leading-relaxed text-slate-700 mt-auto">
        <div className="max-w-4xl w-full mx-auto space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[#00a950] font-semibold">
            <button
              onClick={() => openFullPage('about')}
              className="hover:underline cursor-pointer"
            >
              About Us
            </button>
            <span className="text-slate-400">|</span>
            <button
              onClick={() => openFullPage('contact')}
              className="hover:underline cursor-pointer"
            >
              Contact Us
            </button>
            <span className="text-slate-400">|</span>
            <button
              onClick={() => openFullPage('privacy')}
              className="hover:underline cursor-pointer"
            >
              Privacy Policy
            </button>
            <span className="text-slate-400">|</span>
            <button
              onClick={() => openFullPage('terms')}
              className="hover:underline cursor-pointer"
            >
              Terms of Use
            </button>
            <span className="text-slate-400">|</span>
            <button
              onClick={() => openFullPage('howto')}
              className="hover:underline cursor-pointer"
            >
              How to Download Videos
            </button>
          </div>

          <p className="text-slate-600 break-words">
            {settings.footerDisclaimerLine1 ||
              `${cleanBrandName} does not host any videos on its servers. All videos that you download are hosted on YouTube, TikTok, or Facebook's CDNs.`}
          </p>

          <p className="font-bold text-[#2c3e50] break-words">
            {settings.footerDisclaimerLine2 ||
              `${cleanBrandName} is a Social Media Services website and is not associated by any means to Google LLC, ByteDance Ltd., or Meta Platforms, Inc.`}{' '}
            <button
              onClick={() => openFullPage('disclaimer')}
              className="text-[#00a950] hover:underline font-bold cursor-pointer"
            >
              Read the full Disclaimer
            </button>
            .
          </p>
        </div>
      </footer>
    </div>
  );
}

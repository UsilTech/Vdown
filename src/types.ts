export type PlatformType = 'youtube' | 'tiktok' | 'facebook';

export interface VideoFormat {
  id: string;
  quality: string;
  label: string;
  ext: 'mp4' | 'mp3' | 'webm';
  type: 'video' | 'audio';
  size: string;
  noWatermark?: boolean;
  fps?: number;
  bitrate?: string;
  directUrl?: string;
  audioUrl?: string;
}

export interface ResolvedVideo {
  id: string;
  url: string;
  platform: PlatformType;
  videoId: string;
  title: string;
  author: string;
  authorHandle?: string;
  thumbnail: string;
  previewVideoUrl: string;
  embedUrl?: string;
  preferEmbedPreview?: boolean;
  width?: number;
  height?: number;
  aspectRatio?: string;
  duration: string;
  durationSeconds: number;
  views: string;
  publishedAt: string;
  isLiveExtracted: boolean;
  formats: VideoFormat[];
  createdAt: string;
}

export interface UpdateItem {
  id: string;
  dateLabel: string;
  content: string;
  highlightText?: string;
  variant: 'green' | 'blue';
  iconType: 'gear' | 'burst';
  pinned?: boolean;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  defaultOpen?: boolean;
  category: 'general' | 'youtube' | 'tiktok' | 'facebook';
}

export interface SampleLinkItem {
  id: string;
  label: string;
  platform: PlatformType;
  url: string;
}

export interface DownloadLog {
  id: string;
  timestamp: string;
  platform: PlatformType;
  title: string;
  url: string;
  quality: string;
  ext: string;
  size: string;
  status: 'completed' | 'resolved' | 'failed';
  durationMs: number;
  clientRegion: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  videoUrl?: string;
  message: string;
  status: 'new' | 'read' | 'resolved';
  createdAt: string;
}

export interface SeoPageMeta {
  title: string;
  description: string;
  keywords: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  canonicalUrl?: string;
}

export interface SeoSettings {
  homepage: SeoPageMeta;
  youtube: SeoPageMeta;
  tiktok: SeoPageMeta;
  facebook: SeoPageMeta;
}

export interface CustomCodeSettings {
  enableHeaderCode: boolean;
  headerCode: string;
  enableBodyCode: boolean;
  bodyCode: string;
  enableFooterCode: boolean;
  footerCode: string;
}

export interface SiteAnnouncement {
  enabled: boolean;
  message: string;
  type: 'green' | 'blue' | 'amber' | 'purple';
  closable?: boolean;
}

export interface ExtractorSettings {
  // Core Brand & Theme
  siteName: string;
  siteTagline: string;
  brandColor: string;

  // Header & Navigation Visibility
  showNavHowTo: boolean;
  showNavMore: boolean;
  showNavLanguage: boolean;
  showNavExtension: boolean;
  showNavContact: boolean;

  // Hero Section Content & Toggles
  heroAllTitle: string;
  heroYoutubeTitle: string;
  heroTiktokTitle: string;
  heroFacebookTitle: string;
  inputPlaceholder: string;
  downloadBtnText: string;
  howToUseBtnText: string;
  showPlatformTabs: boolean;
  showQuickSamples: boolean;
  showHowToBtn: boolean;
  sampleLinks: SampleLinkItem[];

  // Homepage Sections Visibility & Titles
  showUpdatesSection: boolean;
  updatesSectionTitle: string;
  updatesSectionSubtitle: string;
  showFaqSection: boolean;
  faqSectionTitle: string;
  showFaqCategoryFilter: boolean;
  showRecentSection: boolean;
  recentSectionTitle: string;

  // Footer & Legal Pages Content
  footerTitle: string;
  footerDisclaimerLine1: string;
  footerDisclaimerLine2: string;
  aboutPageContent: string;
  termsPageContent: string;
  privacyPageContent: string;
  disclaimerPageContent: string;

  // Platform Extractors & Limits
  youtubeEnabled: boolean;
  tiktokEnabled: boolean;
  facebookEnabled: boolean;
  tiktokRemoveWatermarkDefault: boolean;
  facebookHdDefault: boolean;
  maxVideoResolution: '4K' | '1080p' | '720p';
  mp3Bitrate: '320kbps' | '256kbps' | '192kbps' | '128kbps';
  rateLimitPerMinute: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;

  // Dedicated SEO Meta Configuration (Homepage, YouTube, TikTok, Facebook)
  seo: SeoSettings;

  // Custom Code Inserter (Header, Body, Footer)
  customCode: CustomCodeSettings;

  // Other Important Site Settings
  siteAnnouncement: SiteAnnouncement;
  maxDownloadSizeMb: number;
  defaultQuality: '1080p' | '720p' | '480p' | 'best';
  cacheRetentionHours: number;
  robotsTxtContent: string;
  enableSitemap: boolean;
}

export interface AdminStats {
  totalDownloads: number;
  totalResolved: number;
  bandwidthTransferredGb: number;
  avgResponseTimeMs: number;
  successRate: number;
  byPlatform: {
    youtube: number;
    tiktok: number;
    facebook: number;
  };
  dailyActivity: {
    date: string;
    youtube: number;
    tiktok: number;
    facebook: number;
  }[];
}

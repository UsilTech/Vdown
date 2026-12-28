import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Download,
  Bell,
  HelpCircle,
  MessageSquare,
  Trash2,
  Plus,
  Check,
  RefreshCw,
  Search,
  ArrowLeft,
  Sliders,
  Edit3,
  X,
  Play,
  Layout,
  LogOut,
  Eye,
  EyeOff,
  FileText,
  Link2,
  Globe,
  Code2,
  Shield,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  PanelLeftClose,
  PanelLeft,
  ExternalLink,
  Server,
  Sparkles,
  Layers,
  Info,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Share2,
  Upload,
  KeyRound,
} from 'lucide-react';
import type {
  AdminStats,
  ExtractorSettings,
  UpdateItem,
  FaqItem,
  DownloadLog,
  ContactMessage,
  PlatformType,
  SampleLinkItem,
  SeoPageMeta,
} from '../types';
import { VdownLogoIcon } from './VdownLogoIcon';

interface AdminDashboardProps {
  adminToken?: string;
  onAdminTokenChange?: (token: string) => void;
  onBackToSite: () => void;
  onLogout: () => void;
  onTestUrlInDownloader: (url: string) => void;
  onDataMutated: () => void;
}

type AdminTab =
  | 'overview'
  | 'logs'
  | 'seo'
  | 'code-inserter'
  | 'extractors'
  | 'site-settings'
  | 'frontend'
  | 'updates'
  | 'faqs'
  | 'messages';

interface CookieStatus {
  configured: boolean;
  source: 'env' | 'app' | 'none';
  appFileExists: boolean;
  envOverridesApp: boolean;
  sizeBytes: number;
  lineCount: number;
  updatedAt: string | null;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminToken = '',
  onAdminTokenChange,
  onBackToSite,
  onLogout,
  onTestUrlInDownloader,
  onDataMutated,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [settings, setSettings] = useState<ExtractorSettings | null>(null);
  const [updates, setUpdates] = useState<UpdateItem[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [logs, setLogs] = useState<DownloadLog[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);

  // Collapsible sidebar groups & SEO active platform
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    analytics: false,
    seo: false,
    settings: false,
    content: false,
  });
  const [activeSeoPlatform, setActiveSeoPlatform] = useState<
    'homepage' | 'youtube' | 'tiktok' | 'facebook'
  >('homepage');
  const [purgingCache, setPurgingCache] = useState(false);
  const [resettingStats, setResettingStats] = useState(false);

  // Logs filter state
  const [logPlatformFilter, setLogPlatformFilter] = useState<'all' | PlatformType>('all');
  const [logSearch, setLogSearch] = useState('');

  // New / Edit Update form state
  const [editingUpdateId, setEditingUpdateId] = useState<string | null>(null);
  const [newUpdateDate, setNewUpdateDate] = useState('15 November 2026');
  const [newUpdateContent, setNewUpdateContent] = useState('');
  const [newUpdateVariant, setNewUpdateVariant] = useState<'green' | 'blue'>('green');
  const [newUpdateIcon, setNewUpdateIcon] = useState<'gear' | 'burst'>('gear');

  // New / Edit FAQ form state
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [newFaqQuestion, setNewFaqQuestion] = useState('');
  const [newFaqAnswer, setNewFaqAnswer] = useState('');
  const [newFaqCategory, setNewFaqCategory] = useState<FaqItem['category']>('general');
  const [newFaqDefaultOpen, setNewFaqDefaultOpen] = useState(false);

  // Sample link editor state
  const [newSampleLabel, setNewSampleLabel] = useState('');
  const [newSamplePlatform, setNewSamplePlatform] = useState<PlatformType>('facebook');
  const [newSampleUrl, setNewSampleUrl] = useState('');

  // In-app YouTube Cookies Manager state
  const [cookieStatus, setCookieStatus] = useState<CookieStatus | null>(null);
  const [cookieText, setCookieText] = useState('');
  const [cookieLoading, setCookieLoading] = useState(false);
  const [cookieSaving, setCookieSaving] = useState(false);
  const [cookieError, setCookieError] = useState<string | null>(null);
  const [cookieSuccess, setCookieSuccess] = useState<string | null>(null);
  const [unlockUsername, setUnlockUsername] = useState('');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const fetchCookieStatus = async (tokenOverride?: string) => {
    const tok = tokenOverride ?? adminToken;
    if (!tok) return;
    setCookieLoading(true);
    setCookieError(null);
    try {
      const res = await fetch(`/api/admin/cookies?_=${Date.now()}`, {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (res.status === 401) {
        onAdminTokenChange?.('');
        setCookieStatus(null);
        return;
      }
      if (res.ok) {
        const data: CookieStatus = await res.json();
        setCookieStatus(data);
      }
    } catch {
      setCookieError('Could not load YouTube cookies status.');
    } finally {
      setCookieLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'extractors' && adminToken) {
      fetchCookieStatus(adminToken);
    }
  }, [activeTab, adminToken]);

  const handleUnlockCookies = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlocking(true);
    setCookieError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: unlockUsername.trim(),
          password: unlockPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.authenticated || !data.token) {
        setCookieError(data.error || 'Invalid admin credentials.');
        return;
      }
      setUnlockPassword('');
      onAdminTokenChange?.(data.token);
      await fetchCookieStatus(data.token);
    } catch {
      setCookieError('Unable to verify admin credentials.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleCookieFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCookieError(null);
    setCookieSuccess(null);
    if (file.size > 95 * 1024) {
      setCookieError('File is too large (max 95 KB). Export YouTube cookies only.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setCookieText(text);
    };
    reader.onerror = () => {
      setCookieError('Could not read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveCookies = async () => {
    if (!adminToken) return;
    if (!cookieText.trim()) {
      setCookieError('Paste your Netscape cookies.txt text or choose a .txt file first.');
      return;
    }
    setCookieSaving(true);
    setCookieError(null);
    setCookieSuccess(null);
    try {
      const res = await fetch('/api/admin/cookies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ content: cookieText }),
      });
      const data = await res.json();
      if (res.status === 401) {
        onAdminTokenChange?.('');
        setCookieError('Session expired. Please unlock Cookie Manager again.');
        return;
      }
      if (!res.ok) {
        setCookieError(data.error || 'Failed to save cookies.');
        return;
      }
      setCookieStatus(data);
      setCookieText('');
      setCookieSuccess('YouTube cookies saved securely on the server. Active immediately — no restart needed.');
      showNotice('YouTube cookies updated.');
    } catch {
      setCookieError('Network error while saving cookies.');
    } finally {
      setCookieSaving(false);
    }
  };

  const handleDeleteCookies = async () => {
    if (!adminToken) return;
    setCookieSaving(true);
    setCookieError(null);
    setCookieSuccess(null);
    try {
      const res = await fetch('/api/admin/cookies', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (res.status === 401) {
        onAdminTokenChange?.('');
        setCookieError('Session expired. Please unlock Cookie Manager again.');
        return;
      }
      if (!res.ok) {
        setCookieError(data.error || 'Failed to remove cookies.');
        return;
      }
      setCookieStatus(data);
      setCookieText('');
      setCookieSuccess('Saved YouTube cookies removed from the server.');
      showNotice('Saved YouTube cookies removed.');
    } catch {
      setCookieError('Network error while removing cookies.');
    } finally {
      setCookieSaving(false);
    }
  };

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/dashboard?_=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats);
        setSettings(data.settings);
        setUpdates(data.updates || []);
        setFaqs(data.faqs || []);
        setLogs(data.logs || []);
        setMessages(data.messages || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleSaveSettings = async (e?: React.FormEvent, customSettings?: ExtractorSettings) => {
    if (e) e.preventDefault();
    const payload = customSettings || settings;
    if (!payload) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
        onDataMutated();
        showNotice('Frontend & extractor configuration saved.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddSampleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || !newSampleLabel.trim() || !newSampleUrl.trim()) return;
    const item: SampleLinkItem = {
      id: `smp-${Date.now()}`,
      label: newSampleLabel.trim(),
      platform: newSamplePlatform,
      url: newSampleUrl.trim(),
    };
    const updated: ExtractorSettings = {
      ...settings,
      sampleLinks: [...(settings.sampleLinks || []), item],
    };
    setSettings(updated);
    setNewSampleLabel('');
    setNewSampleUrl('');
    await handleSaveSettings(undefined, updated);
  };

  const handleRemoveSampleLink = async (id: string) => {
    if (!settings) return;
    const updated: ExtractorSettings = {
      ...settings,
      sampleLinks: (settings.sampleLinks || []).filter((s) => s.id !== id),
    };
    setSettings(updated);
    await handleSaveSettings(undefined, updated);
  };

  const handleSaveUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUpdateDate.trim() || !newUpdateContent.trim()) return;
    setSaving(true);
    try {
      if (editingUpdateId) {
        const res = await fetch(`/api/admin/updates/${editingUpdateId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dateLabel: newUpdateDate.trim(),
            content: newUpdateContent.trim(),
            variant: newUpdateVariant,
            iconType: newUpdateIcon,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setUpdates(data.updates);
          setEditingUpdateId(null);
          setNewUpdateContent('');
          onDataMutated();
          showNotice('Update announcement modified.');
        } else {
          const err = await res.json().catch(() => ({}));
          showNotice(err.error || 'Failed to save update changes.');
        }
      } else {
        const res = await fetch('/api/admin/updates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dateLabel: newUpdateDate.trim(),
            content: newUpdateContent.trim(),
            variant: newUpdateVariant,
            iconType: newUpdateIcon,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setUpdates(data.updates);
          setNewUpdateContent('');
          onDataMutated();
          showNotice('New update published to homepage.');
        } else {
          const err = await res.json().catch(() => ({}));
          showNotice(err.error || 'Failed to publish update.');
        }
      }
    } catch {
      showNotice('Network error while publishing update.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUpdate = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/updates/${id}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        setUpdates(data.updates);
        onDataMutated();
        showNotice('Update entry removed.');
      } else {
        showNotice('Failed to delete update entry.');
      }
    } catch {
      showNotice('Network error while removing update.');
    }
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFaqQuestion.trim() || !newFaqAnswer.trim()) return;
    setSaving(true);
    try {
      if (editingFaqId) {
        const res = await fetch(`/api/admin/faqs/${editingFaqId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: newFaqQuestion,
            answer: newFaqAnswer,
            category: newFaqCategory,
            defaultOpen: newFaqDefaultOpen,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setFaqs(data.faqs);
          setEditingFaqId(null);
          setNewFaqQuestion('');
          setNewFaqAnswer('');
          setNewFaqDefaultOpen(false);
          onDataMutated();
          showNotice('FAQ item updated.');
        }
      } else {
        const res = await fetch('/api/admin/faqs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: newFaqQuestion,
            answer: newFaqAnswer,
            category: newFaqCategory,
            defaultOpen: newFaqDefaultOpen,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setFaqs(data.faqs);
          setNewFaqQuestion('');
          setNewFaqAnswer('');
          setNewFaqDefaultOpen(false);
          onDataMutated();
          showNotice('FAQ added to homepage.');
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFaq = async (id: string) => {
    const res = await fetch(`/api/admin/faqs/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      setFaqs(data.faqs);
      onDataMutated();
      showNotice('FAQ deleted.');
    }
  };

  const handleDeleteLog = async (id: string) => {
    const res = await fetch(`/api/admin/logs/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs);
      onDataMutated();
      showNotice('Log entry removed.');
    }
  };

  const handleClearLogs = async () => {
    const res = await fetch('/api/admin/logs/clear', { method: 'POST' });
    if (res.ok) {
      setLogs([]);
      onDataMutated();
      showNotice('All download logs cleared.');
    }
  };

  const handleUpdateMessageStatus = async (
    id: string,
    status: ContactMessage['status']
  ) => {
    const res = await fetch(`/api/admin/messages/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages);
      showNotice(`Ticket marked as ${status}.`);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    const res = await fetch(`/api/admin/messages/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages);
      showNotice('Message deleted.');
    }
  };

  const filteredLogs = logs.filter((log) => {
    const matchesPlatform =
      logPlatformFilter === 'all' || log.platform === logPlatformFilter;
    const matchesSearch =
      !logSearch.trim() ||
      log.title.toLowerCase().includes(logSearch.toLowerCase()) ||
      log.url.toLowerCase().includes(logSearch.toLowerCase()) ||
      log.quality.toLowerCase().includes(logSearch.toLowerCase());
    return matchesPlatform && matchesSearch;
  });

  const unreadMessagesCount = messages.filter((m) => m.status === 'new').length;

  const handlePurgeCache = async () => {
    setPurgingCache(true);
    try {
      const res = await fetch('/api/admin/cache/clear', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        showNotice(data.message || 'Media cache cleared successfully.');
      }
    } finally {
      setPurgingCache(false);
    }
  };

  const handleResetStats = async () => {
    setResettingStats(true);
    try {
      const res = await fetch('/api/admin/stats/reset', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.stats) setStats(data.stats);
        if (Array.isArray(data.logs)) setLogs(data.logs);
        onDataMutated();
        showNotice('Analytics and platform counters reset to zero.');
      }
    } finally {
      setResettingStats(false);
    }
  };

  const handleApplySeoPreset = (platform: 'homepage' | 'youtube' | 'tiktok' | 'facebook') => {
    if (!settings) return;
    const presets: Record<string, SeoPageMeta> = {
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
    };

    const updated = {
      ...settings,
      seo: {
        ...settings.seo,
        [platform]: presets[platform],
      },
    };
    setSettings(updated);
    showNotice(`Applied recommended ${platform} SEO preset.`);
  };

  const tabTitleMap: Record<AdminTab, string> = {
    overview: 'Analytics & Platform Overview',
    logs: 'Download Queue & Extraction Logs',
    seo: 'SEO & Search Engine Metadata (Homepage, YouTube, TikTok, Facebook)',
    'code-inserter': 'Custom Code Inserter (Header, Body & Footer Scripts)',
    extractors: 'Platform Extractors & Engine Configuration',
    'site-settings': 'Site Configuration, Announcements & Security',
    frontend: 'Frontend Sections & Content Manager',
    updates: 'Homepage Updates Banner Manager',
    faqs: 'Frequently Asked Questions Manager',
    messages: 'User Support & Contact Inbox',
  };

  const sidebarGroups = [
    {
      id: 'analytics',
      title: 'Analytics & Activity',
      items: [
        { id: 'overview' as AdminTab, label: 'Overview & Metrics', icon: BarChart3 },
        { id: 'logs' as AdminTab, label: 'Download Logs', icon: Download, badge: logs.length },
      ],
    },
    {
      id: 'seo-code',
      title: 'SEO & Code Inserters',
      items: [
        { id: 'seo' as AdminTab, label: 'SEO & Meta Tags', icon: Globe },
        { id: 'code-inserter' as AdminTab, label: 'Custom Code Inserter', icon: Code2 },
      ],
    },
    {
      id: 'engines',
      title: 'Platform & Site Settings',
      items: [
        { id: 'extractors' as AdminTab, label: 'Platform Extractors', icon: Sliders },
        { id: 'site-settings' as AdminTab, label: 'Site Settings & Security', icon: Shield },
      ],
    },
    {
      id: 'content',
      title: 'Content & Management',
      items: [
        { id: 'frontend' as AdminTab, label: 'Frontend Sections CMS', icon: Layout },
        { id: 'updates' as AdminTab, label: 'Updates Section', icon: Bell, badge: updates.length },
        { id: 'faqs' as AdminTab, label: 'FAQ Section', icon: HelpCircle, badge: faqs.length },
        {
          id: 'messages' as AdminTab,
          label: 'Contact Inbox',
          icon: MessageSquare,
          badge: unreadMessagesCount || undefined,
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Sidebar Navigation (Collapsible: 260px or 64px) */}
      <aside
        className={`w-full ${
          isSidebarCollapsed ? 'md:w-16' : 'md:w-64'
        } bg-[#2c3e50] text-white shrink-0 flex flex-col justify-between border-r border-slate-800 transition-all duration-200`}
      >
        <div>
          {/* Brand Header */}
          <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <VdownLogoIcon className="w-8 h-8 drop-shadow-xs shrink-0" />
              {!isSidebarCollapsed && (
                <div className="min-w-0">
                  <div className="font-bold tracking-tight text-white text-sm sm:text-base leading-none truncate">
                    VDOWN
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-[#00a950] font-semibold mt-0.5 truncate">
                    Control Center (@VdowN)
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="hidden md:flex p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded transition-colors cursor-pointer shrink-0"
              title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isSidebarCollapsed ? (
                <PanelLeft className="w-4 h-4 text-[#00a950]" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Collapsible Navigation Groups */}
          <nav className="p-2 space-y-2.5 overflow-y-auto max-h-[calc(100vh-190px)]">
            {sidebarGroups.map((group) => {
              const isCollapsed = Boolean(collapsedSections[group.id]);
              const hasActiveItem = group.items.some((i) => i.id === activeTab);
              return (
                <div key={group.id} className="space-y-1">
                  {!isSidebarCollapsed && (
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedSections((prev) => ({
                          ...prev,
                          [group.id]: !prev[group.id],
                        }))
                      }
                      className="w-full flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-white rounded transition-colors cursor-pointer select-none"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        {group.title}
                        {hasActiveItem && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#00a950] shrink-0" />
                        )}
                      </span>
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </button>
                  )}

                  {(!isCollapsed || isSidebarCollapsed) && (
                    <div className="space-y-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setActiveTab(item.id)}
                            title={isSidebarCollapsed ? item.label : undefined}
                            className={`w-full flex items-center ${
                              isSidebarCollapsed
                                ? 'justify-center p-2.5'
                                : 'justify-between px-3 py-2'
                            } rounded text-xs font-semibold transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#00a950] text-white shadow-xs'
                                : 'text-slate-300 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" />
                              {!isSidebarCollapsed && (
                                <span className="truncate">{item.label}</span>
                              )}
                            </div>
                            {!isSidebarCollapsed &&
                              item.badge !== undefined &&
                              item.badge > 0 && (
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] rounded font-mono tabular-nums shrink-0 ml-1 ${
                                    isActive
                                      ? 'bg-black/20 text-white'
                                      : 'bg-white/10 text-slate-200'
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                            {isSidebarCollapsed &&
                              item.badge !== undefined &&
                              item.badge > 0 && (
                                <span className="w-2 h-2 rounded-full bg-emerald-400 absolute top-1 right-1" />
                              )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Bottom Actions: Collapse Menu, Preview Site & Logout */}
        <div className="p-3 border-t border-white/10 space-y-1.5">
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className={`hidden md:flex w-full py-2 ${
              isSidebarCollapsed ? 'px-2 justify-center' : 'px-3 justify-start'
            } text-slate-300 hover:text-white hover:bg-white/10 rounded text-xs font-semibold items-center gap-2 transition-colors cursor-pointer`}
            title={isSidebarCollapsed ? 'Expand menu' : 'Collapse menu'}
          >
            {isSidebarCollapsed ? (
              <ChevronRight className="w-4 h-4 text-[#00a950] shrink-0" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4 text-[#00a950] shrink-0" />
                <span>Collapse menu</span>
              </>
            )}
          </button>
          <button
            onClick={onBackToSite}
            className={`w-full py-2 ${
              isSidebarCollapsed ? 'px-2' : 'px-3'
            } bg-white/10 hover:bg-white/15 text-white rounded text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer`}
            title="View Public Site"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            {!isSidebarCollapsed && <span>View Public Site</span>}
          </button>
          <button
            onClick={onLogout}
            className={`w-full py-2 ${
              isSidebarCollapsed ? 'px-2' : 'px-3'
            } bg-red-500/20 hover:bg-red-500/30 text-red-200 rounded text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer`}
            title="Sign Out (@VdowN)"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!isSidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30 shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="hidden md:flex p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer shrink-0"
              title={isSidebarCollapsed ? 'Expand sidebar menu' : 'Collapse sidebar menu'}
            >
              {isSidebarCollapsed ? (
                <PanelLeft className="w-4 h-4 text-[#00a950]" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {tabTitleMap[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {toast && (
              <div className="hidden sm:flex px-2.5 py-1 bg-[#00a950]/10 border border-[#00a950]/30 text-[#008f43] text-xs font-semibold rounded items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                <span>{toast}</span>
              </div>
            )}

            <button
              onClick={fetchAdminData}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Refresh Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
          {/* 1. OVERVIEW TAB */}
          {activeTab === 'overview' && stats && (
            <>
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs font-medium text-slate-500">
                    Total Video Downloads
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
                    {stats.totalDownloads.toLocaleString()}
                  </div>
                  <div
                    className={`text-xs font-semibold mt-1 ${
                      stats.totalDownloads === 0 ? 'text-slate-500' : 'text-[#00a950]'
                    }`}
                  >
                    {stats.totalDownloads === 0
                      ? 'Waiting for first download'
                      : 'Real-time downloads counted'}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs font-medium text-slate-500">
                    Links Resolved
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
                    {stats.totalResolved.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {stats.totalResolved === 0
                      ? 'No links resolved yet'
                      : `${stats.successRate}% extraction rate`}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs font-medium text-slate-500">
                    CDN Bandwidth Streamed
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
                    {stats.bandwidthTransferredGb.toLocaleString()} GB
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Direct MP4 &amp; MP3 streams
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-4">
                  <div className="text-xs font-medium text-slate-500">
                    Avg Resolution Latency
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
                    {stats.avgResponseTimeMs} ms
                  </div>
                  <div className="text-xs text-[#00a950] font-semibold mt-1">
                    {stats.avgResponseTimeMs === 0
                      ? 'Ready for requests'
                      : 'All 3 extractors online'}
                  </div>
                </div>
              </div>

              {/* Quick Section Shortcuts */}
              <div className="bg-white border border-slate-200 rounded-md p-5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Frontend Section Management Shortcuts
                    </h2>
                    <p className="text-xs text-slate-500">
                      Jump directly to edit any section displayed on the public VDOWN homepage.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <button
                    onClick={() => setActiveTab('frontend')}
                    className="p-3.5 border border-slate-200 hover:border-[#00a950] rounded text-left transition-colors cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#00a950] flex items-center gap-1.5">
                      <Layout className="w-3.5 h-3.5 text-[#00a950]" />
                      <span>Hero, Nav &amp; Footer CMS</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Edit titles, placeholders, quick sample links, nav visibility &amp; legal text.
                    </p>
                  </button>

                  <button
                    onClick={() => setActiveTab('updates')}
                    className="p-3.5 border border-slate-200 hover:border-[#00a950] rounded text-left transition-colors cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#00a950] flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-[#00a950]" />
                      <span>Updates Banner ({updates.length})</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Add, edit, or delete green (#00a950) and blue changelog announcements.
                    </p>
                  </button>

                  <button
                    onClick={() => setActiveTab('faqs')}
                    className="p-3.5 border border-slate-200 hover:border-[#00a950] rounded text-left transition-colors cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#00a950] flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-[#00a950]" />
                      <span>FAQ Accordion ({faqs.length})</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Manage questions, answers, default open state &amp; platform categories.
                    </p>
                  </button>

                  <button
                    onClick={() => setActiveTab('extractors')}
                    className="p-3.5 border border-slate-200 hover:border-[#00a950] rounded text-left transition-colors cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#00a950] flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-[#00a950]" />
                      <span>Platform Extractors</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Toggle YouTube, TikTok &amp; Facebook engines, quality &amp; maintenance mode.
                    </p>
                  </button>
                </div>
              </div>

              {/* Platform Breakdown & 7-Day Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* 7-Day Stacked Bar Chart */}
                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-md p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        7-Day Download Volume by Platform
                      </h2>
                      <p className="text-xs text-slate-500">
                        Daily resolved streams across YouTube, TikTok, and Facebook
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-red-500 inline-block" />
                        YouTube
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#00a950] inline-block" />
                        TikTok
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                        Facebook
                      </span>
                      <button
                        type="button"
                        onClick={handleResetStats}
                        disabled={resettingStats}
                        className="ml-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-red-50 hover:text-red-700 border border-slate-200 rounded transition-colors cursor-pointer"
                        title="Reset all analytics counters to zero"
                      >
                        {resettingStats ? 'Resetting...' : 'Reset to Zero'}
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const maxDayTotal = Math.max(
                      ...stats.dailyActivity.map((d) => d.youtube + d.tiktok + d.facebook),
                      0
                    );
                    const maxScale = Math.max(10, maxDayTotal);
                    return (
                      <div className="h-52 flex items-end justify-between gap-3 pt-6 border-b border-slate-100 pb-2">
                        {stats.dailyActivity.map((day) => {
                          const total = day.youtube + day.tiktok + day.facebook;
                          const ytHeight =
                            day.youtube > 0
                              ? Math.max(2, Math.round((day.youtube / maxScale) * 160))
                              : 0;
                          const ttHeight =
                            day.tiktok > 0
                              ? Math.max(2, Math.round((day.tiktok / maxScale) * 160))
                              : 0;
                          const fbHeight =
                            day.facebook > 0
                              ? Math.max(2, Math.round((day.facebook / maxScale) * 160))
                              : 0;
                          return (
                            <div
                              key={day.date}
                              className="flex-1 flex flex-col items-center gap-2"
                            >
                              <div className="text-[10px] font-mono tabular-nums text-slate-500">
                                {total >= 1000 ? `${(total / 1000).toFixed(1)}k` : total}
                              </div>
                              <div className="w-full max-w-[42px] flex flex-col-reverse rounded-t overflow-hidden">
                                <div
                                  style={{ height: `${ytHeight}px` }}
                                  className="bg-red-500 w-full"
                                  title={`YouTube: ${day.youtube}`}
                                />
                                <div
                                  style={{ height: `${ttHeight}px` }}
                                  className="bg-[#00a950] w-full"
                                  title={`TikTok: ${day.tiktok}`}
                                />
                                <div
                                  style={{ height: `${fbHeight}px` }}
                                  className="bg-blue-600 w-full"
                                  title={`Facebook: ${day.facebook}`}
                                />
                              </div>
                              <div className="text-[11px] font-medium text-slate-600">
                                {day.date}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Share by Platform */}
                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-md p-5 flex flex-col justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Platform Share
                    </h2>
                    <p className="text-xs text-slate-500 mb-5">
                      Cumulative extraction distribution
                    </p>

                    <div className="space-y-4">
                      {(
                        [
                          {
                            id: 'youtube',
                            label: 'YouTube (MP4 & MP3)',
                            count: stats.byPlatform.youtube,
                            color: 'bg-red-500',
                          },
                          {
                            id: 'tiktok',
                            label: 'TikTok (No Watermark)',
                            count: stats.byPlatform.tiktok,
                            color: 'bg-[#00a950]',
                          },
                          {
                            id: 'facebook',
                            label: 'Facebook (HD Watch & Reels)',
                            count: stats.byPlatform.facebook,
                            color: 'bg-blue-600',
                          },
                        ] as const
                      ).map((p) => {
                        const pct = Math.round(
                          (p.count / Math.max(1, stats.totalDownloads)) * 100
                        );
                        return (
                          <div key={p.id} className="space-y-1.5">
                            <div className="flex justify-between text-xs">
                              <span className="font-semibold text-slate-800">
                                {p.label}
                              </span>
                              <span className="font-mono tabular-nums text-slate-600">
                                {p.count.toLocaleString()} ({pct}%)
                              </span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${p.color}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
                    <span>Active Extractors</span>
                    <span className="font-semibold text-[#00a950]">
                      3 / 3 Operational
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* 2. FRONTEND SECTIONS & CMS TAB (Full Control Over Every Homepage Section) */}
          {activeTab === 'frontend' && settings && (
            <div className="space-y-6">
              <form onSubmit={(e) => handleSaveSettings(e)} className="space-y-6">
                {/* Section A: Header & Navigation Bar Controls */}
                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        1. Top Navigation Bar &amp; Brand Identity
                      </h2>
                      <p className="text-xs text-slate-500">
                        Customize the brand name, primary color (#00a950), and navigation menu items shown in the header.
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded cursor-pointer"
                    >
                      {saving ? 'Saving...' : 'Save All Changes'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Brand Title (Header &amp; Hero)
                      </label>
                      <input
                        type="text"
                        value={settings.siteName}
                        onChange={(e) =>
                          setSettings({ ...settings, siteName: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Primary Accent Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={settings.brandColor || '#00a950'}
                          onChange={(e) =>
                            setSettings({ ...settings, brandColor: e.target.value })
                          }
                          className="h-9 w-12 border border-slate-300 rounded cursor-pointer p-0.5 bg-white"
                        />
                        <input
                          type="text"
                          value={settings.brandColor || '#00a950'}
                          onChange={(e) =>
                            setSettings({ ...settings, brandColor: e.target.value })
                          }
                          className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Hero Subtitle Tagline
                      </label>
                      <input
                        type="text"
                        value={settings.siteTagline}
                        onChange={(e) =>
                          setSettings({ ...settings, siteTagline: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                  </div>

                  <div className="pt-2">
                    <div className="text-xs font-bold text-slate-700 mb-2">
                      Header Menu Items Visibility
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {(
                        [
                          { key: 'showNavHowTo', label: 'How to? Dropdown' },
                          { key: 'showNavMore', label: 'More Dropdown' },
                          { key: 'showNavLanguage', label: 'Language Selector' },
                          { key: 'showNavExtension', label: 'Extension Link' },
                          { key: 'showNavContact', label: 'Contact Us Link' },
                        ] as const
                      ).map((nav) => (
                        <label
                          key={nav.key}
                          className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded text-xs font-medium text-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(settings[nav.key])}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                [nav.key]: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-[#00a950]"
                          />
                          <span>{nav.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Section B: Hero Downloader Section Controls */}
                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-sm font-bold text-slate-900">
                      2. Hero Downloader Section
                    </h2>
                    <p className="text-xs text-slate-500">
                      Edit the main headings, input placeholder, button labels, and interactive toggles in the hero area.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Default Heading (All Platforms)
                      </label>
                      <input
                        type="text"
                        value={settings.heroAllTitle}
                        onChange={(e) =>
                          setSettings({ ...settings, heroAllTitle: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Facebook Tab Heading
                      </label>
                      <input
                        type="text"
                        value={settings.heroFacebookTitle}
                        onChange={(e) =>
                          setSettings({ ...settings, heroFacebookTitle: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        YouTube Tab Heading
                      </label>
                      <input
                        type="text"
                        value={settings.heroYoutubeTitle}
                        onChange={(e) =>
                          setSettings({ ...settings, heroYoutubeTitle: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        TikTok Tab Heading
                      </label>
                      <input
                        type="text"
                        value={settings.heroTiktokTitle}
                        onChange={(e) =>
                          setSettings({ ...settings, heroTiktokTitle: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Search Input Placeholder
                      </label>
                      <input
                        type="text"
                        value={settings.inputPlaceholder}
                        onChange={(e) =>
                          setSettings({ ...settings, inputPlaceholder: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Download Button Text
                      </label>
                      <input
                        type="text"
                        value={settings.downloadBtnText}
                        onChange={(e) =>
                          setSettings({ ...settings, downloadBtnText: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        How-To Button Text
                      </label>
                      <input
                        type="text"
                        value={settings.howToUseBtnText}
                        onChange={(e) =>
                          setSettings({ ...settings, howToUseBtnText: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <label className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.showPlatformTabs}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            showPlatformTabs: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#00a950]"
                      />
                      <span>Show Platform Switcher Tabs</span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.showQuickSamples}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            showQuickSamples: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#00a950]"
                      />
                      <span>Show Quick-Test Sample Links</span>
                    </label>
                    <label className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.showHowToBtn}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            showHowToBtn: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#00a950]"
                      />
                      <span>Show &quot;How to Use&quot; Button</span>
                    </label>
                  </div>
                </div>

                {/* Section C: Homepage Body Sections Visibility & Titles */}
                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-sm font-bold text-slate-900">
                      3. Homepage Body Sections (Updates, FAQs &amp; Recent Streams)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Toggle visibility and customize section headers for the main body panels.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Updates Panel Settings */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded space-y-3">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          {settings.showUpdatesSection ? (
                            <Eye className="w-3.5 h-3.5 text-[#00a950]" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          Updates Box Visible
                        </span>
                        <input
                          type="checkbox"
                          checked={settings.showUpdatesSection}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              showUpdatesSection: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-[#00a950]"
                        />
                      </label>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Updates Header Title
                        </label>
                        <input
                          type="text"
                          value={settings.updatesSectionTitle}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              updatesSectionTitle: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Updates Right Subtitle
                        </label>
                        <input
                          type="text"
                          value={settings.updatesSectionSubtitle}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              updatesSectionSubtitle: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                    </div>

                    {/* FAQ Panel Settings */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded space-y-3">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          {settings.showFaqSection ? (
                            <Eye className="w-3.5 h-3.5 text-[#00a950]" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          FAQ Accordion Visible
                        </span>
                        <input
                          type="checkbox"
                          checked={settings.showFaqSection}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              showFaqSection: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-[#00a950]"
                        />
                      </label>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          FAQ Header Title
                        </label>
                        <input
                          type="text"
                          value={settings.faqSectionTitle}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              faqSectionTitle: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.showFaqCategoryFilter}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              showFaqCategoryFilter: e.target.checked,
                            })
                          }
                          className="w-3.5 h-3.5 accent-[#00a950]"
                        />
                        <span>Show Platform Filter Tabs in FAQ Header</span>
                      </label>
                    </div>

                    {/* Recent Community Resolutions Settings */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded space-y-3">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          {settings.showRecentSection ? (
                            <Eye className="w-3.5 h-3.5 text-[#00a950]" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          Recent Streams Strip Visible
                        </span>
                        <input
                          type="checkbox"
                          checked={settings.showRecentSection}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              showRecentSection: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-[#00a950]"
                        />
                      </label>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Recent Section Title
                        </label>
                        <input
                          type="text"
                          value={settings.recentSectionTitle}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              recentSectionTitle: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section D: Footer & Legal Pages Content */}
                <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-[#00a950]" />
                      <span>4. Footer &amp; Legal Modals Content</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Edit the footer copy and the full text of the About, Terms, Privacy, and Disclaimer popups.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Footer Top Title
                      </label>
                      <input
                        type="text"
                        value={settings.footerTitle}
                        onChange={(e) =>
                          setSettings({ ...settings, footerTitle: e.target.value })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Footer CDN Hosting Notice (Line 1)
                      </label>
                      <input
                        type="text"
                        value={settings.footerDisclaimerLine1}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            footerDisclaimerLine1: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Footer Non-Affiliation Notice (Line 2)
                      </label>
                      <input
                        type="text"
                        value={settings.footerDisclaimerLine2}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            footerDisclaimerLine2: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        About Us Modal Text
                      </label>
                      <textarea
                        rows={3}
                        value={settings.aboutPageContent}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            aboutPageContent: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Terms of Use Modal Text
                      </label>
                      <textarea
                        rows={3}
                        value={settings.termsPageContent}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            termsPageContent: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Privacy Policy Modal Text
                      </label>
                      <textarea
                        rows={3}
                        value={settings.privacyPageContent}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            privacyPageContent: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Full Disclaimer Modal Text
                      </label>
                      <textarea
                        rows={3}
                        value={settings.disclaimerPageContent}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            disclaimerPageContent: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-6 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded cursor-pointer shadow-xs"
                    >
                      {saving ? 'Saving Frontend Changes...' : 'Save All Frontend Sections'}
                    </button>
                  </div>
                </div>
              </form>

              {/* Section E: Quick-Test Sample Links CRUD */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-[#00a950]" />
                    <span>5. Quick-Test Sample Links Manager</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Manage the 1-click sample video links shown below the search input bar and in the &quot;How to?&quot; menu.
                  </p>
                </div>

                <form
                  onSubmit={handleAddSampleLink}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 p-3.5 rounded border border-slate-200"
                >
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Button Label
                    </label>
                    <input
                      type="text"
                      required
                      value={newSampleLabel}
                      onChange={(e) => setNewSampleLabel(e.target.value)}
                      placeholder="e.g. Facebook Reel HD"
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Platform
                    </label>
                    <select
                      value={newSamplePlatform}
                      onChange={(e) =>
                        setNewSamplePlatform(e.target.value as PlatformType)
                      }
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded"
                    >
                      <option value="facebook">Facebook</option>
                      <option value="tiktok">TikTok</option>
                      <option value="youtube">YouTube</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Video URL
                    </label>
                    <input
                      type="url"
                      required
                      value={newSampleUrl}
                      onChange={(e) => setNewSampleUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full py-2 px-3 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Link</span>
                    </button>
                  </div>
                </form>

                <div className="divide-y divide-slate-200 border border-slate-200 rounded">
                  {(settings.sampleLinks || []).map((smp) => (
                    <div
                      key={smp.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 flex items-center gap-2">
                          <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-800">
                            {smp.platform}
                          </span>
                          <span>{smp.label}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                          {smp.url}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onTestUrlInDownloader(smp.url)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold cursor-pointer"
                        >
                          Test
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSampleLink(smp.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Delete sample link"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. UPDATES BANNER MANAGER TAB */}
          {activeTab === 'updates' && (
            <div className="space-y-4">
              {settings && !settings.showUpdatesSection && (
                <div className="bg-amber-50 border border-amber-200 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-amber-900 font-medium">
                    <EyeOff className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      The <strong>Updates Section</strong> is currently hidden on the public homepage.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveSettings(undefined, {
                        ...settings,
                        showUpdatesSection: true,
                      })
                    }
                    className="px-3 py-1.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded cursor-pointer"
                  >
                    Show Updates on Public Site
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Form: Add or Edit Update */}
              <form
                onSubmit={handleSaveUpdate}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingUpdateId
                      ? 'Edit Update Banner'
                      : 'Publish New Update Banner'}
                  </h2>
                  {editingUpdateId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUpdateId(null);
                        setNewUpdateContent('');
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Date Label
                  </label>
                  <input
                    type="text"
                    required
                    value={newUpdateDate}
                    onChange={(e) => setNewUpdateDate(e.target.value)}
                    placeholder="e.g. 13 August 2026"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Card Color Style
                    </label>
                    <select
                      value={newUpdateVariant}
                      onChange={(e) =>
                        setNewUpdateVariant(e.target.value as 'green' | 'blue')
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                    >
                      <option value="green">Brand Green (#00a950)</option>
                      <option value="blue">Feature Blue (#3498db)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Prefix Icon
                    </label>
                    <select
                      value={newUpdateIcon}
                      onChange={(e) =>
                        setNewUpdateIcon(e.target.value as 'gear' | 'burst')
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                    >
                      <option value="gear">Gear (⚙ UPDATE)</option>
                      <option value="burst">Starburst (✸ UPDATE)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Announcement Copy
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={newUpdateContent}
                    onChange={(e) => setNewUpdateContent(e.target.value)}
                    placeholder="We squashed a few bugs and improved the downloader's overall speed..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {editingUpdateId
                      ? 'Save Update Changes'
                      : 'Publish to Homepage Updates Box'}
                  </span>
                </button>
              </form>

              {/* Right Column: Live Updates List */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Live Updates Feed ({updates.length})
                </h2>
                <div className="space-y-3">
                  {updates.map((u) => (
                    <div
                      key={u.id}
                      className={`p-3.5 rounded text-white text-xs leading-relaxed flex items-start justify-between gap-3 ${
                        u.variant === 'blue' ? 'bg-[#3498db]' : 'bg-[#00a950]'
                      }`}
                    >
                      <div>
                        <strong className="font-bold text-slate-900">
                          {u.iconType === 'burst' ? '✸' : '⚙'}UPDATE ({u.dateLabel}):{' '}
                        </strong>
                        <span>{u.content}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setEditingUpdateId(u.id);
                            setNewUpdateDate(u.dateLabel);
                            setNewUpdateContent(u.content);
                            setNewUpdateVariant(u.variant);
                            setNewUpdateIcon(u.iconType);
                          }}
                          className="p-1.5 bg-black/15 hover:bg-black/25 rounded text-white cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteUpdate(u.id)}
                          className="p-1.5 bg-black/15 hover:bg-red-600 rounded text-white cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            </div>
          )}

          {/* 4. FAQ MANAGER TAB */}
          {activeTab === 'faqs' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Add or Edit FAQ */}
              <form
                onSubmit={handleSaveFaq}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {editingFaqId ? 'Edit FAQ Item' : 'Add New FAQ Item'}
                  </h2>
                  {editingFaqId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFaqId(null);
                        setNewFaqQuestion('');
                        setNewFaqAnswer('');
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Question Title
                  </label>
                  <input
                    type="text"
                    required
                    value={newFaqQuestion}
                    onChange={(e) => setNewFaqQuestion(e.target.value)}
                    placeholder="e.g. Can I download 4K YouTube videos?"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={newFaqCategory}
                    onChange={(e) =>
                      setNewFaqCategory(e.target.value as FaqItem['category'])
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                  >
                    <option value="general">General</option>
                    <option value="youtube">YouTube</option>
                    <option value="tiktok">TikTok</option>
                    <option value="facebook">Facebook</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Detailed Answer
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={newFaqAnswer}
                    onChange={(e) => setNewFaqAnswer(e.target.value)}
                    placeholder="Provide a clear, helpful explanation..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newFaqDefaultOpen}
                    onChange={(e) => setNewFaqDefaultOpen(e.target.checked)}
                    className="w-4 h-4 accent-[#00a950]"
                  />
                  <span>Expand this FAQ accordion item by default on homepage</span>
                </label>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{editingFaqId ? 'Update FAQ' : 'Add FAQ to Homepage'}</span>
                </button>
              </form>

              {/* Right Column: Existing FAQs */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Homepage FAQ Items ({faqs.length})
                </h2>
                <div className="space-y-2.5">
                  {faqs.map((faq) => (
                    <div
                      key={faq.id}
                      className="p-3.5 bg-slate-50 border border-slate-200 rounded flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-900">
                          {faq.question}
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {faq.answer}
                        </p>
                        <div className="text-[11px] text-slate-400">
                          Category: <span className="uppercase">{faq.category}</span>
                          {faq.defaultOpen ? ' · Default Expanded' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setEditingFaqId(faq.id);
                            setNewFaqQuestion(faq.question);
                            setNewFaqAnswer(faq.answer);
                            setNewFaqCategory(faq.category);
                            setNewFaqDefaultOpen(Boolean(faq.defaultOpen));
                          }}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200 rounded cursor-pointer"
                          title="Edit FAQ"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteFaq(faq.id)}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          title="Delete FAQ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. PLATFORM EXTRACTORS & SETTINGS TAB */}
          {activeTab === 'extractors' && settings && (
            <form onSubmit={(e) => handleSaveSettings(e)} className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-md p-6 space-y-5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Platform Extractor Modules
                  </h2>
                  <p className="text-xs text-slate-500">
                    Enable or pause individual video resolution engines in real time.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* YouTube Toggle Card */}
                  <label className="p-4 border border-slate-200 rounded flex items-start justify-between gap-3 cursor-pointer hover:bg-slate-50">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        YouTube Extractor
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Supports watch?v=, youtu.be, and YouTube Shorts (MP4 &amp; MP3).
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.youtubeEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, youtubeEnabled: e.target.checked })
                      }
                      className="mt-0.5 w-4 h-4 accent-[#00a950]"
                    />
                  </label>

                  {/* TikTok Toggle Card */}
                  <label className="p-4 border border-slate-200 rounded flex items-start justify-between gap-3 cursor-pointer hover:bg-slate-50">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        TikTok No-Watermark Engine
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Strips TikTok watermark and extracts original MP3 audio.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.tiktokEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, tiktokEnabled: e.target.checked })
                      }
                      className="mt-0.5 w-4 h-4 accent-[#00a950]"
                    />
                  </label>

                  {/* Facebook Toggle Card */}
                  <label className="p-4 border border-slate-200 rounded flex items-start justify-between gap-3 cursor-pointer hover:bg-slate-50">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        Facebook Watch &amp; Reels Engine
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Supports facebook.com/watch, fb.watch, and share/v/ links.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.facebookEnabled}
                      onChange={(e) =>
                        setSettings({ ...settings, facebookEnabled: e.target.checked })
                      }
                      className="mt-0.5 w-4 h-4 accent-[#00a950]"
                    />
                  </label>
                </div>

                {/* Quality & Rate Limit Parameters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Max Video Resolution
                    </label>
                    <select
                      value={settings.maxVideoResolution}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          maxVideoResolution: e.target
                            .value as ExtractorSettings['maxVideoResolution'],
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                    >
                      <option value="4K">4K Ultra HD (2160p)</option>
                      <option value="1080p">Full HD (1080p60)</option>
                      <option value="720p">Standard HD (720p)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Default MP3 Audio Bitrate
                    </label>
                    <select
                      value={settings.mp3Bitrate}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          mp3Bitrate: e.target
                            .value as ExtractorSettings['mp3Bitrate'],
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded bg-white"
                    >
                      <option value="320kbps">320 kbps (Studio Quality)</option>
                      <option value="256kbps">256 kbps (High)</option>
                      <option value="192kbps">192 kbps (Standard)</option>
                      <option value="128kbps">128 kbps (Compact)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Rate Limit (Requests / Min / IP)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={500}
                      value={settings.rateLimitPerMinute}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          rateLimitPerMinute: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded font-mono"
                    />
                  </div>
                </div>

                {/* Checkboxes for Default Options & Maintenance */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.tiktokRemoveWatermarkDefault}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          tiktokRemoveWatermarkDefault: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-[#00a950]"
                    />
                    <span>
                      Prioritize clean No-Watermark MP4 stream as primary TikTok download option
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.facebookHdDefault}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          facebookHdDefault: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-[#00a950]"
                    />
                    <span>
                      Enable 1080p HD stream merging for Facebook Watch &amp; Reels
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 text-xs text-amber-800 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.maintenanceMode}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          maintenanceMode: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-amber-600"
                    />
                    <span>
                      Maintenance Mode (Temporarily pause public URL resolution)
                    </span>
                  </label>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded cursor-pointer"
                  >
                    {saving ? 'Saving Configuration...' : 'Save Extractor Settings'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* In-App YouTube Cookies Manager (Platform Extractors tab) */}
          {activeTab === 'extractors' && (
            <div className="mt-5 bg-white border border-slate-200 rounded-md p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#00a950]" />
                    <span>YouTube Cookies (No cPanel Setup Needed)</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Upload or paste a Netscape-format <span className="font-mono">cookies.txt</span> file directly here. Saved privately outside your web folder with owner-only permissions and applied immediately.
                  </p>
                </div>
                {adminToken && cookieStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold shrink-0 ${
                      cookieStatus.configured
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        cookieStatus.configured ? 'bg-[#00a950]' : 'bg-slate-400'
                      }`}
                    />
                    {cookieStatus.configured
                      ? cookieStatus.source === 'env'
                        ? 'Active (Server Env)'
                        : 'Active (Saved in App)'
                      : 'Not Configured'}
                  </span>
                )}
              </div>

              {!adminToken ? (
                <form
                  onSubmit={handleUnlockCookies}
                  className="bg-slate-50 border border-slate-200 rounded p-4 space-y-3 max-w-md"
                >
                  <p className="text-xs text-slate-600">
                    Re-enter your admin password to unlock the secure Cookie Manager for this session.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={unlockUsername}
                      onChange={(e) => setUnlockUsername(e.target.value)}
                      placeholder="Admin username"
                      autoComplete="username"
                      className="px-3 py-2 text-xs border border-slate-300 rounded bg-white"
                      required
                    />
                    <input
                      type="password"
                      value={unlockPassword}
                      onChange={(e) => setUnlockPassword(e.target.value)}
                      placeholder="Admin password"
                      autoComplete="current-password"
                      className="px-3 py-2 text-xs border border-slate-300 rounded bg-white"
                      required
                    />
                  </div>
                  {cookieError && (
                    <p className="text-xs text-red-600 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{cookieError}</span>
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={unlocking}
                    className="px-4 py-2 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded cursor-pointer disabled:opacity-60"
                  >
                    {unlocking ? 'Verifying...' : 'Unlock Cookie Manager'}
                  </button>
                </form>
              ) : (
                <div className="space-y-3.5">
                  {cookieLoading ? (
                    <p className="text-xs text-slate-500">Checking current cookie status...</p>
                  ) : cookieStatus?.configured ? (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded p-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#00a950]" />
                          <span>
                            {cookieStatus.source === 'env'
                              ? 'Using cookies file from VDOWN_YT_COOKIES environment variable'
                              : 'Using cookies file saved from this dashboard'}
                          </span>
                        </p>
                        <p className="text-[11px] text-emerald-800">
                          {cookieStatus.lineCount} cookie entries · {(cookieStatus.sizeBytes / 1024).toFixed(1)} KB
                          {cookieStatus.updatedAt
                            ? ` · Updated ${new Date(cookieStatus.updatedAt).toLocaleString()}`
                            : ''}
                        </p>
                        {cookieStatus.envOverridesApp && (
                          <p className="text-[11px] text-amber-800 font-medium">
                            Note: VDOWN_YT_COOKIES is currently set on the server and takes priority over the in-app file.
                          </p>
                        )}
                      </div>
                      {cookieStatus.appFileExists && (
                        <button
                          type="button"
                          onClick={handleDeleteCookies}
                          disabled={cookieSaving}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-red-50 text-red-600 border border-red-200 rounded text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Saved File</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      No YouTube cookies saved yet. Export YouTube cookies from a spare account in an incognito window (Netscape format), then close incognito without clicking Sign Out.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Choose cookies.txt File</span>
                      <input
                        type="file"
                        accept=".txt,text/plain"
                        onChange={handleCookieFileUpload}
                        className="hidden"
                      />
                    </label>
                    <span className="text-[11px] text-slate-400">
                      or paste Netscape cookie lines below (max 95 KB). Saved values are never shown again.
                    </span>
                  </div>

                  <textarea
                    value={cookieText}
                    onChange={(e) => {
                      setCookieText(e.target.value);
                      if (cookieError) setCookieError(null);
                      if (cookieSuccess) setCookieSuccess(null);
                    }}
                    rows={5}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder={'# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t1893456000\t...'}
                    className="w-full px-3 py-2 text-[11px] font-mono border border-slate-300 rounded bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00a950]/30"
                  />

                  {cookieError && (
                    <p className="text-xs text-red-600 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{cookieError}</span>
                    </p>
                  )}
                  {cookieSuccess && (
                    <p className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{cookieSuccess}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] text-slate-500">
                      Tip: Always use a spare YouTube account. Saved cookies never leave your server.
                    </p>
                    <button
                      type="button"
                      onClick={handleSaveCookies}
                      disabled={cookieSaving || !cookieText.trim()}
                      className="px-5 py-2 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded cursor-pointer disabled:opacity-50"
                    >
                      {cookieSaving ? 'Saving Cookies...' : 'Save YouTube Cookies'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. SEO & SEARCH ENGINE METADATA TAB (Homepage, YouTube, TikTok, Facebook) */}
          {activeTab === 'seo' && settings && (
            <div className="space-y-6">
              {/* SEO Sub-Navigation Header */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                      <Globe className="w-5 h-5 text-[#00a950]" />
                      <span>Search Engine Optimization (SEO) &amp; Social Meta Tags</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      Control page titles, meta descriptions, keywords, and OpenGraph share cards for Homepage and platform views. All canonical URLs, sitemap entries, and robots directives are locked to <span className="font-mono font-semibold text-emerald-700">https://vdown.one</span>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSaveSettings()}
                    disabled={saving}
                    className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded flex items-center gap-2 transition-colors cursor-pointer shrink-0 shadow-xs"
                  >
                    <Check className="w-4 h-4" />
                    <span>{saving ? 'Saving Changes...' : 'Save All SEO Settings'}</span>
                  </button>
                </div>

                {/* 4 Platform Selector Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      { id: 'homepage', label: 'Homepage SEO', sub: 'Main Index & Default' },
                      { id: 'youtube', label: 'YouTube SEO', sub: 'Videos & Shorts Downloader' },
                      { id: 'tiktok', label: 'TikTok SEO', sub: 'No-Watermark Downloader' },
                      { id: 'facebook', label: 'Facebook SEO', sub: 'Watch & Reels Downloader' },
                    ] as const
                  ).map((p) => {
                    const isSelected = activeSeoPlatform === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setActiveSeoPlatform(p.id)}
                        className={`p-3.5 rounded-md border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#00a950] bg-emerald-50/60 ring-1 ring-[#00a950] text-slate-900 shadow-xs'
                            : 'border-slate-200 hover:border-slate-300 bg-slate-50/50 text-slate-600 hover:bg-slate-100/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">{p.label}</span>
                          {isSelected && <span className="w-2 h-2 rounded-full bg-[#00a950]" />}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{p.sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Platform SEO Configuration & Live Previews */}
              {(() => {
                const currentMeta: SeoPageMeta =
                  settings.seo?.[activeSeoPlatform] || {
                    title: '',
                    description: '',
                    keywords: '',
                    ogTitle: '',
                    ogDescription: '',
                    ogImage: '',
                  };

                const updateCurrentMeta = (field: keyof SeoPageMeta, value: string) => {
                  setSettings({
                    ...settings,
                    seo: {
                      ...settings.seo,
                      [activeSeoPlatform]: {
                        ...currentMeta,
                        [field]: value,
                      },
                    },
                  });
                };

                const titleLength = currentMeta.title?.length || 0;
                const descLength = currentMeta.description?.length || 0;

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left Column: Form Fields (7 cols) */}
                    <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs uppercase font-extrabold px-2.5 py-1 rounded bg-slate-100 text-slate-800 tracking-wider">
                            {activeSeoPlatform}
                          </span>
                          <span className="text-xs font-bold text-slate-700">
                            Meta Tags Editor
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplySeoPreset(activeSeoPlatform)}
                          className="text-xs font-bold text-[#00a950] hover:text-[#008f43] flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Load Optimal Preset</span>
                        </button>
                      </div>

                      {/* 1. Page Title */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-slate-700">
                            Page Title (&lt;title&gt; &amp; og:title)
                          </label>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              titleLength >= 35 && titleLength <= 65
                                ? 'text-emerald-600 font-bold'
                                : 'text-slate-400'
                            }`}
                          >
                            {titleLength} / 60 chars (Recommended: 35-65)
                          </span>
                        </div>
                        <input
                          type="text"
                          value={currentMeta.title || ''}
                          onChange={(e) => updateCurrentMeta('title', e.target.value)}
                          placeholder="e.g. VDOWN – Free YouTube, TikTok & Facebook Downloader in HD"
                          className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                        />
                      </div>

                      {/* 2. Meta Description */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-slate-700">
                            Meta Description (&lt;meta name="description"&gt;)
                          </label>
                          <span
                            className={`text-[11px] font-mono tabular-nums ${
                              descLength >= 120 && descLength <= 165
                                ? 'text-emerald-600 font-bold'
                                : 'text-slate-400'
                            }`}
                          >
                            {descLength} / 160 chars (Recommended: 120-165)
                          </span>
                        </div>
                        <textarea
                          rows={3}
                          value={currentMeta.description || ''}
                          onChange={(e) => updateCurrentMeta('description', e.target.value)}
                          placeholder="Describe the utility with compelling keywords and call to action..."
                          className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                        />
                      </div>

                      {/* 3. Search Keywords */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Search Keywords (&lt;meta name="keywords"&gt;)
                        </label>
                        <input
                          type="text"
                          value={currentMeta.keywords || ''}
                          onChange={(e) => updateCurrentMeta('keywords', e.target.value)}
                          placeholder="Comma-separated keywords (e.g. youtube downloader, tiktok no watermark, mp4 hd)"
                          className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                        />
                      </div>

                      {/* 4. OpenGraph Image URL */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          OpenGraph Social Card Image URL (og:image)
                        </label>
                        <input
                          type="text"
                          value={currentMeta.ogImage || ''}
                          onChange={(e) => updateCurrentMeta('ogImage', e.target.value)}
                          placeholder="/og-image.png or full image URL (1200x630 recommended)"
                          className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                        />
                      </div>

                      <div className="pt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleSaveSettings()}
                          disabled={saving}
                          className="px-4 py-2 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save {activeSeoPlatform} SEO</span>
                        </button>
                      </div>
                    </div>

                    {/* Right Column: Live SERP & Social Card Preview (5 cols) */}
                    <div className="lg:col-span-5 space-y-5">
                      {/* Live Google Search Result Snippet */}
                      <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-700 border-b border-slate-100 pb-2">
                          <span className="flex items-center gap-1.5">
                            <Search className="w-3.5 h-3.5 text-blue-600" />
                            <span>Google Search Result Snippet</span>
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">SERP Preview</span>
                        </div>

                        <div className="bg-slate-50 p-3.5 rounded border border-slate-100 space-y-1">
                          <div className="text-[12px] text-slate-600 flex items-center gap-1 truncate font-mono">
                            <span className="text-emerald-700 font-semibold">https://vdown.one</span>
                          </div>
                          <div className="text-base text-[#1a0dab] font-medium leading-snug line-clamp-2 hover:underline cursor-pointer">
                            {currentMeta.title || 'VDOWN – Video Downloader Online'}
                          </div>
                          <div className="text-xs text-[#4d5156] leading-relaxed line-clamp-2">
                            {currentMeta.description ||
                              'Download high definition videos and audio online fast and free.'}
                          </div>
                        </div>
                      </div>

                      {/* OpenGraph Social Card Preview */}
                      <div className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-700 border-b border-slate-100 pb-2">
                          <span className="flex items-center gap-1.5">
                            <Share2 className="w-3.5 h-3.5 text-[#00a950]" />
                            <span>Social Media Card (OpenGraph / Twitter)</span>
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">1200×630</span>
                        </div>

                        <div className="border border-slate-200 rounded overflow-hidden shadow-xs bg-slate-900 text-white">
                          <div className="h-32 bg-gradient-to-r from-slate-900 via-[#2c3e50] to-emerald-950 flex items-center justify-center p-4 relative overflow-hidden">
                            <VdownLogoIcon className="w-12 h-12 text-[#00a950] drop-shadow-lg" />
                            <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/60 text-[10px] font-mono text-emerald-400">
                              HD Downloader
                            </div>
                          </div>
                          <div className="p-3 bg-slate-800 border-t border-slate-700">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                              vdown.one
                            </div>
                            <div className="text-xs font-bold text-white mt-0.5 line-clamp-1">
                              {currentMeta.ogTitle || currentMeta.title || 'VDOWN'}
                            </div>
                            <div className="text-[11px] text-slate-300 mt-0.5 line-clamp-2 leading-relaxed">
                              {currentMeta.ogDescription || currentMeta.description}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* 5. CUSTOM CODE INSERTER TAB (Header, Body, Footer) */}
          {activeTab === 'code-inserter' && settings && (
            <div className="space-y-6">
              {/* Header Bar */}
              <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                    <Code2 className="w-5 h-5 text-[#00a950]" />
                    <span>Header, Body &amp; Footer Custom Code Inserter</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Inject custom analytics tags (Google Analytics GA4), AdSense verification, tracking pixels, live chat widgets, and custom CSS/JS scripts without touching server files.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveSettings()}
                  disabled={saving}
                  className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded flex items-center gap-2 transition-colors cursor-pointer shrink-0 shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>{saving ? 'Saving Scripts...' : 'Save All Custom Code'}</span>
                </button>
              </div>

              {/* 1. Header Code Inserter (<head>) */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span>1. Header Code Inserter (&lt;head&gt;)</span>
                      <span className="text-[10px] px-2 py-0.5 rounded font-mono font-bold bg-slate-100 text-slate-600">
                        document.head
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Injected inside the HTML &lt;head&gt; element. Perfect for Google Analytics 4 (gtag.js), Google AdSense tags, Search Console verification, and custom CSS styles (&lt;style&gt;).
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.customCode?.enableHeaderCode || false}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          customCode: {
                            ...settings.customCode,
                            enableHeaderCode: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-[#00a950] rounded cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-700">
                      {settings.customCode?.enableHeaderCode ? 'Header Code Active' : 'Header Code Disabled'}
                    </span>
                  </label>
                </div>

                <div>
                  <textarea
                    rows={6}
                    value={settings.customCode?.headerCode || ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        customCode: {
                          ...settings.customCode,
                          headerCode: e.target.value,
                        },
                      })
                    }
                    placeholder="<!-- Enter HTML, <script>, <style>, or <meta> tags to inject into <head> -->"
                    className="w-full p-3 font-mono text-xs bg-slate-900 text-emerald-400 border border-slate-800 rounded focus:outline-none focus:ring-1 focus:ring-[#00a950] leading-relaxed"
                    spellCheck={false}
                  />
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-600">Examples:</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Google Analytics GA4</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Google AdSense</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Meta Verification</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">&lt;style&gt;</span>
                  </div>
                </div>
              </div>

              {/* 2. Body Start Code Inserter (<body> top) */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span>2. Body Start Code Inserter (&lt;body&gt; Start)</span>
                      <span className="text-[10px] px-2 py-0.5 rounded font-mono font-bold bg-slate-100 text-slate-600">
                        document.body.firstChild
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Injected at the very beginning of the &lt;body&gt; tag. Required for Google Tag Manager (&lt;noscript&gt; fallback iframe) and top alert bars.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.customCode?.enableBodyCode || false}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          customCode: {
                            ...settings.customCode,
                            enableBodyCode: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-[#00a950] rounded cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-700">
                      {settings.customCode?.enableBodyCode ? 'Body Start Active' : 'Body Start Disabled'}
                    </span>
                  </label>
                </div>

                <div>
                  <textarea
                    rows={5}
                    value={settings.customCode?.bodyCode || ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        customCode: {
                          ...settings.customCode,
                          bodyCode: e.target.value,
                        },
                      })
                    }
                    placeholder="<!-- Enter HTML or <noscript> tags to inject at the top of <body> -->"
                    className="w-full p-3 font-mono text-xs bg-slate-900 text-cyan-400 border border-slate-800 rounded focus:outline-none focus:ring-1 focus:ring-[#00a950] leading-relaxed"
                    spellCheck={false}
                  />
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-600">Examples:</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">GTM (noscript)</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Top Notice HTML</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Skip Link</span>
                  </div>
                </div>
              </div>

              {/* 3. Footer Code Inserter (</body> end) */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span>3. Footer Code Inserter (&lt;/body&gt; End)</span>
                      <span className="text-[10px] px-2 py-0.5 rounded font-mono font-bold bg-slate-100 text-slate-600">
                        document.body.appendChild
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Injected right before the closing &lt;/body&gt; tag. Ideal for Live Chat widgets (Tawk.to, Crisp, Intercom), Hotjar / Clarity heatmaps, conversion tracking pixels, and custom footer JavaScript.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.customCode?.enableFooterCode || false}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          customCode: {
                            ...settings.customCode,
                            enableFooterCode: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-[#00a950] rounded cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-700">
                      {settings.customCode?.enableFooterCode ? 'Footer Code Active' : 'Footer Code Disabled'}
                    </span>
                  </label>
                </div>

                <div>
                  <textarea
                    rows={6}
                    value={settings.customCode?.footerCode || ''}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        customCode: {
                          ...settings.customCode,
                          footerCode: e.target.value,
                        },
                      })
                    }
                    placeholder="<!-- Enter HTML or <script> tags to inject at the end of <body> -->"
                    className="w-full p-3 font-mono text-xs bg-slate-900 text-amber-300 border border-slate-800 rounded focus:outline-none focus:ring-1 focus:ring-[#00a950] leading-relaxed"
                    spellCheck={false}
                  />
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-600">Examples:</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Tawk.to Live Chat</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Crisp Chat</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Microsoft Clarity</span>
                    <span className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Meta Pixel</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleSaveSettings()}
                  disabled={saving}
                  className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>{saving ? 'Saving Scripts...' : 'Save All Custom Code'}</span>
                </button>
              </div>
            </div>
          )}

          {/* 6. SITE SETTINGS & SECURITY TAB */}
          {activeTab === 'site-settings' && settings && (
            <div className="space-y-6">
              {/* Header Bar */}
              <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[#00a950]" />
                    <span>Site Configuration, Announcements &amp; Security</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Configure announcement banners, request rate limits, cache retention, crawler robots.txt, and platform resource limits.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveSettings()}
                  disabled={saving}
                  className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded flex items-center gap-2 transition-colors cursor-pointer shrink-0 shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>{saving ? 'Saving Settings...' : 'Save Site Settings'}</span>
                </button>
              </div>

              {/* 1. Homepage Announcement Notice Bar */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#00a950]" />
                      <span>1. Top Announcement Notice Bar</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Displays a prominent notification bar right below the header across all pages.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.siteAnnouncement?.enabled || false}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          siteAnnouncement: {
                            ...settings.siteAnnouncement,
                            enabled: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-[#00a950] rounded cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-700">
                      {settings.siteAnnouncement?.enabled ? 'Announcement Active' : 'Announcement Disabled'}
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-8">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Announcement Message Text
                    </label>
                    <input
                      type="text"
                      value={settings.siteAnnouncement?.message || ''}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          siteAnnouncement: {
                            ...settings.siteAnnouncement,
                            message: e.target.value,
                          },
                        })
                      }
                      placeholder="e.g. ⚡ Update: Multi-platform engine updated — downloads are now 3x faster!"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                    />
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Banner Color Theme
                    </label>
                    <select
                      value={settings.siteAnnouncement?.type || 'green'}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          siteAnnouncement: {
                            ...settings.siteAnnouncement,
                            type: e.target.value as any,
                          },
                        })
                      }
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded bg-white"
                    >
                      <option value="green">Emerald Green (Success / Speed)</option>
                      <option value="blue">Royal Blue (Feature Update)</option>
                      <option value="amber">Amber Gold (Maintenance / Notice)</option>
                      <option value="purple">Purple Indigo (Special Event)</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.siteAnnouncement?.closable ?? true}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          siteAnnouncement: {
                            ...settings.siteAnnouncement,
                            closable: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-[#00a950] rounded cursor-pointer"
                    />
                    <span>Allow visitors to dismiss/close the announcement</span>
                  </label>
                </div>
              </div>

              {/* 2. Rate Limiting & Maintenance */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-blue-600" />
                    <span>2. Rate Limiting &amp; Anti-Abuse Protection</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Prevent DDoS and automated scraping bots from overwhelming the server backend.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Max API Requests / Minute / IP
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={600}
                      value={settings.rateLimitPerMinute || 60}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          rateLimitPerMinute: parseInt(e.target.value, 10) || 60,
                        })
                      }
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                    />
                    <div className="text-[11px] text-slate-400 mt-1">
                      Recommended: 60 requests/min for everyday users
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Max File Size Limit
                    </label>
                    <select
                      value={settings.maxDownloadSizeMb || 1024}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          maxDownloadSizeMb: parseInt(e.target.value, 10) || 1024,
                        })
                      }
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded bg-white"
                    >
                      <option value="500">500 MB (Fast Caps)</option>
                      <option value="1024">1024 MB (1 GB Standard)</option>
                      <option value="2048">2048 MB (2 GB Large)</option>
                      <option value="4096">4096 MB (4 GB 4K Videos)</option>
                      <option value="0">Unlimited (No Limit)</option>
                    </select>
                  </div>
                </div>

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-md space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settings.maintenanceMode}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          maintenanceMode: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
                    />
                    <span className="text-xs font-bold text-amber-900">
                      Enable Maintenance Mode (Temporarily pauses public URL extraction)
                    </span>
                  </label>
                  {settings.maintenanceMode && (
                    <input
                      type="text"
                      value={settings.maintenanceMessage}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          maintenanceMessage: e.target.value,
                        })
                      }
                      placeholder="Maintenance message shown to users..."
                      className="w-full px-3 py-1.5 text-xs border border-amber-300 rounded bg-white"
                    />
                  )}
                </div>
              </div>

              {/* 3. Server Media Cache & Storage Cleanup */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Server className="w-4 h-4 text-purple-600" />
                      <span>3. Server Media Cache &amp; Storage Optimization</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Automatically garbage-collects converted MP4/MP3 files and extracted thumbnails to preserve disk storage.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handlePurgeCache}
                    disabled={purgingCache}
                    className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold rounded flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-600" />
                    <span>{purgingCache ? 'Purging Cache...' : 'Purge Media Cache Now'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Cache Retention Lifetime (Hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={168}
                      value={settings.cacheRetentionHours || 24}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          cacheRetentionHours: parseInt(e.target.value, 10) || 24,
                        })
                      }
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                    />
                    <div className="text-[11px] text-slate-400 mt-1">
                      Downloaded files older than this will be automatically recycled.
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Preferred Download Format Priority
                    </label>
                    <select
                      value={settings.defaultQuality || '1080p'}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          defaultQuality: e.target.value as any,
                        })
                      }
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded bg-white"
                    >
                      <option value="1080p">1080p Full HD (Default)</option>
                      <option value="720p">720p HD (Balanced)</option>
                      <option value="480p">480p SD (Data Saver)</option>
                      <option value="best">Highest Available (up to 4K)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 4. Search Engine Crawling & Robots.txt */}
              <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-emerald-600" />
                      <span>4. Search Engine Crawlers &amp; Robots.txt Configuration</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Directives served at <span className="font-mono text-emerald-700">/robots.txt</span> to instruct Googlebot, Bingbot, and other crawlers.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <a
                      href="/robots.txt"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-700 flex items-center gap-1"
                    >
                      <span>View /robots.txt</span>
                      <ExternalLink className="w-3 h-3 text-slate-500" />
                    </a>
                    <a
                      href="/sitemap.xml"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-700 flex items-center gap-1"
                    >
                      <span>View /sitemap.xml</span>
                      <ExternalLink className="w-3 h-3 text-slate-500" />
                    </a>
                  </div>
                </div>

                <pre className="w-full p-3 font-mono text-xs bg-slate-900 text-emerald-300 border border-slate-800 rounded leading-relaxed overflow-x-auto">{`User-agent: *\nAllow: /\nDisallow: /api/admin/\nDisallow: /admin\nSitemap: https://vdown.one/sitemap.xml`}</pre>
                <p className="text-[11px] text-slate-500">
                  Locked to the canonical domain <span className="font-mono font-semibold text-emerald-700">https://vdown.one</span> to prevent conflicting crawler rules.
                </p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleSaveSettings()}
                  disabled={saving}
                  className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-bold rounded flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>{saving ? 'Saving Settings...' : 'Save Site Settings'}</span>
                </button>
              </div>
            </div>
          )}

          {/* 7. DOWNLOAD LOGS TAB */}
          {activeTab === 'logs' && (
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
              {/* Filter Bar */}
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {(
                    [
                      { id: 'all', label: 'All Platforms' },
                      { id: 'youtube', label: 'YouTube' },
                      { id: 'tiktok', label: 'TikTok' },
                      { id: 'facebook', label: 'Facebook' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setLogPlatformFilter(tab.id)}
                      className={`px-3 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                        logPlatformFilter === tab.id
                          ? 'bg-[#00a950] text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Filter by title or URL..."
                      className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                    />
                  </div>
                  {logs.length > 0 && (
                    <button
                      onClick={handleClearLogs}
                      className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded cursor-pointer"
                    >
                      Clear Logs
                    </button>
                  )}
                </div>
              </div>

              {/* Logs Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                      <th className="py-2.5 px-4">Platform</th>
                      <th className="py-2.5 px-4">Video Title &amp; Source URL</th>
                      <th className="py-2.5 px-4">Quality</th>
                      <th className="py-2.5 px-4">Latency</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-8 text-center text-slate-400"
                        >
                          No download logs match the current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-bold uppercase text-slate-700">
                            {log.platform}
                          </td>
                          <td className="py-3 px-4 max-w-md">
                            <div className="font-semibold text-slate-900 truncate">
                              {log.title}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono truncate">
                              {log.url}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                            {log.quality} · {log.size}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                            {log.durationMs} ms
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-semibold ${
                                log.status === 'completed'
                                  ? 'text-[#00a950]'
                                  : 'text-blue-600'
                              }`}
                            >
                              {log.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              onClick={() => onTestUrlInDownloader(log.url)}
                              className="text-[#00a950] hover:underline font-semibold mr-3 cursor-pointer"
                            >
                              Test in Downloader
                            </button>
                            <button
                              onClick={() => handleDeleteLog(log.id)}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                              title="Remove log"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 7. USER SUPPORT & CONTACT INBOX TAB */}
          {activeTab === 'messages' && (
            <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    User Support &amp; Broken Link Reports ({messages.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Messages submitted via the public &quot;Contact us&quot; form.
                  </p>
                </div>
              </div>

              {messages.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No support messages in the inbox.
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-4 border rounded flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                        msg.status === 'new'
                          ? 'bg-emerald-50/40 border-[#00a950]/40'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900">
                            {msg.subject}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-medium text-slate-700">
                            {msg.name} ({msg.email})
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-[11px] font-semibold uppercase text-[#00a950]">
                            {msg.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {msg.message}
                        </p>
                        {msg.videoUrl && (
                          <div className="pt-1 flex items-center gap-2 text-xs">
                            <span className="text-slate-500">Reported URL:</span>
                            <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-[11px] text-slate-800">
                              {msg.videoUrl}
                            </code>
                            <button
                              onClick={() => onTestUrlInDownloader(msg.videoUrl!)}
                              className="text-[#00a950] hover:underline font-semibold flex items-center gap-0.5 cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Test Link</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {msg.status !== 'resolved' && (
                          <button
                            onClick={() =>
                              handleUpdateMessageStatus(msg.id, 'resolved')
                            }
                            className="px-2.5 py-1 bg-[#00a950] hover:bg-[#008f43] text-white text-xs font-semibold rounded cursor-pointer"
                          >
                            Mark Resolved
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          title="Delete message"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

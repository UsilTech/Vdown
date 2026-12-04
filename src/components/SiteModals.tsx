import React, { useState } from 'react';
import {
  X,
  Download,
  CheckCircle2,
  Copy,
  Layers,
  Send,
  Info,
  Play,
  Loader2,
  Bookmark,
  Lock,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { ResolvedVideo, VideoFormat, ExtractorSettings } from '../types';
import { VdownLogoIcon } from './VdownLogoIcon';

export type ActiveModalType =
  | null
  | 'howto'
  | 'batch'
  | 'contact'
  | 'extension'
  | 'terms'
  | 'privacy'
  | 'about'
  | 'disclaimer'
  | 'admin-login';

interface SiteModalsProps {
  activeModal: ActiveModalType;
  settings: ExtractorSettings;
  onClose: () => void;
  onSelectSampleUrl: (url: string) => void;
  onTriggerDownload: (video: ResolvedVideo, format: VideoFormat) => void;
  onAdminAuthenticated: () => void;
}

export const SiteModals: React.FC<SiteModalsProps> = ({
  activeModal,
  settings,
  onClose,
  onSelectSampleUrl,
  onTriggerDownload,
  onAdminAuthenticated,
}) => {
  const [howToPlatform, setHowToPlatform] = useState<'youtube' | 'tiktok' | 'facebook'>('facebook');

  // Admin Login state (with Remember me & password visibility support)
  const [showPassword, setShowPassword] = useState(false);
  const [adminUsername, setAdminUsername] = useState(() => {
    try {
      return localStorage.getItem('vdown_saved_username') || '';
    } catch {
      return '';
    }
  });
  const [adminPassword, setAdminPassword] = useState(() => {
    try {
      return localStorage.getItem('vdown_saved_password') || '';
    } catch {
      return '';
    }
  });
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vdown_remember_me') !== 'false';
    } catch {
      return true;
    }
  });
  const [adminLoggingIn, setAdminLoggingIn] = useState(false);
  const [adminLoginError, setAdminLoginError] = useState<string | null>(null);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('Broken Video Link / Feedback');
  const [contactVideoUrl, setContactVideoUrl] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSent, setContactSent] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  // Batch resolver state
  const [batchInput, setBatchInput] = useState(
    'https://www.youtube.com/watch?v=jNQXAC9IVRw\nhttps://www.tiktok.com/@tiktok/video/7106594312292453675\nhttps://www.facebook.com/watch/?v=10153231379946729'
  );
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchResults, setBatchResults] = useState<
    { url: string; video?: ResolvedVideo; error?: string }[]
  >([]);

  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);

  if (!activeModal) return null;

  const brandName = (settings.siteName || 'VDOWN').replace(/\.net$/i, '');

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminLoggingIn(true);
    setAdminLoginError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: adminUsername.trim(),
          password: adminPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.authenticated) {
        throw new Error(
          data.error || 'Invalid admin credentials. Please check your username and password.'
        );
      }
      sessionStorage.setItem('vdown_admin_auth', 'true');
      if (rememberMe) {
        localStorage.setItem('vdown_admin_auth', 'true');
        localStorage.setItem('vdown_remember_me', 'true');
        localStorage.setItem('vdown_saved_username', adminUsername.trim());
        localStorage.setItem('vdown_saved_password', adminPassword);
      } else {
        localStorage.removeItem('vdown_admin_auth');
        localStorage.setItem('vdown_remember_me', 'false');
        localStorage.removeItem('vdown_saved_username');
        localStorage.removeItem('vdown_saved_password');
      }
      onAdminAuthenticated();
    } catch (err: any) {
      setAdminLoginError(err.message || 'Authentication failed.');
    } finally {
      setAdminLoggingIn(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSubmitting(true);
    setContactError(null);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          subject: contactSubject,
          videoUrl: contactVideoUrl,
          message: contactMessage,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to send message.');
      }
      setContactSent(true);
      setContactName('');
      setContactEmail('');
      setContactVideoUrl('');
      setContactMessage('');
    } catch (err: any) {
      setContactError(err.message || 'Unable to submit message.');
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleRunBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const urls = batchInput
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length === 0) return;

    setBatchLoading(true);
    setBatchResults([]);
    try {
      const res = await fetch('/api/resolve-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
      });
      if (res.ok) {
        const data = await res.json();
        setBatchResults(data.results || []);
      }
    } finally {
      setBatchLoading(false);
    }
  };

  const isAdminLoginPage = activeModal === 'admin-login';

  return (
    <div
      className={
        isAdminLoginPage
          ? 'max-w-xl w-full mx-auto px-3 sm:px-6 py-10 sm:py-14'
          : 'max-w-4xl w-full mx-auto px-3 sm:px-6 py-8 sm:py-10'
      }
    >
      <div className="bg-white border border-slate-200 rounded-md w-full overflow-hidden shadow-xs">
        {/* Page Header */}
        <div className="bg-[#2c3e50] text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="font-bold text-lg sm:text-xl flex items-center gap-2.5 min-w-0">
            {activeModal === 'admin-login' && (
              <>
                <Lock className="w-5 h-5 text-[#00a950] shrink-0" />
                <span>Administrator — {brandName}</span>
              </>
            )}
            {activeModal === 'howto' && (
              <>
                <Info className="w-5 h-5 text-[#00a950] shrink-0" />
                <span>How to Use {brandName} — Step-by-Step Guide</span>
              </>
            )}
            {activeModal === 'batch' && (
              <>
                <Layers className="w-5 h-5 text-[#00a950] shrink-0" />
                <span>Batch Multi-Platform Video Downloader</span>
              </>
            )}
            {activeModal === 'contact' && (
              <>
                <Send className="w-5 h-5 text-[#00a950] shrink-0" />
                <span>Contact Us — {brandName}</span>
              </>
            )}
            {activeModal === 'extension' && (
              <>
                <Bookmark className="w-5 h-5 text-[#00a950] shrink-0" />
                <span>Browser Extension &amp; 1-Click Quick Downloader</span>
              </>
            )}
            {(activeModal === 'terms' ||
              activeModal === 'privacy' ||
              activeModal === 'about' ||
              activeModal === 'disclaimer') && (
              <>
                <Info className="w-5 h-5 text-[#00a950] shrink-0" />
                <span>
                  {activeModal === 'about'
                    ? `About Us — ${brandName}`
                    : activeModal === 'terms'
                    ? `Terms — ${brandName}`
                    : activeModal === 'privacy'
                    ? `Privacy — ${brandName}`
                    : `Disclaimer — ${brandName}`}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Page Body */}
        <div className="p-6 sm:p-8">
          {/* 0. ADMIN LOGIN PAGE */}
          {activeModal === 'admin-login' && (
            <form onSubmit={handleAdminLoginSubmit} className="space-y-5">
              {/* Site Logo Centered Above Login Fields */}
              <div className="flex flex-col items-center justify-center pt-1 pb-2 text-center">
                <VdownLogoIcon className="w-14 h-14 drop-shadow-xs mb-2" />
                <span className="text-xl sm:text-2xl font-extrabold text-[#2c3e50] tracking-tight">
                  {brandName}
                </span>
              </div>

              {adminLoginError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded text-red-700 text-sm sm:text-base flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
                  <span>{adminLoginError}</span>
                </div>
              )}

              {/* Username field */}
              <div>
                <input
                  type="text"
                  required
                  autoFocus
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="Username (@VdowN)"
                  className="w-full px-4 py-3 text-base border border-slate-300 rounded focus:outline-none focus:border-[#00a950] focus:ring-1 focus:ring-[#00a950]"
                />
              </div>

              {/* Password field + EYE toggle */}
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full pl-4 pr-11 py-3 text-base border border-slate-300 rounded focus:outline-none focus:border-[#00a950] focus:ring-1 focus:ring-[#00a950]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer transition-colors"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>

              {/* Remember me checkbox */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-sm sm:text-base font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-[#00a950] rounded cursor-pointer"
                  />
                  <span>Remember me</span>
                </label>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={adminLoggingIn}
                  className="w-full py-3 px-5 bg-[#00a950] hover:bg-[#008f43] text-white text-base font-bold rounded flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors"
                >
                  {adminLoggingIn ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Sign In to Dashboard</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* 1. HOW TO USE PAGE */}
          {activeModal === 'howto' && (
            <div className="space-y-6">
              {/* Platform Selector Tabs */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3.5">
                {(
                  [
                    { id: 'facebook', label: 'Facebook Videos & Reels' },
                    { id: 'youtube', label: 'YouTube & Shorts' },
                    { id: 'tiktok', label: 'TikTok (No Watermark)' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setHowToPlatform(t.id)}
                    className={`px-4 py-2.5 rounded text-sm sm:text-base font-bold transition-colors cursor-pointer ${
                      howToPlatform === t.id
                        ? 'bg-[#00a950] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {howToPlatform === 'facebook' && (
                <div className="space-y-4 text-base sm:text-lg text-slate-700">
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2">
                    <div className="font-bold text-base sm:text-lg text-slate-900">
                      01. Copy the Facebook Video or Reel Link
                    </div>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      On Facebook, click the <strong>Share</strong> button under any public video, Watch stream, or Reel and select <strong>Copy Link</strong> (supports <code className="bg-slate-200 px-1.5 py-0.5 rounded">facebook.com/watch</code>, <code className="bg-slate-200 px-1.5 py-0.5 rounded">fb.watch</code>, and <code className="bg-slate-200 px-1.5 py-0.5 rounded">facebook.com/share/v/</code>).
                    </p>
                  </div>
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2">
                    <div className="font-bold text-base sm:text-lg text-slate-900">
                      02. Paste into {brandName} Input Box
                    </div>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      Paste the link into the input field on the homepage and click the <strong>Download</strong> button.
                    </p>
                  </div>
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2">
                    <div className="font-bold text-base sm:text-lg text-slate-900">
                      03. Choose Normal (720p) or Full HD (1080p) MP4 with Sound
                    </div>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      Select <strong>Download Video in HD Quality</strong> or <strong>Normal Quality</strong>, or extract the MP3 audio track directly to your device.
                    </p>
                  </div>
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm sm:text-base text-slate-600">
                      Want to test Facebook extraction right now?
                    </span>
                    <button
                      onClick={() => {
                        onSelectSampleUrl(
                          'https://www.facebook.com/watch/?v=10153231379946729'
                        );
                        onClose();
                      }}
                      className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-sm sm:text-base font-bold rounded cursor-pointer"
                    >
                      Try Sample Facebook Video →
                    </button>
                  </div>
                </div>
              )}

              {howToPlatform === 'youtube' && (
                <div className="space-y-4 text-base sm:text-lg text-slate-700">
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2">
                    <div className="font-bold text-base sm:text-lg text-slate-900">
                      01. Copy the YouTube Watch or Shorts URL
                    </div>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      Copy the URL from your browser address bar or tap <strong>Share → Copy Link</strong> in the YouTube app (<code className="bg-slate-200 px-1.5 py-0.5 rounded">youtube.com/watch?v=...</code>, <code className="bg-slate-200 px-1.5 py-0.5 rounded">youtu.be/...</code>, or <code className="bg-slate-200 px-1.5 py-0.5 rounded">youtube.com/shorts/...</code>).
                    </p>
                  </div>
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2">
                    <div className="font-bold text-base sm:text-lg text-slate-900">
                      02. Resolve Available Streams
                    </div>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      Paste the link into {brandName} and click <strong>Download</strong>. Our backend fetches live metadata, thumbnail, duration, and muxed H.264 + AAC stereo streams.
                    </p>
                  </div>
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2">
                    <div className="font-bold text-base sm:text-lg text-slate-900">
                      03. Save 1080p60 MP4 or 320kbps MP3
                    </div>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      Click <strong>Download</strong> next to your preferred resolution (1080p, 720p, 480p) or studio-grade MP3 audio.
                    </p>
                  </div>
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm sm:text-base text-slate-600">
                      Want to test YouTube extraction right now?
                    </span>
                    <button
                      onClick={() => {
                        onSelectSampleUrl('https://www.youtube.com/watch?v=jNQXAC9IVRw');
                        onClose();
                      }}
                      className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-sm sm:text-base font-bold rounded cursor-pointer"
                    >
                      Try Sample YouTube Video →
                    </button>
                  </div>
                </div>
              )}

              {howToPlatform === 'tiktok' && (
                <div className="space-y-4 text-base sm:text-lg text-slate-700">
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2">
                    <div className="font-bold text-base sm:text-lg text-slate-900">
                      01. Copy Any TikTok Video Link
                    </div>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      In the TikTok app or web player, tap <strong>Share → Copy Link</strong> (works with full <code className="bg-slate-200 px-1.5 py-0.5 rounded">tiktok.com/@user/video/...</code> and short <code className="bg-slate-200 px-1.5 py-0.5 rounded">vm.tiktok.com/...</code> URLs).
                    </p>
                  </div>
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2">
                    <div className="font-bold text-base sm:text-lg text-slate-900">
                      02. Automatic Watermark Removal
                    </div>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      Our backend extractor queries the clean source stream to strip the bouncing TikTok username watermark automatically while preserving original 1080p quality and stereo sound.
                    </p>
                  </div>
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2">
                    <div className="font-bold text-base sm:text-lg text-slate-900">
                      03. Download MP4 (No Watermark) or Original MP3 Sound
                    </div>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      Choose between <strong>MP4 Without Watermark (HD)</strong>, <strong>MP4 With Watermark</strong>, or <strong>Original Sound (MP3)</strong>.
                    </p>
                  </div>
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm sm:text-base text-slate-600">
                      Want to test TikTok No-Watermark extraction right now?
                    </span>
                    <button
                      onClick={() => {
                        onSelectSampleUrl(
                          'https://www.tiktok.com/@tiktok/video/7106594312292453675'
                        );
                        onClose();
                      }}
                      className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-sm sm:text-base font-bold rounded cursor-pointer"
                    >
                      Try Sample TikTok Video →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. BATCH MULTI-URL DOWNLOADER PAGE */}
          {activeModal === 'batch' && (
            <div className="space-y-5">
              <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                Paste up to 10 video links (one per line) from YouTube, TikTok, or Facebook to resolve and download them all in one batch.
              </p>
              <form onSubmit={handleRunBatch} className="space-y-4">
                <textarea
                  rows={5}
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                  placeholder="Paste one video link per line..."
                  className="w-full p-3.5 text-sm sm:text-base font-mono border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={batchLoading}
                    className="flex items-center gap-2 px-6 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-sm sm:text-base font-bold rounded cursor-pointer"
                  >
                    {batchLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Resolving Batch Links...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>Resolve All Videos</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {batchResults.length > 0 && (
                <div className="space-y-3 pt-3 border-t border-slate-200">
                  <div className="text-sm sm:text-base font-bold text-slate-800">
                    Resolved Batch Queue ({batchResults.length})
                  </div>
                  {batchResults.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-4 bg-slate-50 border border-slate-200 rounded flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      {item.video ? (
                        <>
                          <div className="min-w-0">
                            <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                              [{item.video.platform.toUpperCase()}] {item.video.title}
                            </div>
                            <div className="text-xs sm:text-sm text-slate-500">
                              {item.video.author} · {item.video.duration}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() =>
                                onTriggerDownload(item.video!, item.video!.formats[0])
                              }
                              className="flex items-center gap-1.5 px-4 py-2 bg-[#00a950] hover:bg-[#008f43] text-white text-xs sm:text-sm font-bold rounded cursor-pointer whitespace-nowrap"
                            >
                              <Download className="w-4 h-4" />
                              <span>{item.video.formats[0].quality}</span>
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="text-sm text-red-600">
                          {item.url} — {item.error}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. CONTACT US PAGE */}
          {activeModal === 'contact' && (
            <div>
              {contactSent ? (
                <div className="py-10 text-center space-y-4">
                  <CheckCircle2 className="w-12 h-12 text-[#00a950] mx-auto" />
                  <h4 className="text-lg sm:text-xl font-bold text-slate-900">
                    Message Received!
                  </h4>
                  <p className="text-sm sm:text-base text-slate-600 max-w-md mx-auto leading-relaxed">
                    Thank you for reaching out. Your message has been logged directly to the {brandName} Support Inbox and our engineering team will review it shortly.
                  </p>
                  <button
                    onClick={() => setContactSent(false)}
                    className="px-5 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-sm sm:text-base font-bold rounded cursor-pointer"
                  >
                    Send Another Message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-5">
                  <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                    Found a YouTube, TikTok, or Facebook link that wasn&apos;t recognized? Send us the link or your feedback below.
                  </p>
                  {contactError && (
                    <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 text-sm sm:text-base rounded">
                      {contactError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm sm:text-base font-bold text-slate-700 mb-1.5">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Alex Morgan"
                        className="w-full px-3.5 py-2.5 text-base border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm sm:text-base font-bold text-slate-700 mb-1.5">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="alex@example.com"
                        className="w-full px-3.5 py-2.5 text-base border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm sm:text-base font-bold text-slate-700 mb-1.5">
                        Topic
                      </label>
                      <select
                        value={contactSubject}
                        onChange={(e) => setContactSubject(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-base border border-slate-300 rounded bg-white"
                      >
                        <option value="Broken Video Link / Feedback">
                          Unrecognized Video Link
                        </option>
                        <option value="TikTok Watermark Issue">
                          TikTok Watermark Issue
                        </option>
                        <option value="Feature Request">Feature Request</option>
                        <option value="Business / API Inquiry">
                          Business / API Inquiry
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm sm:text-base font-bold text-slate-700 mb-1.5">
                        Video Link (Optional)
                      </label>
                      <input
                        type="text"
                        value={contactVideoUrl}
                        onChange={(e) => setContactVideoUrl(e.target.value)}
                        placeholder="https://facebook.com/share/v/..."
                        className="w-full px-3.5 py-2.5 text-base border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm sm:text-base font-bold text-slate-700 mb-1.5">
                      Message *
                    </label>
                    <textarea
                      rows={5}
                      required
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="Describe the issue or feedback..."
                      className="w-full px-3.5 py-2.5 text-base border border-slate-300 rounded focus:outline-none focus:border-[#00a950]"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={contactSubmitting}
                      className="px-6 py-3 bg-[#00a950] hover:bg-[#008f43] text-white text-sm sm:text-base font-bold rounded cursor-pointer"
                    >
                      {contactSubmitting ? 'Sending...' : 'Send Message'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* 4. CHROME EXTENSION & BOOKMARKLET PAGE */}
          {activeModal === 'extension' && (
            <div className="space-y-5 text-base sm:text-lg text-slate-700">
              <p className="text-base sm:text-lg text-slate-700 leading-relaxed">
                Download any YouTube, TikTok, or Facebook video with a single click straight from the video page using the official <strong>{brandName} Quick Helper</strong> bookmarklet or URL prefix trick.
              </p>

              <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2.5">
                <div className="font-bold text-base sm:text-lg text-slate-900">
                  Method 1: 1-Click Browser Bookmarklet
                </div>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Copy the bookmarklet snippet below or drag it to your Chrome/Edge/Firefox Bookmarks Bar. Clicking it while watching any video automatically sends the URL to {brandName}:
                </p>
                <div className="flex items-center gap-2.5 pt-1">
                  <code className="flex-1 p-2.5 bg-slate-900 text-[#00a950] text-xs sm:text-sm rounded font-mono truncate">
                    {`javascript:window.location.href='${window.location.origin}/?url='+encodeURIComponent(window.location.href);`}
                  </code>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(
                        `javascript:window.location.href='${window.location.origin}/?url='+encodeURIComponent(window.location.href);`
                      );
                      setCopiedBookmarklet(true);
                      setTimeout(() => setCopiedBookmarklet(false), 2500);
                    }}
                    className="px-4 py-2.5 bg-[#00a950] hover:bg-[#008f43] text-white text-xs sm:text-sm font-bold rounded flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Copy className="w-4 h-4" />
                    <span>{copiedBookmarklet ? 'Copied!' : 'Copy Code'}</span>
                  </button>
                </div>
              </div>

              <div className="p-5 bg-slate-50 border border-slate-200 rounded space-y-2.5">
                <div className="font-bold text-base sm:text-lg text-slate-900">
                  Method 2: Direct URL Parameter (`?url=`)
                </div>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  Append <code className="bg-slate-200 px-1.5 py-0.5 rounded">?url=YOUR_VIDEO_LINK</code> to {brandName} and our downloader will automatically resolve the video upon arrival.
                </p>
              </div>
            </div>
          )}

          {/* 5. LEGAL / INFO PAGES (TERMS, PRIVACY, ABOUT, DISCLAIMER) */}
          {(activeModal === 'terms' ||
            activeModal === 'privacy' ||
            activeModal === 'about' ||
            activeModal === 'disclaimer') && (() => {
            const renderInlineFormatting = (text: string) => {
              const tokens = text.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g);
              return tokens.map((part, idx) => {
                if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
                  return (
                    <strong key={idx} className="font-bold text-slate-900">
                      {part.slice(2, -2)}
                    </strong>
                  );
                }
                if (/^https?:\/\//.test(part)) {
                  return (
                    <a
                      key={idx}
                      href={part}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#00a950] font-semibold underline hover:text-[#008f43] break-all"
                    >
                      {part}
                    </a>
                  );
                }
                return <React.Fragment key={idx}>{part}</React.Fragment>;
              });
            };

            const isHeadingLine = (line: string) => {
              const trimmed = line.trim();
              if (!trimmed) return false;
              if (trimmed.startsWith('## ') || trimmed.startsWith('### ')) return true;
              if (/^\d+\.\s+[A-Z]/.test(trimmed) && trimmed.length < 80) return true;
              return [
                'Supporting VDOWN',
                'Personal Identification Information',
                'Non-Personal Identification Information',
                'Web Browser Cookies',
                'How We Use Collected Information',
                'How We Protect Your Information',
                'Sharing Your Personal Information',
                'Aggregate and/or De-Identified Data',
                'Third-Party Websites',
                'Advertising',
                'Google AdSense',
                'Changes to This Privacy Policy',
                'Your Acceptance of These Terms',
                'Contacting Us',
              ].includes(trimmed);
            };

            const renderFormattedPage = (rawText: string) => {
              const lines = (rawText || '').split(/\r?\n/);
              const elements: React.ReactNode[] = [];
              let listItems: string[] = [];

              const flushList = (keyPrefix: number) => {
                if (listItems.length > 0) {
                  elements.push(
                    <ul
                      key={`ul-${keyPrefix}`}
                      className="list-disc pl-6 space-y-1.5 text-sm sm:text-base text-slate-700 leading-relaxed"
                    >
                      {listItems.map((item, i) => (
                        <li key={i}>{renderInlineFormatting(item)}</li>
                      ))}
                    </ul>
                  );
                  listItems = [];
                }
              };

              lines.forEach((rawLine, idx) => {
                const line = rawLine.trim();
                if (!line) {
                  flushList(idx);
                  return;
                }
                if (line.startsWith('- ')) {
                  listItems.push(line.slice(2).trim());
                  return;
                }
                flushList(idx);

                if (isHeadingLine(line)) {
                  const headingText = line.replace(/^#{2,3}\s+/, '');
                  elements.push(
                    <h5
                      key={`h-${idx}`}
                      className="text-base sm:text-lg font-extrabold text-slate-900 pt-3 pb-1 border-b border-slate-100"
                    >
                      {renderInlineFormatting(headingText)}
                    </h5>
                  );
                  return;
                }

                elements.push(
                  <p key={`p-${idx}`} className="text-sm sm:text-base leading-relaxed text-slate-700">
                    {renderInlineFormatting(line)}
                  </p>
                );
              });

              flushList(lines.length);
              return <div className="space-y-3">{elements}</div>;
            };

            return (
              <div className="space-y-4 text-slate-700 leading-relaxed">
                {activeModal === 'about' && (
                  <>
                    <h4 className="text-lg sm:text-xl font-extrabold text-slate-900">
                      About Us — {brandName}
                    </h4>
                    {renderFormattedPage(settings.aboutPageContent)}
                  </>
                )}
                {activeModal === 'terms' && (
                  <>
                    <h4 className="text-lg sm:text-xl font-extrabold text-slate-900">
                      Terms of Use — {brandName}
                    </h4>
                    {renderFormattedPage(settings.termsPageContent)}
                  </>
                )}
                {activeModal === 'privacy' && (
                  <>
                    <h4 className="text-lg sm:text-xl font-extrabold text-slate-900">
                      Privacy Policy — {brandName}
                    </h4>
                    {renderFormattedPage(settings.privacyPageContent)}
                  </>
                )}
                {activeModal === 'disclaimer' && (
                  <>
                    <h4 className="text-lg sm:text-xl font-extrabold text-slate-900">
                      Disclaimer — {brandName}
                    </h4>
                    {renderFormattedPage(settings.disclaimerPageContent)}
                  </>
                )}
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};

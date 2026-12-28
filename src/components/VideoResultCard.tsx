import React, { useState, useEffect, useRef } from 'react';
import {
  Download,
  Play,
  Music,
  Film,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type { ResolvedVideo, VideoFormat } from '../types';
import {
  buildCleanDownloadUrl,
  buildCleanStreamUrl,
  buildSafeDownloadFilename,
} from '../utils/mediaClient';

interface VideoResultCardProps {
  video: ResolvedVideo;
  elapsedMs?: number | null;
  onTriggerDownload: (
    video: ResolvedVideo,
    format: VideoFormat,
    viaNativeAnchor?: boolean
  ) => void;
  downloadingFormatId: string | null;
  downloadProgress?: number;
  downloadError?: { formatId: string; message: string } | null;
  completedFormatId: string | null;
  onReset?: () => void;
}

export const VideoResultCard: React.FC<VideoResultCardProps> = ({
  video,
  onTriggerDownload,
  downloadingFormatId,
  downloadProgress = 1,
  downloadError = null,
  completedFormatId,
}) => {
  const [activeMediaTab, setActiveMediaTab] = useState<'video' | 'audio'>('video');
  const [isPlayingStream, setIsPlayingStream] = useState(false);
  const [isVideoLoading, setIsVideoLoading] = useState(false);
  const [isEmbedLoading, setIsEmbedLoading] = useState(true);
  const [streamError, setStreamError] = useState(false);
  const [thumbSrc, setThumbSrc] = useState<string>(video.thumbnail || '');
  const [imgError, setImgError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const wantAutoPlayRef = useRef<boolean>(false);
  const retryCountRef = useRef<number>(0);

  const isYouTubeEmbed = Boolean(video.platform === 'youtube' && video.embedUrl);
  // Preload YouTube iframe with autoplay=0 so native player thumbnail + Play button are ready instantly with a single tap
  const readyEmbedUrl = isYouTubeEmbed && video.embedUrl
    ? video.embedUrl.replace(/autoplay=1/g, 'autoplay=0')
    : '';
  const streamUrl = buildCleanStreamUrl(video);
  const tokenMatch = streamUrl.match(/[?&]k=([^&]+)/);
  const mediaToken = tokenMatch && tokenMatch[1] ? decodeURIComponent(tokenMatch[1]) : '';
  const localThumbFallback = `/api/thumbnail?jobId=${encodeURIComponent(video.id)}&platform=${encodeURIComponent(video.platform)}&videoId=${encodeURIComponent(video.videoId)}${mediaToken ? `&k=${encodeURIComponent(mediaToken)}` : ''}`;

  useEffect(() => {
    setThumbSrc(video.thumbnail || localThumbFallback);
    setImgError(false);
    setIsPlayingStream(false);
    setIsVideoLoading(false);
    setIsEmbedLoading(isYouTubeEmbed);
    setStreamError(false);
    wantAutoPlayRef.current = false;
    retryCountRef.current = 0;
  }, [video.id, video.thumbnail, localThumbFallback, isYouTubeEmbed]);

  const videoFormats: VideoFormat[] = video.formats
    .filter((f) => f.type === 'video')
    .slice(0, 2)
    .map((f, idx) => ({
      ...f,
      quality: idx === 0 ? 'HD Quality' : 'Normal Quality',
      label: idx === 0 ? 'Download Video in HD Quality' : 'Download Video in Normal Quality',
    }));
  const audioFormats: VideoFormat[] = video.formats
    .filter((f) => f.type === 'audio')
    .slice(0, 1)
    .map((f) => ({
      ...f,
      quality: 'Audio',
      label: 'Extract Audio Track Only',
    }));
  const displayedFormats = activeMediaTab === 'video' ? videoFormats : audioFormats;

  const isVertical = Boolean(
    (video.height && video.width && video.height > video.width) ||
    (video.aspectRatio && (() => {
      const parts = video.aspectRatio.replace(':', '/').split('/');
      return parts.length === 2 && parseFloat(parts[0]) < parseFloat(parts[1]);
    })()) ||
    video.platform === 'tiktok' ||
    video.url.includes('/shorts/') ||
    video.url.includes('/reel')
  );

  const containerAspectRatio =
    video.width && video.height
      ? `${video.width} / ${video.height}`
      : isVertical
      ? '9 / 16'
      : video.aspectRatio
      ? video.aspectRatio.replace(':', ' / ')
      : '16 / 9';

  const tryPlayVideoElement = (el: HTMLVideoElement) => {
    const playPromise = el.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          setIsVideoLoading(false);
          setStreamError(false);
        })
        .catch((err: any) => {
          const errName = String(err?.name || '');
          if (errName === 'NotAllowedError') {
            el.muted = true;
            el.play()
              .then(() => {
                setIsVideoLoading(false);
                setStreamError(false);
              })
              .catch(() => setIsVideoLoading(false));
          } else if (errName === 'NotSupportedError' || errName === 'AbortError') {
            setIsVideoLoading(false);
          }
        });
    }
  };

  // Start direct video playback synchronously inside the click handler so mobile browsers play instantly on tap
  const handleStartPreviewPlay = () => {
    wantAutoPlayRef.current = true;
    setStreamError(false);
    retryCountRef.current = 0;
    setIsPlayingStream(true);
    const el = videoRef.current;
    if (el) {
      el.muted = false;
      el.volume = 1.0;
      if (el.readyState < 2) {
        setIsVideoLoading(true);
      } else {
        setIsVideoLoading(false);
      }
      tryPlayVideoElement(el);
    } else {
      setIsVideoLoading(true);
    }
  };

  const handleThumbnailError = () => {
    if (thumbSrc !== localThumbFallback) {
      setThumbSrc(localThumbFallback);
    } else if (video.platform === 'youtube' && video.videoId) {
      const ytThumb = `https://i.ytimg.com/vi/${encodeURIComponent(video.videoId)}/hqdefault.jpg`;
      if (thumbSrc !== ytThumb) {
        setThumbSrc(ytThumb);
      } else {
        setImgError(true);
      }
    } else {
      setImgError(true);
    }
  };

  return (
    <div className="mt-6 text-left w-full max-w-2xl mx-auto space-y-5">
      {/* Full-Size Live Video Preview */}
      <div className="w-full flex justify-center">
        <div
          className="relative bg-slate-900 rounded overflow-hidden flex items-center justify-center mx-auto"
          style={{
            aspectRatio: containerAspectRatio,
            width: isVertical ? 'min(100%, 360px)' : '100%',
          }}
        >
          {isYouTubeEmbed && readyEmbedUrl ? (
            <>
              {/* Poster/spinner underneath until iframe finishes painting */}
              {isEmbedLoading && (
                <div className="absolute inset-0 z-0 flex items-center justify-center bg-slate-900">
                  {!imgError && thumbSrc ? (
                    <img
                      src={thumbSrc}
                      alt={video.title}
                      referrerPolicy="no-referrer"
                      onError={handleThumbnailError}
                      className="absolute inset-0 w-full h-full object-cover opacity-70"
                    />
                  ) : null}
                  <Loader2 className="relative z-10 w-8 h-8 text-[#00a950] animate-spin" />
                </div>
              )}
              <iframe
                key={`embed-${video.id}`}
                src={readyEmbedUrl}
                title={video.title}
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() => setIsEmbedLoading(false)}
                className="relative z-10 w-full h-full border-0 bg-transparent"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                allowFullScreen
              />
            </>
          ) : (
            <>
              {/* Pre-mounted direct <video> behind poster overlay so tapping Play triggers el.play() synchronously with zero delay */}
              <video
                ref={videoRef}
                key={video.id}
                src={streamUrl}
                poster={!imgError && thumbSrc ? thumbSrc : undefined}
                controls={isPlayingStream}
                playsInline
                preload="metadata"
                onPlay={() => {
                  setIsPlayingStream(true);
                  setIsVideoLoading(false);
                  setStreamError(false);
                }}
                onPlaying={() => {
                  setIsVideoLoading(false);
                  setStreamError(false);
                }}
                onWaiting={() => {
                  if (isPlayingStream) setIsVideoLoading(true);
                }}
                onCanPlay={(e) => {
                  setIsVideoLoading(false);
                  const el = e.currentTarget;
                  if (wantAutoPlayRef.current && el.paused) {
                    tryPlayVideoElement(el);
                  }
                }}
                onError={(e) => {
                  if (!isPlayingStream) return;
                  const el = e.currentTarget;
                  if (retryCountRef.current < 1 && wantAutoPlayRef.current) {
                    retryCountRef.current += 1;
                    const base = streamUrl.split('&retry=')[0];
                    el.src = `${base}${base.includes('?') ? '&' : '?'}retry=${Date.now()}`;
                    el.load();
                    tryPlayVideoElement(el);
                    return;
                  }
                  setIsVideoLoading(false);
                  setStreamError(true);
                }}
                onPause={() => {
                  wantAutoPlayRef.current = false;
                }}
                onEnded={() => {
                  wantAutoPlayRef.current = false;
                }}
                className={`w-full h-full ${isVertical ? 'object-cover' : 'object-contain'} bg-black`}
              />

              {isPlayingStream && isVideoLoading && !streamError && (
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-black/30 z-20">
                  <Loader2 className="w-8 h-8 text-[#00a950] animate-spin" />
                </div>
              )}

              {isPlayingStream && streamError && (
                <div className="absolute inset-0 z-20 bg-slate-900/95 flex flex-col items-center justify-center gap-3 p-4 text-center">
                  <Film className="w-8 h-8 text-slate-400" />
                  <p className="text-xs sm:text-sm text-slate-200 max-w-xs">
                    Preview could not play directly. You can retry or download the file below.
                  </p>
                  <button
                    type="button"
                    onClick={handleStartPreviewPlay}
                    className="px-4 py-1.5 rounded bg-[#00a950] hover:bg-[#008f43] text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    Retry Preview
                  </button>
                </div>
              )}

              {!isPlayingStream && (
                <div
                  onClick={handleStartPreviewPlay}
                  className="absolute inset-0 z-10 bg-slate-900 flex flex-col items-center justify-center cursor-pointer group p-4"
                >
                  {!imgError && thumbSrc ? (
                    <img
                      src={thumbSrc}
                      alt={video.title}
                      referrerPolicy="no-referrer"
                      onError={handleThumbnailError}
                      className="absolute inset-0 z-0 w-full h-full object-cover bg-slate-900"
                    />
                  ) : (
                    <div className="absolute inset-0 z-0 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 flex flex-col items-center justify-end p-5 text-center">
                      <span className="text-xs uppercase tracking-wider font-bold text-emerald-400 mb-1">
                        {video.platform}
                      </span>
                      <span className="text-xs sm:text-sm text-slate-200 line-clamp-2 max-w-xs">
                        {video.title}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 z-10 bg-black/25 pointer-events-none" />
                  <button
                    type="button"
                    aria-label="Play video"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartPreviewPlay();
                    }}
                    className="relative z-20 w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#00a950] group-hover:bg-[#008f43] text-white flex items-center justify-center transition-colors shadow-lg cursor-pointer"
                  >
                    <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current translate-x-0.5 shrink-0" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Video Title & Metadata */}
      <div className="min-w-0 pt-1">
        <h3 className="font-bold text-slate-900 text-base sm:text-lg leading-snug break-words">
          {video.title}
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-500">
          <span className="font-medium text-slate-700 truncate max-w-full">
            {video.author}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{video.duration}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{video.views} views</span>
        </div>
      </div>

      {/* Interactive Format Filter Tabs */}
      <div className="flex items-center gap-2 p-1 bg-slate-200/70 rounded-md">
        <button
          type="button"
          onClick={() => setActiveMediaTab('video')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded text-xs sm:text-sm font-bold transition-colors cursor-pointer min-w-0 ${
            activeMediaTab === 'video'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Film className="w-4 h-4 shrink-0" />
          <span className="truncate">Video MP4 ({videoFormats.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveMediaTab('audio')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded text-xs sm:text-sm font-bold transition-colors cursor-pointer min-w-0 ${
            activeMediaTab === 'audio'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Music className="w-4 h-4 shrink-0" />
          <span className="truncate">Audio MP3 ({audioFormats.length})</span>
        </button>
      </div>

      {/* Download Formats Container List */}
      <div className="space-y-2.5">
        {displayedFormats.map((fmt) => {
          const isDownloading = downloadingFormatId === fmt.id;
          const isCompleted = completedFormatId === fmt.id;
          const rowError = downloadError && downloadError.formatId === fmt.id ? downloadError.message : null;
          const safeFilename = buildSafeDownloadFilename(video, fmt);
          const directSaveUrl = buildCleanDownloadUrl(video, fmt, safeFilename);

          return (
            <div
              key={fmt.id}
              className="p-3.5 sm:p-4 rounded-md border border-slate-200 bg-white shadow-2xs space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 text-sm sm:text-base">
                    {fmt.quality}
                  </div>
                  <div className="text-xs sm:text-sm text-slate-600 mt-0.5 break-words">
                    {fmt.label}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-1">
                    Format: {fmt.ext.toUpperCase()} · Size: {fmt.size} · Stereo Audio
                  </div>
                </div>

                <div className="shrink-0">
                  <button
                    type="button"
                    disabled={isDownloading}
                    onClick={() => onTriggerDownload(video, fmt, false)}
                    className={`w-full sm:w-auto px-6 py-2.5 rounded text-sm font-bold text-white flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap shadow-xs ${
                      isDownloading ? 'pointer-events-none ' : ''
                    }${
                      isCompleted
                        ? 'bg-[#008f43]'
                        : 'bg-[#00a950] hover:bg-[#008f43]'
                    }`}
                  >
                    {isDownloading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span className="tabular-nums">
                          Preparing {Math.max(1, Math.min(100, Math.round(downloadProgress)))}%
                        </span>
                      </>
                    ) : isCompleted ? (
                      <>
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Download Started</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Download</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {isCompleted && (
                <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                  <span>Download didn&apos;t start?</span>
                  <a
                    href={directSaveUrl}
                    download={safeFilename}
                    className="font-bold text-[#008f43] hover:underline"
                  >
                    Tap here to save file
                  </a>
                </div>
              )}

              {rowError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span className="break-words">{rowError}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

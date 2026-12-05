import React, { useState, useEffect, useRef } from 'react';
import {
  Download,
  Play,
  Music,
  Film,
  Check,
  Loader2,
} from 'lucide-react';
import type { ResolvedVideo, VideoFormat } from '../types';
import {
  buildCleanStreamUrl,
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
  completedFormatId: string | null;
  onReset?: () => void;
}

export const VideoResultCard: React.FC<VideoResultCardProps> = ({
  video,
  onTriggerDownload,
  downloadingFormatId,
  downloadProgress = 1,
  completedFormatId,
}) => {
  const [activeMediaTab, setActiveMediaTab] = useState<'video' | 'audio'>('video');
  const [isPlayingStream, setIsPlayingStream] = useState(false);
  const [isVideoLoading, setIsVideoLoading] = useState(false);
  const [thumbSrc, setThumbSrc] = useState<string>(video.thumbnail || '');
  const [imgError, setImgError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const wantAutoPlayRef = useRef<boolean>(false);
  const retryCountRef = useRef<number>(0);

  const streamUrl = buildCleanStreamUrl(video);

  useEffect(() => {
    setThumbSrc(video.thumbnail || `/api/thumbnail?jobId=${encodeURIComponent(video.id)}`);
    setImgError(false);
    setIsPlayingStream(false);
    setIsVideoLoading(false);
    wantAutoPlayRef.current = false;
    retryCountRef.current = 0;
  }, [video.id, video.thumbnail]);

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
        })
        .catch((err: any) => {
          const errName = String(err?.name || '');
          if (errName === 'NotAllowedError') {
            el.muted = true;
            el.play()
              .then(() => setIsVideoLoading(false))
              .catch(() => setIsVideoLoading(false));
          }
        });
    }
  };

  const handleStartPreviewPlay = () => {
    wantAutoPlayRef.current = true;
    setIsPlayingStream(true);
    const el = videoRef.current;
    if (!el) return;

    el.muted = false;
    el.volume = 1.0;

    if (el.error) {
      const base = streamUrl.split('&retry=')[0];
      el.src = `${base}${base.includes('?') ? '&' : '?'}retry=${Date.now()}`;
      el.load();
    } else if (el.readyState < 2) {
      setIsVideoLoading(true);
      if (el.networkState === 0 || el.networkState === 3) {
        el.load();
      }
    }
    tryPlayVideoElement(el);
  };

  const handleThumbnailError = () => {
    const localFallback = `/api/thumbnail?jobId=${encodeURIComponent(video.id)}`;
    if (thumbSrc !== localFallback) {
      setThumbSrc(localFallback);
    } else {
      setImgError(true);
    }
  };

  return (
    <div className="mt-6 text-left w-full max-w-2xl mx-auto space-y-5">
      {/* Full-Size Live Video Preview */}
      <div className="w-full flex justify-center">
        <div
          className="relative bg-black rounded overflow-hidden flex items-center justify-center mx-auto"
          style={{
            aspectRatio: containerAspectRatio,
            width: isVertical ? 'min(100%, 360px)' : '100%',
          }}
        >
          <video
            ref={videoRef}
            key={video.id}
            src={streamUrl}
            poster={!imgError && thumbSrc ? thumbSrc : undefined}
            controls
            playsInline
            preload="metadata"
            onPlay={() => {
              setIsPlayingStream(true);
              setIsVideoLoading(false);
            }}
            onPlaying={() => {
              setIsVideoLoading(false);
            }}
            onWaiting={() => {
              if (isPlayingStream) setIsVideoLoading(true);
            }}
            onLoadedData={(e) => {
              const el = e.currentTarget;
              if (wantAutoPlayRef.current && el.paused) {
                tryPlayVideoElement(el);
              }
            }}
            onCanPlay={(e) => {
              setIsVideoLoading(false);
              const el = e.currentTarget;
              if (wantAutoPlayRef.current && el.paused) {
                tryPlayVideoElement(el);
              }
            }}
            onError={(e) => {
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
            }}
            onPause={() => {
              wantAutoPlayRef.current = false;
            }}
            onEnded={() => {
              wantAutoPlayRef.current = false;
            }}
            className={`w-full h-full ${isVertical ? 'object-cover' : 'object-contain'} bg-black`}
          />

          {isPlayingStream && isVideoLoading && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-black/30 z-10">
              <Loader2 className="w-8 h-8 text-[#00a950] animate-spin" />
            </div>
          )}

          {!isPlayingStream && (
            <div
              onClick={handleStartPreviewPlay}
              className="absolute inset-0 z-10 bg-black flex flex-col items-center justify-center cursor-pointer group p-3"
            >
              {!imgError && thumbSrc && (
                <img
                  src={thumbSrc}
                  alt={video.title}
                  referrerPolicy="no-referrer"
                  onError={handleThumbnailError}
                  className="absolute inset-0 z-0 w-full h-full object-cover bg-black"
                />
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

          return (
            <div
              key={fmt.id}
              className="p-3.5 sm:p-4 rounded-md border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
            >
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
                        Downloading {Math.max(1, Math.min(100, Math.round(downloadProgress)))}%
                      </span>
                    </>
                  ) : isCompleted ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Downloaded</span>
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
          );
        })}
      </div>
    </div>
  );
};

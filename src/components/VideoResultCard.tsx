import React, { useState, useEffect, useRef } from 'react';
import {
  Download,
  Play,
  Music,
  Film,
  Check,
  Loader2,
  Volume2,
} from 'lucide-react';
import type { ResolvedVideo, VideoFormat } from '../types';
import {
  buildCleanStreamUrl,
} from '../utils/mediaClient';

interface VideoResultCardProps {
  video: ResolvedVideo;
  elapsedMs?: number | null;
  preloadedVideoBlobUrl?: string | null;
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
  preloadedVideoBlobUrl,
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
  const [localBlobStreamUrl, setLocalBlobStreamUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const wantAutoPlayRef = useRef<boolean>(false);
  const fetchingStreamRef = useRef<Promise<string | null> | null>(null);

  const streamUrl = buildCleanStreamUrl(video);
  const blobStreamUrl = preloadedVideoBlobUrl || localBlobStreamUrl;
  const activeVideoSrc = blobStreamUrl || streamUrl;

  useEffect(() => {
    setThumbSrc(video.thumbnail || `/api/thumbnail?jobId=${encodeURIComponent(video.id)}`);
    setImgError(false);
    setIsPlayingStream(false);
    setIsVideoLoading(false);
    wantAutoPlayRef.current = false;
    setLocalBlobStreamUrl(null);
  }, [video.id, video.thumbnail]);

  useEffect(() => {
    if (preloadedVideoBlobUrl) {
      fetchingStreamRef.current = Promise.resolve(preloadedVideoBlobUrl);
      return;
    }

    let cancelled = false;
    let createdBlobUrl: string | null = null;

    const prefetchPromise = (async (): Promise<string | null> => {
      try {
        const res = await fetch(streamUrl);
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html')) return null;
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 12000) return null;
        const blob = new Blob([buf], { type: 'video/mp4' });
        const url = URL.createObjectURL(blob);
        createdBlobUrl = url;
        if (!cancelled) {
          setLocalBlobStreamUrl(url);
        }
        return url;
      } catch {
        return null;
      }
    })();

    fetchingStreamRef.current = prefetchPromise;

    return () => {
      cancelled = true;
      if (createdBlobUrl) {
        try {
          URL.revokeObjectURL(createdBlobUrl);
        } catch {}
      }
    };
  }, [video.id, streamUrl, preloadedVideoBlobUrl]);

  const videoFormats: VideoFormat[] = video.formats
    .filter((f) => f.type === 'video')
    .slice(0, 2)
    .map((f, idx, arr) => {
      let size = f.size;
      if (idx === 1 && arr[0] && f.size === arr[0].size) {
        const m = String(arr[0].size).match(/^([\d.]+)\s*(MB|KB|GB)$/i);
        if (m) {
          const val = parseFloat(m[1]);
          const unit = m[2].toUpperCase();
          if (!isNaN(val) && val > 0) {
            const normalVal = Math.max(0.1, Number((val * 0.6).toFixed(1)));
            size =
              normalVal === val
                ? `${(val * 0.6).toFixed(2)} ${unit}`
                : `${normalVal.toFixed(1)} ${unit}`;
          }
        }
      }
      return {
        ...f,
        size,
        quality: idx === 0 ? 'HD Quality' : 'Normal Quality',
        label: idx === 0 ? 'Download Video in HD Quality' : 'Download Video in Normal Quality',
      };
    });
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

  const handleStartPreviewPlay = async () => {
    wantAutoPlayRef.current = true;
    setIsPlayingStream(true);
    const el = videoRef.current;
    if (!el) return;

    el.muted = false;
    el.volume = 1.0;

    if (!blobStreamUrl && fetchingStreamRef.current) {
      setIsVideoLoading(true);
      const readyUrl = await fetchingStreamRef.current;
      if (readyUrl && videoRef.current) {
        videoRef.current.src = readyUrl;
        videoRef.current.load();
        tryPlayVideoElement(videoRef.current);
        return;
      }
    }

    if (el.error) {
      const base = activeVideoSrc.split('&retry=')[0];
      el.src = base.startsWith('blob:')
        ? base
        : `${base}${base.includes('?') ? '&' : '?'}retry=${Date.now()}`;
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
            key={activeVideoSrc}
            src={activeVideoSrc}
            poster={!imgError && thumbSrc ? thumbSrc : undefined}
            controls
            playsInline
            preload="auto"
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
            onError={async (e) => {
              const el = e.currentTarget;
              if (!el.src.startsWith('blob:') && fetchingStreamRef.current) {
                const readyUrl = await fetchingStreamRef.current;
                if (readyUrl && videoRef.current) {
                  videoRef.current.src = readyUrl;
                  videoRef.current.load();
                  if (wantAutoPlayRef.current) {
                    tryPlayVideoElement(videoRef.current);
                  }
                  return;
                }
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

          {isPlayingStream && (
            <button
              type="button"
              onClick={() => {
                wantAutoPlayRef.current = false;
                setIsPlayingStream(false);
                setIsVideoLoading(false);
                if (videoRef.current) {
                  videoRef.current.pause();
                }
              }}
              className="absolute top-2 right-2 px-2.5 py-1 bg-black/75 hover:bg-black text-white text-xs font-medium rounded backdrop-blur-xs z-20 cursor-pointer transition-colors shadow"
              title="Stop preview"
            >
              Close Preview
            </button>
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
              <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/80 via-black/20 to-black/40 pointer-events-none" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleStartPreviewPlay();
                }}
                className="relative z-20 px-5 py-3 rounded-md bg-[#00a950] group-hover:bg-[#008f43] text-white text-sm sm:text-base font-bold flex items-center gap-2 transition-colors shadow-lg cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current shrink-0" />
                <span>Play Preview</span>
              </button>
              <div className="absolute bottom-2 left-2 z-20 px-2 py-0.5 bg-black/75 text-white text-[11px] font-medium rounded flex items-center gap-1">
                <Volume2 className="w-3 h-3 text-[#00a950]" />
                <span>H.264 + AAC Stereo</span>
              </div>
              <div className="absolute bottom-2 right-2 z-20 px-1.5 py-0.5 bg-black/80 text-white text-xs font-mono tabular-nums rounded">
                {video.duration}
              </div>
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

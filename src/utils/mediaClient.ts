import type { ResolvedVideo, VideoFormat } from '../types';

function encodeClientMediaToken(video: ResolvedVideo): string {
  const existingMatch = video.previewVideoUrl?.match(/[?&]k=([^&]+)/);
  if (existingMatch && existingMatch[1]) {
    return decodeURIComponent(existingMatch[1]);
  }
  try {
    const json = JSON.stringify({
      u: video.url,
      p: video.platform,
      v: video.videoId,
    });
    const base64 = window.btoa(unescape(encodeURIComponent(json)));
    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function buildSafeDownloadFilename(
  video: ResolvedVideo,
  format: VideoFormat
): string {
  const safeTitle =
    video.title
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 60) || 'VDOWN_Media';
  return `VDOWN_${video.platform.toUpperCase()}_${safeTitle}_${format.quality.replace(/\s+/g, '')}.${format.ext}`;
}

export function buildCleanStreamUrl(video: ResolvedVideo): string {
  if (
    video.previewVideoUrl &&
    video.previewVideoUrl.startsWith('/api/media/stream/')
  ) {
    return video.previewVideoUrl;
  }
  const token = encodeClientMediaToken(video);
  return `/api/media/stream/${encodeURIComponent(video.id)}/preview.mp4?k=${encodeURIComponent(token)}`;
}

export function buildCleanDownloadUrl(
  video: ResolvedVideo,
  format: VideoFormat,
  filename?: string
): string {
  const finalFilename = filename || buildSafeDownloadFilename(video, format);
  const token = encodeClientMediaToken(video);
  return `/api/media/file/${encodeURIComponent(video.id)}/${encodeURIComponent(
    finalFilename
  )}?formatId=${encodeURIComponent(format.id)}&platform=${encodeURIComponent(
    video.platform
  )}&ext=${encodeURIComponent(format.ext)}&quality=${encodeURIComponent(
    format.quality
  )}&k=${encodeURIComponent(token)}`;
}

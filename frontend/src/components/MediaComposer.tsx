import React, { useRef, useState } from 'react';
import axios from 'axios';
import {
  Image as ImageIcon,
  Video,
  Mic,
  FileText,
  EyeOff,
  Clock,
  X,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { MediaType, RetentionMode } from '../types';
import { Button, cn } from './ui';

export interface UploadedMediaRef {
  mediaId: string;
  mediaType: MediaType;
  originalFilename: string;
  retentionMode: RetentionMode;
  previewUrl?: string;
}

interface MediaComposerProps {
  communityId?: string;
  conversationId?: string;
  pendingMedia: UploadedMediaRef | null;
  onMediaReady: (media: UploadedMediaRef | null) => void;
}

export function MediaComposer({
  communityId,
  conversationId,
  pendingMedia,
  onMediaReady,
}: MediaComposerProps) {
  const [retentionMode, setRetentionMode] = useState<RetentionMode>('NORMAL');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [failedFile, setFailedFile] = useState<{ file: File; type: MediaType } | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (file: File, mediaType: MediaType) => {
    setError(null);
    setFailedFile(null);
    setUploading(true);
    setProgress(5);

    const effectiveMode: RetentionMode =
      mediaType === 'DOCUMENT' ? 'NORMAL' : retentionMode;

    try {
      const presignRes = await apiClient.post('/media/presign', {
        mediaType,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        originalFilename: file.name,
        retentionMode: effectiveMode,
        ...(communityId ? { communityId } : {}),
        ...(conversationId ? { conversationId } : {}),
      });

      const { mediaId, uploadUrl, isRemoteStorage } = presignRes.data.data;

      if (isRemoteStorage) {
        await axios.put(uploadUrl, file, {
          headers: { 'Content-Type': file.type },
          onUploadProgress: (evt) => {
            if (evt.total) {
              setProgress(Math.round((evt.loaded * 90) / evt.total));
            }
          },
        });
      } else {
        await apiClient.put(uploadUrl.replace(/^\/api/, ''), file, {
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          onUploadProgress: (evt) => {
            if (evt.total) {
              setProgress(Math.round((evt.loaded * 90) / evt.total));
            }
          },
        });
      }

      await apiClient.post(`/media/${mediaId}/confirm`);
      setProgress(100);

      const previewUrl =
        mediaType === 'IMAGE' ? URL.createObjectURL(file) : undefined;

      onMediaReady({
        mediaId,
        mediaType,
        originalFilename: file.name,
        retentionMode: effectiveMode,
        previewUrl,
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      setFailedFile({ file, type: mediaType });
    } finally {
      setUploading(false);
    }
  };

  const onFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    mediaType: MediaType
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      handleUpload(file, mediaType);
    }
  };

  return (
    <div className="space-y-2">
      {/* Pending media preview or upload progress */}
      {(uploading || error || pendingMedia) && (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-surface-alt border border-subtle text-xs">
          {uploading ? (
            <div className="flex-1 space-y-1">
              <div className="flex justify-between text-muted">
                <span>Uploading encrypted temp media...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-1.5 bg-surface rounded-full overflow-hidden">
                <div
                  className="h-full bg-violet-500 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : error ? (
            <div className="flex-1 flex items-center justify-between gap-2 text-rose-400">
              <span className="truncate">{error}</span>
              {failedFile && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleUpload(failedFile.file, failedFile.type)}
                >
                  <RotateCcw className="w-3 h-3" /> Retry
                </Button>
              )}
            </div>
          ) : pendingMedia ? (
            <div className="flex-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {pendingMedia.previewUrl ? (
                  <img
                    src={pendingMedia.previewUrl}
                    alt="Preview"
                    className="w-9 h-9 rounded-lg object-cover border border-subtle"
                  />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-medium truncate">{pendingMedia.originalFilename}</div>
                  <div className="text-[11px] text-muted">
                    {pendingMedia.retentionMode === 'VIEW_ONCE'
                      ? 'View Once (deletes after viewed)'
                      : '48h auto-expiring media'}
                  </div>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onMediaReady(null)}
                title="Remove attachment"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {/* Media toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => onFileSelect(e, 'IMAGE')}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm"
            className="hidden"
            onChange={(e) => onFileSelect(e, 'VIDEO')}
          />
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/mpeg,audio/mp4,audio/webm,audio/ogg,audio/wav"
            className="hidden"
            onChange={(e) => onFileSelect(e, 'AUDIO')}
          />
          <input
            ref={docInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => onFileSelect(e, 'DOCUMENT')}
          />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={uploading}
            onClick={() => imageInputRef.current?.click()}
            title="Attach Image (JPG, PNG, WEBP)"
          >
            <ImageIcon className="w-4 h-4 text-violet-400" />
            <span className="hidden sm:inline">Image</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={uploading}
            onClick={() => videoInputRef.current?.click()}
            title="Attach Video (MP4, WEBM)"
          >
            <Video className="w-4 h-4 text-indigo-400" />
            <span className="hidden sm:inline">Video</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={uploading}
            onClick={() => audioInputRef.current?.click()}
            title="Attach Audio"
          >
            <Mic className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">Audio</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={uploading}
            onClick={() => docInputRef.current?.click()}
            title="Attach PDF Document"
          >
            <FileText className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline">PDF</span>
          </Button>
        </div>

        <button
          type="button"
          onClick={() =>
            setRetentionMode((m) => (m === 'NORMAL' ? 'VIEW_ONCE' : 'NORMAL'))
          }
          className={cn(
            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer',
            retentionMode === 'VIEW_ONCE'
              ? 'bg-violet-600/20 text-violet-300 border-violet-500/40'
              : 'bg-surface-alt text-muted border-subtle hover:text-inherit'
          )}
          title="Toggle between 48h Normal media and View Once"
        >
          {retentionMode === 'VIEW_ONCE' ? (
            <>
              <EyeOff className="w-3.5 h-3.5" /> View Once
            </>
          ) : (
            <>
              <Clock className="w-3.5 h-3.5" /> 48h Normal
            </>
          )}
        </button>
      </div>
    </div>
  );
}


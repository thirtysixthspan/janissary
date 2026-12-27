import React, { useState } from 'react';
import type { ImagePayload } from '@shared/plugins/image/shared';
import { useImageStage } from './useImageStage';

// The read-only half of the image tab: the zoom-and-pan stage. Extracted from `ImageTab` unchanged
// when the editor was added, so the viewer's behavior is exactly what it always was.
export function ImageViewer({
  image, source, active, sourceRef, onSourceLoad,
}: {
  image: ImagePayload;
  source: string;
  active: boolean;
  sourceRef: React.Ref<HTMLImageElement>;
  onSourceLoad: (element: HTMLImageElement) => void;
}) {
  const [orientation, setOrientation] = useState<'image-landscape' | 'image-portrait'>('image-landscape');
  const { stageRef, zoom } = useImageStage(active);

  const imgStyle: React.CSSProperties =
    orientation === 'image-landscape'
      ? { width: `${zoom * 100}%`, height: 'auto' }
      : { height: `${zoom * 100}%`, width: 'auto' };

  return (
    <div className="plugin-stage" ref={stageRef}>
      {zoom !== 1 && (
        <div className="image-zoom-badge">{Math.round(zoom * 100)}%</div>
      )}
      <img
        ref={sourceRef}
        className={orientation}
        src={source}
        alt={image.name}
        style={imgStyle}
        onLoad={(e) => {
          const img = e.currentTarget;
          onSourceLoad(img);
          setOrientation(img.naturalWidth > img.naturalHeight ? 'image-landscape' : 'image-portrait');
        }}
      />
    </div>
  );
}

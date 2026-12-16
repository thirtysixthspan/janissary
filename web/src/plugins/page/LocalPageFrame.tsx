import React from 'react';
import type { LocalPageHtml } from './useLocalPageHtml';

export function LocalPageFrame({
  content, name, ref,
}: { content: LocalPageHtml; name: string; ref: React.Ref<HTMLIFrameElement> }) {
  if (content.status === 'failed') {
    return <div className="page-frame page-load-failed">Failed to load {name}</div>;
  }
  return (
    <iframe
      ref={ref}
      className="page-frame"
      sandbox=""
      srcDoc={content.status === 'loaded' ? content.html : ''}
      title={name}
    />
  );
}

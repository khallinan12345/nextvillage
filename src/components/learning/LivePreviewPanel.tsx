// src/components/learning/LivePreviewPanel.tsx
//
// Inline "artifact window" for Vibe Coding — live-renders HTML, DOM-
// manipulating JavaScript, or a React/TSX component in a sandboxed
// iframe, right in the page. No backend/E2B call: everything (including
// the JSX/TSX transpile) runs in the browser via buildLivePreviewDocument.
//
// `sandbox="allow-scripts"` with no `allow-same-origin` gives the
// preview an opaque origin — generated code can run but can't reach the
// parent page, cookies, or localStorage.

import React, { useMemo } from 'react';
import { buildLivePreviewDocument, PreviewLanguage } from '../../lib/livePreviewDocument';

interface LivePreviewPanelProps {
  code: string;
  language: PreviewLanguage;
  height?: number;
}

export const LivePreviewPanel: React.FC<LivePreviewPanelProps> = ({ code, language, height = 420 }) => {
  const doc = useMemo(() => buildLivePreviewDocument(code, language), [code, language]);

  return (
    <iframe
      key={language}
      srcDoc={doc}
      sandbox="allow-scripts"
      title="Live preview"
      className="w-full rounded-lg border border-gray-200 bg-white"
      style={{ height }}
    />
  );
};

export default LivePreviewPanel;

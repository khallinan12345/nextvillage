// src/lib/livePreviewDocument.ts
//
// Builds a self-contained HTML document for live-previewing Vibe Coding
// output in a sandboxed iframe (no backend/E2B involved) — an in-browser
// "artifact window", the same basic technique Claude.ai's own React
// artifacts use: load React/ReactDOM/Babel from a CDN, transpile JSX/TSX
// in the browser, and render into a sandboxed iframe with no access to
// the parent page (no `allow-same-origin`).
//
// Shared by LivePreviewPanel (inline preview) and VibeCodingWorkflow's
// "Open as Web Page" (new-tab preview) so both show exactly the same
// document for the same code.

import { buildSafeHtml, STORAGE_SHIM_SCRIPT } from './sandboxSafety';

export type PreviewLanguage = 'html' | 'javascript' | 'react';

// A closing </script> inside user code would otherwise terminate our
// wrapper <script> tag early — break up the literal sequence so the
// HTML parser never sees it as a real end tag.
const escapeScriptClose = (code: string) => code.replace(/<\/script/gi, '<\\/script');

const PREVIEW_ERROR_STYLE =
  'color:#dc2626;white-space:pre-wrap;font-family:monospace;font-size:13px;' +
  'padding:12px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;margin:12px;display:none';

export function buildLivePreviewDocument(code: string, language: PreviewLanguage): string {
  if (language === 'html') {
    // Already a full (or fragment) HTML document — render it with the same
    // localStorage/sessionStorage shim Website Builder, Create Game, and
    // Play Game already share (see sandboxSafety.ts): without allow-same-origin,
    // a sandboxed iframe throws on any storage access, and generated code
    // reaching for localStorage is a natural instinct that would otherwise
    // crash the whole preview.
    return buildSafeHtml(code);
  }

  if (language === 'javascript') {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${STORAGE_SHIM_SCRIPT}
<script src="https://cdn.tailwindcss.com"></script>
<style>body{margin:0;padding:20px;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc}</style>
</head>
<body>
<div id="root"></div>
<div id="__preview_error" style="${PREVIEW_ERROR_STYLE}"></div>
<script>
try {
${escapeScriptClose(code)}
} catch (e) {
  var el = document.getElementById('__preview_error');
  el.style.display = 'block';
  el.textContent = (e && e.message) ? e.message : String(e);
}
</script>
</body>
</html>`;
  }

  // language === 'react' — transpile JSX/TSX in the browser with Babel
  // standalone, then render a component named App. The user's code is
  // placed in a non-executing <script type="text/plain"> tag (raw text,
  // never parsed as HTML) so it never needs HTML-entity escaping — only
  // the literal </script> sequence has to be broken up.
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${STORAGE_SHIM_SCRIPT}
<script src="https://cdn.tailwindcss.com"></script>
<script crossorigin src="https://unpkg.com/react@18/umd/react.development.js"></script>
<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script>
<script crossorigin src="https://unpkg.com/@babel/standalone@7/babel.min.js"></script>
<style>
html,body,#root{min-height:100%}
body{margin:0;font-family:system-ui,-apple-system,sans-serif}
</style>
</head>
<body>
<div id="root"></div>
<div id="__preview_error" style="${PREVIEW_ERROR_STYLE}"></div>
<script type="text/plain" id="__user_source">${escapeScriptClose(code)}</script>
<script>
(function () {
  function showError(e) {
    var el = document.getElementById('__preview_error');
    el.style.display = 'block';
    el.textContent = (e && e.message) ? e.message : String(e);
  }
  try {
    var source = document.getElementById('__user_source').textContent;
    var compiled = Babel.transform(source, {
      presets: [['react', { runtime: 'classic' }], ['typescript', { isTSX: true, allExtensions: true }]],
      filename: 'App.tsx',
    }).code;
    compiled += '\\n;(function(){' +
      'var Root = (typeof App !== "undefined") ? App : null;' +
      'if (!Root) { throw new Error("Define a component named App (e.g. function App() { ... })."); }' +
      'ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(Root));' +
      '})();';
    new Function('React', 'ReactDOM', compiled)(React, ReactDOM);
  } catch (e) {
    showError(e);
  }
})();
</script>
</body>
</html>`;
}

// Hands Cmd+R pressed inside an embedded page to the Janissary app, which reloads that page tab. Left
// to the browser, the key would reload the whole app window. Runs in every frame, sandboxed local
// pages included, but only acts in a frame somewhere under the app's own window.
(function () {
  if (window.top === window.self) return;

  // The outermost ancestor is the app when it is on a loopback address, which is all the app serves on.
  // Any other window's frames keep the browser's own Cmd+R.
  var ancestors = window.location.ancestorOrigins;
  var topOrigin = ancestors && ancestors[ancestors.length - 1];
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(topOrigin || '')) return;

  // Must match `RELOAD_SOURCE` in `web/src/plugins/page/usePageReloadRequest.ts`.
  var RELOAD_SOURCE = 'janissary-page-reload';

  window.addEventListener('keydown', function (event) {
    if (!event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.key.toLowerCase() !== 'r') return;
    event.preventDefault();
    if (!event.repeat) window.top.postMessage({ source: RELOAD_SOURCE }, topOrigin);
  }, true);
})();

/* ZE ZERO PWA registration */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/service-worker.js', { scope: '/' })
      .catch(function (error) {
        console.warn('ZE ZERO: Service Worker registration failed:', error);
      });
  });
}

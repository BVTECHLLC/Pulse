// Copy only the fixed public URL, never query strings, fragments or referrers.
(() => {
  const button = document.getElementById('copy');
  const feedback = document.getElementById('feedback');
  const url = document.querySelector('link[rel="canonical"]').href;
  if (navigator.clipboard?.writeText) {
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(url);
        feedback.textContent = 'Link copied.';
      } catch {
        feedback.textContent = 'Copy this link manually — ' + url;
      }
    });
  }

  // Revalidate long-lived tabs at the Central midnight calculated by the server.
  // Schedule in short intervals to avoid the browser's 32-bit timeout limit.
  const deadline = Date.now() + Number(document.body.dataset.remainingMs) - performance.now();
  const check = () => {
    const left = deadline - Date.now();
    if (left <= 0) return location.replace('/observe/');
    setTimeout(check, Math.min(left, 86400000));
  };
  check();
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.replace('/observe/');
  });
})();

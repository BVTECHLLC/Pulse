// Reuse the game's native session controls so a restart cannot bypass room ownership.
document.addEventListener('DOMContentLoaded', () => {
  const get = id => document.getElementById(id);
  const pit = get('pit');
  const next = () => {
    const link = document.createElement('a');
    link.href = 'https://bvtech.org/arcade/defense/';
    link.target = '_top';
    link.textContent = 'Next game →';
    link.title = 'Play Fortress League';
    link.className = 'text-button';
    return link;
  };
  if (!pit || !get('homePage') || !get('solo') || !get('returnMenu')) return;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'btn secondary';
  retry.textContent = 'Restart race';
  retry.id = 'retrySolo';
  retry.addEventListener('click', () => {
    if (!pit.hidden && !get('hud').classList.contains('hidden')) get('solo').click();
  });
  get('pitExit').before(retry);
  get('pitExit').after(next());
  get('homePage').querySelector('.access').firstElementChild.after(next());
  const resultLink = next();
  resultLink.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    // Send the existing leave message before navigating away from a live room.
    get('returnMenu').click();
  });
  get('returnMenu').after(resultLink);
}, {once: true});

// A footer link to a folded guide must reveal its destination, including after a page load.
function revealLinkedGuide({focus = false} = {}) {
  const id = location.hash.slice(1);
  if (!['import-note'].includes(id)) return;
  const guide = document.getElementById(id);
  if (!(guide instanceof HTMLDetailsElement)) return;
  guide.open = true;
  if (focus) guide.querySelector('summary')?.focus({preventScroll: true});
  requestAnimationFrame(() => guide.scrollIntoView({block: 'start'}));
}
window.addEventListener('hashchange', () => revealLinkedGuide({focus: true}));
document.querySelectorAll('.site-footer a[href*="#"]').forEach(link => {
  link.addEventListener('click', () => {
    const target = new URL(link.href);
    if (target.pathname === location.pathname && target.hash === location.hash) {
      revealLinkedGuide({focus: true});
    }
  });
});
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => revealLinkedGuide(), {once: true});
} else revealLinkedGuide();

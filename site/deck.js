// The slides read fine without this file. It only adds the live counter in the top bar,
// keeps the address in step with the slide (so a reload lands on the same one),
// and brings the rule list into view when it opens.
(function () {
  var root = document.documentElement;
  var deck = document.getElementById('deck');
  var count = document.getElementById('count');
  var progress = document.getElementById('progress');
  var slides = Array.prototype.slice.call(deck.querySelectorAll('.slide'));
  var total = slides.length;
  var current = 0;
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  var bars = slides.map(function () {
    return progress.appendChild(document.createElement('i'));
  });

  function show(n) {
    if (n === current) return;
    current = n;
    root.setAttribute('data-slide', String(n));
    count.textContent = pad(n) + ' / ' + pad(total);
    bars.forEach(function (bar, i) {
      bar.className = i + 1 < n ? 'done' : i + 1 === n ? 'now' : '';
    });
    try {
      history.replaceState(null, '', n === 1 ? location.pathname + location.search : '#' + n);
    } catch (e) {
      // Some in-app browsers refuse history changes. The counter still works.
    }
  }

  function measure() {
    var h = deck.clientHeight || 1;
    show(Math.min(total, Math.max(1, Math.round(deck.scrollTop / h) + 1)));
  }

  var queued = false;
  deck.addEventListener(
    'scroll',
    function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        measure();
      });
    },
    { passive: true },
  );
  window.addEventListener('resize', measure);

  function go(n) {
    var slide = slides[Math.min(total, Math.max(1, n)) - 1];
    slide.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }

  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var onControl = e.target instanceof Element && e.target.closest('summary, a, button');
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'ArrowRight' || (e.key === ' ' && !onControl)) {
      e.preventDefault();
      go(current + 1);
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      go(current - 1);
    }
  });

  var rules = document.getElementById('rules');
  if (rules) {
    rules.addEventListener('toggle', function () {
      if (rules.open) rules.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    });
  }

  function start() {
    root.classList.add('js');
    // Opened with a slide number in the address (#5): go there before the first count,
    // otherwise counting slide 1 would wipe the number from the address.
    var wanted = parseInt(location.hash.slice(1), 10);
    if (wanted >= 1 && wanted <= total) deck.scrollTop = slides[wanted - 1].offsetTop;
    measure();
  }

  // On a slow connection Safari can run this file before the stylesheet is applied.
  // Slides have no size yet at that point, so wait for the styles before the first count.
  function styled() {
    return getComputedStyle(deck).position === 'fixed';
  }
  var started = false;
  function startOnce() {
    if (started) return;
    started = true;
    start();
  }
  function waitForStyles() {
    if (started) return;
    if (styled()) startOnce();
    else requestAnimationFrame(waitForStyles);
  }
  window.addEventListener('load', startOnce);
  waitForStyles();
})();

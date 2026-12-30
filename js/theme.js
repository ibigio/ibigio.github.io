// Lets a visitor choose light or dark instead of following their device. Everything on the site is
// written with (prefers-color-scheme) media queries; when there is a choice, this switches those on
// or off to match it. Load it in the head right after the stylesheets, so it runs before first paint.
(function () {
  var KEY = 'theme', QUERY = /\(prefers-color-scheme:\s*(dark|light)\)/;
  var device = window.matchMedia('(prefers-color-scheme: dark)');
  var original = new Map(), listeners = [], choice = null;
  try { choice = localStorage.getItem(KEY); } catch (e) {}
  if (choice !== 'light' && choice !== 'dark') choice = null;

  function resolve(owner, text) {
    if (!original.has(owner)) {
      if (!QUERY.test(text)) return null;
      original.set(owner, text);
    }
    text = original.get(owner);
    return choice ? (QUERY.exec(text)[1] === choice ? 'all' : 'not all') : text;
  }
  function apply() {
    var i, j, rules, text;
    for (i = 0; i < document.styleSheets.length; i++) {
      try { rules = document.styleSheets[i].cssRules; } catch (e) { continue; } // still loading
      for (j = 0; rules && j < rules.length; j++) {
        if (!(rules[j] instanceof CSSMediaRule)) continue;
        text = resolve(rules[j], rules[j].media.mediaText);
        if (text !== null && rules[j].media.mediaText !== text) rules[j].media.mediaText = text;
      }
    }
    document.querySelectorAll('link[media], source[media]').forEach(function (el) {
      var media = resolve(el, el.getAttribute('media'));
      if (media !== null && el.getAttribute('media') !== media) el.setAttribute('media', media);
    });
  }
  // Pictures and the live tree arrive later than this script.
  new MutationObserver(function (changes) {
    if (choice && changes.some(function (c) {
      return [].some.call(c.addedNodes, function (n) {
        return n.nodeType === 1 && (n.matches('source, link, style') || n.querySelector('source, link, style'));
      });
    })) apply();
  }).observe(document.documentElement, { childList: true, subtree: true });

  function changed() { listeners.forEach(function (f) { f(); }); }
  device.addEventListener('change', changed);
  window.siteTheme = {
    choice: function () { return choice || 'auto'; },
    dark: function () { return choice ? choice === 'dark' : device.matches; },
    set: function (value) {
      choice = value === 'auto' ? null : value;
      try { if (choice) localStorage.setItem(KEY, choice); else localStorage.removeItem(KEY); } catch (e) {}
      apply();
      changed();
    },
    onChange: function (f) { listeners.push(f); }
  };
  if (choice) apply();
})();

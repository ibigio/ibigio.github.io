// The two faint icons in the homepage's top corner: season and light or dark. Each opens a column of icons.
// The first choice in each follows something: today's date, or the visitor's device.
(() => {
  const season = window.treeSeason, theme = window.siteTheme;
  if (!season || !theme) return;
  const icon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  const turned = (angles, path) => angles.map((a) => `<path transform="rotate(${a} 12 12)" d="${path}"/>`).join('');
  const ICONS = {
    today: icon('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10H20.5M8 2.5V6.5M16 2.5V6.5"/>'),
    spring: icon('<circle cx="12" cy="12" r="2.2"/>' + turned([0, 72, 144, 216, 288], 'M12 9.8C8.6 7.5 9 2.5 12 2.5S15.4 7.5 12 9.8Z')),
    summer: icon('<g transform="translate(0.3 0.3) rotate(-22 11 11)"><path d="M2.5 11A8.5 8.5 0 0 1 19.5 11ZM11 11V22M11 2.5C7.8 5 7.3 8 7.4 11M11 2.5C14.2 5 14.7 8 14.6 11"/></g><path d="M4 21.4H20.5"/>'),
    fall: icon('<path d="M5 20C6 16 9 12 13 9M6.5 17C2 9 9 3 20 3C21 14 14 21 6.5 17Z"/>'),
    winter: icon(turned([0, 60, 120], 'M12 2V22M9.5 4.5L12 7L14.5 4.5M9.5 19.5L12 17L14.5 19.5')),
    device: icon('<rect x="4.5" y="4.5" width="15" height="11" rx="1.8"/><path d="M2 19.5H22"/>'),
    light: icon('<circle cx="12" cy="12" r="4.5"/><path d="M12 2V4M12 20V22M2 12H4M20 12H22M5 5L6.4 6.4M17.6 17.6L19 19M19 5L17.6 6.4M6.4 17.6L5 19"/>'),
    dark: icon('<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4A7 7 0 0 0 20 14.5Z"/>')
  };
  const PICKERS = [
    {
      name: 'Season',
      options: [['auto', 'Today', 'today'], ['spring', 'Spring'], ['summer', 'Summer'], ['fall', 'Fall'], ['winter', 'Winter']],
      showing: () => season.name,
      choice: () => season.choice,
      opened: () => { if (season.warm) season.warm(); }, // fetch the other trees while the visitor decides
      choose(value) {
        season.pick(value);
        // A link can ask for a season; once the visitor picks another, a refresh shouldn't bring the link's back.
        if (/[?&]season=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
      }
    },
    {
      name: 'Theme',
      options: [['auto', 'Device', 'device'], ['light', 'Light'], ['dark', 'Dark']],
      showing: () => (theme.dark() ? 'dark' : 'light'),
      choice: theme.choice,
      choose: theme.set
    }
  ];

  const box = document.createElement('div');
  box.className = 'pickers';
  let open = null;
  const close = () => {
    if (!open) return;
    open.menu.hidden = true;
    open.button.setAttribute('aria-expanded', 'false');
    open = null;
  };
  const updates = PICKERS.map((p) => {
    const el = document.createElement('div');
    el.className = 'picker';
    el.innerHTML = '<button type="button" aria-haspopup="menu" aria-expanded="false"></button>'
      + `<div class="picker-menu" role="menu" aria-label="${p.name}" hidden>`
      + p.options.map(([value, label, art]) => `<button type="button" role="menuitemradio" tabindex="-1" data-value="${value}" aria-label="${label}" title="${label}">${ICONS[art || value]}</button>`).join('')
      + '</div>';
    const button = el.firstChild, menu = el.lastChild;
    button.addEventListener('click', (e) => {
      const again = open && open.menu === menu;
      close();
      if (again) return;
      menu.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      open = { button, menu };
      if (p.opened) p.opened();
      if (!e.detail) menu.querySelector('[aria-checked="true"]').focus(); // opened from the keyboard
    });
    menu.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-value]');
      if (!pick) return;
      close();
      button.focus({ preventScroll: true });
      if (pick.dataset.value !== p.choice()) p.choose(pick.dataset.value);
    });
    box.append(el);
    return () => {
      const showing = p.showing(), label = p.options.find((o) => o[0] === showing)[1];
      button.innerHTML = ICONS[showing];
      button.setAttribute('aria-label', `${p.name}: ${label}`);
      menu.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.value === p.choice())));
    };
  });
  const update = () => updates.forEach((f) => f());
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => {
    if (!open) return;
    const items = [...open.menu.children], at = items.indexOf(document.activeElement);
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      items[at < 0 ? 0 : (at + step + items.length) % items.length].focus();
    } else if (e.key === 'Escape') {
      const { button } = open;
      close();
      button.focus();
    } else if (e.key === 'Tab') close();
  });
  season.onChange(update);
  theme.onChange(update);
  update();
  document.body.append(box);
})();

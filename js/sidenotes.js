// Footnotes → sidenotes.
// Wide screens: each footnote sits in the right margin next to its reference;
// hovering either one highlights the pair. Narrow screens: tapping a reference
// expands the note inline under its paragraph. The end-of-post list stays as
// the fallback (and for narrow screens / no-JS).
(() => {
  const article = document.querySelector('article');
  const refs = [...document.querySelectorAll('a.footnote-ref')];
  if (!article || !refs.length) return;

  const root = document.documentElement;
  // Notes live in the right margin, between the text and the fixed tree icon.
  const GAP = 32;        // space between text column and notes
  const ICON_SPACE = 104; // room kept clear for the top-right tree (64px + margins)
  const MIN_NOTE = 160, MAX_NOTE = 240;

  const notes = refs.map((ref) => {
    const li = document.getElementById(ref.getAttribute('href').slice(1));
    if (!li) return null;
    const body = li.cloneNode(true);
    body.querySelectorAll('.footnote-back').forEach((el) => el.remove());
    const num = ref.textContent.trim();
    const content = `<span class="sidenote-num">${num}</span>${body.innerHTML}`;

    const side = document.createElement('aside');
    side.className = 'sidenote';
    side.innerHTML = content;
    article.append(side);

    const note = { ref, side, content, inline: null };
    const on = () => { ref.classList.add('active'); side.classList.add('active'); };
    const off = () => { ref.classList.remove('active'); side.classList.remove('active'); };
    for (const el of [ref, side]) {
      el.addEventListener('mouseenter', on);
      el.addEventListener('mouseleave', off);
    }
    ref.addEventListener('focus', on);
    ref.addEventListener('blur', off);

    ref.addEventListener('click', (e) => {
      e.preventDefault();
      if (root.classList.contains('sidenotes-on')) {
        on();
        clearTimeout(note.timer);
        note.timer = setTimeout(off, 1400);
        return;
      }
      if (!note.inline) {
        note.inline = document.createElement('div');
        note.inline.className = 'footnote-inline';
        note.inline.innerHTML = content;
        note.inline.hidden = true;
        (ref.closest('p, li, blockquote') || ref).after(note.inline);
      }
      note.inline.hidden = !note.inline.hidden;
      ref.classList.toggle('open', !note.inline.hidden);
    });
    return note;
  }).filter(Boolean);

  const layout = () => {
    const room = document.documentElement.clientWidth - article.getBoundingClientRect().right - GAP - ICON_SPACE;
    const enabled = room >= MIN_NOTE;
    root.classList.toggle('sidenotes-on', enabled);
    if (!enabled) return;
    article.style.setProperty('--sidenote-width', `${Math.min(room, MAX_NOTE)}px`);
    const articleTop = article.getBoundingClientRect().top;
    let floor = 0;
    for (const { ref, side } of notes) {
      // Align the note's first line with the reference's line, never overlapping the previous note.
      const top = Math.max(ref.getBoundingClientRect().top - articleTop - 3, floor);
      side.style.top = `${top}px`;
      floor = top + side.offsetHeight + 14;
    }
  };

  let frame;
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); };
  layout();
  window.addEventListener('resize', schedule);
  window.addEventListener('load', schedule);
  document.fonts?.ready.then(schedule);
  new ResizeObserver(schedule).observe(article);
  article.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', schedule));
})();

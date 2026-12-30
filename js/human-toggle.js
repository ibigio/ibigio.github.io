document.addEventListener('DOMContentLoaded', () => {
  const humanToggle = document.querySelector('.human-toggle');
  const profilePhoto = document.querySelector('.profile-photo');
  let isShowingPhoto = false;
  // The cutout people see, and the full photo laid invisibly over it so that copying or saving gives the original.
  const cutout = { light: 'images/human.webp', dark: 'images/human-dark.webp' };
  const profilePhotoUrl = 'images/profile.jpg';

  const season = window.treeSeason; // the tree being shown now, set inline in the page

  const prefetchProfilePhoto = () => {
    const dark = window.siteTheme && window.siteTheme.dark();
    [dark ? cutout.dark : cutout.light, profilePhotoUrl].forEach((src) => {
      const img = new Image();
      img.decoding = 'async';
      if ('fetchPriority' in img) img.fetchPriority = 'low';
      img.src = src;
      if (typeof img.decode === 'function') img.decode().catch(() => {});
    });
  };

  window.addEventListener(
    'load',
    () => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(prefetchProfilePhoto, { timeout: 2000 });
      } else {
        setTimeout(prefetchProfilePhoto, 0);
      }
    },
    { once: true }
  );

  humanToggle.addEventListener('click', () => {
    isShowingPhoto = !isShowingPhoto;
    humanToggle.setAttribute('aria-pressed', String(isShowingPhoto));

    profilePhoto.classList.toggle('is-human', isShowingPhoto);

    if (isShowingPhoto) {
      // Show photo. The original comes before the <source>, which would otherwise swap it in dark mode too.
      profilePhoto.innerHTML = `
        <img class="human-original" src="${profilePhotoUrl}" alt="Ilan Bigio">
        <source srcset="${cutout.dark}" media="(prefers-color-scheme: dark)">
        <img src="${cutout.light}" alt="" aria-hidden="true">
      `;
    } else {
      // Show tree
      profilePhoto.setAttribute('data-season', season.name);
      profilePhoto.innerHTML = `
        <source srcset="${season.dark}" media="(prefers-color-scheme: dark)">
        <img src="${season.img}" alt="Tree">
      `;
    }
  });
});

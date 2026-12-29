document.addEventListener('DOMContentLoaded', () => {
  const humanToggle = document.querySelector('.human-toggle');
  const profilePhoto = document.querySelector('.profile-photo');
  let isShowingPhoto = false;
  const profilePhotoUrl = 'images/profile.jpg';

  // Store original tree sources
  const treeSources = {
    dark: (window.treeSeason && window.treeSeason.dark) || 'images/tree-outline-white.svg',
    light: (window.treeSeason && window.treeSeason.img) || 'images/tree.svg' // the season's tree, set inline in the page
  };

  const prefetchProfilePhoto = () => {
    const img = new Image();
    img.decoding = 'async';
    if ('fetchPriority' in img) img.fetchPriority = 'low';
    img.src = profilePhotoUrl;
    if (typeof img.decode === 'function') img.decode().catch(() => {});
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

    if (isShowingPhoto) {
      // Show photo
      profilePhoto.innerHTML = `<img src="${profilePhotoUrl}" alt="Ilan Bigio">`;
    } else {
      // Show tree
      profilePhoto.innerHTML = `
        <source srcset="${treeSources.dark}" media="(prefers-color-scheme: dark)">
        <img src="${treeSources.light}" alt="Tree">
      `;
    }
  });
});

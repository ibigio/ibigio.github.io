document.addEventListener('DOMContentLoaded', () => {
  const humanToggle = document.querySelector('.human-toggle');
  const profilePhoto = document.querySelector('.profile-photo');
  let isShowingPhoto = false;
  const profilePhotoUrl = 'images/profile.jpg';

  const season = window.treeSeason; // the tree being shown now, set inline in the page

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
      profilePhoto.setAttribute('data-season', season.name);
      profilePhoto.innerHTML = `
        <source srcset="${season.dark}" media="(prefers-color-scheme: dark)">
        <img src="${season.img}" alt="Tree">
      `;
    }
  });
});

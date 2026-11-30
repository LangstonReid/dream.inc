/** Stable redesigned-screen containers. Never substitute a row or a smaller ancestor for their ring. */
export const stableTourContainer = (el: HTMLElement) => /^(messages-(list|thread|privacy|composer)|week-(panel|attention|helpers))$/.test(el.dataset.tour ?? '');

export const tourTargetLoaded = (el: HTMLElement) => el.isConnected
  && !el.closest('[aria-busy="true"]')
  && !el.querySelector('[aria-busy="true"],[data-skeleton],.mi-skel,[role="status"][aria-label^="Loading"]');

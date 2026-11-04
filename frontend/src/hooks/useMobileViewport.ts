import { useEffect } from 'react';

// Keep keyboard-induced page scrolling out of the mobile screen's own scroll area.
export function useMobileViewport(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let snapshot: { screen: HTMLElement; top: number } | null = null;
    let restoring = false;
    let timer = 0;
    let frame = 0;
    const isInput = (element: Element | null) =>
      element instanceof HTMLElement && element.matches('input, textarea, select, [contenteditable="true"]');

    const update = () => {
      if (root.classList.contains('postcode-page-active')) return;
      // Preserve normal browser pinch zoom.
      if (viewport && Math.abs(viewport.scale - 1) > 0.01) return;
      root.style.setProperty('--mobile-viewport-height', `${viewport?.height ?? window.innerHeight}px`);
      if (restoring && !isInput(document.activeElement)) {
        window.scrollTo(0, 0);
        if (snapshot?.screen.isConnected) snapshot.screen.scrollTop = snapshot.top;
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const focusIn = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement) || !isInput(event.target)) return;
      const screen = event.target.closest<HTMLElement>('.mobile-screen');
      if (!screen) return;
      clearTimeout(timer);
      restoring = false;
      // Moving from the front to back RRN field belongs to the same keyboard session.
      if (!snapshot || snapshot.screen !== screen) snapshot = { screen, top: screen.scrollTop };
    };
    const focusOut = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (isInput(document.activeElement)) return;
        restoring = true;
        update();
        // iOS may finish its keyboard animation after focusout/resize events.
        timer = window.setTimeout(() => {
          update();
          restoring = false;
          snapshot = null;
        }, 500);
      }, 0);
    };
    root.classList.add('mobile-app-active');
    update();
    document.addEventListener('focusin', focusIn);
    document.addEventListener('focusout', focusOut);
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener('focusin', focusIn);
      document.removeEventListener('focusout', focusOut);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      root.classList.remove('mobile-app-active');
      root.style.removeProperty('--mobile-viewport-height');
    };
  }, [enabled]);
}

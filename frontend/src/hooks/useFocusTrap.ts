import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const activeTrapContainers: HTMLElement[] = [];
const activeScrollLocks: HTMLElement[] = [];
let savedBodyOverflow: string | null = null;

function pushTrapContainer(el: HTMLElement, lockScroll: boolean) {
  const existingIdx = activeTrapContainers.indexOf(el);
  if (existingIdx !== -1) {
    activeTrapContainers.splice(existingIdx, 1);
  }
  activeTrapContainers.push(el);

  if (lockScroll && typeof document !== 'undefined') {
    if (activeScrollLocks.length === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    if (!activeScrollLocks.includes(el)) {
      activeScrollLocks.push(el);
    }
  }
}

function removeTrapContainer(el: HTMLElement) {
  const idx = activeTrapContainers.indexOf(el);
  if (idx !== -1) {
    activeTrapContainers.splice(idx, 1);
  }

  const lockIdx = activeScrollLocks.indexOf(el);
  if (lockIdx !== -1) {
    activeScrollLocks.splice(lockIdx, 1);
    if (activeScrollLocks.length === 0 && typeof document !== 'undefined') {
      document.body.style.overflow = savedBodyOverflow ?? '';
      savedBodyOverflow = null;
    }
  }
}

export interface FocusTrapOptions {
  lockScroll?: boolean;
}

/**
 * Traps Tab/Shift+Tab focus within a modal/drawer container, dismisses on Escape,
 * and restores focus to the triggering element when closed or unmounted.
 * Coordinates stacked modals via a module-level stack so Escape/Tab only act
 * on the topmost open container.
 */
export function useFocusTrap<T extends HTMLElement = HTMLDivElement>(
  isOpen: boolean,
  onClose?: () => void,
  targetRef?: React.RefObject<T>,
  options?: FocusTrapOptions
): React.RefObject<T> {
  const internalRef = useRef<T>(null);
  const containerRef = (targetRef || internalRef) as React.RefObject<T>;
  const previousActiveElement = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const lockScroll = Boolean(options?.lockScroll);

  useEffect(() => {
    if (!isOpen) return;

    const initialContainer = containerRef.current;
    let trackedContainer: HTMLElement | null = initialContainer;
    if (typeof document !== 'undefined') {
      previousActiveElement.current = document.activeElement as HTMLElement | null;
    }

    if (initialContainer) {
      pushTrapContainer(initialContainer, lockScroll);
    }

    // Set initial focus inside the trap container
    const focusTimer = setTimeout(() => {
      const currentContainer = containerRef.current;
      if (!currentContainer) return;
      trackedContainer = currentContainer;
      if (!activeTrapContainers.includes(currentContainer)) {
        pushTrapContainer(currentContainer, lockScroll);
      }

      const autoFocusEl = currentContainer.querySelector<HTMLElement>('[autofocus]');
      if (autoFocusEl && typeof autoFocusEl.focus === 'function') {
        autoFocusEl.focus();
        return;
      }

      const focusable = Array.from(
        currentContainer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter(
        (el) =>
          el.getAttribute('aria-hidden') !== 'true' &&
          !el.hasAttribute('disabled') &&
          el.tabIndex !== -1
      );

      if (focusable.length > 0) {
        focusable[0].focus();
      } else if (typeof currentContainer.focus === 'function') {
        currentContainer.focus();
      }
    }, 16);

    const handleKeyDown = (e: KeyboardEvent) => {
      const currentContainer = containerRef.current;
      const topContainer = activeTrapContainers[activeTrapContainers.length - 1];
      if (topContainer && currentContainer && topContainer !== currentContainer) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCloseRef.current?.();
        return;
      }

      if (e.key !== 'Tab') return;

      if (!currentContainer) return;

      const focusable = Array.from(
        currentContainer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter(
        (el) =>
          el.getAttribute('aria-hidden') !== 'true' &&
          !el.hasAttribute('disabled') &&
          el.tabIndex !== -1
      );

      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }

      const firstElement = focusable[0];
      const lastElement = focusable[focusable.length - 1];
      const activeEl = document.activeElement;

      if (e.shiftKey) {
        if (activeEl === firstElement || !currentContainer.contains(activeEl)) {
          e.preventDefault();
          lastElement.focus();
        }
      } else {
        if (activeEl === lastElement || !currentContainer.contains(activeEl)) {
          e.preventDefault();
          firstElement.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);

      if (trackedContainer) {
        removeTrapContainer(trackedContainer);
      }

      if (
        previousActiveElement.current &&
        typeof previousActiveElement.current.focus === 'function' &&
        document.contains(previousActiveElement.current)
      ) {
        previousActiveElement.current.focus();
      }
    };
  }, [isOpen, containerRef, lockScroll]);

  return containerRef;
}

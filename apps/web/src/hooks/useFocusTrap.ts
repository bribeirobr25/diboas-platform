'use client';

/**
 * Focus Trap Hook
 *
 * WCAG 2.4.3 compliant focus management for modals and dialogs.
 * Traps focus within a container, cycling through focusable elements.
 *
 * Usage:
 * ```tsx
 * const modalRef = useRef<HTMLDivElement>(null);
 * useFocusTrap(modalRef, isOpen);
 *
 * return <div ref={modalRef}>...</div>;
 * ```
 */

import { useEffect, useRef, RefObject } from 'react';

/** Selector for all focusable elements */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * The active traps, innermost last. Only the innermost handles Tab and Escape: with a dialog
 * open inside another (the retired demo's export-key dialog inside the demo), every trap listened on
 * `document`, so the outer one moved focus out of the inner dialog on Tab (WCAG 2.4.3) and both
 * reacted to Escape (fifteenth audit). Kept on `globalThis` so every bundled copy of this module
 * shares one stack (the Logger's sink was lost that way, 5.936).
 */
const TRAP_STACK_KEY = Symbol.for('diboas.focusTrap.stack');
const trapHolder = globalThis as typeof globalThis & { [TRAP_STACK_KEY]?: symbol[] };
function trapStack(): symbol[] {
  return (trapHolder[TRAP_STACK_KEY] ??= []);
}

interface UseFocusTrapOptions {
  /** Auto-focus first focusable element when trap activates */
  autoFocus?: boolean;
  /** Return focus to previously focused element when trap deactivates */
  returnFocus?: boolean;
  /**
   * Initial element to focus: a CSS selector, an element, or a ref. Prefer a
   * ref when the target's id is generated (e.g. `useId()`) — the `.current` is
   * resolved at focus time (inside rAF, after commit), so it survives the
   * first open-render when the ref is not yet populated.
   */
  initialFocus?: string | HTMLElement | RefObject<HTMLElement>;
  /**
   * Called when Escape is pressed while the trap is active: a dialog or menu closes, and focus
   * then returns (with `returnFocus`). Without it a menu whose close button sits outside the trap
   * could not be closed from the keyboard at all (WCAG 2.1.2; visual pass, 2026-11-11).
   */
  onEscape?: () => void;
  /**
   * Focus the CONTAINER itself (it needs `tabIndex={-1}`) instead of its first focusable element,
   * inside the same cancelled frame (W-D1: the reopened cookie banner, so a screen reader starts
   * at the dialog, not on a button). With it, Shift+Tab from the focused container goes to the
   * last focusable element. Default `false`: today's behaviour.
   */
  focusContainer?: boolean;
  /**
   * Where focus returns when the trap ends (with `returnFocus`), resolved at that moment; falls
   * back to the element focused before the trap. W-D1: the control that opened the banner, read
   * from its event (Safari leaves `document.activeElement` on `body` after a mouse click).
   */
  returnFocusTo?: () => HTMLElement | null;
  /**
   * Return the focus without scrolling to it. For a control in the page's header, which in a low window is
   * back at the top of the page the moment its menu closes: the reader would lose their place.
   */
  keepScroll?: boolean;
}

/**
 * Hook to trap focus within a container element
 *
 * @param containerRef - Ref to the container element
 * @param isActive - Whether the focus trap is active
 * @param options - Focus trap options
 */
export function useFocusTrap(
  containerRef: RefObject<HTMLElement>,
  isActive: boolean,
  options: UseFocusTrapOptions = {}
): void {
  const {
    autoFocus = true,
    returnFocus = true,
    initialFocus,
    onEscape,
    focusContainer = false,
    returnFocusTo,
    keepScroll = false,
  } = options;
  const previousActiveElement = useRef<HTMLElement | null>(null);
  // The latest callbacks, read when used, so a new callback identity does not re-run the trap.
  const onEscapeRef = useRef(onEscape);
  const returnFocusToRef = useRef(returnFocusTo);
  useEffect(() => {
    onEscapeRef.current = onEscape;
    returnFocusToRef.current = returnFocusTo;
  }, [onEscape, returnFocusTo]);

  useEffect(() => {
    if (!isActive || !containerRef.current) return;

    const container = containerRef.current;
    const trapId = Symbol('focus-trap');
    trapStack().push(trapId);
    const isInnermost = () => {
      const stack = trapStack();
      return stack[stack.length - 1] === trapId;
    };

    // Store the previously focused element
    if (returnFocus) {
      previousActiveElement.current = document.activeElement as HTMLElement;
    }

    // Get all focusable elements
    const getFocusableElements = (): HTMLElement[] => {
      return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.hasAttribute('disabled') && el.offsetParent !== null
      );
    };

    // Focus initial element or first focusable (cancelled if the trap ends first)
    let focusFrame: number | undefined;
    if (autoFocus) {
      focusFrame = requestAnimationFrame(() => {
        if (focusContainer) {
          container.focus();
          return;
        }
        const focusableElements = getFocusableElements();

        if (initialFocus) {
          const initialElement =
            typeof initialFocus === 'string'
              ? container.querySelector<HTMLElement>(initialFocus)
              : initialFocus instanceof HTMLElement
                ? initialFocus
                : initialFocus.current;

          if (initialElement && focusableElements.includes(initialElement)) {
            initialElement.focus();
            return;
          }
        }

        if (focusableElements.length > 0) {
          focusableElements[0].focus();
        }
      });
    }

    // Escape closes (when the owner says how); Tab is trapped
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isInnermost()) return;
      if (event.key === 'Escape') {
        if (onEscapeRef.current) {
          event.preventDefault();
          onEscapeRef.current();
        }
        return;
      }
      if (event.key !== 'Tab') return;

      const focusableElements = getFocusableElements();
      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      // Shift + Tab from the focused container itself -> focus last (only a focused container)
      if (event.shiftKey && focusContainer && document.activeElement === container) {
        event.preventDefault();
        lastElement.focus();
        return;
      }

      // Shift + Tab on first element -> focus last
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
        return;
      }

      // Tab on last element -> focus first
      if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
        return;
      }
    };

    // Add event listener
    document.addEventListener('keydown', handleKeyDown);

    // Cleanup
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
      const stack = trapStack();
      const at = stack.indexOf(trapId);
      if (at !== -1) stack.splice(at, 1);

      // Return focus to the named control, else to the element focused before the trap
      if (returnFocus) {
        const target = returnFocusToRef.current?.() ?? previousActiveElement.current;
        if (target && target.isConnected !== false) {
          target.focus({ preventScroll: keepScroll });
        }
      }
    };
  }, [isActive, containerRef, autoFocus, returnFocus, initialFocus, focusContainer, keepScroll]);
}

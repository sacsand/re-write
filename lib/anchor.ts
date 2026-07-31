import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  size,
  type Middleware,
  type Placement,
} from '@floating-ui/dom';
import { useLayoutEffect, useState } from 'react';

export interface AnchorOptions {
  placement: Placement;
  gap?: number;
  padding?: number;
  /** Caps the floating element's height to what actually fits on screen. */
  constrainHeight?: boolean;
}

export interface AnchorPosition {
  x: number;
  y: number;
  maxHeight: number | null;
  ready: boolean;
}

const HIDDEN: AnchorPosition = { x: 0, y: 0, maxHeight: null, ready: false };

/**
 * Keeps a fixed-position element glued to a page element through scrolling,
 * resizing and layout shifts.
 */
export function useAnchor(
  reference: HTMLElement | null,
  floating: HTMLElement | null,
  { placement, gap = 6, padding = 8, constrainHeight = false }: AnchorOptions,
): AnchorPosition {
  const [position, setPosition] = useState<AnchorPosition>(HIDDEN);

  useLayoutEffect(() => {
    if (!reference || !floating) {
      setPosition(HIDDEN);
      return;
    }

    let maxHeight: number | null = null;
    const middleware: Middleware[] = [offset(gap), flip({ padding }), shift({ padding })];
    if (constrainHeight) {
      middleware.push(
        size({
          padding,
          apply: ({ availableHeight }) => {
            maxHeight = Math.max(240, Math.round(availableHeight));
          },
        }),
      );
    }

    const update = () => {
      void computePosition(reference, floating, {
        placement,
        strategy: 'fixed',
        middleware,
      }).then(({ x, y }) => {
        const next = { x: Math.round(x), y: Math.round(y), maxHeight, ready: true };
        setPosition((prev) =>
          prev.x === next.x &&
          prev.y === next.y &&
          prev.maxHeight === next.maxHeight &&
          prev.ready
            ? prev
            : next,
        );
      });
    };

    return autoUpdate(reference, floating, update);
  }, [reference, floating, placement, gap, padding, constrainHeight]);

  return position;
}

/** True when the element is scrolled out of view or hidden, so the bubble can hide too. */
export function isVisibleInViewport(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  return (
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < window.innerHeight &&
    rect.left < window.innerWidth
  );
}

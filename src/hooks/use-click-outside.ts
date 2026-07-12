"use client";

import { useEffect, useRef } from "react";

/**
 * Invokes `onClickOutside` when the user clicks/taps outside the returned
 * element ref. Used by dropdowns, filter popovers and modals.
 */
export function useClickOutside<TElement extends HTMLElement>(onClickOutside: () => void) {
  const elementRef = useRef<TElement>(null);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const element = elementRef.current;
      if (element && !element.contains(event.target as Node)) {
        onClickOutside();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [onClickOutside]);

  return elementRef;
}

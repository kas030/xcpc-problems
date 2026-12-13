import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

export function useDropdown<T extends HTMLElement>(fixedHeight?: number) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<T>(null);

  // Use document coordinates so the portaled menu scrolls with its trigger natively.
  useLayoutEffect(() => {
    const button = trigger.current;
    if (!open || !button) return;
    const viewport = window.visualViewport;
    const position = () => {
      if (!menu.current) return;
      const rect = button.getBoundingClientRect();
      const viewportTop = viewport?.offsetTop ?? 0;
      const top = Math.max(viewportTop, document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0);
      const bottom = viewportTop + (viewport?.height ?? window.innerHeight);
      if (!button.getClientRects().length || rect.bottom < top || rect.top > bottom) {
        setOpen(false);
        return;
      }
      const edge = 8;
      const gap = 6;
      const width = Math.min(rect.width, window.innerWidth - edge * 2);
      const below = bottom - rect.bottom - gap - edge;
      const above = rect.top - top - gap - edge;
      // Keep the search field stationary when the menu opens above its trigger.
      const heightLimit = fixedHeight ?? 300;
      const panelHeight = fixedHeight ?? menu.current.scrollHeight + 2;
      const upwards = below < Math.min(panelHeight, heightLimit) && above > below;
      const maxHeight = Math.max(0, Math.min(heightLimit, upwards ? above : below));
      const height = Math.min(panelHeight, maxHeight);
      setMenuStyle({
        width,
        height: upwards ? fixedHeight : undefined,
        maxHeight,
        left: window.scrollX + Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge)),
        top: window.scrollY + (upwards ? rect.top - gap - height : rect.bottom + gap),
      });
    };
    position();
    const visibility = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setOpen(false);
    });
    visibility.observe(button);
    viewport?.addEventListener('resize', position);
    window.addEventListener('resize', position);
    return () => {
      visibility.disconnect();
      viewport?.removeEventListener('resize', position);
      window.removeEventListener('resize', position);
    };
  }, [open, fixedHeight]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !menu.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  return { open, setOpen, trigger, menu, menuStyle };
}

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

export function useDropdown<T extends HTMLElement>(fixedHeight?: number) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<T>(null);

  // Render outside the table's clipping container, and keep the menu in the viewport.
  useLayoutEffect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    const position = (event?: Event) => {
      if (!trigger.current || !menu.current) return;
      if (event?.target instanceof Node && menu.current.contains(event.target)) return;
      const rect = trigger.current.getBoundingClientRect();
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      if (!trigger.current.getClientRects().length || rect.bottom < top || rect.top > bottom) {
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
        left: Math.max(edge, Math.min(rect.left, window.innerWidth - width - edge)),
        top: Math.max(top + edge, upwards ? rect.top - gap - height : rect.bottom + gap),
      });
    };
    position();
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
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

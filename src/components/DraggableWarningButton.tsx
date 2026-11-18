import { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function DraggableWarningButton({ onOpen }: { onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  useEffect(() => {
    const clamp = () => {
      const el = ref.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      el.style.left = `${Math.max(0, Math.min(box.x, window.innerWidth - box.width))}px`;
      el.style.top = `${Math.max(0, Math.min(box.y, window.innerHeight - box.height))}px`;
    };
    clamp();
    window.addEventListener('resize', clamp);
    return () => window.removeEventListener('resize', clamp);
  }, []);
  return <Button ref={ref} size="icon" variant="destructive" title="إظهار التنبيه" aria-label="إظهار التنبيه"
    className="fixed left-2 top-24 z-50 rounded-full size-10 touch-none select-none cursor-grab active:cursor-grabbing"
    onPointerDown={e => {
      const box = e.currentTarget.getBoundingClientRect();
      moved.current = false;
      drag.current = { x: e.clientX, y: e.clientY, left: box.x, top: box.y, moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.hypot(dx, dy) > 5) d.moved = true;
      if (!d.moved) return;
      moved.current = true;
      e.currentTarget.style.left = `${Math.max(0, Math.min(d.left + dx, window.innerWidth - e.currentTarget.offsetWidth))}px`;
      e.currentTarget.style.top = `${Math.max(0, Math.min(d.top + dy, window.innerHeight - e.currentTarget.offsetHeight))}px`;
    }}
    onPointerUp={() => { drag.current = null; }}
    onPointerCancel={() => { drag.current = null; moved.current = true; }}
    onClick={() => { if (!moved.current) onOpen(); moved.current = false; }}
  ><AlertTriangle className="size-5" /></Button>;
}
import { Pin } from 'lucide-react';

export function PinnedBadge() {
  return (
    <span
      title="Nœud épinglé (fixe lors de l'auto-layout)"
      className="pointer-events-none absolute -top-2 -right-2 z-20 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-white shadow-sm ring-2 ring-white dark:ring-[#18181B]"
    >
      <Pin className="h-2.5 w-2.5" />
    </span>
  );
}

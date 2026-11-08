import type { Peer } from "@/lib/collab/presence";
import { worldToScreen, type Camera } from "@/lib/editor/camera";

export function RemoteCursors({ peers, camera }: { peers: Peer[]; camera: Camera }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {peers.map((peer) => {
        if (!peer.cursor) return null;
        const p = worldToScreen(peer.cursor, camera);
        return (
          <div
            key={peer.clientId}
            className="absolute left-0 top-0 flex items-start transition-transform duration-75 ease-linear will-change-transform"
            style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
            data-testid="remote-cursor"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" className="-ml-0.5 -mt-0.5 drop-shadow-sm">
              <path d="M2 2l5.5 14 2-6 6-2z" fill={peer.user.color} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            <span
              className="ml-0.5 mt-3.5 max-w-40 truncate rounded-full px-2 py-0.5 text-[11px] font-medium text-white shadow-sm"
              style={{ backgroundColor: peer.user.color }}
            >
              {peer.user.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}

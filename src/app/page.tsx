import { Circle, Download, Link2, MousePointer2, MoveUpRight, Pencil, Shapes, Square, StickyNote, Type, Undo2, Users } from "lucide-react";
import { SvgNodeView } from "@/components/board/svg-node";
import { CreateBoardForm } from "@/components/home/create-board-form";
import { RecentBoards } from "@/components/home/recent-boards";
import { Logo } from "@/components/ui/logo";
import { exportToSvg } from "@/lib/board/export";
import { renderShape, SVG_DEFS } from "@/lib/board/render";
import type { Shape } from "@/lib/board/shapes";
import { approximateMeasure } from "@/lib/board/text-layout";
import { BRAND } from "@/lib/brand";

const FEATURES = [
  { icon: Shapes, title: "Everything you sketch with", body: "Sticky notes, rectangles, ellipses, text, freehand ink and arrows that stay attached to shapes." },
  { icon: Users, title: "Live, conflict-free", body: "Yjs CRDTs merge concurrent edits. See every cursor, name and selection as it happens." },
  { icon: Link2, title: "Share by link", body: "Hand out edit or view-only links. Revoke any of them and access ends within seconds." },
  { icon: Undo2, title: "Undo that's yours", body: "Undo and redo only touch your own changes — never a teammate's work." },
  { icon: Download, title: "Export anywhere", body: "Crisp PNG and SVG exports of the whole board or just your selection." },
  { icon: MousePointer2, title: "Made to extend", body: "A small, typed editor core with tests. Swap the realtime backend in one file." },
];

const PREVIEW: Shape[] = [
  { id: "p1", type: "sticky", x: 0, y: 0, w: 170, h: 170, z: 1, color: "sage", text: "Ship real-time cursors" },
  { id: "p2", type: "sticky", x: 196, y: 28, w: 170, h: 170, z: 2, color: "butter", text: "Exports in PNG + SVG" },
  { id: "p3", type: "rect", x: 40, y: 240, w: 200, h: 84, z: 3, color: "ink", text: "Launch review", fill: "tint", size: "m" },
  { id: "p4", type: "ellipse", x: 300, y: 248, w: 150, h: 76, z: 4, color: "clay", text: "Go!", fill: "tint", size: "m" },
  { id: "p5", type: "arrow", z: 5, color: "ink", size: "m", start: { x: 0, y: 0, bind: "p3" }, end: { x: 0, y: 0, bind: "p4" } },
  { id: "p6", type: "arrow", z: 6, color: "sage", size: "m", start: { x: 0, y: 0, bind: "p1" }, end: { x: 0, y: 0, bind: "p3" } },
];

function BoardPreview() {
  const lookup = (id: string) => PREVIEW.find((s) => s.id === id);
  const { svg } = exportToSvg(PREVIEW, { measure: approximateMeasure, padding: 28 });
  const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1];
  return (
    <svg viewBox={viewBox} className="h-auto w-full" role="img" aria-label="Example board with sticky notes, shapes and arrows">
      <SvgNodeView node={SVG_DEFS} />
      {PREVIEW.map((shape) => (
        <SvgNodeView key={shape.id} node={renderShape(shape, { measure: approximateMeasure, lookup })} />
      ))}
    </svg>
  );
}

function PreviewCursor({ name, color, className }: { name: string; color: string; className: string }) {
  return (
    <div className={`pointer-events-none absolute flex items-start ${className}`} aria-hidden>
      <svg width="18" height="18" viewBox="0 0 18 18" className="drop-shadow-sm">
        <path d="M2 2l5.5 14 2-6 6-2z" fill={color} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className="ml-0.5 mt-3 rounded-full px-2 py-0.5 text-[11px] font-medium text-white" style={{ backgroundColor: color }}>
        {name}
      </span>
    </div>
  );
}

/** Decorative miniature of the board chrome so the hero reads as the real product. */
function PreviewChrome() {
  const tools = [MousePointer2, StickyNote, Square, Circle, MoveUpRight, Pencil, Type];
  return (
    <>
      <div className="pointer-events-none absolute right-4 top-4 flex -space-x-1.5" aria-hidden>
        {[
          ["M", "#44739C"],
          ["T", "#A85A3A"],
          ["Y", "#4F7458"],
        ].map(([label, color]) => (
          <span
            key={label}
            className="inline-flex size-7 items-center justify-center rounded-full text-[11px] font-semibold text-white ring-2 ring-canvas"
            style={{ backgroundColor: color }}
          >
            {label}
          </span>
        ))}
      </div>
      <div
        className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-xl border border-line bg-white/90 p-1 shadow-float"
        aria-hidden
      >
        {tools.map((Icon, i) => (
          <span
            key={i}
            className={`inline-flex size-7 items-center justify-center rounded-lg ${i === 1 ? "bg-brand text-white" : "text-ink-muted"}`}
          >
            <Icon className="size-3.5" strokeWidth={1.75} />
          </span>
        ))}
      </div>
    </>
  );
}

export default function HomePage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      {/* Soft sage glow and a fading dot grid behind the hero. */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] bg-[radial-gradient(60%_50%_at_70%_0%,var(--brand-soft),transparent_70%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px] bg-[radial-gradient(var(--canvas-dot)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)] opacity-60"
        aria-hidden
      />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <nav aria-label="Primary" className="flex items-center gap-1 text-sm">
          <a href="#recent-heading" className="rounded-lg px-3 py-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink">
            Your boards
          </a>
          <a href="#features-heading" className="rounded-lg px-3 py-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink">
            Features
          </a>
        </nav>
      </header>

      <main className="flex-1 pb-20">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pb-16 pt-6 sm:px-6 sm:pt-12 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 py-1 pl-1.5 pr-3 text-xs font-medium text-ink-muted shadow-[0_1px_2px_rgb(30_39_33/0.04)] backdrop-blur">
              <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-semibold text-brand-soft-ink">Live</span>
              Multiplayer whiteboard · no sign-up
            </p>
            <h1 className="font-display text-[3.4rem] leading-[0.98] tracking-[-0.02em] text-ink sm:text-7xl lg:text-[5.25rem]">
              Think together on one <em className="pr-[0.08em] text-brand">infinite</em> canvas.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-ink-muted sm:text-[17px]">{BRAND.description}</p>
            <div className="mt-9">
              <CreateBoardForm />
              <p className="mt-3 pl-1 text-[13px] text-ink-subtle">You&apos;ll get a private owner link. Share edit or view links from the board.</p>
            </div>
          </div>

          <div className="relative">
            <div className="relative overflow-hidden rounded-[28px] border border-line bg-canvas bg-[radial-gradient(var(--canvas-dot)_1px,transparent_1px)] px-6 pb-16 pt-12 shadow-pop [background-size:20px_20px] sm:px-10 sm:pb-20 sm:pt-14">
              <BoardPreview />
              <PreviewCursor name="Maya" color="#44739C" className="left-[58%] top-[16%]" />
              <PreviewCursor name="Theo" color="#A85A3A" className="left-[48%] top-[74%]" />
              <PreviewChrome />
            </div>
          </div>
        </section>

        <RecentBoards />

        <section aria-labelledby="features-heading" className="mx-auto mt-24 w-full max-w-6xl px-4 sm:px-6">
          <div className="mb-8 max-w-xl">
            <h2 id="features-heading" className="font-display text-4xl leading-tight tracking-[-0.01em] sm:text-5xl">
              Everything a team canvas needs.
            </h2>
            <p className="mt-3 text-ink-muted">Fast to use, easy to share, and built to be extended.</p>
          </div>
          <ul className="grid gap-px overflow-hidden rounded-3xl border border-line bg-line shadow-[0_1px_2px_rgb(30_39_33/0.04)] sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="bg-surface p-6 sm:p-7">
                <span className="mb-5 inline-flex size-10 items-center justify-center rounded-xl bg-brand-soft text-brand-soft-ink">
                  <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
                </span>
                <h3 className="font-medium tracking-tight">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{body}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 border-t border-line px-4 py-8 text-sm text-ink-subtle sm:flex-row sm:px-6">
        <Logo />
        <p>Built with Next.js, Yjs and Postgres.</p>
      </footer>
    </div>
  );
}

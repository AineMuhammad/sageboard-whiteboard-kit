import { createElement } from "react";
import type { SvgNode } from "@/lib/board/render";

/** Renders the renderer's framework-free SVG description with React. */
export function SvgNodeView({ node }: { node: SvgNode }) {
  const children = node.text ?? node.children?.map((child, i) => <SvgNodeView key={i} node={child} />);
  return createElement(node.tag, node.attrs, children);
}

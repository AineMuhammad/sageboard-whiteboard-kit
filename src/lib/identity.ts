import { z } from "zod";
import { readJson, writeJson } from "./storage";

/** Cursor colors, chosen to stay readable with white name labels. */
export const PRESENCE_COLORS = ["#4F7458", "#44739C", "#A85A3A", "#7A68A8", "#B0556A", "#87691A", "#2E7470", "#6E7340"];

const ADJECTIVES = ["Calm", "Bright", "Swift", "Gentle", "Clever", "Bold", "Quiet", "Sunny", "Lucky", "Keen"];
const ANIMALS = ["Heron", "Otter", "Fox", "Wren", "Lynx", "Finch", "Hare", "Moth", "Badger", "Robin"];

const identitySchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
export type Identity = z.infer<typeof identitySchema>;

const KEY = "wb:identity";

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function randomIdentity(): Identity {
  return { name: `${pick(ADJECTIVES)} ${pick(ANIMALS)}`, color: pick(PRESENCE_COLORS) };
}

/** Anonymous identity remembered per browser. Replace with your auth user when you add accounts. */
export function loadIdentity(): Identity {
  const parsed = identitySchema.safeParse(readJson(KEY, null));
  if (parsed.success) return parsed.data;
  const fresh = randomIdentity();
  writeJson(KEY, fresh);
  return fresh;
}

export function saveIdentity(identity: Identity): Identity {
  const parsed = identitySchema.parse(identity);
  writeJson(KEY, parsed);
  return parsed;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

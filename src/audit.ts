import { appendFileSync, readFileSync, existsSync } from "node:fs";
import type { Decision } from "./boundary.ts";

// Append-only audit log. Every decision the engine makes is written down
// in plain language, so an owner who never reads code can still audit
// what their agent tried to do, what was allowed, and why.

export class AuditLog {
  private path?: string;
  private memory: Decision[] = [];

  constructor(path?: string) {
    this.path = path;
  }

  record(d: Decision): void {
    if (this.path) {
      appendFileSync(this.path, JSON.stringify(d) + "\n", "utf8");
    }
    this.memory.push(d);
  }

  entries(): Decision[] {
    if (this.path && existsSync(this.path)) {
      return readFileSync(this.path, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as Decision);
    }
    return [...this.memory];
  }
}

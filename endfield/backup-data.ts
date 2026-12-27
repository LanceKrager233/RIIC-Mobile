import { parseWorkspace, parseRoster, type Workspace, type Operator } from "@riic/endfield-solver/model.mjs";
import { workspaceKey } from "@ef/result-cache";
import { skillTiersOf } from "@riic/endfield-data";
import { requiredElite } from "@riic/endfield-skland/skill-nodes";

export type Portable = Pick<Workspace, "version" | "operators" | "options" | "manual">;
export type ImportMode = "add" | "merge" | "restore";
export type Transfer = { operators: Operator[], config?: Portable };
export type ImportProblem = "size" | "json" | "skills" | "result" | "format" | "empty" | "loss" | "read" | "stale";
export const maxLength = 8 * 1024 * 1024;

export function portable(workspace: Workspace): Portable {
  const { version, operators, options, manual } = workspace;
  return { version, operators, options, ...(manual ? {manual} : {}) };
}

function problem(code: ImportProblem): never { throw new Error(code); }
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function parse(text: string) {
  try { return JSON.parse(text.replace(/^\uFEFF/, "")) as unknown; }
  catch { return problem("json"); }
}

// Do not silently normalize a newer or partially understood backup. Only accept
// the projection that can be represented by the paired upstream data model.
export function retained(value: unknown, projected: unknown): boolean {
  if (value === projected) return true;
  if (Array.isArray(value)) {
    return Array.isArray(projected) && value.length === projected.length &&
      value.every((entry, i) => retained(entry, projected[i]));
  }
  return record(value) && record(projected) && Object.entries(value).every(([key, entry]) => {
    if (!Object.hasOwn(projected, key)) return false;
    const next = projected[key];
    // skillsAtNodes uses membership, while parseRoster sorts each operator's
    // nodes. Compare sorted copies so a duplicate or a dropped ID still fails.
    if (key === "latestSpaceshipSkillNodes" && Array.isArray(entry) && Array.isArray(next)) {
      return entry.length === next.length && entry.every(id => typeof id === "string") &&
        next.every(id => typeof id === "string") && retained([...entry].sort(), [...next].sort());
    }
    return retained(entry, next);
  });
}
export function readTransfer(text: string): Transfer {
  if (!text || text.length > maxLength) return problem("size");
  let input = parse(text);
  if (record(input) && typeof input.raw === "string" && Object.keys(input).length === 1) input = parse(input.raw);
  if (!record(input)) return problem("format");
  if ("verification" in input || "result" in input || "rooms" in input) return problem("result");
  if (!Array.isArray(input.operators)) return problem("format");
  if (!input.operators.length && !("version" in input)) return problem("empty");
  // A bare roster with missing training values could be misread as a maxed roster.
  if (input.operators.some(op => !record(op) || !Number.isInteger(op.elite))) return problem("format");
  let transfer: Transfer;
  try {
    if ("version" in input) {
      const config = parseWorkspace(JSON.stringify(input));
      // Early v1 exports predate clue priorities. Use the same default as a
      // local upgrade, but do not let the solver fill any other missing option.
      const options = input.version === 1 && record(input.options) && !Object.hasOwn(input.options, "cluePriority")
        ? { ...input.options, cluePriority: config.options.cluePriority } : input.options;
      if (!retained(input, config) || !retained(config.options, options) ||
          !retained(config.manual, input.manual)) return problem("loss");
      transfer = { operators: config.operators, config: portable(config) };
    } else {
      const operators = parseRoster(input);
      if (!retained(input, { operators })) return problem("loss");
      transfer = { operators };
    }
  } catch (error) {
    return problem(error instanceof Error && error.message === "loss" ? "loss" : "format");
  }
  for (const op of transfer.operators) {
    const nodes = op.latestSpaceshipSkillNodes;
    if (!nodes?.length) continue;
    const tiers = skillTiersOf(op.name);
    if (nodes.some(id => !tiers.some(skill => skill.nodeId === id)) ||
        requiredElite(tiers, nodes, op.elite) !== op.elite) return problem("skills");
  }
  return transfer;
}

// Source identity and the most recent Skland snapshot stay with the current
// device and user. Importing a shared file never changes the linked account.
export function projectImport(current: Workspace, imported: Transfer, mode: ImportMode): Workspace {
  if (mode === "restore") {
    if (!imported.config) return problem("format");
    const next = { ...current, ...imported.config };
    if (!imported.config.manual) delete next.manual;
    return next;
  }
  const buffer = new Map(current.operators.map(item => [item.name, item]));
  for (const item of imported.operators) {
    if (mode === "merge" || !buffer.has(item.name)) buffer.set(item.name, item);
  }
  return { ...current, operators: [...buffer.values()] };
}

export function assignmentCount(workspace: Workspace) {
  return workspace.manual?.reduce((n, room) => n + room.a.filter(Boolean).length + room.b.filter(Boolean).length, 0) || 0;
}

export function describeChange(before: Workspace, after: Workspace) {
  const previous = new Map(before.operators.map(op => [op.name, op]));
  const next = new Set(after.operators.map(op => op.name));
  return {
    added: after.operators.filter(op => !previous.has(op.name)),
    updated: after.operators.filter(op => {
      const old = previous.get(op.name);
      return old && (!retained(op, old) || !retained(old, op));
    }),
    removed: before.operators.filter(op => !next.has(op.name)),
    schedule: JSON.stringify(before.manual) !== JSON.stringify(after.manual),
    options: JSON.stringify(before.options) !== JSON.stringify(after.options),
    changed: workspaceKey(before) !== workspaceKey(after)
  };
}

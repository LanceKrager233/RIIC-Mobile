import { parseWorkspace, type Workspace } from "@riic/endfield-solver/model.mjs";
import { retained } from "./backup-data";

export type ProtectedCopy = {
  raw: string;
  projected: Workspace;
  unrecognizedSlots: number;
  missingTraining: boolean;
};

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

// A normally accepted older save can be a lossy projection. Compare the
// operator records and settings before the provider's first automatic write.
// New default fields and a different room order do not lose player data.
export function checkArchive(raw: string | null): ProtectedCopy | undefined {
  if (!raw) return;
  let projected: Workspace;
  try { projected = parseWorkspace(raw); }
  catch {
    // The shared provider already locks unreadable archives and exposes
    // its export, repair and clear actions. Do not replace that recovery flow.
    return;
  }
  const input = JSON.parse(raw) as Record<string, unknown>;
  const { manual, ...data } = input;
  const missingTraining = [input.operators, input.sklandRoster].some(list =>
    Array.isArray(list) && list.some(item => !record(item) || !Number.isInteger(item.elite)));
  const unknown = Array.isArray(manual) ? manual.filter(room => !record(room) ||
    !retained(room, projected.manual?.find(candidate => room.key === candidate.key))) : [];
  if (!missingTraining && !unknown.length && retained(data, projected)) return;
  const unrecognizedSlots = unknown.reduce((count, room) => {
    if (!record(room) || projected.manual?.some(entry => entry.key === room.key)) return count;
    return count + [room.a, room.b].reduce<number>((n, shift) =>
      n + (Array.isArray(shift) ? shift.filter(Boolean).length : 0), 0);
  }, 0);
  return { raw, projected, unrecognizedSlots, missingTraining };
}

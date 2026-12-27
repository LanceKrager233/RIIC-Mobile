import { DEFAULT_OPTIONS, manualTemplate, type Workspace } from "@riic/endfield-solver/model.mjs";
import type { SklandSyncReport } from "@ef/skland-sync-report";
import { unlockedSkillNodes } from "@riic/endfield-skland/skill-nodes";
import { skillTiersOf } from "@riic/endfield-data";
import { retained } from "./backup-data";

export function needsReview(before: Workspace, after: Workspace, report: SklandSyncReport) {
  if (report.blocked) return false;
  if (!before.operators.length && !before.manual && !before.sklandRoster?.length &&
      retained(DEFAULT_OPTIONS, before.options) && retained(before.options, DEFAULT_OPTIONS)) return false;
  if (before.rosterSource !== after.rosterSource &&
      (before.operators.length || before.manual || before.sklandRoster?.length)) return true;
  if (report.removed.length || report.facilities.some(level => level.after < level.before)) return true;
  // A previously synced operator may have been deliberately deselected.
  // Adding a genuinely new one can still happen without interruption.
  if (report.added.some(op => before.sklandRoster?.some(saved => saved.name === op.name))) return true;
  if (!report.updated.length) return false;
  // A same-character refresh can overwrite a locally edited Elite level or
  // skill node. Ordinary progression from an unchanged synced copy stays automatic.
  const original = new Map(before.sklandRoster?.map(op => [op.name, op]));
  const local = new Map(before.operators.map(op => [op.name, op]));
  return report.updated.some(change => {
    // Compare the stored records. Report entries may explicitly include an
    // undefined node list even when the optional field is absent on disk.
    const old = original.get(change.name), op = local.get(change.name);
    const nodes = change.after.latestSpaceshipSkillNodes;
    const unlocked = nodes && new Set([...nodes, ...unlockedSkillNodes(skillTiersOf(change.name), change.after)]);
    const lostNode = change.before.latestSpaceshipSkillNodes?.some(id => !unlocked?.has(id));
    return lostNode || change.after.elite < change.before.elite || !old || !op ||
      !retained(op, old) || !retained(old, op);
  });
}

// Use the paired room template to preview positions the shared provider will
// prune. Do not change the proposed workspace or derive game capacities here.
export function vacatedSlots(before: Workspace, after: Workspace) {
  if (!before.manual) return 0;
  const slots = new Map(manualTemplate(after.options).map(room => [room.key, room.slots]));
  const names = new Set(after.operators.map(op => op.name));
  let count = 0;
  for (const room of before.manual) {
    const size = slots.get(room.key) ?? 0;
    const next = after.manual?.find(candidate => candidate.key === room.key);
    for (const shift of ["a", "b"] as const) {
      room[shift].forEach((name, index) => {
        if (name && (index >= size || next?.[shift][index] !== name || !names.has(name))) count++;
      });
    }
  }
  return count;
}

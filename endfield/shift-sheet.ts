import { operatorData } from "@riic/endfield-data";
import { manualTemplate, type Result } from "@riic/endfield-solver/model.mjs";
import { gameLabel } from "@ef/i18n/game-labels";
import { operatorName } from "@ef/i18n/game-data";
import type { useWorkspace } from "@ef/state";
import type { useCopy } from "./labels";

type Person = { label: string; icon?: string; empty?: boolean };
type Line = { shift: string; time: string; crew: Person[]; note: string; startsAt?: number };
type Block = { label: string; production: string; lines: Line[]; note: string };
export type Sheet = { title: string; mode: string; rooms: Block[]; caption: string; warning: string };
export type Source = { result: Result; manual: boolean };

const hour = (value: number) => String(value).padStart(2, "0") + ":00";
const duration = (value: number | null) => (value?.toFixed(2) ?? "—") + " h";

// Mirror the paired report's split between shifts and work/rest cycles. Read
// displayed assignments only. There is no scheduler or account state in a sheet.
export function makeSheet({ result, manual }: Source,
                          { t, workspace, locale, showImages }: ReturnType<typeof useWorkspace>,
                          copy: ReturnType<typeof useCopy>): Sheet {
  const { center, rooms, status, verification } = result;
  if (!verification.ok || verification.errors.length) throw Error("Unverified report");
  const template = manualTemplate(workspace.options);
  const slots = template.find(entry => entry.key === "中枢")?.slots ?? 0;
  const blocks: Block[] = [];
  if (center) blocks.push(block(center));
  for (const room of rooms) blocks.push(block(room, room));
  if (!blocks.length) throw Error("No schedule");
  function block(plan: NonNullable<Result["center"]> | Result["rooms"][number],
                 room?: Result["rooms"][number]): Block {
    const id = room?.key ?? "中枢";
    const shape = template.find(entry => entry.key === id);
    const draft = manual && (workspace.manual?.find(entry => entry.key === id) ?? shape);
    // The worker receives compacted names and may reorder them. Reuse slot
    // positions only after both shifts, room and time match the evaluated crew.
    if (manual) {
      const names = (items: string[]) => JSON.stringify(items.filter(Boolean).sort());
      if (!draft || !shape || shape.slots !== draft.slots || plan.hour !== draft.hour ||
          draft.a.length > shape.slots || draft.b.length > shape.slots ||
          names(draft.a) !== names(plan.a) || names(draft.b) !== names(plan.b)) {
        throw Error("Draft does not match evaluation");
      }
    }
    const lines = (["a", "b"] as const).map((key, index) => {
      const single = room?.single;
      const rest = !!single && index === 1;
      const shift = single ? t(rest ? "Results.rest" : "Results.work") : key.toUpperCase();
      const time = single ? duration(rest ? room.restHours : room.workHours)
        : index ? hour(plan.hour) + " – 24:00" : "00:00 – " + hour(plan.hour);
      const assigned = draft ? draft[key] : plan[key];
      const length = rest ? 0 : draft && assigned.some(Boolean) ? draft.slots :
        Math.max(room ? 0 : slots, assigned.some(Boolean) ? assigned.length : 0);
      const crew = Array.from({ length }, (_, i): Person => {
        const name = assigned[i];
        if (!name) return { label: room ? copy("空位", "空位", "Vacant") : t("Results.trustSlot"), empty: true };
        return { label: operatorName(name, locale), icon: showImages ? operatorData(name)?.icon : undefined };
      });
      const note = rest ? t("Results.theSameCrewReturnsAfterResting")
        : !crew.length ? t("Results.noOperatorsAssigned") : "";
      return { shift, time, crew, note, startsAt: single ? undefined : index ? plan.hour : 0 };
    });
    const crops = room?.key === "培养舱" ? Object.entries(workspace.options.grow)
      .filter(([, count]) => count > 0).map(([name, count]) => gameLabel(t, name) + " × " + count) : [];
    return {
      label: room ? gameLabel(t, room.key) : t("Results.controlCenter"),
      production: crops.length ? crops.join("  /  ") :
        room ? gameLabel(t, room.category) : t("Results.shipWideMoraleRecovery"),
      note: room?.assist ? t("Results.centralAssistance") + " · " + room.assist.shift + " · " +
        room.assist.points + " " + t("Results.pointsDay") : "",
      lines
    };
  }
  const caveats = status.gaps.length + status.approximations.length +
    rooms.filter(room => !room.converged).length + (status.skipped?.length ?? 0) + (verification.skipped?.length ?? 0);
  return {
    title: copy("帝江号排班", "帝江號排班", "Dijiang shifts"),
    mode: manual ? copy("手动排班", "手動排班", "Manual") : copy("自动排班", "自動排班", "Auto"),
    rooms: blocks,
    caption: manual ? t("Results.manualEvaluation") :
      t(status.searchComplete ? "Results.searchComplete" : "Results.candidateWithinTheSearchBudget"),
    warning: caveats ? copy("方案有未覆盖项或近似计算，请同时查看详细报告。", "方案有未涵蓋項目或近似計算，請一併查看詳細報告。",
      "Some entries are approximate or incomplete. Review the full report.") :
      rooms.some(room => room.assist) ? copy("中枢助力轮换请查看详细报告。", "中樞助力輪換請查看詳細報告。", "See the report for the central assistance rotation.") : ""
  };
}

export function sheetText(sheet: Sheet) {
  const lines = [sheet.title + " · " + sheet.mode, sheet.caption, sheet.warning].filter(Boolean);
  for (const room of sheet.rooms) {
    lines.push("", room.label + "  /  " + room.production);
    for (const shift of room.lines) {
      lines.push(shift.shift + "  " + shift.time + "   " + stepText(shift));
    }
    if (room.note) lines.push(room.note);
  }
  return lines.join("\n");
}

type Step = { id: number; room: Block; lines: Line[] };
type Section = { title: string; steps: Step[] };

// Present the exact same report in time order. Work/rest durations are not
// clock times: keep both lines together without inventing a start or repeat.
export function groupShifts(sheet: Sheet, cycles: string) {
  const timed = new Map<number, Step[]>(), untimed: Step[] = [];
  let total = 0;
  for (const room of sheet.rooms) {
    if (room.lines.some(line => line.startsAt === undefined)) {
      untimed.push({ id: total++, room, lines: room.lines });
      continue;
    }
    for (const line of room.lines) {
      const time = line.startsAt!;
      const steps = timed.get(time) ?? [];
      steps.push({ id: total++, room, lines: [line] });
      timed.set(time, steps);
    }
  }
  const sections: Section[] = [...timed].sort(([a], [b]) => a - b)
    .map(([time, steps]) => ({ title: hour(time), steps }));
  if (untimed.length) sections.push({ title: cycles, steps: untimed });
  return { sections, total };
}

export function stepText(line: Line) {
  return line.note || line.crew.map(person => person.label).join(" · ");
}

export function checklistText(sheet: Sheet, sections: Section[], done: ReadonlySet<number>) {
  const text = [sheet.title + " · " + sheet.mode, sheet.caption, sheet.warning].filter(Boolean);
  for (const section of sections) {
    text.push("", section.title);
    for (const { id, room, lines } of section.steps) {
      text.push((done.has(id) ? "[x] " : "[ ] ") + room.label + " / " + room.production);
      for (const line of lines) text.push("    " + line.shift + "  " + line.time + "   " + stepText(line));
      if (room.note) text.push("    " + room.note);
    }
  }
  return text.join("\n");
}

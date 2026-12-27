import { isValidElement, type ComponentProps } from "react";
import { Download } from "lucide-react";
import type { Workspace } from "@riic/endfield-solver/model.mjs";
import { Action as SharedAction, type ActionProps } from "@riic/endfield-ui";
import { ConfirmAction as SharedConfirm } from "@ef/components/ConfirmAction";
import { downloadJson as saveJson, useWorkspace } from "@ef/state";
import { emptySetup } from "./backup-data";
import { useArchiveStatus } from "./workspace";
import { matchesSavedCopy, unreadableOriginal } from "./workspace-storage";

export { Notice, PageTitle, Section } from "@riic/endfield-ui";
export { useWorkspace };

// Scoped to SettingsPage. Its saved-copy action remains available; only
// the full setup download uses the Download icon. Check the payload too.
export function Action(props: ActionProps) {
  const { blankFallback } = useArchiveStatus();
  const setup = isValidElement(props.icon) && props.icon.type === Download;
  return <SharedAction {...props} disabled={props.disabled || (blankFallback && setup)} />;
}

export function downloadJson(...[name, value]:
  ["endfield-workspace.json", Workspace] | ["endfield-storage-backup.json", { raw: string | null }]) {
  if (name === "endfield-storage-backup.json") {
    // The paired call catches a read failure and displays its localized error.
    if (!value.raw || !matchesSavedCopy(value.raw)) throw new Error("Saved copy unavailable");
    saveJson(name, { raw: value.raw });
  } else if (!emptySetup(value) || !unreadableOriginal()) saveJson(name, value);
}

export function ConfirmAction(props: ComponentProps<typeof SharedConfirm>) {
  const { repairStorage } = useWorkspace();
  const { blankFallback, verify } = useArchiveStatus();
  if (props.onConfirm !== repairStorage) return <SharedConfirm {...props} />;
  return <SharedConfirm {...props} disabled={props.disabled || blankFallback}
    onConfirm={() => { if (!blankFallback && verify()) repairStorage(); }} />;
}

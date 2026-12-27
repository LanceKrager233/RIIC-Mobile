import type { ComponentProps } from "react";
import { Results as Board, ResultReportDialog as Report } from "@ef/components/Results";
import { ReportSource } from "./report";

export { FacilityBonus, FacilityOutputSummary } from "@ef/components/Results";

// The automatic board opens its own report, whereas the manual page passes
// the current evaluation directly. Never substitute one for the other.
export function Results(props: ComponentProps<typeof Board>) {
  return <ReportSource.Provider value={{ result: props.result, manual: false }}>
    <Board {...props} />
  </ReportSource.Provider>;
}

export function ResultReportDialog(props: ComponentProps<typeof Report>) {
  return <ReportSource.Provider value={{ result: props.result, manual: true }}>
    <Report {...props} />
  </ReportSource.Provider>;
}

// Vite and TypeScript must see the same mobile adapters and the same Web checkout.
const slash = file => file.replaceAll('\\', '/');
const webDependency = /^(?:@riic\/|@base-ui\/|@tanstack\/|@fontsource\/|react(?:-dom)?(?:\/|$)|lucide-react|use-intl|overlayscrollbars\/)/;

// Keep the exact same state module for Vite and the type checker. Scope the
// storage binding to the paired provider, leaving all Web sources untouched.
export function mobileState(code) {
  if (!code.includes('localStorage.setItem(STORAGE_KEY,') ||
      !code.includes('localStorage.removeItem(RESULT_STORAGE_KEY)') ||
      /(?:window|globalThis)\.localStorage/.test(code)) {
    throw new Error('Review Endfield storage accesses before packaging this Web revision');
  }
  return 'import { workspaceStorage as localStorage } from "riic-mobile-workspace-storage";\n' + code;
}

export function endfieldResolution(client, src) {
  const mobile = slash(client) + '/';
  const web = slash(src) + '/';
  const roster = web + 'components/RosterPage.tsx';
  const dialog = web + 'components/RosterDialog.tsx';
  return (id, importer) => {
    if (!importer) return;
    const from = slash(importer);
    if (id === 'riic-mobile-workspace-storage' && from === web + 'state.tsx')
      return { file: mobile + 'workspace-storage.ts' };
    if (id === '../account' && from === web + 'components/SettingsPage.tsx')
      return { file: mobile + 'account-controls.ts' };
    if ((id === '../state' || id === '@riic/endfield-ui' || id === './ConfirmAction') &&
        from === web + 'components/SettingsPage.tsx')
      return { file: mobile + 'settings-data.tsx' };
    if ((id === './RestoreAccountButton' && from === web + 'components/FacilitySettings.tsx') ||
        (id === '../state' && from === web + 'components/RestoreAccountButton.tsx'))
      return { file: mobile + 'restore-account.tsx' };
    if (id === '../skland-client' && (from === web + 'components/SklandPage.tsx' ||
                                      from === web + 'components/RestoreAccountButton.tsx' ||
                                      from === web + 'components/SklandLoginPanel.tsx'))
      return { file: mobile + 'skland-client.ts' };
    if (id === '../state' && from === web + 'components/SklandPage.tsx')
      return { file: mobile + 'skland-state.tsx' };
    if (id === './DialogFrame' && (from === web + 'components/SklandPage.tsx' ||
                                    from === web + 'components/SklandLoginPanel.tsx' ||
                                    from === web + 'components/SklandSyncDetails.tsx'))
      return { file: mobile + 'skland-actions.tsx' };
    if (id === '@riic/endfield-ui' && from === web + 'components/SklandPage.tsx')
      return { file: mobile + 'skland-actions.tsx' };
    if ((id === '../state' && (from === roster || from === dialog)) ||
        (id === '@riic/endfield-ui' && from === dialog))
      return { file: mobile + 'roster-state.tsx' };
    if (from === web + 'components/MoodSimulationPanel.tsx' &&
        (id === '../mood-simulation/charts' || id === './StepPanels'))
      return { file: mobile + 'replay.tsx' };
    if (from === web + 'components/MoodSimulationPanel.tsx' &&
        (id === '../mood-simulation/use-simulation' || id === '@riic/endfield-ui'))
      return { file: mobile + 'replay-progress.tsx' };
    if (id === './SkillFilters' && from === roster)
      return { file: mobile + 'filters.tsx' };
    // Use the exact verified result being shown. Manual evaluation and the
    // cached automatic result have independent lifetimes.
    if (id === './Results' && (from === web + 'components/SchedulePage.tsx' ||
                              from === web + 'components/ManualPage.tsx'))
      return { file: mobile + 'result-actions.tsx' };
    if (id === './DialogFrame' && from === web + 'components/Results.tsx')
      return { file: mobile + 'report.tsx' };
    // Vite falls back to the Android root for a nonexistent importer. Resolve
    // against a real paired file so external worktrees share a single React.
    if (from.startsWith(mobile) && webDependency.test(id))
      return { from: web + 'state.tsx' };
  };
}

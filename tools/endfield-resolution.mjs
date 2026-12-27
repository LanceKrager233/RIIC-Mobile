// Vite and TypeScript must see the same mobile adapters and the same Web checkout.
const slash = file => file.replaceAll('\\', '/');
const webDependency = /^(?:@riic\/|@base-ui\/|@tanstack\/|@fontsource\/|react(?:-dom)?(?:\/|$)|lucide-react|use-intl|overlayscrollbars\/)/;

export function endfieldResolution(client, src) {
  const mobile = slash(client) + '/';
  const web = slash(src) + '/';
  const roster = web + 'components/RosterPage.tsx';
  const dialog = web + 'components/RosterDialog.tsx';
  return (id, importer) => {
    if (!importer) return;
    const from = slash(importer);
    if (id === '../state' && (from === roster || from === dialog))
      return { file: mobile + 'roster-state.tsx' };
    if (id === './SkillFilters' && from === roster)
      return { file: mobile + 'filters.tsx' };
    // Use the exact verified result being shown. Manual evaluation and the
    // cached automatic result have independent lifetimes.
    if (id === './Results' && (from === web + 'components/SchedulePage.tsx' ||
                              from === web + 'components/ManualPage.tsx'))
      return { file: mobile + 'result-actions.tsx' };
    if (id === './DialogFrame' && from === web + 'components/Results.tsx')
      return { file: mobile + 'report.tsx' };
    if (from.startsWith(mobile) && webDependency.test(id))
      return { from: web + 'mobile.tsx' };
  };
}

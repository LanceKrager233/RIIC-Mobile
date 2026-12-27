import { useId, useRef, useState, type ComponentProps } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useWorkspace } from "@ef/state";
import { SkillFilters as Options } from "@ef/components/SkillFilters";
export { skillTagOf } from "@ef/components/SkillFilters";

export function SkillFilters({rarityActions, ...options}: ComponentProps<typeof Options>) {
  const { locale, workspace } = useWorkspace();
  const [levels, setLevels] = useState(false);
  const [open,setOpen] = useState(false);
  const panel = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const count = [options.rarity, options.profession, options.room, options.tag].filter(v => v !== "all").length;
  function close() {
    setOpen(false);
    toggle.current?.focus({ preventScroll:true });
    toggle.current?.scrollIntoView({block:"nearest"});
  }
  const editing = levels && workspace.operators.length > 0;
  const levelsLabel = locale === "en" ? "Training" : locale === "zh-TW" ? "練度" : "练度";
  const label = locale === "en" ? "Filters" : locale === "zh-TW" ? "篩選" : "筛选";
  return <div className="rm-filter-box" data-actions={!!rarityActions} data-levels={editing}>
    <div className="rm-filter-bar">
      <button type="button" ref={toggle} aria-controls={panel} aria-expanded={open} className="rm-filter-button"
        onClick={() => open ? close() : setOpen(true)}>
        <SlidersHorizontal aria-hidden size={16} />
        {label}{count > 0 && <b>{count}</b>}<ChevronDown aria-hidden size={14} />
      </button>
      {rarityActions && <div className="ef-roster-top-actions">
        {rarityActions}
        <button type="button" disabled={!workspace.operators.length} className="rm-levels-button"
          aria-pressed={editing} onClick={() => setLevels(!editing)}>{levelsLabel}</button>
      </div>}
    </div>
    <div id={panel} hidden={!open} className="rm-filter-list" onKeyDown={e => {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); }
    }}>
      {open && <>
        <Options {...options} />
        <button type="button" onClick={close} className="rm-filter-done">
          {locale === "en" ? "Show results" : locale === "zh-TW" ? "查看結果" : "查看结果"}
        </button>
      </>}
    </div>
  </div>;
}

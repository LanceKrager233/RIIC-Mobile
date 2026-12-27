import { useCopy } from "./labels";
import { stepText, type groupShifts } from "./shift-sheet";

export function Handovers({ groups, done, toggle }: {
  groups: ReturnType<typeof groupShifts>;
  done: ReadonlySet<number>;
  toggle: (id: number) => void;
}) {
  const t = useCopy();
  return <div className="rm-handovers">
    <div className="rm-list-info">
      <span>{t("仅供本次核对，关闭预览后清空勾选。", "僅供本次核對，關閉預覽後清除勾選。",
        "Check marks clear when you close the preview.")}</span>
      <strong role="status">{t("已核对", "已核對", "Checked")} {done.size}/{groups.total}</strong>
    </div>
    {groups.sections.map(({ title, steps }) => <section key={title}>
      <h3>{title}</h3>
      {steps.map(({ id, room, lines }) =>
        <label key={id} className="rm-handover" data-checked={done.has(id) || undefined}>
          <input type="checkbox" checked={done.has(id)} onChange={() => toggle(id)} />
          <span>
            <span className="rm-room-title"><b>{room.label}</b><small>{room.production}</small></span>
            {lines.map(line => <span key={line.shift} className="rm-duty">
              <small>{line.shift}　{line.time}</small><span>{stepText(line)}</span>
            </span>)}
            {room.note && <small>{room.note}</small>}
          </span>
        </label>)}
    </section>)}
  </div>;
}

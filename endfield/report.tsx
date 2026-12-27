import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type MouseEvent } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Copy, Download, Image as ImageIcon, Maximize2, Minimize2, RotateCcw } from "lucide-react";
import { useWorkspace } from "@ef/state";
import { DialogFrame as Frame } from "@ef/components/DialogFrame";
import { useCopy } from "./labels";
import { checklistText, groupShifts, makeSheet, sheetText, type Source } from "./shift-sheet";
import { Handovers } from "./handovers";
import { paintSheet } from "./paint-sheet";
import "./report.css";

export const ReportSource = createContext<Source | null>(null);

// Keep the shared detailed report and its JSON action. Add an explicit,
// user-opened image preview next to them on mobile.
export function DialogFrame(props: ComponentProps<typeof Frame>) {
  const source = useContext(ReportSource);
  const available = source && source.result.verification.ok && !source.result.verification.errors.length;
  return <Frame {...props} className={("rm-full-report " + (props.className ?? "")).trim()} footer={available ? <>
    <SchedulePicture source={source} />{props.footer}
  </> : props.footer} />;
}

function save(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "endfield-schedule.png";
  try { a.click(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

function SheetImage({ src, title }: { src: string; title: string }) {
  const t = useCopy();
  const [large, setLarge] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  const anchor = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  function resize(e: MouseEvent<HTMLButtonElement>) {
    const img = image.current;
    const clip = img?.closest(".ef-dialog-body");
    if (img && clip) {
      const rect = img.getBoundingClientRect(), bounds = clip.getBoundingClientRect();
      // Keyboard and system Back have no pointer. Keep the visible center,
      // not the center of a tall sheet that may be several screens away.
      const left = e.detail ? e.clientX : (Math.max(rect.left, bounds.left) + Math.min(rect.right, bounds.right)) / 2;
      const top = e.detail ? e.clientY : (Math.max(rect.top, bounds.top) + Math.min(rect.bottom, bounds.bottom)) / 2;
      if (rect.width && rect.height) {
        anchor.current = { left, top, x: (left - rect.left) / rect.width, y: (top - rect.top) / rect.height };
      }
    }
    setLarge(value => !value);
  }
  useLayoutEffect(() => {
    const img = image.current, point = anchor.current;
    anchor.current = null;
    const area = img?.closest<HTMLElement>(".rm-image-area");
    const body = img?.closest<HTMLElement>(".ef-dialog-body");
    if (!img || !point || !area || !body) return;
    const rect = img.getBoundingClientRect();
    area.scrollLeft += rect.left + point.x * rect.width - point.left;
    body.scrollTop += rect.top + point.y * rect.height - point.top;
  }, [large]);
  const scale = large ? t("适应屏幕", "適應螢幕", "Fit to screen") : t("放大查看", "放大檢視", "Enlarge");
  return <div className="rm-image-area">
    <button type="button" aria-label={scale} aria-pressed={large} onClick={resize}>
      <img src={src} ref={image} alt={title} draggable={false} />
      <span>{large ? <Minimize2 size={17} /> : <Maximize2 size={17} />}</span>
    </button>
  </div>;
}

function Preview({ source }: { source: Source }) {
  const t = useCopy();
  const shared = useWorkspace();
  const [snapshot] = useState(() => {
    try {
      const sheet = makeSheet(source, shared, t);
      const groups = groupShifts(sheet, t("工休循环", "工休循環", "Work/rest cycles"));
      return { sheet, groups, text: sheetText(sheet), dark: shared.colorMode === "dark" };
    } catch { return undefined; }
  });
  const [image, setImage] = useState<{ url: string; blob: Blob }>();
  const [failed, setFailed] = useState(false);
  const [list, setList] = useState(false);
  const [marked, setMarked] = useState<ReadonlySet<number>>(() => new Set());
  const [cleared, setCleared] = useState<ReadonlySet<number>>();
  const attempt = useRef(0);
  const [copied, setCopied] = useState<boolean>();
  const details = useRef<HTMLDetailsElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const preview = t("排班图预览", "排班圖預覽", "Schedule preview");
  const content = snapshot && (list ? checklistText(snapshot.sheet, snapshot.groups.sections, marked) : snapshot.text);
  useEffect(() => {
    if (!snapshot) return;
    const controller = new AbortController();
    let url: string | undefined;
    paintSheet(snapshot.sheet, snapshot.dark, controller.signal).then(blob => {
      if (!blob || controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setImage({ url, blob });
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      attempt.current++;
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [snapshot]);
  async function copy() {
    if (!content) return;
    const request = ++attempt.current;
    try {
      await navigator.clipboard.writeText(content);
      if (attempt.current === request) setCopied(true);
    } catch {
      if (attempt.current !== request) return;
      setCopied(false);
      if (!details.current) return;
      details.current.open = true;
      text.current?.focus();
      text.current?.select();
      text.current?.scrollIntoView({ block: "nearest" });
    }
  }
  function clearCopyStatus() {
    attempt.current++;
    setCopied(undefined);
  }
  function selectView(next: boolean) {
    if (list === next) return;
    clearCopyStatus();
    const body = details.current?.closest(".ef-dialog-body");
    if (body) body.scrollTop = 0;
    setList(next);
  }
  function mark(id: number) {
    clearCopyStatus();
    setCleared(undefined);
    setMarked(previous => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }
  function clearOrRestore() {
    clearCopyStatus();
    setCleared(cleared ? undefined : marked);
    setMarked(cleared ?? new Set());
  }
  if (!snapshot) return <Frame title={preview} className="rm-picture" closeLabel={t("关闭", "關閉", "Close")}
    footer={<Dialog.Close data-rm-cancel>{t("返回报告", "返回報告", "Back to report")}</Dialog.Close>}>
    <p role="alert">{t("暂时无法核对工位和报告，请重新评估排班后再导出。",
      "暫時無法核對工位與報告，請重新評估排班後再匯出。",
      "The slots and report could not be matched. Re-evaluate this schedule before exporting.")}</p>
  </Frame>;
  return <Frame title={preview} className="rm-picture" closeLabel={t("关闭", "關閉", "Close")}
    description={t("只展示本次排班，不含账号信息。", "僅顯示本次排班，不含帳號資訊。", "Shows this schedule without account details.")}
    footer={<>
      <button type="button" onClick={copy} data-rm-copy data-rm-copy-list={list || undefined}>
        <Copy aria-hidden size={17} />{copied ? t("已复制", "已複製", "Copied") :
          list ? t("复制清单", "複製清單", "Copy list") : t("复制文字", "複製文字", "Copy text")}
      </button>
      {list ? <button type="button" data-rm-uncheck disabled={!marked.size && !cleared} onClick={clearOrRestore}>
        <RotateCcw aria-hidden size={17} />{cleared ? t("撤销清除", "復原清除", "Undo clear") : t("清除勾选", "清除勾選", "Uncheck all")}
      </button> : <button type="button" data-rm-png disabled={!image} onClick={() => image && save(image.blob)}>
        <Download aria-hidden size={17} />{t("保存图片", "儲存圖片", "Save image")}
      </button>}
    </>}>
    <div className="rm-sheet-view" role="group" aria-label={t("查看方式", "檢視方式", "View")}>
      <button type="button" data-rm-sheet aria-pressed={!list} onClick={() => selectView(false)}>
        {t("按设施", "依設施", "Facilities")}
      </button>
      <button type="button" data-rm-checklist aria-pressed={list} onClick={() => selectView(true)}>
        {t("换班清单", "換班清單", "Shift checklist")}
      </button>
    </div>
    {list ? <>
      <div className="rm-list-caption">{snapshot.sheet.mode} · {snapshot.sheet.caption}</div>
      {snapshot.sheet.warning && <p className="rm-list-warning">{snapshot.sheet.warning}</p>}
      <Handovers groups={snapshot.groups} done={marked} toggle={mark} />
    </> : image ? <SheetImage src={image.url} title={snapshot.sheet.title} /> :
      <p role="status">{failed ? t("无法生成排班图，可以复制下方文字。", "無法產生排班圖，可以複製下方文字。", "Could not generate the image. Copy the text below.")
      : t("正在生成排班图…", "正在產生排班圖…", "Preparing image…")}</p>}
    <details key={list ? "list" : "sheet"} ref={details} open={(!list && failed) || copied === false || undefined}>
      <summary>{t("排班文字", "排班文字", "Schedule text")}</summary>
      {copied === false && <p role="alert">{t("请长按文字复制。", "請長按文字複製。", "Touch and hold the text to copy.")}</p>}
      <textarea readOnly ref={text} value={content} aria-label={t("排班文字", "排班文字", "Schedule text")} />
    </details>
  </Frame>;
}

export function SchedulePicture({ source }: { source: Source }) {
  const t = useCopy();
  const { busy } = useWorkspace();
  const [opened, setOpened] = useState<Source["result"]>();
  const valid = !busy && source.result.verification.ok && !source.result.verification.errors.length &&
    !!(source.result.center || source.result.rooms.length);
  return <Dialog.Root open={valid && opened === source.result}
    onOpenChange={visible => setOpened(visible && valid ? source.result : undefined)}>
    <Dialog.Trigger disabled={!valid} className="rm-picture-trigger">
      <ImageIcon size={17} aria-hidden />{t("排班图", "排班圖", "Image")}
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Backdrop forceRender className="ef-dialog-backdrop rm-picture-mask" />
      <Preview source={source} />
    </Dialog.Portal>
  </Dialog.Root>;
}

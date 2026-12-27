import { createContext, useContext, useEffect, useRef, useState, type ComponentProps } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Copy, Download, Image as ImageIcon, Maximize2, Minimize2 } from "lucide-react";
import { useWorkspace } from "@ef/state";
import { DialogFrame as Frame } from "@ef/components/DialogFrame";
import { useCopy } from "./labels";
import { makeSheet, sheetText, type Source } from "./shift-sheet";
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

function Preview({ source }: { source: Source }) {
  const t = useCopy();
  const shared = useWorkspace();
  const [snapshot] = useState(() => {
    try {
      const sheet = makeSheet(source, shared, t);
      return { sheet, text: sheetText(sheet), dark: shared.colorMode === "dark" };
    } catch { return undefined; }
  });
  const [image, setImage] = useState<{ url: string; blob: Blob }>();
  const [failed, setFailed] = useState(false);
  const [large, setLarge] = useState(false);
  const [copied, setCopied] = useState<boolean>();
  const details = useRef<HTMLDetailsElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const preview = t("排班图预览", "排班圖預覽", "Schedule preview");
  const scale = large ? t("适应屏幕", "適應螢幕", "Fit to screen") : t("放大查看", "放大檢視", "Enlarge");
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
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [snapshot]);
  async function copy() {
    if (!snapshot) return;
    try {
      await navigator.clipboard.writeText(snapshot.text);
      setCopied(true);
    } catch {
      setCopied(false);
      if (!details.current) return;
      details.current.open = true;
      text.current?.focus();
      text.current?.select();
      text.current?.scrollIntoView({ block: "nearest" });
    }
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
      <button type="button" onClick={copy} data-rm-copy>
        <Copy aria-hidden size={17} />{copied ? t("已复制", "已複製", "Copied") : t("复制文字", "複製文字", "Copy text")}
      </button>
      <button type="button" data-rm-png disabled={!image} onClick={() => image && save(image.blob)}>
        <Download aria-hidden size={17} />{t("保存图片", "儲存圖片", "Save image")}
      </button>
    </>}>
    {image ? <div className="rm-image-area">
      <button type="button" aria-label={scale} aria-pressed={large} onClick={() => setLarge(value => !value)}>
        <img src={image.url} alt={snapshot.sheet.title} draggable={false} />
        <span>{large ? <Minimize2 size={17} /> : <Maximize2 size={17} />}</span>
      </button>
    </div> : <p role="status">{failed ? t("无法生成排班图，可以复制下方文字。", "無法產生排班圖，可以複製下方文字。", "Could not generate the image. Copy the text below.")
      : t("正在生成排班图…", "正在產生排班圖…", "Preparing image…")}</p>}
    <details ref={details} open={failed || copied === false || undefined}>
      <summary>{t("排班文字", "排班文字", "Schedule text")}</summary>
      {copied === false && <p role="alert">{t("请长按文字复制。", "請長按文字複製。", "Touch and hold the text to copy.")}</p>}
      <textarea readOnly ref={text} value={snapshot.text} aria-label={t("排班文字", "排班文字", "Schedule text")} />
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

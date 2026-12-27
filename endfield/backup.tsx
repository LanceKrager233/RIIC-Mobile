import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowLeft, ChevronRight, Download, FileInput, RefreshCw, RotateCcw, UserRound, Warehouse, CalendarDays } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Workspace } from "@riic/endfield-solver/model.mjs";
import { STORAGE_KEY } from "@riic/endfield-solver/model.mjs";
import { useWorkspace, downloadJson } from "@ef/state";
import { useArchiveStatus, useSessionEpoch } from "./workspace";
import { archivePending } from "./workspace-storage";
import { operatorName } from "@ef/i18n/game-data";
import { withMessages } from "@ef/i18n/features-client";
import { DialogFrame } from "@ef/components/DialogFrame";
import { useCopy } from "./labels";
import { SchedulePicture } from "./report";
import { assignmentCount, describeChange, maxLength, portable, projectImport, readTransfer, unsupportedSkills, type Transfer, type ImportMode, type ImportProblem } from "./backup-data";
import "./backup.css";

type Pending = { data: Transfer; before: Workspace; file: string };
type Receipt = { before: Workspace; after: Workspace; undone?: boolean; retry?: boolean };

function count(workspace: Workspace, t: ReturnType<typeof useCopy>) {
  const n = workspace.operators.length, slots = assignmentCount(workspace);
  return t(n + " 名干员 · " + slots + " 个已排工位", n + " 名幹員 · " + slots + " 個已排工位",
    n + " operators · " + slots + " staffed slots");
}

function Review({ pending, dismiss, apply, locked }: {
  pending: Pending; dismiss: () => void; apply: (next: Workspace) => void; locked: boolean;
}) {
  const { workspace, locale } = useWorkspace();
  const { data, file, before } = pending;
  const [mode, setMode] = useState<ImportMode>(data.config && !before.operators.length && !before.manual ? "restore" : "add");
  const cancel = useRef<HTMLButtonElement>(null);
  const t = useCopy();
  const next = projectImport(before, data, mode);
  const changes = describeChange(before, next);
  const stale = before !== workspace;
  const options = [
    ["add", t("仅补充缺少的干员", "僅補充缺少的幹員", "Add missing operators")],
    ["merge", t("合并名单并使用文件练度", "合併名單並使用檔案練度", "Merge using imported training")],
    ["restore", t("替换名单、设施和手动排班", "取代名單、設施和手動排班", "Replace roster, facilities and manual shifts")]
  ] as const;
  const groups = [
    [t("新增", "新增", "Added"), changes.added],
    [t("练度变更", "練度變更", "Training changed"), changes.updated],
    [t("移除", "移除", "Removed"), changes.removed]
  ] as const;
  return <Dialog.Root open onOpenChange={open => { if (!open) dismiss(); }}>
    <Dialog.Portal>
      <Dialog.Backdrop className="ef-dialog-backdrop" />
      <DialogFrame className="rm-review" title={t("确认导入", "確認匯入", "Review import")}
        description={file} closeLabel={t("关闭", "關閉", "Close")} initialFocus={cancel}
        footer={<>
          <button type="button" data-rm-cancel ref={cancel} onClick={dismiss}>{t("取消", "取消", "Cancel")}</button>
          <button type="button" data-rm-import disabled={stale || locked || !changes.changed} onClick={() => apply(next)}>
            {mode === "restore" ? t("确认替换", "確認取代", "Replace") : t("确认合并", "確認合併", "Merge")}
          </button>
        </>}>
        <fieldset><legend>{t("导入方式", "匯入方式", "Import mode")}</legend>
          {options.map(([value, label]) => (value !== "restore" || data.config) &&
            <label key={value}><input type="radio" name="importMode" value={value}
              checked={mode === value} onChange={() => setMode(value)} />{label}</label>)}
        </fieldset>
        <div className="rm-transfer-counts">
          <div><span>{t("当前", "目前", "Now")}</span>{count(before,t)}</div>
          <div><span>{t("导入后", "匯入後", "After")}</span>{count(next,t)}</div>
        </div>
        {groups.map(([label, members]) => members.length > 0 && <p key={label}>
          <strong>{label} {members.length}</strong>　{members.map(o => operatorName(o.name, locale)).join(locale === "en" ? ", " : "、")}
        </p>)}
        {changes.options && <p>{t("生产配置将使用文件中的设置。", "生產設定將使用檔案中的設定。", "Production settings will be replaced.")}</p>}
        {changes.schedule && <p className="rm-transfer-warning">{t("文件中的手动排班将替换当前草稿，文件未排班的工位将留空。", "檔案中的手動排班將取代目前草稿，檔案未排班的工位將留空。", "This replaces your draft. Slots unassigned in the file will be empty.")}</p>}
        <p role="status" className={stale ? "rm-transfer-warning" : ""}>
          {stale ? t("本机配置已变更，请重新选取文件。", "本機設定已變更，請重新選取檔案。", "Setup changed. Select the file again.")
            : !changes.changed ? t("此方式下本机配置没有变化。", "依此方式本機設定沒有變化。", "This choice makes no changes.")
            : t("保留本机森空岛绑定和同步备份。更改后需重新生成排班。", "保留本機森空島綁定與同步備份。變更後需重新產生排班。", "Keeps the local account and synced backup. Generate a new schedule after importing.")}
        </p>
      </DialogFrame>
    </Dialog.Portal>
  </Dialog.Root>;
}

// Backup may open directly after Android recreates a picker. Load report
// and game labels even if the automatic page has never been visited.
export const BackupPage = withMessages(function BackupPage() {
  const epoch = useSessionEpoch();
  return <Files key={epoch} />;
}, "apps/endfield/src/routes/index.tsx");

function Files() {
  const { ready, workspace, busy, result, storageError, repairStorage, update } = useWorkspace();
  const t = useCopy();
  const input = useRef<HTMLInputElement>(null);
  const { verify: verifyStorage, original, blankFallback } = useArchiveStatus();
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState<Pending>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [problem, setProblem] = useState<ImportProblem>();
  const locked = !ready || busy || reading || !!storageError;
  const messages: Record<ImportProblem, string> = {
    size: t("请选择不超过 8 MB 的非空文件。", "請選擇不超過 8 MB 的非空檔案。", "Choose a non-empty file up to 8 MB."),
    json: t("无法读取 JSON，请重新导出。", "無法讀取 JSON，請重新匯出。", "Invalid JSON. Export the file again."),
    skills: t("技能节点与干员或精英化阶段不匹配，未导入。", "技能節點與幹員或精英化階段不符，未匯入。", "Skill nodes do not match the operator or Elite level. Import stopped."),
    format: t("名单或配置无效，请使用终末地导出的文件。", "名單或設定無效，請使用終末地匯出的檔案。", "Invalid data. Choose an Endfield roster or setup."),
    empty: t("文件中没有干员。", "檔案中沒有幹員。", "This roster is empty."),
    result: t("排班结果仅供查看，请选择名单或配置文件。", "排班結果僅供檢視，請選擇名單或設定檔。", "Results are read-only. Choose a roster or setup."),
    loss: t("文件包含当前版本无法保留的内容，未导入。", "檔案含有此版本無法保留的內容，未匯入。", "This version cannot preserve all fields. Import stopped."),
    read: t("读取文件失败，请重新选择。", "讀取檔案失敗，請重新選擇。", "Cannot read the file. Try again."),
    stale: t("本机配置已变更，请重新选择文件。", "本機設定已變更，請重新選擇檔案。", "Setup changed. Select the file again.")
  };
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file || locked) return;
    setReading(true);
    setProblem(undefined);
    try {
      if (!file.size || file.size > maxLength) return setProblem("size");
      const bytes = await file.arrayBuffer();
      if (bytes.byteLength !== file.size) return setProblem("read");
      const text = new TextDecoder("utf-8", {fatal: true}).decode(bytes);
      const data = readTransfer(text);
      setPending({ file: file.name, data, before: workspace });
    } catch (error) {
      const key = error instanceof Error ? error.message : "";
      setProblem(Object.hasOwn(messages, key) ? key as ImportProblem : "read");
    } finally { setReading(false); }
  }
  function apply(next: Workspace) {
    if (locked || !pending || pending.before !== workspace) {
      setPending(undefined);
      setProblem("stale");
      return;
    }
    if (!verifyStorage()) return;
    setPending(undefined);
    setWritten(undefined);
    update(next);
    setReceipt({before:workspace, after:next});
  }
  const current = receipt && JSON.stringify(workspace) === JSON.stringify(receipt.after);
  const [written, setWritten] = useState<boolean | undefined>();
  const acknowledged = useRef<Receipt | undefined>(undefined);
  useEffect(() => {
    // Undo after a full-disk failure can return to the exact bytes still
    // stored. Clear the provider's stale error only for that unchanged copy.
    if (!receipt?.undone || receipt.retry || !current || !storageError || acknowledged.current === receipt ||
        archivePending() || !verifyStorage()) return;
    acknowledged.current = receipt;
    repairStorage();
  }, [receipt, current, storageError, repairStorage, verifyStorage]);
  useEffect(() => {
    setWritten(undefined);
    if (!receipt || !current || storageError) return;
    // WorkspaceProvider is the sole writer. Do not announce persistence before
    // its debounced save can be read back from local storage.
    const timer = window.setInterval(() => {
      try {
        if (localStorage.getItem(STORAGE_KEY) !== JSON.stringify(workspace)) return;
        setWritten(true);
        window.clearInterval(timer);
      } catch { window.clearInterval(timer); setWritten(false); }
    }, 300);
    const guard = window.setTimeout(() => {
      window.clearInterval(timer);
      setWritten(value => value ?? false);
    }, 3000);
    return () => { window.clearInterval(timer); window.clearTimeout(guard); };
  }, [receipt, current, workspace, storageError]);
  const notSaved = !!storageError || written === false;
  const exportSetup = () => downloadJson("endfield-workspace.json", portable(workspace));
  const settings = <Link to="/settings">{t("前往设置", "前往設定", "Open settings")}</Link>;
  return <div className="ef-page rm-backup">
    <h1>{t("备份与导入", "備份與匯入", "Backup and import")}</h1>
    {!blankFallback && <p>{count(workspace,t)}</p>}
    {original ? <section className="rm-original-copy">
      <p role="alert">{t("本机存档无法读取。请先保留原始存档，当前草稿不包含原档内容。",
        "本機存檔無法讀取。請先保留原始存檔，目前草稿不含原檔內容。",
        "The saved setup could not be read. Export the original first. The current draft does not contain it.")}</p>
      <p>{t("原档可能含角色标识，请勿公开分享。", "原檔可能含角色識別碼，請勿公開分享。",
        "The original may contain character IDs. Keep it private.")}</p>
      <button type="button" onClick={() => {
        if (verifyStorage()) downloadJson("endfield-storage-backup.json", { raw: original });
      }}><Download size={17} aria-hidden />{t("导出原始存档", "匯出原始存檔", "Export original archive")}</button>
      {settings}
    </section> : storageError && !current && <p role="alert">{storageError} {settings}</p>}
    {current && <aside role="status" className="rm-import-result" data-unsaved={notSaved || undefined}>
      <strong>{notSaved ? t("更改仅在当前页面生效", "變更僅在目前頁面生效", "Changes are in memory only") :
        !written ? t("正在保存到本机…", "正在儲存到本機…", "Saving to device…") :
        receipt.undone ? t("已撤销导入 · 已保存到本机", "已復原匯入 · 已儲存到本機", "Import undone · Saved on device") :
        t("已应用配置 · 已保存到本机", "已套用設定 · 已儲存到本機", "Setup applied · Saved on device")}</strong>
      {notSaved ? <p role="alert">{receipt.retry && storageError
        ? t("仍无法保存。请先导出草稿，再腾出空间或检查存储权限。", "仍無法儲存。請先匯出草稿，再騰出空間或檢查儲存權限。",
          "Still unable to save. Export your draft, then check storage space and permissions.")
        : t("请在离开前导出草稿，重启后可能仍会读取旧配置。", "請在離開前匯出草稿，重新啟動後可能仍會讀取舊設定。",
          "Export the draft before leaving. The previous setup may load after restarting.")} {settings}</p> :
      <p>{receipt.undone ? t("已恢复导入前的设置，请重新生成排班。", "已還原匯入前的設定，請重新產生排班。", "Previous settings restored. Generate a new schedule.")
        : t("请重新生成排班。再次导入或离开本页后不能撤销。", "請重新產生排班。再次匯入或離開本頁後無法復原。", "Regenerate the schedule. Undo is available until you import again or leave.")}</p>}
      {notSaved && !original && <div>
        <button type="button" onClick={exportSetup}><Download size={16} aria-hidden />{t("导出草稿", "匯出草稿", "Export draft")}</button>
        <button className="rm-retry-save" type="button" disabled={busy || !ready || reading} onClick={() => {
          if (busy || !ready || reading || !verifyStorage()) return;
          setReceipt({ ...receipt, retry:true });
          repairStorage();
        }}><RefreshCw size={16} aria-hidden />{t("重试保存", "重試儲存", "Retry save")}</button>
      </div>}
      <div>{!receipt.undone && <button type="button" disabled={busy || !ready} onClick={() => {
        if (busy || !ready || !verifyStorage()) return;
        setWritten(undefined);
        update(receipt.before);
        setReceipt({ before: receipt.before, after: receipt.before, undone:true });
      }}><RotateCcw size={16} aria-hidden />{t("撤销导入", "復原匯入", "Undo import")}</button>}
      <Link to="/">{t("去排班", "前往排班", "Schedule")}<ChevronRight size={15} aria-hidden /></Link></div>
    </aside>}
    <h2>{t("从本机导入", "從本機匯入", "Import from device")}</h2>
    <div className="rm-transfer">
      <p>{t("选择终末地名单或配置文件，预览变更后再确认。文件仅在本机读取。", "選擇終末地名單或設定檔，預覽變更後再確認。檔案僅在本機讀取。", "Preview roster or setup changes before applying. Files stay on your device.")}</p>
      <input type="file" accept="application/json,.json" hidden ref={input} onChange={pick} />
      <button type="button" disabled={locked} onClick={() => input.current?.click()}>
        <FileInput size={18} aria-hidden />{reading ? t("读取中…", "讀取中…", "Reading…") : t("选择 JSON 文件", "選擇 JSON 檔案", "Select JSON file")}
      </button>
      {problem && <p role="alert">{messages[problem]}</p>}
    </div>
    <h2>{t("导出到本机", "匯出至本機", "Export to device")}</h2>
    {unsupportedSkills(workspace.operators) && <p role="alert">{t(
      "部分技能节点与当前版本或练度不匹配。导出会保留原值，当前版本无法重新导入。请在名单中核对。",
      "部分技能節點與目前版本或練度不符。匯出會保留原值，目前版本無法重新匯入。請在名單中核對。",
      "Some skills do not match this version or training level. Exports keep them, but this version cannot re-import them. Check your roster.")}</p>}
    <div className="rm-transfer-list">
      <button type="button" disabled={!ready || blankFallback} onClick={exportSetup}>
        <Warehouse aria-hidden /><span>{t("排班配置", "排班設定", "Scheduling setup")}
          <small>{blankFallback ? t("原档未载入，请先导出原始存档", "原檔未載入，請先匯出原始存檔", "Original not loaded. Export the original archive first.")
            : t("名单、设施和手动排班，不含账号标识", "名單、設施和手動排班，不含帳號識別碼", "Roster, facilities and manual shifts without account IDs")}</small>
        </span><Download aria-hidden />
      </button>
      <button type="button" disabled={!ready || !workspace.operators.length} onClick={() => downloadJson("endfield-roster.json", {operators: workspace.operators})}>
        <UserRound aria-hidden /><span>{t("干员名单", "幹員名單", "Operator roster")}
          <small>{t("保留精英化和技能节点", "保留精英化與技能節點", "Includes Elite levels and skill nodes")}</small>
        </span><Download aria-hidden />
      </button>
      <button type="button" disabled={!result} onClick={() => result && downloadJson("endfield-schedule.json", result)}>
        <CalendarDays aria-hidden /><span>{t("排班结果", "排班結果", "Schedule result")}
          <small>{result ? t("仅供查看，不能导入", "僅供檢視，無法匯入", "For review only. Cannot be imported.") :
            t("生成排班后可用", "產生排班後可用", "Available after scheduling")}</small>
        </span><Download aria-hidden />
      </button>
    </div>
    {result?.verification.ok && !result.verification.errors.length &&
      <div className="rm-transfer-image">
        <p>{t("自动排班可保存为图片或复制为文字。手动方案请在手动排班的详细报告中导出。",
          "自動排班可儲存為圖片或複製為文字。手動方案請在手動排班的詳細報告中匯出。",
          "Save the automatic schedule as an image or copy its text. For manual shifts, open the full report on the Manual tab.")}</p>
        <SchedulePicture source={{ result, manual: false }} />
      </div>}
    <Link className="rm-back-home" to="/"><ArrowLeft size={16} aria-hidden />{t("返回自动排班", "返回自動排班", "Back to auto schedule")}</Link>
    {pending && <Review pending={pending} dismiss={() => setPending(undefined)} apply={apply} locked={locked} />}
  </div>;
}

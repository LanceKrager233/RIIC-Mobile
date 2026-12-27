import { useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowRight, Download, FileCheck2, FolderLock } from "lucide-react";
import { STORAGE_KEY } from "@riic/endfield-solver/model.mjs";
import { downloadJson } from "@ef/state";
import type { ProtectedCopy } from "./archive-check";
import { assignmentCount, maxLength, portable } from "./backup-data";
import { useCopy } from "./labels";
import "./recovery.css";

function matchesOriginal(text: string, raw: string) {
  if (text === raw) return true;
  try {
    const file: unknown = JSON.parse(text);
    return file !== null && typeof file === "object" && Object.keys(file).length === 1 &&
      "raw" in file && file.raw === raw;
  } catch { return false; }
}

// This screen is mounted instead of the shared save provider. Neither
// pagehide nor a debounced writer may overwrite a partially familiar archive.
export function Recovery({ archive }: { archive: ProtectedCopy }) {
  const t = useCopy();
  const backup = useRouterState({ select: state => state.location.pathname === "/backup" });
  const { raw, projected, unrecognizedSlots, missingTraining } = archive;
  const input = useRef<HTMLInputElement>(null);
  const [verified, setVerified] = useState(false);
  const [consent, setConsent] = useState(false);
  const [checking, setChecking] = useState(false);
  const messages = {
    mismatch: t("文件与本机原档不一致，请重新选择。", "檔案與本機原檔不一致，請重新選擇。", "The file does not match. Choose the original."),
    file: t("无法读取所选文件，请重新选择。", "無法讀取所選檔案，請重新選擇。", "Could not read the selected file. Choose it again."),
    changed: t("本机存档已变更，请重新读取。", "本機存檔已變更，請重新讀取。", "The saved setup changed. Reload to review it."),
    read: t("无法读取本机存档，未执行替换。请重新读取后再核对。", "無法讀取本機存檔，未執行取代。請重新讀取後再核對。",
      "Could not read the local setup. Nothing was replaced. Reload before checking again."),
    write: t("保存失败，请检查可用空间。", "儲存失敗，請檢查可用空間。", "Save failed. Check device storage."),
    unverified: t("无法核实保存结果。请保留原始文件，重新读取本机存档。", "無法核實儲存結果。請保留原始檔案，重新讀取本機存檔。",
      "Could not verify the save. Keep the original file and reload the local setup.")
  };
  const [error, setError] = useState<keyof typeof messages>();
  const blocked = error === "changed" || error === "read" || error === "unverified";
  useLayoutEffect(() => {
    if (backup && !blocked) return;
    setConsent(false);
    setVerified(false);
    setChecking(false);
    if (!blocked) setError(undefined);
  }, [backup, blocked]);
  useLayoutEffect(() => {
    document.documentElement.dataset.efMobile = "recovery";
    document.body.dataset.appHydrated = "true";
    const changed = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) setError("changed");
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  function savedMatches(expected: string, afterWrite = false) {
    try {
      if (localStorage.getItem(STORAGE_KEY) === expected) return true;
      setError("changed");
    } catch { setError(afterWrite ? "unverified" : "read"); }
    return false;
  }
  async function verify(event: ChangeEvent<HTMLInputElement>) {
    const picker = event.currentTarget;
    const file = picker.files?.[0];
    picker.value = "";
    if (!file || checking || blocked) return;
    setChecking(true);
    setVerified(false);
    setConsent(false);
    setError(undefined);
    try {
      if (!file.size || file.size > maxLength) return setError("mismatch");
      const text = new TextDecoder("utf-8", { fatal:true }).decode(await file.arrayBuffer());
      // Returning from the picker can outlive this visit to /backup.
      if (input.current !== picker) return;
      if (!matchesOriginal(text, raw)) return setError("mismatch");
      if (savedMatches(raw)) setVerified(true);
    } catch { if (input.current === picker) setError("file"); }
    finally { if (input.current === picker) setChecking(false); }
  }
  function restore() {
    if (!verified || !consent || checking || blocked || !savedMatches(raw)) return;
    const value = JSON.stringify(projected);
    try { localStorage.setItem(STORAGE_KEY, value); }
    catch { setError("write"); return; }
    if (savedMatches(value, true)) location.replace("/");
  }
  const counts = projected.operators.length + t(" 名干员", " 名幹員", " operators") + " · " +
    assignmentCount(projected) + t(" 个已排工位", " 個已排工位", " staffed slots");
  return <main id="rm-ef-recovery"><section>
    <span className="rm-recover-mark"><FolderLock aria-hidden size={18} />RIIC　/　ENDFIELD</span>
    <h1>{t("本机存档需要核对", "本機存檔需要核對", "Review your saved setup")}</h1>
    <p>{t("当前版本无法完整保留这份存档。自动保存已暂停，请先导出原始存档。",
      "目前版本無法完整保留這份存檔。自動儲存已暫停，請先匯出原始存檔。",
      "Some saved data cannot be carried over. Auto-save is paused. Export the original archive first.")}</p>
    <div className="rm-recover-data">
      <strong>{t("可识别部分", "可辨識的部分", "Recognized data")}</strong>
      <p>{counts}</p>
      {unrecognizedSlots > 0 && <p className="rm-risk">{t(
        "另有 " + unrecognizedSlots + " 个已排工位的设施无法识别。",
        "另有 " + unrecognizedSlots + " 個已排工位的設施無法辨識。",
        unrecognizedSlots + " staffed slots belong to unrecognized facilities.")}</p>}
      {missingTraining && <p className="rm-risk">{t("部分干员缺少练度。恢复后请核对默认值。",
        "部分幹員缺少練度。還原後請核對預設值。", "Some training values are missing. Check the defaults after restoring.")}</p>}
      <button onClick={() => downloadJson("endfield-workspace.json", portable(projected))}>
        <Download size={17} aria-hidden />{t("仅导出可识别配置", "僅匯出可辨識設定", "Export recognized setup only")}
      </button>
    </div>
    <h2>{t("保留原始存档", "保留原始存檔", "Keep the original")}</h2>
    <p>{t("原档可能含有角色标识，请妥善保管。导出后可等待新版或恢复可识别的内容。",
      "原檔可能含有角色識別碼，請妥善保管。匯出後可等候新版或還原可辨識內容。",
      "The original may include character IDs. Keep it private. You can wait for an update or restore the recognized data.")}</p>
    <button className="rm-original" onClick={() => downloadJson("endfield-storage-backup.json", { raw })}>
      <Download size={17} aria-hidden />{t("导出原始存档", "匯出原始存檔", "Export original archive")}
    </button>
    {blocked ? <p role="alert">{messages[error]}</p> :
      !backup ? <Link to="/backup">{t("查看恢复选项", "檢視還原選項", "View recovery options")}<ArrowRight aria-hidden size={16} /></Link> : <>
      <h2>{t("恢复可识别的内容", "還原可辨識的內容", "Restore recognized data")}</h2>
      <p>{t("选择刚才导出的原始存档进行核对。核对本身不会更改本机数据。",
        "選擇剛才匯出的原始存檔進行核對。核對本身不會變更本機資料。",
        "Select the original file you just saved. Checking the file does not change your local data.")}</p>
      <input type="file" accept="application/json,.json" ref={input} hidden onChange={verify} />
      <button disabled={checking} onClick={() => input.current?.click()}>
        <FileCheck2 size={17} aria-hidden />{verified ? t("已核对原档", "已核對原檔", "Original verified") :
          t("选择原档核对", "選擇原檔核對", "Check original file")}
      </button>
      {error && <p role="alert">{messages[error]}</p>}
      {verified && <>
        <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.currentTarget.checked)} />
          {t("我已保留原始文件，同意用可识别的内容替换本机存档。未识别部分只保留在原始文件中。",
            "我已保留原始檔案，同意以可辨識內容取代本機存檔。未辨識部分只保留於原始檔案中。",
            "I saved the original. Replace the local setup with recognized data only. Other data will remain in the original file.")}</label>
        <button className="rm-restore" disabled={!consent || checking} onClick={restore}>
          {t("确认替换本机存档", "確認取代本機存檔", "Replace local setup")}
        </button>
      </>}
    </>}
    <footer>
      <button onClick={() => location.reload()}>{t("重新读取", "重新讀取", "Reload")}</button>
      <a href="https://riic.autos/#riic-mobile-me">{t("明日方舟", "明日方舟", "Arknights")}<ArrowRight aria-hidden size={16}/></a>
    </footer>
  </section></main>;
}

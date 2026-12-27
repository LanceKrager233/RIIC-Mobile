import { useState } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, ChevronDown, ChevronRight, FileClock, RefreshCw, Smartphone } from "lucide-react";
import entries from "virtual:riic-mobile-history";
import { startCheck, useUpdates, type Source } from "./updates-state";
import { useCopy } from "./labels";
import "./updates.css";

const version = entries[0][0];
const expanded = new Set([version]);

function Notes() {
  const t = useCopy();
  const router = useRouter();
  const fromCenter = useRouterState({ select: state => state.location.state.fromMobileUpdates });
  return <section className="rm-notes">
    <Link className="rm-update-back" to="/mobile" replace onClick={event => {
      if (fromCenter) { event.preventDefault(); router.history.back(); }
    }}>
      <ArrowLeft aria-hidden size={16} />{t("更新中心", "更新中心", "Update center")}</Link>
    <h1>{t("手机版更新日志", "手機版更新日誌", "Mobile changelog")}</h1>
    <p>{t("按构建日期排列，包含本地版本。", "按建置日期排列，包含本機版本。", "Includes local builds. Release notes are in Chinese.")}</p>
    {entries.map(([number, date, notes]) => <details key={number} open={expanded.has(number)}
      onToggle={e => { if (e.currentTarget.open) expanded.add(number); else expanded.delete(number); }}>
      <summary><strong>v{number}</strong>{number === version && <b>{t("当前", "目前", "Current")}</b>}
        <time dateTime={date}>{date}</time><ChevronDown aria-hidden size={16} /></summary>
      <ul lang="zh-CN">{notes.map(([kind,text], i) => <li key={i}><b>{kind}</b><span>{text}</span></li>)}</ul>
    </details>)}
  </section>;
}

function UpdateCenter({ choice, select }: { choice?: Source; select: (source: Source) => void }) {
  const t = useCopy();
  const check = useUpdates();
  const source = choice ?? check.source;
  const site = t("国内主站", "國內主站", "Main site");
  const status = !check.native ? t("请在安卓客户端检查更新", "請在 Android 用戶端檢查更新", "Check in the Android app")
    : check.pending ? t("正在检查…", "正在檢查…", "Checking…")
    : [check.messages ? t(...check.messages) : check.result || t("尚未手动检查", "尚未手動檢查", "No manual check yet"),
        check.latest && t("源版本", "來源版本", "Source version") + " v" + check.latest,
        check.via === "SITE" ? site : check.via === "GITHUB" ? "GitHub" : ""].filter(Boolean).join(" · ");
  return <>
    <h1>{t("手机版更新", "手機版更新", "App updates")}</h1>
    <div className="rm-build-info">
      <Smartphone aria-hidden size={26} /><div><small>RIIC　/　ANDROID</small><strong>v{version}</strong></div>
    </div>
    <p>{t("终末地随安装包更新。明日方舟还支持单独更新界面。", "終末地隨安裝包更新。明日方舟也可單獨更新介面。", "Endfield updates with the APK. Arknights also supports separate interface updates.")}</p>
    <section className="rm-check">
      <label htmlFor="rm-ef-source">{t("优先下载源", "優先下載來源", "Preferred source")}</label>
      <select id="rm-ef-source" disabled={check.pending} value={source}
        onChange={e => select(e.target.value as Source)}>
        <option value="auto">{t("自动", "自動", "Automatic")}</option>
        <option value="github">GitHub</option>
        <option value="site">{site}</option>
      </select>
      <p>{t("检查时保存偏好。连接或验证失败会尝试另一个来源。", "檢查時儲存偏好。連線或驗證失敗會嘗試另一個來源。", "Checking saves your preference. A second source is available if the first fails.")}</p>
      <a href={"riic-mobile://updates/check" + (source === "auto" ? "" : "/" + source)}
        aria-disabled={!check.native || check.pending} onClick={event => {
          if (!startCheck(source, t("检查超时，请重试", "檢查逾時，請重試", "Timed out. Retry."))) event.preventDefault();
        }}><RefreshCw aria-hidden size={16} />{t("检查更新", "檢查更新", "Check for updates")}</a>
      <span aria-busy={check.pending} role="status">{status}</span>
    </section>
    <Link className="rm-view-notes" to="/mobile" search={{ notes: true }} state={{ fromMobileUpdates: true }}>
      <FileClock size={17} aria-hidden />{t("手机版更新日志", "手機版更新日誌", "Mobile changelog")}<ChevronRight size={16} aria-hidden />
    </Link>
  </>;
}

export function MobileUpdates() {
  const notes = useRouterState({ select: state => state.location.search.notes === true });
  // The changelog is a subview. Keep the unsent choice across both ways
  // back, but don't save a preference until the user actually checks.
  const [choice, select] = useState<Source>();
  return <div className="ef-page rm-ef-updates">
    {notes ? <Notes /> : <UpdateCenter choice={choice} select={select} />}
  </div>;
}

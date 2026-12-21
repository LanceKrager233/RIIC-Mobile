"use strict";

const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat("zh-CN");
const percent = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 1 });
const clock = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
});
const fields = ["online", "day", "week", "month", "total"];
const period = 60000;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

const count = n => Number.isSafeInteger(n) && n >= 0;
const versionRows = rows => Array.isArray(rows) && rows.every(row =>
  typeof row?.version === "string" && count(row.count));
const versionLabel = value => value.startsWith("v") ? value : "v" + value;

function showVersions(rows, month) {
  byId("no-versions").hidden = rows.length > 0;
  byId("versions").replaceChildren(...rows.map(row => {
    const item = element("li");
    const progress = element("progress");
    progress.setAttribute("aria-hidden", "true");
    progress.max = month;
    progress.value = row.count;
    item.append(element("b", versionLabel(row.version)), element("strong", number.format(row.count)),
      element("span", percent.format(row.count / month)), progress);
    return item;
  }));
}

function showDownloads(data) {
  const available = Number.isFinite(data?.asOf) && versionRows(data.items);
  const rows = available ? data.items : [];
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  byId("as-of").textContent = available ? "合计 " + number.format(total) + " 次 · 获取于 " + clock.format(data.asOf) : "";
  byId("no-downloads").hidden = rows.length > 0;
  byId("no-downloads").textContent = available ? "暂无可统计的 APK 文件" : "暂未获取到公开下载数据";
  byId("downloads").replaceChildren(...rows.map(row => {
    const item = element("div");
    item.append(element("dt", versionLabel(row.version)), element("dd", number.format(row.count)));
    return item;
  }));
}

const datePicker = byId("date");
const bars = byId("bars");
function selectDate(date) {
  datePicker.value = date;
  for (const bar of bars.children) bar.setAttribute("aria-pressed", String(bar.value === date));
}
datePicker.addEventListener("change", () => selectDate(datePicker.value));

function showTrend(rows) {
  const max = Math.max(0, ...rows.map(row => row.count));
  byId("no-trend").hidden = max > 0;
  byId("plot").hidden = datePicker.hidden = !max;
  if (!max) return;
  const newest = rows.at(-1).date;
  // Preserve a selected historical day on refresh. Follow today across midnight.
  const selected = datePicker.value !== datePicker.dataset.latest && rows.some(row => row.date === datePicker.value)
    ? datePicker.value : newest;
  datePicker.dataset.latest = newest;
  const step = Math.ceil(max / 4);
  byId("axis").replaceChildren(...[4, 3, 2, 1, 0].map(i => element("span", number.format(i * step))));
  const labels = rows.map(({ date, count }) => date.slice(5).replace("-", "/") + "　" + number.format(count) + " 个");
  datePicker.replaceChildren(...rows.map((row, i) => new Option(labels[i], row.date)).reverse());
  bars.replaceChildren(...rows.map((row, i) => {
    const bar = element("button");
    bar.type = "button";
    bar.className = "bar";
    bar.value = row.date;
    bar.title = labels[i];
    bar.setAttribute("aria-label", row.date + " 活跃标识 " + row.count + " 个");
    // The date picker provides the same controls as one keyboard stop.
    bar.tabIndex = -1;
    bar.addEventListener("click", () => selectDate(row.date));
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const rect = document.createElementNS(svg.namespaceURI, "rect");
    const height = 100 * row.count / (4 * step);
    rect.setAttribute("width", "100%");
    rect.setAttribute("height", height + "%");
    rect.setAttribute("y", (100 - height) + "%");
    svg.append(rect);
    bar.append(svg);
    if (row.date === newest) bar.append(element("span", "今天"));
    else if (i % 4 === 0 && rows.length - i > 3) bar.append(element("span", row.date.slice(5).replace("-", "/")));
    return bar;
  }));
  selectDate(selected);
}

function showReport(data) {
  if (typeof data?.demo !== "boolean" || !Number.isFinite(data.now) ||
      !fields.every(key => count(data[key])) || !versionRows(data.versions) ||
      !Array.isArray(data.trend) || !data.trend.every(row => /^\d{4}-\d{2}-\d{2}$/.test(row?.date) && count(row.count))) {
    throw new Error("Invalid usage snapshot");
  }
  byId("demo").hidden = !data.demo;
  byId("empty").hidden = data.demo || data.total > 0;
  for (const field of fields) byId(field).textContent = data.total ? number.format(data[field]) : "—";
  const downloads = document.querySelector(".downloads");
  if (data.total === 0) byId("empty").after(downloads);
  else if (downloads.nextElementSibling) byId("report").append(downloads);
  showTrend(data.trend);
  showVersions(data.versions, data.month);
  showDownloads(data.downloads);
  byId("updated").textContent = clock.format(data.now) + " 更新 · 每分钟刷新";
  byId("report").hidden = false;
}

let pending = false;
let lastSuccess = 0;
async function refresh() {
  if (pending) return;
  pending = true;
  const status = byId("status");
  const button = byId("refresh");
  button.disabled = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("/api/stats", { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("Statistics unavailable");
    showReport(await response.json());
    status.textContent = "";
    status.classList.remove("error");
    lastSuccess = Date.now();
  } catch {
    status.classList.add("error");
    status.textContent = lastSuccess ? "刷新失败，当前仍显示上次获取的数据。" : "无法加载使用统计，请检查本地服务后重新刷新。";
  } finally {
    clearTimeout(timeout);
    button.disabled = false;
    pending = false;
  }
}

byId("status").textContent = "正在读取使用统计…";
byId("refresh").addEventListener("click", refresh);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && Date.now() - lastSuccess >= period) refresh();
});
setInterval(() => { if (!document.hidden) refresh(); }, period);
refresh();

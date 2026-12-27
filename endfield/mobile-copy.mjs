// Mobile-only overrides in zh-CN, zh-TW and en order. Website catalogs stay shared.
export const mobileCopy = {
  "Game.mixedLayout": ["1干员1武器", "1幹員1武器", "1 op / 1 wpn"],
  "Game.operatorLayout": ["2干员", "2幹員", "2 op EXP"],
  "Game.weaponLayout": ["2武器", "2武器", "2 wpn EXP"],
  "AppShell.openSidebar": ["打开菜单", "開啟選單", "Open menu"],
  "StepSettings.startHour": ["起点（时）", "起點（時）", "Start hour"],
  "MoodSimulationPanel.assignOperatorsThenChooseShowResults": [
    "安排干员后点「展示模拟结果」。本次使用中可「继续回放」，重置后进度清除。",
    "安排幹員後點選「展示模擬結果」。本次使用中可「繼續回放」，重置後進度清除。",
    "Assign operators, then tap Show results. You can tap Resume until you reset or end this session."
  ],
  "MoodSimulationPanel.simulationFailed": [
    "模拟未能完成，请点「展示模拟结果」或「继续回放」重试。",
    "模擬未能完成，請點選「展示模擬結果」或「繼續回放」重試。",
    "Simulation failed. Tap Show results or Resume to try again."
  ],
  "charts.theHorizontalAxisShowsElapsedHoursProductionIsA": [
    "横轴为已过小时数。产率按基础产率的百分比显示，中枢显示恢复加成。图下的积分和均值按模拟全程计算。",
    "橫軸為已過小時數。產率按基礎產率的百分比顯示，中樞顯示恢復加成。圖下的積分和均值按模擬全程計算。",
    "The horizontal axis shows elapsed hours. Rates are percentages of base production. The center shows the recovery bonus. Chart integrals and averages cover the full simulation."
  ],
  "charts.theDashedLineMarksTheInspectedMomentClickA": [
    "点按图表跳转。虚线对应时间栏的回放时刻，浮窗显示附近采样点的时间和数值。",
    "點選圖表跳轉。虛線對應時間列的回放時刻，浮窗顯示附近取樣點的時間和數值。",
    "Tap a chart to jump in time. The dashed line marks the time on the replay bar. The tooltip shows elapsed time and values at a nearby sample."
  ],
  "Docs.useEditRosterToFilterAndSelectYourOperators": [
    "在「自动排班」点「编辑名单」，筛选并勾选已有干员，再核对精英化阶段和技能。新勾选的干员默认为精英化 0。已有终末地名单时，可从左上角菜单进入「备份与导入」，选择 JSON 文件并预览变更。离线排班无需登录。",
    "在「自動排班」點選「編輯名單」，篩選並勾選已有幹員，再核對精英化階段與技能。新勾選的幹員預設為精英化 0。已有終末地名單時，可從左上角選單進入「備份與匯入」，選擇 JSON 檔案並預覽變更。離線排班無需登入。",
    "On the Auto tab, tap Edit roster. Filter and select your operators, then check their Elite levels and skills. Newly selected operators start at Elite 0. To import an Endfield roster, open the top-left menu, tap Backup and import, then select a JSON file to preview changes. Offline scheduling needs no sign-in."
  ],
  "Docs.sklandSyncUpdatesFacilityLevelsAutomaticallyYouCanAlso": [
    "森空岛同步会更新设施等级，也可在「手动排班」中调整。在「自动排班」点「生产配置」，设置制造产物、培养位分配和中枢助力。拖动四张目标卡右侧的手柄调整优先级。修改自动保存，两种排班共用生产配置。设置好后点「生成排班」。",
    "森空島同步會更新設施等級，也可在「手動排班」中調整。在「自動排班」點選「生產配置」，設定製造產物、培養位分配與中樞助力。拖曳四張目標卡右側的控點調整優先順序。變更會自動儲存，兩種排班共用生產配置。設定完成後點選「生成排班」。",
    "Skland sync updates facility levels. You can also adjust them on the Manual tab. On the Auto tab, open Production setup to choose production types, growth plots and central assistance. Drag the handles on the right to rank the four goals. Changes save automatically and apply to both modes. Tap Generate schedule when ready."
  ],
  "Docs.theFacilityOverviewShowsBothShiftsAndTheirTimes": [
    "设施总览显示干员头像和班次。A 班从 00:00 到换班时刻，B 班接续到 24:00。单班只列工休时长。「详细报告」可查看心情闭环和逐日模拟，曲线见「手动排班 → 模拟回放」。校验通过后，打开「详细报告 → 排班图 → 换班清单」，按时间逐项核对，复制时保留勾选。关闭预览会清空勾选。「排班图」也可保存图片或复制文字。导出的结果 JSON 仅供查看。",
    "設施總覽顯示幹員頭像與班次。A 班從 00:00 到換班時刻，B 班接續到 24:00。單班只列工作與休息時長。「詳細報告」可檢視心情閉環與逐日模擬，曲線見「手動排班 → 模擬回放」。通過校驗後，開啟「詳細報告 → 排班圖 → 換班清單」，依時間逐項核對，複製時保留勾選。關閉預覽會清除勾選。「排班圖」也可儲存圖片或複製文字。匯出的結果 JSON 僅供檢視。",
    "The overview shows operator portraits and shifts. A runs from 00:00 to changeover, B until 24:00. Single shifts show work and rest durations. Open Full report for morale cycles and daily simulations, or Manual → Simulation replay for charts. After verification, open Full report → Image → Shift checklist. Check shifts in time order and copy the list with your marks. Closing the preview clears the marks. Image also lets you save a picture or copy text. Exported result JSON is for review only."
  ],
  "Docs.outputIsExpressedAsEffectiveHoursPerDayNot": [
    "「全舰日均产出」展示最终日产出。详细报告中的等效小时 / 日不等于物品数量。校验通过表示人员、工位和产出重算结果一致，不保证全局最优。搜索达到预算上限时，结果只是已搜索范围内的候选方案。",
    "「全艦日均產出」顯示最終日產出。詳細報告中的等效小時 / 日不等於物品數量。通過校驗表示人員、工位與產出重算結果一致，不保證全域最佳。搜尋達到預算上限時，結果只是已搜尋範圍內的候選方案。",
    "Ship-wide daily output shows final output per day. Effective hours per day in the report are a measure of production time. They do not give item counts. Verification checks crew, capacity and recalculated output. It cannot guarantee a global optimum. At the search limit, the result is a candidate from the explored options."
  ],
  "Docs.openSklandSyncAndSignInWithQrOr": [
    "联网后点底栏「森空岛」，先登录 RIIC 网站账号。可复用明日方舟已连接的森空岛账号。首次连接请按提示授权，再扫码登录或导入凭证。连接后可查看角色、理智、每日任务、通行证、干员、武器、仓库和帝江号。点「添加账号」可连接其他账号。切换账号或角色前，建议先备份排班配置。",
    "連線後點選底部「森空島」，先登入 RIIC 網站帳號。可使用明日方舟已連線的森空島帳號。首次連線請依提示授權，再掃碼登入或匯入憑證。連線後可檢視角色、理智、每日任務、通行證、幹員、武器、倉庫與帝江號。點選「新增帳號」可連線其他帳號。切換帳號或角色前，建議先備份排班設定。",
    "When online, tap Skland in the bottom bar and sign in to RIIC. Use a Skland account connected through Arknights or review the consent options and sign in by QR code or credential. View your character, sanity, daily missions, battle pass, operators, weapons, inventory and ship. Tap Add account for another connection. Back up your setup before switching accounts or characters."
  ],
  "Docs.eachGameKeepsSeparateLocalDraftsThisEndfieldRoster": [
    "不会。两款游戏的草稿在本机分开保存，终末地名单不会自动上传到账号云端。打开左上角菜单，进入「备份与导入」，点「排班配置」即可导出包含名单、设施和手动排班的 JSON 备份。",
    "不會。兩款遊戲的草稿在本機分開儲存，終末地名單不會自動上傳至帳號雲端。開啟左上角選單，進入「備份與匯入」，點選「排班設定」即可匯出包含名單、設施與手動排班的 JSON 備份。",
    "No. Each game keeps its own drafts on this device. Your Endfield roster is not automatically uploaded to your account. Open Backup and import in the top-left menu. Tap Scheduling setup to export a JSON backup of your roster, facilities and manual shifts."
  ],
  "Docs.noSelectEndfieldOperatorsInEditRosterSklandSync": [
    "不能。「备份与导入」只接受终末地的名单或配置 JSON，不支持明日方舟文件或排班结果。也可在「编辑名单」中选择终末地干员，或复用明日方舟已连接的森空岛账号同步终末地数据。",
    "不能。「備份與匯入」只接受終末地的名單或設定 JSON，不支援明日方舟檔案或排班結果。也可在「編輯名單」中選擇終末地幹員，或使用明日方舟已連線的森空島帳號同步終末地資料。",
    "No. Backup and import accepts only Endfield roster or setup JSON. It cannot import Arknights files or schedule results. You can also select Endfield operators in Edit roster or sync Endfield data with a Skland account already connected through Arknights."
  ],
  "PriorityCards.dragCardsToReorderEarlierGoalsTakePriorityYou": [
    "拖动卡片右侧的手柄排序，排在前面的目标优先。使用键盘时，选中卡片后按方向键调整。",
    "拖曳卡片右側的控點排序，排在前面的目標優先。使用鍵盤時，選取卡片後按方向鍵調整。",
    "Drag the handle on the right to reorder goals. Earlier goals take priority. With a keyboard, focus a card and use the arrow keys."
  ],
  "PriorityCards.clueHint": [
    "拖动右侧手柄调整线索技能优先级。排在前面的优先留给会客室，靠后的更容易被中枢占用。也可选中卡片后按方向键排序。",
    "拖曳右側控點調整線索技能優先順序。排在前面的優先留給會客室，靠後的更容易被中樞占用。也可選取卡片後按方向鍵排序。",
    "Drag the handles on the right to rank clue skills. Earlier entries are reserved for the reception room first. The control center is more likely to use later entries. You can also focus a card and use the arrow keys."
  ],

  "Settings.manageYourAccountSiteAppearanceAndLocalEndfieldData": [
    "管理账号、界面显示和终末地本机数据。",
    "管理帳號、介面顯示與終末地本機資料。",
    "Manage your account, display settings and local Endfield data."
  ],
  "Settings.yourRosterFacilitiesManualScheduleAndLatestResultAre": [
    "终末地的名单、设施、手动排班和最近一次求解结果保存在本机，与明日方舟数据分开。",
    "終末地的名單、設施、手動排班與最近一次求解結果儲存在本機，與明日方舟資料分開。",
    "Your Endfield roster, facilities, manual shifts and latest result are saved on this device, separately from Arknights."
  ],
  "Settings.exportCurrentSetup": ["导出完整配置", "匯出完整設定", "Export full setup"],
  "Settings.clearLocalCache": ["清除终末地本机数据", "清除終末地本機資料", "Clear local Endfield data"],
  "Settings.signOutOnAllDevicesBothSitesWillRequire": [
    "要在所有设备上退出 RIIC 账号吗？明日方舟和终末地都需要重新登录。",
    "要在所有裝置上登出 RIIC 帳號嗎？明日方舟與終末地都需要重新登入。",
    "Sign out of RIIC on all devices? You will need to sign in again for both Arknights and Endfield."
  ],
  "Settings.alsoClearEndfieldDataFromThisBrowser": [
    "同时清除本机上的终末地数据",
    "同時清除本機上的終末地資料",
    "Also clear local Endfield data on this device"
  ],

  // These labels invoke permanent account deletion, distinct from signing out.
  "Settings.deleteAccount": ["注销账号", "刪除帳號", "Delete account"],
  "Settings.permanentlyDeleteAccount": ["永久注销账号", "永久刪除帳號", "Permanently delete account"],
  "Settings.confirmDeletion": ["确认注销", "確認刪除", "Confirm deletion"],
  "Settings.deleting": ["正在注销", "正在刪除", "Deleting"],

  "WorkspaceErrors.restore": [
    "无法读取本机存档，原存档未被覆盖。请先在「设置」中导出原始存档，再考虑修复。",
    "無法讀取本機存檔，原存檔未被覆寫。請先在「設定」中匯出原始存檔，再考慮修復。",
    "Could not read the local archive. The original is unchanged. In Settings, export the saved copy before attempting a repair."
  ],
  "WorkspaceErrors.save": [
    "无法保存到本机。请先在「备份与导入」中导出排班配置。",
    "無法儲存至本機。請先在「備份與匯入」中匯出排班設定。",
    "Could not save on this device. Open Backup and import to export your scheduling setup."
  ],
  "WorkspaceErrors.result": [
    "本次求解结果未能保存到本机，仅临时保留。如需留存，请先导出结果。",
    "本次求解結果未能儲存至本機，僅暫時保留。如需留存，請先匯出結果。",
    "The result could not be saved on this device. Export it now to keep a copy."
  ],
  "WorkspaceErrors.clearPermission": [
    "部分本机数据未能清除，请先导出配置再重试。",
    "部分本機資料未能清除，請先匯出設定再重試。",
    "Some local data could not be cleared. Export your setup before trying again."
  ],

  "Skland.signInToLoadYourCharacterDataConnectedAccounts": [
    "登录森空岛后会自动读取角色数据。下次使用同一 RIIC 账号时，可继续使用已连接的森空岛账号。",
    "登入森空島後會自動讀取角色資料。下次使用同一 RIIC 帳號時，可繼續使用已連線的森空島帳號。",
    "Sign in to Skland to load your character data. You can use your connected Skland accounts again with the same RIIC account."
  ],
  "Skland.signOutAccount": ["退出账号", "登出帳號", "Sign out"],
  "SklandLoginPanel.credentialCopied": [
    "已复制到剪贴板，请返回应用粘贴。",
    "已複製到剪貼簿，請返回應用程式貼上。",
    "Copied to the clipboard. Return to the app to paste."
  ],
  "Skland.refreshData": ["同步数据", "同步資料", "Sync data"],
  "Skland.thisAccountHasNoAvailableEndfieldCharacterAddAn": [
    "此账号没有可用的终末地角色。可点「添加账号」或「同步数据」重试。",
    "此帳號沒有可用的終末地角色。可點選「新增帳號」或「同步資料」重試。",
    "No Endfield character is available for this account. Tap Add account or retry with Sync data."
  ],
  "SklandErrors.invalidOrigin": [
    "请求来源无效，请重新打开「森空岛」后重试。",
    "請求來源無效，請重新開啟「森空島」後再試。",
    "Invalid request origin. Reopen the Skland tab and try again."
  ],
  "SklandErrors.notAvailable": ["此功能在当前环境中不可用。", "此功能在目前環境中無法使用。", "This feature is unavailable here."],
  "SklandSyncDetails.settingsSaveAutomaticallyInThisBrowser": [
    "配置自动保存在本机",
    "設定自動儲存至本機",
    "Settings save automatically on this device"
  ],
  "SklandSyncDetails.localSaveFailedKeepThisPageOpen": [
    "本机保存失败，请暂时不要关闭应用",
    "本機儲存失敗，請暫時不要關閉應用程式",
    "Could not save on this device. Keep the app open."
  ],
  "SklandInventory.theInventoryBelongsToADifferentCharacterAndHas": [
    "仓库数据与当前角色不符，已隐藏库存。请重新选择角色或点「同步数据」。",
    "倉庫資料與目前角色不符，已隱藏庫存。請重新選擇角色或點選「同步資料」。",
    "Inventory hidden because it belongs to a different character. Select the character again or tap Sync data."
  ],
  "SklandInventory.upgradeInventoryIsUnavailableUseRefreshDataAboveTo": [
    "暂时无法读取养成仓库，请点上方「同步数据」重试。",
    "暫時無法讀取養成倉庫，請點選上方「同步資料」重試。",
    "Upgrade inventory is unavailable. Tap Sync data at the top to retry."
  ],
  "SklandInventory.theMaterialCatalogLoadedButStockIsUnavailableUnknown": [
    "已读取材料目录，暂时无法获取库存。「未获取」不代表数量为 0。请点「同步数据」重试。",
    "已讀取材料目錄，暫時無法取得庫存。「未獲取」不代表數量為 0。請點選「同步資料」重試。",
    "The material catalog loaded but stock is unavailable. Unknown does not mean zero. Tap Sync data to retry."
  ],
  "SklandInventory.materialNamesAreUnavailableStockIsShownByItem": [
    "暂时无法读取材料目录，先按物品 ID 展示库存。请点「同步数据」重试。",
    "暫時無法讀取材料目錄，先按物品 ID 顯示庫存。請點選「同步資料」重試。",
    "Material names are unavailable. Stock is shown by item ID. Tap Sync data to retry."
  ],
  "SiteFooter.cloudServicesProvidedByRainyunOpensInANew": [
    "由雨云提供云计算服务（外部链接）",
    "由雨雲提供雲端運算服務（外部連結）",
    "Cloud services provided by Rainyun (external link)"
  ]
};

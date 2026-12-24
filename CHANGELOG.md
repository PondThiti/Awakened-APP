# Changelog

บันทึกการเปลี่ยนแปลงทั้งหมดของแอป **Awakened** (Life RPG) จัดรูปแบบตามมาตรฐาน Semantic Versioning  
All notable changes to **Awakened** (Life RPG), following Semantic Versioning.

---

## [v0.11.4] - 2026-12-24

เทียบจากเวอร์ชันก่อนหน้า / Compare: [`v0.11.3...v0.11.4`](https://github.com/PondThiti/Awakened-APP/compare/v0.11.3...v0.11.4)

### เพิ่มใหม่ / Added
- **สลับรูปแบบหน้าจอ Classic / New (`Beta`):**
  - เพิ่มตัวเลือก **ตั้งค่า → หน้าตา → รูปแบบหน้าจอ (Layout)** ระหว่าง **ใหม่ (New)** (เลย์เอาต์กระชับโฟกัสเควสต์จาก `0.11.3`) และ **คลาสสิก (Classic)** (เลย์เอาต์เดิมก่อน declutter พร้อมแถบกรองค่าสถานะด้านบน การ์ดตัวละครใหญ่ และการเปิดแสดงการ์ดครบทุกส่วน) พร้อมพรีวิวจิ๋วทั้งสองแบบ สลับมีผลทันทีโดยไม่ต้องรีสตาร์ท ไม่กระทบข้อมูล และบันทึกลงไฟล์สำรอง JSON
  - แสดงหน้าต่างเลือกเลย์เอาต์ **ครั้งเดียวหลังอัปเดต** เฉพาะผู้ใช้เดิมที่อัปเกรดจาก `<= 0.11.3` (กดปิดจะคงแบบ New ไว้ ส่วนเครื่องที่ติดตั้งใหม่จะเริ่มด้วย New โดยไม่เด้งถาม)
  - ทั้ง 7 ไฟล์หน้าจอที่เปลี่ยนใน `7c103dd` (`AppShell`, `Home`, `Track`, `Train`, `Journey`, `Profile`, `Settings`) ใช้สถานะและลอจิกร่วมกัน รองรับฟีเจอร์ `0.11.3` (ขนาดหน้าจอ UI, แรงค์รายค่าสถานะ `E..S+`, ธีม System Mode, ค้นหาอาหารล้วน) และบทความ/แผนรายวันครบทั้งสองแบบ โดยไม่ดึงบั๊ก idle `Animated.loop` หรือ timer ซ้ำกลับมา (`test/uiLayout.test.ts`)
  - *EN:* Added **Settings → Appearance → Layout (`Beta`)** to switch instantly between **New** (`0.11.3` decluttered layout) and **Classic** (pre-`7c103dd` full-open layout) with schematic mini-previews, backup persistence, and a one-time upgrade chooser shown only to existing users (dismissing keeps New; fresh installs start on New without a prompt). All screens changed in `7c103dd` share the same state/logic, preserve all `0.11.3` features, and never reintroduce fixed idle loops or duplicate timers (`test/uiLayout.test.ts`).
- **คลังบทความ 200 เรื่อง & แผนวันนี้ 200 แผน (TH/EN ออฟไลน์ 100%):**
  - เพิ่ม `assets/config/articles.json` (200 บทความ, หัวข้อ ≤ 60 ตัวอักษร, เนื้อหา 2–3 ประโยค) และ `assets/config/daily_plans.json` (200 แผนวันนี้, 3 ขั้นตอนสั้นๆ รวมราว 15 นาที) แบ่งสมดุลหมวดละ 25 รายการครบ 8 หมวด (`movement`, `sleep`, `water`, `food_habits`, `focus_study`, `stress`, `motivation`, `rest_recovery`) เขียนด้วยภาษาไทยธรรมชาติ เน้นดูแลสุขภาวะทั่วไป ปลอดคำแนะนำทางการแพทย์/ยา/อาหารเสริม/ลดน้ำหนัก/อดอาหาร/ฝืนเจ็บ และไม่มีสถิติแต่งขึ้น
  - เพิ่มสคริปต์และชุดทดสอบตรวจสอบอัตโนมัติ `scripts/validate-daily-content.mjs` (`npm run validate:content`) และ `test/dailyContent.test.ts` ตรวจจำนวนครบ 200 รายการ, ID/หัวข้อไม่ซ้ำทั้ง TH/EN, ไม่มีช่องว่าง, กฎความปลอดภัย และตรวจคัดกรองเนื้อหาคล้ายกันเกินเกณฑ์ (near-duplicate) ทั้งคู่ภาษา
  - *EN:* Added 200 offline bilingual articles (`assets/config/articles.json`) and 200 doable ~15-minute 3-step daily plans (`assets/config/daily_plans.json`), evenly distributed across 8 general-wellbeing categories (25 each) with automated validation (`npm run validate:content`, `test/dailyContent.test.ts`) covering exact counts, unique IDs/titles, safety rules, and cross-pair near-duplicate detection.
- **ระบบสุ่มไม่ซ้ำ (Shuffle Bag) สำหรับบทความและแผนวันนี้:**
  - เพิ่ม `src/core/engine/dailyContentEngine.ts` แยกถุงสุ่มอิสระสำหรับบทความและแผนวันนี้ สุ่มครบทั้ง 200 รายการโดยไม่ซ้ำแล้วจึงสับรอบใหม่โดยรับประกันว่ารายการแรกของรอบใหม่ไม่ซ้ำกับรายการสุดท้ายของรอบเดิม
  - เปลี่ยนคู่บทความและแผนใหม่ทุกวันตามเวลาท้องถิ่น คงคู่เดิมเมื่อปิดแล้วเปิดแอปซ้ำในวันเดียวกัน รองรับปุ่ม **อ่านบทความถัดไป ›** และ **แผนถัดไป ›** บนการ์ด "บทความและแผนวันนี้" โดยคงคำแนะนำปรับแผนอัตโนมัติ (Adaptive Recommendation) ไว้ครบและไม่บวก XP เพิ่มสำหรับแผน
  - บันทึก `remainingIds` และ ID ประจำวันลงเครื่องและในไฟล์สำรอง JSON พร้อมรับมือ ID ที่ไม่รู้จักหรือ ID ใหม่ในอนาคตโดยไม่พังและไม่รีเซ็ตถุงสุ่ม ทดสอบด้วย fake clock และ seeded PRNG (`test/dailyShuffleBag.test.ts`)
  - *EN:* Added `src/core/engine/dailyContentEngine.ts` with separate no-replacement shuffle bags for articles and daily plans, rollover non-repeat guard, local-day stability across restarts, date-change advancement, **Next Article** and **Next Plan** controls alongside the existing adaptive recommendation (zero XP awarded for plans), backup persistence, resilient unknown/new ID reconciliation, and deterministic fake-clock + seeded-random tests (`test/dailyShuffleBag.test.ts`).

### ปรับปรุงและแก้ไข / Changed & Fixed
- **อัปเดตเวอร์ชัน `0.11.4` (`versionCode 16`):** ขยายชุดทดสอบเป็น **21 ไฟล์ (136 tests)** คงการอัปเกรดทับจาก `0.11.3` (`applicationId`, signing keys, ชื่อไฟล์ APK, ข้อมูลเดิม และไฟล์สำรอง JSON เก่า) ครบถ้วน
  - *EN:* Bumped to `0.11.4` (`versionCode 16`), expanded Vitest coverage to **21 suites (136 tests)**, and maintained full in-place upgrade compatibility from `0.11.3` (same `applicationId`, signing keys, APK filenames, saved state, and legacy backup compatibility).

---

## [v0.11.3] - 2026-12-23

เทียบจากเวอร์ชันก่อนหน้า / Compare: [`v0.11.2...v0.11.3`](https://github.com/PondThiti/Awakened-APP/compare/v0.11.2...v0.11.3)

### เพิ่มใหม่ / Added
- **ปรับขนาดหน้าจอ UI (UI Size — Beta):** เพิ่มตัวเลือก **เล็ก / ปกติ / ใหญ่ / ใหญ่พิเศษ (`0.9 / 1.0 / 1.15 / 1.3`)** ใน **ตั้งค่า → หน้าตา** ผ่าน shared theme tokens (`theme.ui`) ที่ปรับค่าเริ่มต้นตามความกว้างหน้าจอ ป้องกันสระไทยถูกตัดที่ Android Font Scale 1.3 และบังคับขนาดปุ่มกด ≥ 48dp เสมอ พร้อมบันทึกข้ามการเปิดแอปและไฟล์สำรอง JSON (`test/uiScale.test.ts`)
  - *EN:* Added **Small / Normal / Large / Extra Large (`0.9 / 1.0 / 1.15 / 1.3`)** UI sizing under **Settings → Appearance** (`Beta`) driven by shared `theme.ui` tokens with width-adaptive default, Thai vowel-safe line heights at Android font scale 1.3, guaranteed ≥ 48dp touch targets, and backup persistence (`test/uiScale.test.ts`).
- **ธีมเต็มแอปสำหรับโหมดระบบ & หน้าต่าง NOTIFICATION / STATUS แบบโฮโลแกรม (System Mode — Beta):**
  - เปิด **System Mode** แล้วสลับธีมทั้งแอปเป็นโหมด dark navy + แสงสีฟ้าไซแอน + ขอบขาว-ฟ้าบาง พร้อมบันทึกธีมและสีหลักเดิมไว้และคืนค่าตรงเดิมทันทีเมื่อปิด
  - เพิ่มคอมโพเนนต์ `SystemWindowFrame.tsx` เล่นแอนิเมชัน 3 ขั้น (เส้นแสงวาดแนวนอน → ขยายหน้าต่างแนวตั้ง → แสดงข้อความแบบพิมพ์ทีละตัว และย้อนกลับตอนปิด) เล่นครั้งเดียวต่อการเปิด ไม่มี idle loop และเคารพ `reduceEffects`
  - ปรับหน้าต่าง **NOTIFICATION** (กล่องไอคอน `(!)` + กล่องหัวข้อ + ข้อความกลางหน้าต่าง + ปุ่มตอบรับ/ปฏิเสธ) และหน้าต่าง **STATUS** (เลขเลเวลขนาดใหญ่, JOB, TITLE, แถบแคปซูล HP/MP, วงล้อ FATIGUE แบบ **Beta** ที่คำนวณจากข้อมูลจริงของผู้เล่น และกริดค่าสถานะพร้อมไอคอน + แรงค์รายค่าสถานะ)
  - *EN:* Upgraded **System Mode** (`Beta`) into a full-app dark-navy + electric-cyan holographic theme that snapshots and restores the user's previous theme and custom accent on toggle-off; introduced `SystemWindowFrame.tsx` with a once-per-open 3-stage open/reverse-close animation (respecting `reduceEffects`, zero idle loops); redesigned **NOTIFICATION** and **STATUS** windows with boxed `(!)`/title headers, pill-capsule HP/MP bars, segmented Fatigue wheel (`Beta`, deterministically derived from real player logs), and icon-equipped stat rows.
- **แรงค์และเพดานรายค่าสถานะ STR / VIT / INT / WIL:** เพิ่มตาราง `stat_cap: 999` และ `stat_ranks` (`E 0-150`, `D 151-300`, `C 301-450`, `B 451-600`, `A 601-750`, `S 751-899`, `S+ 900-999`) ใน `assets/config/xp_config.json` และ `src/core/engine/statRankEngine.ts` แสดงแรงค์ ค่า/เป้าหมายถัดไป และแถบความคืบหน้าใน Profile และ System Status พร้อมจำกัดเพดานที่ 999 ทุกจุดที่ปรับ `playerStats` โดยไม่ลดค่าเดิมที่ ≤ 999 และแยกอิสระจากระบบ Player Rank `E..SS` / `M` (`test/statRanks.test.ts`)
  - *EN:* Added `stat_cap: 999` and `stat_ranks` (`E 0-150` through `S+ 900-999`) in `assets/config/xp_config.json` and `statRankEngine.ts`, clamped every `playerStats` mutation at 999 (never lowering existing values ≤ 999), displayed per-stat rank, progress bar, and next threshold in Profile and System Status, and verified boundaries `150/151`, `899/900`, `999/1000` in `test/statRanks.test.ts` (independent from Player Rank).

### ปรับปรุงและแก้ไข / Changed & Fixed
- **จัดระเบียบหน้าแรกและทุกหน้าจอให้โฟกัสชัดเจนขึ้น (Decluttered UI):**
  - ปรับ `HomeScreen.tsx` และ `AppShell.tsx` ให้มีหัวกระชับเพียงจุดเดียว (ตัวละคร ชื่อ เลเวล แรงค์ แถบ XP แสดงแต่ละค่าครั้งเดียว), ย้ายปุ่มวันพัก/โหมดเบา/ลาพัก/โล่กันโทษ ตัวกรองค่าสถานะ และการปรับแต่งการ์ดเข้าชีต **เพิ่มเติม (More)**, ดัน **เควสต์วันนี้** พร้อมปุ่มหลักขึ้นมาเห็นทันทีบนหน้าจอ 360×800dp โดยไม่ต้องเลื่อน, และพับการ์ดรอง (น้ำดื่ม สถิติ ค่าสถานะ คำแนะนำ) ไว้ด้านล่าง
  - ใช้หลักการเดียวกัน (จุดโฟกัสเดียว ปุ่มหลักชัดเจน รายละเอียดกดดูเพิ่มได้) กับหน้า Track, Train, Journey, Profile และ Settings โดยคงฟังก์ชันทั้งหมดครบถ้วน
  - *EN:* Decluttered `HomeScreen.tsx`, `AppShell.tsx`, Track, Train, Journey, Profile, and Settings with a compact single-fact header, consolidated Rest/Light/Vacation/Shield + Stat Filter + Customize into a **More** sheet, surfaced **Today's Quests** above the fold on 360×800dp screens, and collapsed secondary cards below without removing any functionality.
- **ค้นหาอาหารแสดงเฉพาะชื่ออาหาร (ไม่แสดงชื่อร้านหรือแบรนด์):** ถอดการแสดง `brand` ออกจากผลค้นหา ฟอร์มตรวจสอบ และชื่ออาหารที่บันทึกใน `TrackScreen.tsx` และ `onlineFoodService.ts`, ลบชื่อแบรนด์ออกจากชื่อแสดงผล 18 รายการใน `assets/config/thai_foods.json` (คง ID เดิมทั้ง 236 รายการ คงวงเล็บขนาด/ส่วนประกอบ เก็บชื่อแบรนด์ไว้เฉพาะใน `keywords` สำหรับค้นหา และคงแหล่งที่มาของข้อมูล)
  - *EN:* Removed shop/brand names from food search results, review form, and saved entry names in `TrackScreen.tsx` and `onlineFoodService.ts`, and cleaned 18 brand display suffixes in `assets/config/thai_foods.json` while preserving all 236 IDs, descriptive parentheses, hidden search keywords, and data-source attribution.
- **ทำความสะอาด Repository & เวอร์ชัน `0.11.3` (`versionCode 15`):** ถอดไฟล์ที่ไม่จำเป็นต่อการพัฒนาออกจาก Git ด้วย `git rm --cached` (`.brud/`, `Awakened.icon.zip`, `assets/Awakened.icon/`, `topic/achievements.json`, `assets/favicon.png`), อัปเดต `.gitignore` (รวม `docs/ref/`), แก้ลิงก์เสียใน `README.md`, ขยายชุดทดสอบเป็น **18 ไฟล์ (124 tests)** และคงการอัปเกรดทับจาก `0.11.2` (`applicationId`, signing keys, ชื่อไฟล์ APK, ข้อมูลผู้ใช้ และการนำเข้า JSON) ครบถ้วน
  - *EN:* Untracked non-essential local files via `git rm --cached`, updated `.gitignore`, fixed broken README link, expanded Vitest coverage to **18 suites (124 tests)**, and bumped to `0.11.3` (`versionCode 15`) with full in-place upgrade compatibility from `0.11.2`.

---

## [v0.11.2] - 2026-12-23

เทียบจากเวอร์ชันก่อนหน้า / Compare: [`v0.11.1...v0.11.2`](https://github.com/PondThiti/Awakened-APP/compare/v0.11.1...v0.11.2)

### เพิ่มใหม่ / Added
- **ฐานข้อมูลอาหารไทยออฟไลน์ (236 รายการ) & ค้นหาเพิ่มเติมออนไลน์แบบเลือกกดเอง:**
  - ขยาย `assets/config/thai_foods.json` จาก 18 รายการเป็น **236 รายการ** (คง schema และ ID เดิมทั้ง 18 รายการครบถ้วน พร้อม `serving`, `source`, `source_url` ทุกรายการ) โดยใช้ค่าโภชนาการจริงจาก **USDA FoodData Central (CC0)** และ **Open Food Facts (ODbL)** พร้อมป้าย "ค่าประมาณ", กรองหมวดหมู่, ค้นหาไทย/อังกฤษ/คำค้น และปรับจำนวนหน่วยบริโภคได้อิสระ
  - เพิ่มบริการ `src/services/thaiFoodService.ts` และ `src/services/onlineFoodService.ts` สำหรับปุ่ม **"ค้นหาเพิ่มเติมออนไลน์"** (Open Food Facts Search-a-licious, ไลเซนส์ ODbL) ที่ทำงานเฉพาะเมื่อผู้ใช้กดเอง แสดง **"ไม่มีข้อมูล"** สำหรับค่าที่ขาด (ไม่เติมเป็น 0) ให้ตรวจสอบก่อนบันทึก และเก็บแคชใช้ออฟไลน์ได้ พร้อมลิงก์อ้างอิง INMU Thai FCD และอัปเดต `CREDITS.md`
  - *EN:* Expanded offline `assets/config/thai_foods.json` to **236 items** (preserving all 18 legacy IDs with `serving`, `source`, `source_url` from USDA FoodData Central CC0 and Open Food Facts ODbL), added category filtering and flexible serving scaling, and added opt-in Open Food Facts online search with ODbL attribution, null-safe "No data" display, review-before-save, and offline caching.
- **ปุ่มลัด "บันทึก / Log" บนการ์ดเควสต์:** เควสต์ที่อิงจากบันทึกจริง (น้ำ อาหาร ออกกำลังกาย โฟกัส ไดอารี อารมณ์ วันพัก/ยืดเหยียด) แสดงความคืบหน้าและปุ่มลัดไปยังหน้าบันทึกที่ตรงหมวดหมู่โดยตรง
  - *EN:* Added progress bar + direct **"Log / บันทึก"** shortcut button on log-backed quests routing straight to the matching screen and sub-tab.

### ปรับปรุงและแก้ไข / Changed & Fixed
- **แก้ปัญหาการเลื่อนกระตุกและประสิทธิภาพ UI:**
  - เปลี่ยน `AnimatedProgressBar` และ `AnimatedBarColumn` ให้ใช้ `useNativeDriver: true` แทน layout animation และยกเลิก `Animated.loop` ต่อเนื่องที่เคยรันพร้อมกันสูงสุด 199 ตัวใน Trophy Room รวมถึงถอด `AnimatedPulseView` ที่รันค้างบน Header/FAB
  - แยก 1s timer ของ Emergency Quest ออกจาก `AppShell`, หยุด 1s `setInterval` ใน `TrainScreen` เมื่อไม่ได้จับเวลา, memoize `theme`, `hudTokens`, `AwakenedContextValue` + action refs และใช้ debounce persistence พร้อม flush ทันทีเมื่อแอปเข้าสู่พื้นหลัง (`AppState`)
  - เปลี่ยนการคำนวณกราฟ 7 วัน (`HomeScreen`, `TrackScreen`, `TrainScreen`) และปฏิทิน 42 ช่อง (`JourneyScreen`) เป็น `O(N)` single-pass / `Set` lookup และเปลี่ยน Trophy Room 199 เหรียญ (`ProfileScreen`), คลังอาหาร 236 รายการ และ Timeline (`TrackScreen`) เป็น virtualized `FlatList`
  - *EN:* Refactored `AnimatedProgressBar`/`AnimatedBarColumn` to native-driver transforms with zero idle shimmer loops, removed always-on Header/FAB pulse loops and idle 1s timers, debounced AsyncStorage writes with guaranteed `AppState` background flush, tightened `useMemo` slices & context stability, pre-indexed 7-day charts and 42-cell calendar lookups, and virtualized Trophy Room, Thai Food DB, and Activity Timeline via `FlatList`.
- **บังคับเควสต์ที่ต้องบันทึกจริงไม่ให้ติ๊กข้ามได้:** ปิดช่องโหว่ `template.micro` ใน `HomeScreen.tsx`, บังคับตรวจ `metric === 'manual'` ใน `questEngine.ts` (`applyManualDailyQuestCompletion`, `applyPersonalQuestCompletion`), `repository.tsx` และ `AwakenedQuestsWidgetProvider.kt` (วิดเจ็ตเปิดหน้าบันทึกแทนการติ๊กจบเควสต์สำหรับเควสต์ที่อิงบันทึก)
  - *EN:* Closed the manual-completion hole for tracked micro quests across `HomeScreen.tsx`, `questEngine.ts`, `repository.tsx`, and `AwakenedQuestsWidgetProvider.kt`; genuinely manual quests retain their Done button and already-completed quests remain completed.
- **จัดระเบียบปุ่มทั่วแอป:** ปรับความสูงขั้นต่ำของปุ่มกดหลัก/รอง/ชิปให้มีพื้นที่สัมผัส ≥ 48dp และระยะห่างชัดเจน โดยเฉพาะปุ่มบนการ์ดเควสต์ พร้อมรองรับข้อความไทย/อังกฤษที่ขนาดฟอนต์ระบบใหญ่โดยไม่ถูกตัด
  - *EN:* Standardized button spacing, hierarchy, and ≥ 48dp touch targets across Home, Track, Train, Journey, Profile, and Settings with large-font TH/EN wrapping.
- **เวอร์ชันและการอัปเกรดจาก `0.11.1`:** อัปเดตเป็น `0.11.2` (`versionCode 14`) คงชื่อไฟล์ APK (`Awakened-v0.11.2-android-debug.apk`, `Awakened-v0.11.2-release-key.apk`, `SHA256SUMS.txt`), `applicationId` และ signing keys เดิมครบถ้วน

### ถอดออก / Removed
- **ถอดการตั้งค่า "สายไฟล์อัปเดต / Update Build Channel":** เหลือรายการ **"อัปเดตแอป"** เดียวในหน้าตั้งค่า โดยเลือกไฟล์ APK ให้ตรงกับลายเซ็นของแอปในเครื่องโดยอัตโนมัติ และละเว้นค่า `updateBuildVariant` เก่า (`debug`/`release`) ในข้อมูลเดิมหรือไฟล์สำรองอย่างปลอดภัย
  - *EN:* Removed the Update Build Channel setting row, variant picker UI, and unused strings; updates now always auto-match the installed app signature while safely ignoring legacy `updateBuildVariant` values.
- **ถอดฟีเจอร์ "สแกนรูปอาหาร / Food Scanner":** ลบ `src/services/foodScannerService.ts`, สิทธิ์ `CAMERA`, แพ็กเกจ `expo-image-picker` และเมธอด `pickImage` ฝั่ง Android Native (คงการบันทึกอาหารด้วยตนเอง ประวัติอาหารเดิม และการเลือกรูปโปรไฟล์ `pickProfileImage` ไว้ครบถ้วน)
  - *EN:* Removed food photo scanning UI/flow, `foodScannerService.ts`, `expo-image-picker`, `CAMERA` permission, and native `pickImage` while preserving manual food logging, meal history, and profile avatar selection.

---

## [v0.11.1] - 2026-12-20

เทียบจากเวอร์ชันก่อนหน้า / Compare: [`v0.11.0...v0.11.1`](https://github.com/PondThiti/Awakened-APP/compare/v0.11.0...v0.11.1)

> **การอัปเกรด / Upgrade Note:**
> - **ไฟล์หลัก (`Awakened-v0.11.1-android-debug.apk` — Debug `debug.keystore` v2):** ติดตั้งทับ `v0.10.9` หรือบิลด์สาย debug เดิมได้ทันทีโดย**ไม่ต้องถอนการติดตั้ง**
> - **ไฟล์สายคีย์ส่วนตัว (`Awakened-v0.11.1-release-key.apk` — Release Key v3):** ติดตั้งทับ `v0.11.0` สาย Release Key ได้โดยตรงโดยไม่ต้องลบแอป
> - **ในแอป:** สามารถเลือกสายไฟล์ (`อัตโนมัติ` / `Debug (หลัก)` / `Release Key`) และเลือกไฟล์ APK ได้โดยตรงที่ **ตั้งค่า → อัปเดตแอป** พร้อมตรวจจับลายเซ็นเครื่องและตรวจ SHA-256 ทุกไฟล์
> - *EN:* **`Awakened-v0.11.1-android-debug.apk`** (Primary, `debug.keystore` v2) upgrades `v0.10.9`/debug builds in-place without uninstalling; **`Awakened-v0.11.1-release-key.apk`** (Private Release Key v3) upgrades `v0.11.0` release builds in-place. You can also choose your preferred build channel (`Auto` / `Debug (Primary)` / `Release Key`) and APK package directly inside **Settings → App Updates**.

### เพิ่มใหม่ / Added
- **หน้าต่างเปิดใช้งานโหมดระบบ (System Activation Popup — Section 4.1):**
  - ขยาย `SystemEventModal` และ `systemModeEngine` รองรับเหตุการณ์ชนิด `system_init` แสดงหน้าต่างกึ่งกลางระบุ `SYSTEM INITIALIZED` พร้อมแรงค์และเลเวลปัจจุบันของผู้เล่น ปุ่ม **ยืนยัน (Confirm)** และ **ข้าม (Skip)** แอนิเมชันพิมพ์ทีละตัว การตั้งค่าเสียง/สั่นแยกอิสระ การรองรับโหมดลดแอนิเมชัน (`reduceEffects`) การป้องกันเหตุการณ์เปิดใช้งานซ้ำ และการเลื่อนการแสดงผลเมื่อหน้าจอนาฬิกาปลุกกำลังทำงานอยู่
  - *EN:* Extended `SystemEventModal` and `systemModeEngine` with a dedicated `system_init` centered HUD popup displaying `SYSTEM INITIALIZED`, current Player Rank & Level, Confirm and Skip actions, typewriter animation, independent sound & haptic toggles, reduced-motion support, duplicate activation prevention, and alarm-screen conflict deferral.
- **ระบบจัดการเหตุการณ์แบบครบวงจร (System Event Management — Section 4.2):**
  - เพิ่มการจัดลำดับความสำคัญ (`critical / high / normal / low`), การตัดเหตุการณ์ซ้ำด้วย `id` + `dedupeKey` + ช่วงคูลดาวน์ข้ามการเปิดแอปใหม่, การหมดอายุ (`expiresAtMs`) พร้อมเก็บเข้าประวัติอัตโนมัติ, ประวัติเหตุการณ์แบบจำกัดขนาด (`systemEventHistory`, สูงสุด 100 รายการ), การบันทึกคิว/ประวัติ/การตั้งค่าลงเครื่อง (`schemaVersion: 2` พร้อมตัวไมเกรต `src/data/migrations.ts` ที่รักษาข้อมูลเดิมและรองรับไฟล์สำรอง JSON เก่า-ใหม่), ช่วงเวลางดรบกวน (`quietHours`), การผูกเสียงตามชนิดเหตุการณ์ (`soundMapping`) และการซิงก์สถานะนาฬิกาปลุกจาก Android Native (`AwakenedAlarmStateChanged`) ผ่าน `scheduler.ts` ตัวเดียว
  - *EN:* Extended the existing System Event Queue with priority ordering (`critical / high / normal / low`), ID + `dedupeKey` + cooldown deduplication across restarts, TTL expiration pruning, bounded persisted event history (`systemEventHistory`, max 100), migration-safe Schema v2 persistence (`src/data/migrations.ts`, preserving legacy v1 data & JSON backups), display preferences + Quiet Hours, per-kind sound mapping, and native Android alarm-state conflict prevention via the existing central `scheduler.ts`.

- **ตัวเลือกสายไฟล์ติดตั้งในแอป (In-App Build Variant Selector & Primary Debug APK):**
  - เพิ่มการตรวจจับลายเซ็นแอปที่ติดตั้งอยู่ในเครื่องฝั่ง Android Native (`AwakenedAppUpdater.getInstalledSigningInfo`), เพิ่มตัวเลือกสายอัปเดต (`อัตโนมัติ` / `Debug (หลัก)` / `Release Key`) ใน `SettingsScreen` และ `AppUpdateModal`, แสดงรายการแพ็กเกจ APK ทั้งหมดของรุ่นพร้อมสถานะความเข้ากันได้กับลายเซ็นเครื่องและการตรวจ SHA-256 แยกรายไฟล์ และปรับ `build-apk.ps1` ให้สร้างทั้ง **`Awakened-v0.11.1-android-debug.apk`** (ไฟล์หลัก) และ **`Awakened-v0.11.1-release-key.apk`** พร้อม `SHA256SUMS.txt`
  - *EN:* Added native Android signing-key detection (`AwakenedAppUpdater.getInstalledSigningInfo`), an in-app build channel selector (`Auto` / `Debug (Primary)` / `Release Key`) and per-APK package picker in `SettingsScreen` and `AppUpdateModal` with device-key compatibility hints and per-file SHA-256 verification, and updated `build-apk.ps1` to emit both **`Awakened-v0.11.1-android-debug.apk`** (primary) and **`Awakened-v0.11.1-release-key.apk`** in `SHA256SUMS.txt`.

### แก้ไขและทดสอบอัตโนมัติ / Changed & Verified
- อัปเดตเวอร์ชันเป็น `0.11.1` (`versionCode 13`) พร้อมเปลี่ยน fallback `User-Agent` ของ `AwakenedNativeModule.kt` ให้ดึงจาก `BuildConfig.VERSION_NAME` เพื่อป้องกันเลขเวอร์ชันคลาดเคลื่อน
- ขยายชุดทดสอบ Vitest เป็น **14 ไฟล์ (102 tests)** ครอบคลุม System Activation Popup, priority/dedupe/expiration/history, Quiet Hours, sound mapping, alarm-conflict deferral, Schema v1→v2 migration, Backup/Restore, ตัวเลือกสายไฟล์ Debug/Release Key ในตัวอัปเดต และความสอดคล้องของเลขเวอร์ชันทุกจุด
- *EN:* Bumped version to `0.11.1` (`versionCode 13`), switched native updater fallback version to `BuildConfig.VERSION_NAME`, and expanded Vitest coverage to **14 suites (102 tests)** covering System Activation Popup, event priority/dedupe/expiration/history, Quiet Hours, sound mapping, alarm-conflict deferral, Schema v1→v2 migration, JSON Backup/Restore, multi-variant Debug/Release Key in-app updater selection, and cross-file version parity.

---

## [v0.11.0] - 2026-12-16

เทียบจากเวอร์ชันก่อนหน้า / Compare: [`v0.10.9...v0.11.0`](https://github.com/PondThiti/Awakened-APP/compare/v0.10.9...v0.11.0)

### ⚠️ สำคัญ: ผู้ใช้ `v0.10.9` หรือเก่ากว่าต้องถอนการติดตั้งแอปเดิมก่อน / Important Upgrade Notice (Uninstall Old App First)
- **ไทย:** ตั้งแต่ `v0.11.0` เป็นต้นไป Release APK เปลี่ยนไปเซ็นด้วย **Release Keystore ส่วนตัวใหม่** (แทน `debug.keystore` สาธารณะเดิม) เพื่อความปลอดภัยและรองรับระบบอัปเดตในแอป ผู้ใช้เวอร์ชันเก่าต้อง **สำรองข้อมูล (โปรไฟล์ → ตั้งค่า → ข้อมูลและการสำรอง → ส่งออกข้อมูล Export JSON)** → **ถอนการติดตั้งแอปเดิมออกก่อน** → ติดตั้ง `Awakened-v0.11.0-android.apk` → แล้ว **นำเข้าข้อมูล JSON กู้คืน** *(หากเคยเปิดล็อกแอป ให้ตั้งรหัส PIN ใหม่อีกครั้ง)* หลังจากนี้เวอร์ชัน `v0.11.1+` จะสามารถอัปเดตทับได้โดยตรงครับ
- **English:** Release builds starting with `v0.11.0` are now signed with a new private release keystore (replacing the old public `debug.keystore`). Users upgrading from `v0.10.9` or older **must back up their data first (`Profile → Settings → Data & Backup → Export JSON`), uninstall the old app, install `Awakened-v0.11.0-android.apk`, and restore via Import JSON** *(re-enable App Lock PIN if previously configured)*. Future updates (`v0.11.1+`) will install in-place via the in-app updater.

### เพิ่มใหม่ / Added
- **รวมศูนย์ภาษาไทย/อังกฤษ (Centralized TH/EN Localization):**
  - ย้ายข้อความ `isTh ?` ทั้งหมดจากคอมโพเนนต์ฝั่ง TypeScript เข้า `src/l10n/translations.ts` และย้ายข้อความฝั่ง Android Kotlin เข้า `values/awakened_strings.xml` + `values-th/awakened_strings.xml` พร้อมชุดทดสอบตรวจความครบตรงกันของคีย์ ตัวแปร และการสะกดคำ (`test/localization.test.ts`).
  - *EN:* Centralized all TypeScript UI strings into `src/l10n/translations.ts` and Android Kotlin strings into `awakened_strings.xml` (`values/` and `values-th/`) with automated key, placeholder, and Thai spelling parity tests.
- **หน้าตั้งค่าใหม่แบบ 5 หมวดกระชับ (Modular 5-Group Settings Screen):**
  - แยก Settings ออกจาก `ProfileScreen.tsx` ไปที่ `src/features/settings/` จัดกลุ่มเป็น **หน้าตา / การแจ้งเตือน / ความปลอดภัย / ข้อมูล / เกี่ยวกับและอัปเดต** แถวละ 1 หน้าที่พร้อมปุ่ม `(i)` คงคำเตือนยืนยันก่อนลบ/เขียนทับข้อมูล และคง deep-link จากวิดเจ็ตครบถ้วน.
  - *EN:* Extracted Settings out of `ProfileScreen.tsx` into 5 clean groups (`Appearance / Notifications / Security / Data / About & Updates`) with compact rows, `(i)` info popups, destructive confirmation modals, and full widget deep-link support.
- **ตัวละครต้นฉบับ 6 ตัวและธีมประจำตัวละคร (6 Original Companions & Character Themes):**
  - เพิ่ม 6 ตัวละคร (**Inky, Mochi, Sprout, Nyx, Volt, Ember**) ครบ 6 อารมณ์ พัฒนาร่างตาม Rank `E → M` พร้อมบทพูด TH/EN, ธีม Light/Dark + ลวดลายพื้นหลังประจำตัวละครผ่าน WCAG 2.1 AA และสคริปต์สร้าง Android VectorDrawables จากต้นแบบ SVG กลาง (`npm run sync:characters`).
  - *EN:* Added 6 original SVG companions (`Inky`, `Mochi`, `Sprout`, `Nyx`, `Volt`, `Ember`) with 6 moods, rank evolutions, TH/EN voice lines, Light/Dark themes with character motifs audited for WCAG 2.1 AA, and a single-source SVG-to-Android VectorDrawable generator.
- **สีหลักปรับเองได้ (Custom Accent Color Picker):**
  - เพิ่มตัวเลือกสีแบบแถบเฉดสี/โทน + ช่องกรอก HEX พร้อมพรีวิว WCAG AA สดและปุ่มคืนค่าสีตัวละคร ซิงก์ไปทั้งแอป, วิดเจ็ตทุกตัว, หน้าจอปลุก และสีแจ้งเตือน.
  - *EN:* Added Hue/Tone sliders + HEX accent color picker with live WCAG AA preview and reset-to-character button, synced across the app, Android widgets, alarm screen, and notifications.
- **ตัวละครบนหน้าจอปลุก แจ้งเตือน และวิดเจ็ตตัวละคร 2×2 / 4×2 (Companion Alarm, Notifications & Widgets):**
  - ปรับ `AwakenedAlarmActivity` ให้แสดงตัวละครขยับได้พร้อมคำพูดตามบุคลิกและปุ่มปิด/เลื่อนขนาดใหญ่, แสดงรูป/คำพูดตัวละครในการแจ้งเตือน และเพิ่มวิดเจ็ตตัวละครบนหน้าโฮมขนาด **2×2** และ **4×2** ที่อารมณ์เปลี่ยนตามความคืบหน้าเควสต์/วันพัก.
  - *EN:* Animated the active companion with personality voice lines on `AwakenedAlarmActivity`, added companion avatars/copy to notifications, and added 2×2 and 4×2 Android Companion Widgets reflecting daily quest progress.
- **ไอคอนแอป 6 แบบ (Adaptive + Monochrome App Icons):**
  - เพิ่ม Adaptive Icon + Monochrome สำหรับ Android 13+ ทั้ง 6 ตัวละครจาก SVG ต้นแบบเดียว และระบบสลับไอคอนด้วย `activity-alias` (`AwakenedIconSwitcher.kt`) ตามตัวละครที่เลือกโดยไม่ทำให้แอปเด้งหรือวิดเจ็ต/deep-link พัง.
  - *EN:* Added 6 character Adaptive + Android 13+ Monochrome launcher icons switched safely via `<activity-alias>` without breaking widgets or deep links.
- **System Mode (แนวหน้าต่างระบบ RPG — ค่าเริ่มต้นปิด):**
  - หน้าต่างโปร่งแสงขอบเรืองแสง ข้อความพิมพ์ทีละตัว เสียง/สั่น คิวเหตุการณ์และปุ่มกดข้าม เด้งครบ 6 เหตุการณ์ พร้อมหน้าต่างสถานะ `STR/VIT/INT/WIL` ฉายา และเควสต์ฉุกเฉินจับเวลา (ใช้ engine เดิม ไม่เพิ่มบทลงโทษ วันพักยังใช้ได้ นอกแอปใช้แจ้งเตือนปกติ).
  - *EN:* Added optional RPG-style translucent glowing System Mode HUD (off by default) with typewriter animation, sound/haptics, event queue + skip, `STR/VIT/INT/WIL` status window, titles, and timed Emergency Quests without increasing penalties or overriding rest days.
- **ระบบอัปเดตในแอปผ่าน GitHub Releases + เซ็น Release ด้วย Keystore ส่วนตัว (In-App GitHub Updater & Private Signing):**
  - เปลี่ยน `android/app/build.gradle` ให้บังคับใช้ Release Keystore ส่วนตัวที่ไม่อยู่ใน git (`keystore.properties` / `AWAKENED_UPLOAD_*`) พร้อม `keystore.properties.example`.
  - เพิ่มระบบเช็ก GitHub Releases ล่าสุดอัตโนมัติไม่เกินวันละครั้ง (ปิดได้) + ปุ่มเช็กเอง, แสดง changelog สั้น ๆ, ดาวน์โหลดพร้อมแถบความคืบหน้า (`AwakenedAppUpdater.kt`), ตรวจ **SHA-256** กับ `SHA256SUMS.txt` ทั้งตอนโหลดและก่อนเปิดตัวติดตั้งผ่าน `AwakenedUpdateFileProvider`, จัดการสิทธิ์ติดตั้ง/ออฟไลน์/rate limit และไม่มี GitHub token ฝังในแอป.
  - *EN:* Switched release signing to a required gitignored private keystore and added a token-free GitHub Releases in-app updater with max-daily auto-check (toggleable), progress bar download, mandatory SHA-256 verification against `SHA256SUMS.txt`, FileProvider installer handoff, and offline/rate-limit/permission handling.

### แก้ไข / Changed & Fixed
- เปิด autolinking สำหรับ `react-native-svg` (`SvgPackage`) ใน `android/autolink-config.js` เพื่อให้คอมโพเนนต์ SVG ของตัวละครและพื้นหลังทำงานได้สมบูรณ์บน Android โดยไม่เด้งตอนเปิดแอป พร้อมเพิ่มชุดทดสอบ `test/androidLinking.test.ts` ป้องกันการลืมลิงก์ Native Module.
- ปรับ `isAllowedGitHubDownloadUrl()` ใน `src/services/appUpdater.ts` ให้ตรวจ HTTPS/host ด้วยตัวแยกวิเคราะห์ที่ทำงานได้บน React Native Hermes (ไม่พึ่ง `URL.protocol`/`URL.hostname` ที่ไม่ได้รองรับใน RN URL polyfill).
- อัปเดต `README.md` (ไทย/อังกฤษ) ให้สะท้อนฟีเจอร์ v0.11.0, รายการสิทธิ์ Android ครบทุกสิทธิ์, คำอธิบายเรื่องออฟไลน์ที่ตรงความจริง (อินเทอร์เน็ตใช้เฉพาะเช็ก/โหลดอัปเดตผ่าน GitHub Releases), วิธี build ด้วย private keystore และขั้นตอนสำรอง–ถอนการติดตั้ง–กู้คืนข้อมูลก่อนอัปเกรด.
- อัปเดต `build-apk.ps1` ให้ตรวจสอบลายเซ็น APK ด้วย `apksigner` (ปฏิเสธการส่งออกหากเซ็นด้วย `debug.keystore`), ส่งออกชื่อ `Awakened-v0.11.0-android.apk` พร้อมสร้าง `SHA256SUMS.txt` อัตโนมัติ.
- *EN:* Re-enabled Android native autolinking for `react-native-svg` (`SvgPackage`) in `android/autolink-config.js` to fix crash-on-launch when rendering SVG companions/backdrops, added `test/androidLinking.test.ts` guard, made `isAllowedGitHubDownloadUrl()` safe under React Native's URL polyfill, updated bilingual `README.md`, and enforced private release signature verification + `SHA256SUMS.txt` generation in `build-apk.ps1`.

### ทดสอบอัตโนมัติ / Automated Verification
- ขยายชุดทดสอบ Vitest จาก 5 ไฟล์ (53 tests) เป็น **14 ไฟล์ (95 tests)** ครอบคลุมทุกเฟสตั้งแต่เฟส 1–8 และตัวตรวจการลิงก์ Native Module ฝั่ง Android.
- *EN:* Expanded Vitest coverage from 5 suites (53 tests) to **14 suites (95 tests)** covering all Phase 1–8 modules, security invariants, and Android native autolinking parity.

---

## [v0.10.9] - 2026-12-15

เทียบจากเวอร์ชันก่อนหน้า: [`v0.10.8...v0.10.9`](https://github.com/PondThiti/Awakened-APP/compare/v0.10.8...v0.10.9)

### เพิ่มใหม่
- **ซิงก์โทเคนธีมวิดเจ็ตจากศูนย์กลางเดียว (`src/app/theme.ts` & `scripts/sync-widget-tokens.mjs`):**
  - เพิ่ม `getWidgetThemeTokens()`, `WIDGET_METRICS`, และ `auditWidgetThemeContrast()` ใน `src/app/theme.ts` พร้อมสคริปต์ `npm run sync:widget-tokens` ที่สร้าง `res/values/colors.xml` (Light), `res/values-night/colors.xml` (Dark), `res/values/widget_tokens.xml`, InkCard vector drawables (รวม 5 สี Custom Accent ใน Dark Mode) และคัดลอกชุดไอคอนแอปจริง (`assets/icons/png/*.png`) ไปยัง `res/drawable-xxhdpi/ic_widget_*.png` โดยไม่เหลือค่าสี hardcode แยกในวิดเจ็ต
- **ระบบธีมไดนามิก, ขนาดหลายระดับ และ Deep-Link สำหรับวิดเจ็ตทั้ง 5 ตัว (`AwakenedWidgetTheme.kt` + 5 `*WidgetProvider.kt`):**
  - รองรับ Light / Dark / 6 ชุดสี Accent ตามธีมแอปและระบบ อัปเดตวิดเจ็ตทันทีเมื่อเปลี่ยนธีมหรือข้อมูล (พร้อมตัวกรอง payload ซ้ำเพื่อลดการกินแบต)
  - ปรับเลย์เอาต์อัตโนมัติตามขนาดเล็ก / กลาง / ใหญ่ (`getAppWidgetOptions`), แสดงครบ 3 สถานะ (ปกติ / ยังไม่ซิงก์ / โหลดข้อมูลไม่ได้), และรองรับ Deep-Link แตะวิดเจ็ตหรือแต่ละช่องเพื่อเปิดหน้าปลายทางโดยตรง (`Home`, `Train`, `Track`, `Settings → Notifications`, `Trophy Room`)
- **ตัวเลือกเวลาแบบเลื่อนวงล้อกลาง (`src/components/WheelTimePicker.tsx` & `wheelTimePickerUtils.ts`):**
  - วงล้อ ชั่วโมง : นาที (และ AM/PM ในโหมด 12 ชั่วโมง) เลื่อนขึ้นลงด้วยแรงเฉื่อยและ snap เข้ากลางเสมอ พร้อมเอฟเฟกต์จาง/ย่อด้านบน-ล่างด้วย `useNativeDriver: true`, `getItemLayout`, `React.memo` และวนลูปไร้ขอบ (`23 → 00`, `59 → 00`, `12 → 1`)
  - ตรวจจับรูปแบบ 12h / 24h ของเครื่องอัตโนมัติผ่าน Native Android `DateFormat.is24HourFormat` (`AwakenedNativeModule.is24HourFormat`), ให้ Haptic tick แบบนาฬิกาปลุกจริงผ่าน Android `HapticFeedbackConstants.CLOCK_TICK` / `VibrationEffect.EFFECT_TICK` (ไม่เสี่ยง Crash on Launch จาก `ExpoHaptics`), รองรับ TalkBack (`accessibilityRole="adjustable"` ปัดขึ้นลงได้) และแสดงข้อความสรุปเวลานับถอยหลังที่ปลอดภัยต่อการเปลี่ยนเขตเวลา/DST
  - นำ `WheelTimePickerModal` มาใช้ร่วมกันทุกจุดที่ตั้งเวลาในแอป: นาฬิกาปลุกภารกิจ (`ProfileScreen`), เวลาแจ้งเตือนเควสเช้า/เที่ยง/ค่ำ (เปิดให้ปรับเวลาเองได้แล้ว!), และเวลาเข้านอน/ตื่นนอนในแบบสอบถาม Q17 (`OnboardingQuestionnaireScreen`)
- **ชุดทดสอบอัตโนมัติ (`test/wheelTimePicker.test.ts` & ขยาย `test/themeContrast.test.ts`):**
  - เพิ่ม 7 ชุดทดสอบสำหรับแปลง 12h ↔ 24h, วนลูป, กรณีขอบ `00:00`/`12:00`, `minuteStep = 5`, ค่าเริ่มต้นตอนแก้ไข vs สร้างใหม่, สรุปนับถอยหลัง/วันซ้ำ, การเชื่อมต่อ `scheduler` (ยกเลิกของเก่าก่อนเสมอ) และขยาย `themeContrast.test.ts` ตรวจความตรงกัน 1:1 ระหว่าง `theme.ts` กับ XML วิดเจ็ต, WCAG 2.1 AA ทุกชุดสี, ห้าม Mojibake, และตรวจ `includeFontPadding="true"`

### แก้ไข
- **ประหยัดแบตเตอรี่วิดเจ็ต:** เปลี่ยน `updatePeriodMillis` จาก `1800000` (30 นาที) เป็น `0` บนวิดเจ็ตทั้ง 5 ตัว ใช้การอัปเดตแบบ Event-driven จากแอป + เพิ่ม `ACTION_DATE_CHANGED` ใน `AwakenedBootReceiver` เพื่อรีเฟรชข้อมูลรายวันตอนเที่ยงคืนโดยไม่ปลุกเครื่องบ่อยเกินจำเป็น
- **ปรับการแสดงผลภาษาไทยบนวิดเจ็ต:** เปิด `android:includeFontPadding="true"`, ขยายฟอนต์ขั้นต่ำเป็น `11sp` และเพิ่มระยะห่างแนวตั้งใน XML ทั้ง 5 วิดเจ็ตเพื่อป้องกันสระและวรรณยุกต์ภาษาไทยถูกตัด
- **ปรับ `activity_awakened_alarm.xml` และ `alarm_btn_secondary.xml`:** ให้ใช้ `@color/widget_accent` และ `@color/widget_border` เพื่อให้หน้าจอนาฬิกาปลุกอ่านชัดทั้ง Light และ Dark Mode

### แก้บั๊ก
- **แก้ข้อความภาษาไทย/อีโมจิเพี้ยน (Mojibake)** ในไฟล์เลย์เอาต์วิดเจ็ตทั้ง 5 ไฟล์ (`awakened_widget*.xml`) โดยย้ายค่าเริ่มต้นทั้งหมดไปใช้ `@string/widget_default_*` แบบ UTF-8 ที่ถูกต้อง
- **แก้ `TextClock` ในแดชบอร์ดวิดเจ็ต (`awakened_widget.xml`)** ที่เดิมล็อก `format12Hour="HH:mm"` ให้แสดง `h:mm a` ตามการตั้งค่าเครื่องจริง
- **แก้เงื่อนไขซิงก์ `noonReminderTime` ใน `repository.tsx`** ให้ใช้ `!== false` ตรงกับ `scheduler.ts` สำหรับโปรไฟล์ที่อัปเกรดมาจากเวอร์ชันเก่า

---

## [v0.10.8] - 2026-12-15

เทียบจากเวอร์ชันก่อนหน้า: [`v0.10.7...v0.10.8`](https://github.com/PondThiti/Awakened-APP/compare/v0.10.7...v0.10.8)

### เพิ่มใหม่
- **โมดูลจัดตารางกลางเดียว (`src/services/scheduler.ts`):**
  - รวมศูนย์การ `schedule`, `cancel`, `dismissAlarm`, `snoozeAlarm`, `syncAll()` และการตรวจสิทธิ์แจ้งเตือน/นาฬิกาปลุกทั้งหมดไว้ที่เดียว พร้อมรหัสอ้างอิงแบบคงที่ (`alarm:daily`, `alarm:daily:snooze`, `reminder:morning`, `reminder:noon`, `reminder:evening`, `reminder:<type>:<date>`) และแยกชนิด `'alarm' | 'reminder'` ชัดเจน
  - เพิ่ม `AwakenedCentralScheduler.syncAll()` ที่ทำงานแบบ Idempotent + Serialized ป้องกัน React StrictMode / re-render ตั้งเวลาซ้ำ และตัดรายการค้าง (orphan) ที่ปิดไปแล้วออกโดยอัตโนมัติ
- **หน้าจอนาฬิกาปลุกเต็มจอแบบ Single-Instance (`AwakenedAlarmActivity.kt` & `activity_awakened_alarm.xml`):**
  - แสดงบนหน้าจอล็อก (`setShowWhenLocked`, `setTurnScreenOn`, `singleInstance`) พร้อมปุ่ม **ปิดปลุก**, **เลื่อน 10 นาที**, และ **ปิดปลุกและเปิดภารกิจ** โดยไม่เปิดซ้อนหลายหน้าเมื่อแตะแจ้งเตือนซ้ำ
- **การตรวจสิทธิ์ครบตามเวอร์ชัน Android และคู่มือ Doze / แบตเตอรี่ (`ProfileScreen.tsx` & `AwakenedNativeModule.kt`):**
  - ตรวจและอธิบายสิทธิ์ Android 13+ (`POST_NOTIFICATIONS`), Android 12+ (`SCHEDULE_EXACT_ALARM`), Android 14+ (`USE_FULL_SCREEN_INTENT`) และสถานะ Battery Optimization พร้อมปุ่มลัดเปิดหน้าตั้งค่า Android ตรงจุด และรีซิงก์อัตโนมัติเมื่อกลับเข้าแอป
- **ชุดทดสอบอัตโนมัติ (`test/scheduler.test.ts`):**
  - เพิ่ม 8 ชุดทดสอบครอบคลุม Idempotency, การแก้เวลาปลุก (รวมเวลาเที่ยงคืน `00:xx`), การปิดปลุก, การเรียก `syncAll()` ซ้ำ/พร้อมกัน, การกันแจ้งเตือนซ้ำขณะปลุกทำงาน และตัวตรวจสถิตห้ามเรียก API แจ้งเตือนตรงจากหน้าจออื่น

### แก้ไข
- **แยก Channel และระบบเสียงปลุกไม่ให้ซ้อนสองชั้น (`AwakenedScheduler.kt`):**
  - ย้ายแชนเนลปลุกเป็น `awakened_alarm_v4` (`IMPORTANCE_HIGH`, `setSound(null, null)`, `enableVibration(false)`) และลบแชนเนลเก่า (`awakened_alarm`, `awakened_alarm_v2`, `awakened_alarm_v3`) โดยให้ `AwakenedAlarmPlayer` เป็นผู้คุมเสียงปลุก (`USAGE_ALARM`) + การสั่น + `WakeLock` เพียงตัวเดียว
  - ล้างและยกเลิก Reminder รหัสตัวเลขรุ่นเก่า (`1..3`) อัตโนมัติตอนอัปเกรดจาก v0.10.7 เพื่อไม่ให้แจ้งเตือนเก่าค้างเด้งซ้ำ
- **อัปเดต `AndroidManifest.xml` และ `app.json`:**
  - เพิ่ม `USE_FULL_SCREEN_INTENT` (สำหรับหน้าปลุกเต็มจอบน Android 14+), เพิ่ม `WAKE_LOCK` (สำหรับคุม CPU ขณะปลุกใน Doze Mode) และลบ `FOREGROUND_SERVICE` ที่ไม่ได้ใช้งานออก
  - เพิ่ม Action `DISMISS` ใน `AwakenedAlarmReceiver` และเพิ่ม `TIME_SET`, `TIMEZONE_CHANGED`, `SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED` ใน `AwakenedBootReceiver` เพื่อ re-arm เวลาใหม่ทุกครั้งที่เปลี่ยนเขตเวลา/เวลาเครื่อง/สิทธิ์ปลุกแม่นยำ

### แก้บั๊ก
- **แก้เสียงนาฬิกาปลุกดังซ้ำสองชั้น:** ลบเสียงบน Notification Channel + `FLAG_INSISTENT` ที่เดิมเล่นซ้อนกับ `AwakenedAlarmPlayer`
- **แก้แจ้งเตือนค้างและเสียงไม่หยุดหลังปัดทิ้ง/ปิดปลุก:** เพิ่มปุ่ม `Dismiss` + `deleteIntent` บนแจ้งเตือนปลุก และเคลียร์ทั้งเสียง สั่น WakeLock แจ้งเตือน และ Snooze ทันทีเมื่อปิดหรือแก้เวลาปลุก
- **แก้บั๊กเปิดแอปแล้วฆ่าเสียงปลุกทันที (`MainActivity.onStart`):** เปลี่ยนเป็นติดตามสถานะ foreground และพากลับไปหน้า `AwakenedAlarmActivity` หากปลุกกำลังดังอยู่
- **แก้บั๊กตั้งเวลาเที่ยงคืน (`00:xx`) แล้วถูกปัดเป็น `07:00`/`08:00`:** แทนที่ `h || 7` ด้วย `parseTimeHHMM()` ที่รองรับเลข `0` อย่างถูกต้อง
- **แก้แจ้งเตือนธรรมดาและปลุกเด้งชนกันในนาทีเดียวกัน:** ระงับการแจ้งเตือนธรรมดาอัตโนมัติเมื่อเวลาตรงกับนาฬิกาปลุกหรือขณะหน้าปลุกกำลังแสดงอยู่
- **แก้ปุ่มเปิด/ปิดแจ้งเตือนเช้า-เที่ยง-เย็นแสดงสถานะคลาดเคลื่อน** และแก้ตัวทดสอบเสียงปลุกค้างสถานะเมื่อครบ 15 วินาทีหรือปิดหน้าต่าง

---

## [v0.10.7] - 2026-12-15

เทียบจากเวอร์ชันก่อนหน้า: [`0.10.6...v0.10.7`](https://github.com/PondThiti/Awakened-APP/compare/0.10.6...v0.10.7)

### เพิ่มใหม่
- **ระบบธีมกลางและตัวเลือกสี Accent 6 ชุดสี (`ThemeContext` & `src/app/theme.ts`):**
  - นิยาม Semantic Tokens แบบครบคู่ `surface` / `on-*` ทั้ง Light Mode และ Dark Mode พร้อมเปลี่ยนธีมและสี Accent ได้ทันทีทุกหน้าโดยไม่ต้องรีสตาร์ทแอป
  - เพิ่มตัวเลือกสี Accent 6 ชุดสีในหน้า `โปรไฟล์ > การตั้งค่า` พร้อมฟังก์ชันคำนวณ WCAG 2.1 contrast อัตโนมัติ (`getRelativeLuminance`, `compositeOver`, `getContrastRatio`, `onColorFor`, `ensureContrast`, `resolveDynamicSurface`, `auditThemeContrast`)
- **ความปลอดภัย PIN และระบบสำรองข้อมูล JSON:**
  - เพิ่ม Native CSPRNG (`SecureRandom`) ใน `AwakenedNativeModule.kt` (`getRandomBytesHex`) เชื่อมต่อผ่าน `nativeBridge.ts` เพื่อสร้าง Salt และรหัสกู้คืนแบบสุ่มปลอดภัย (Zero Modulo Bias)
  - อัปเกรดการแฮชรหัส PIN เป็น **PBKDF2-HMAC-SHA256** (10,000 รอบ) พร้อมการเปรียบเทียบแบบ Constant-time (ยังคงรองรับการยืนยันแฮช v1 เดิมแบบ backward-compatible)
  - เพิ่ม `src/core/utils/backupSecurity.ts` สำหรับตัดข้อมูลลับ App Lock (`appLockPin`, `appLockPinHash`, `appLockSalt`, `appLockRecoveryCode`, สถานะ lockout) ออกจากไฟล์สำรองตอนส่งออก และตรวจสอบชนิด/ขอบเขตข้อมูลทั้งหมดก่อนนำเข้า
- **ชุดทดสอบอัตโนมัติ (Unit Tests):**
  - เพิ่ม `test/themeContrast.test.ts` ตรวจ 67 คู่สีต่อธีม, 6 สี Custom Preset, 6 สีสุดขั้ว, แรงค์ทั้ง 8 ระดับ, ถ้วยรางวัล 4 ระดับ, Android `colors.xml` และตรวจสถิตห้าม hardcode สี
  - เพิ่ม `test/securityAndBackup.test.ts` ทดสอบ PBKDF2-HMAC-SHA256, backward-compatibility, recovery code, การตัดข้อมูลลับ และการปฏิเสธไฟล์สำรอง JSON ที่ไม่ถูกต้อง

### แก้ไข
- **ยกระดับ Accessibility (WCAG 2.1 AA) ทั้งแอปและ Android Widgets:**
  - แทนที่ค่าสี hardcode ทั้งหมดในทุกหน้าจอและคอมโพเนนต์ (`App.tsx`, `AppShell`, `HomeScreen`, `TrackScreen`, `TrainScreen`, `JourneyScreen`, `ProfileScreen`, `OnboardingQuestionnaireScreen`, `AppLockScreen`, `AnimatedComponents`, `AppIcons`, `InkComponents`, `SystemSharedComponents`) ให้ใช้ Semantic Tokens
  - ปรับสี Android Home Widgets ทั้ง 5 รูปแบบ (`colors.xml`, `styles.xml`, drawables, layouts และ `*WidgetProvider.kt`) ให้ผ่านเกณฑ์ contrast และไม่เหลือสี hardcode
  - ระบุ `placeholderTextColor`, `cursorColor` และ `selectionColor` ครบทุกช่อง `TextInput` และรองรับ `Appearance.addChangeListener` ใน `ErrorBoundary`
- **เอกสารโปรเจกต์:**
  - อัปเดต `README.md` ให้สะท้อนฟีเจอร์ ความต้องการของระบบ วิธีติดตั้ง คำสั่ง build โครงสร้างโปรเจกต์ และลิงก์เอกสารล่าสุดอย่างครบถ้วน
  - ลบไฟล์ร่างบันทึกไอเดีย `Awakened-v0.10.6-ideas.md` ที่ไม่ได้ใช้งานแล้วออกจาก repository

### แก้บั๊ก
- **แก้จุดสีตัวหนังสือ/ไอคอน/เส้นขอบกลืนกับพื้นหลัง (Contrast ต่ำกว่าเกณฑ์):**
  - แก้สวิตช์แจ้งเตือน/นาฬิกาปลุกสถานะ OFF ใน `ProfileScreen` ที่ข้อความกลืนสนิทกับพื้นหลังใน Light Mode (1.00:1 → 8.00:1) และแยกสถานะ OFF/ON ใน Dark Mode ชัดเจนขึ้น
  - แก้ปุ่ม `primaryBtnText` ที่ไม่ระบุสี (ดีฟอลต์ดำบนปุ่มเข้ม/เขียว/ส้มใน Light Mode) และปุ่มสี `success` ที่เดิมใช้ `onPrimary` แทน `onSuccess`
  - แก้ข้อความชิป/แท็บ, แถบ XP, แถบ Mood Resonance, ชื่อแรงค์, ถ้วยรางวัล, `AvatarChip`, ขอบ FAB/แถบนำทางล่าง, `FloatingXpToast`, การ์ดสรุปรายวัน และสถานะ disabled บนแป้น PIN / Weekly Ink Card ให้ผ่านเกณฑ์ WCAG 2.1 AA ทุกคู่สีทั้ง Light และ Dark
- **แก้อีเวนต์ความสำเร็จเมื่อตั้ง App Lock:** ปรับเงื่อนไขบันทึก `event:applock_set` ใน `repository.tsx` ให้รองรับการตั้งรหัสผ่านรูปแบบ `appLockPinHash` ด้วย

### เปลี่ยนแปลงที่กระทบการใช้งาน
- **การส่งออก/นำเข้าข้อมูลสำรอง (JSON Backup):** ตั้งแต่เวอร์ชันนี้ ไฟล์สำรอง JSON ที่ส่งออกจะไม่เก็บรหัส PIN, Salt หรือ Recovery Code เพื่อความปลอดภัย และเมื่อนำเข้าไฟล์สำรอง ระบบจะรีเซ็ตสถานะล็อกแอปเป็นปิด (ไม่ให้ไฟล์สำรองภายนอกมาเขียนทับรหัสล็อกเครื่อง) — ผู้ใช้สามารถเปิดตั้ง PIN ใหม่ได้ใน `โปรไฟล์ > การตั้งค่า`
- **รูปแบบ Git Tag:** เริ่มใช้รูปแบบมี `v` นำหน้า (`v0.10.7`) ตามมาตรฐาน Semantic Versioning

---

## [0.10.6] - 2026-10-30
- อัปเดตธีม Ink / Cream / Peach, ปรับปรุง UX แป้น PIN และหน้าจอหลัก (`f3b0d32`)

## [0.10.5] - 2026-10-27
- ปรับแป้นพิมพ์รหัส PIN เป็นรูปแบบ 3×4 สไตล์แอปธนาคาร (`a211dee`)
- แก้ปัญหาเปิดแอปแล้วเด้ง (`Crash on Launch`) จากการเรียกใช้ `expo-haptics` ระดับ top-level (`c0f82d6`)
- เพิ่มระบบหัก EXP เมื่อขาดเควสต์, ลบประวัติย้อนคืน EXP จริง, ซ่อนแรงค์ลับและคำอธิบายแรงค์, วิดเจ็ตวันพัก, ระบบล็อก PIN และเมนูโปรไฟล์แนวตั้ง (`ad709aa`)

## [0.10.3] - 2026-10-26
- แยก 4 วิดเจ็ตหน้าจอหลัก, ปรับปรุงระบบนาฬิกาปลุกเสียงจริง, แถบโปรไฟล์ และเงื่อนไขแรงค์ SS (`c913b37`)

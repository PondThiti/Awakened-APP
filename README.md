# Awakened

[![Version](https://img.shields.io/badge/version-0.10.9-FFB88A?style=flat-square&labelColor=16142B)](https://github.com/PondThiti/Awakened-APP/releases)
[![Platform](https://img.shields.io/badge/platform-Android%207.0%2B%20(API%2024)-6EE7B7?style=flat-square&labelColor=16142B)](https://github.com/PondThiti/Awakened-APP/releases)
[![Stack](https://img.shields.io/badge/Expo%2052-React%20Native%200.76-FFE3CC?style=flat-square&labelColor=16142B)](#เทคโนโลยีที่ใช้จริง-tech-stack)
[![Credits & Licenses](https://img.shields.io/badge/licenses-Open%20Source%20(CREDITS.md)-9A4D1C?style=flat-square&labelColor=16142B)](./CREDITS.md)

**[ไทย](#ไทย) · [English](#english)**

> Your life is the game. Every day is a level up.

---

<a id="ไทย"></a>
## ไทย

แอปมือถือ Life RPG แบบออฟไลน์ 100% ที่เปลี่ยนกิจวัตรประจำวันอย่างการออกกำลังกาย ดื่มน้ำ จดอาหาร จับเวลาโฟกัส และเขียนไดอารี่ ให้กลายเป็นการสะสม XP อัปเลเวล และไต่แรงค์ไปทีละวัน

### สถานะตอนนี้

**เวอร์ชัน `0.10.9`** — แอป Android (React Native + Expo + Native Kotlin) พร้อมไฟล์ติดตั้ง APK (ธีมหมึก–ครีม–พีช รองรับ Light / Dark / 6 ชุดสี Accent ตามมาตรฐาน WCAG 2.1 AA ทั้งแอปและ Android Home Widgets 5 รูปแบบ, ตัวเลือกเวลาแบบเลื่อนวงล้อวนลูปสไตล์นาฬิกาปลุกมือถือ, ระบบจัดตารางแจ้งเตือนและนาฬิกาปลุกเต็มจอแบบไม่ซ้อนกัน, มาสคอต Awaken, แป้น PIN สไตล์ธนาคารพร้อมกู้รหัสแบบไม่เสียข้อมูล และระบบสำรอง/กู้คืน JSON ที่ตรวจสอบความปลอดภัย)

📖 **อ่านเอกสารออกแบบเพิ่มเติมได้ที่ [Wiki](../../wiki)**

### แนวคิดหลัก

- **ระบบวินัยพร้อมระยะผ่อนผัน** หากขาดเควสต์ประจำวันติดต่อกัน 3 วัน ระบบจะใช้โล่กันโทษ (Penalty Shield) หรือหัก 30% ของ EXP พร้อมภารกิจกู้คืน (Comeback Quest) ที่คืน EXP ให้ 50% เมื่อกลับมาทำเควสต์ โดยวันพักที่วางแผนไว้และโหมดลาพัก/ป่วยไม่ถูกนับเป็นวันขาด
- **เควสต์ประจำวันปรับตามคน** แบบสอบถามตอนเริ่มใช้จะถามอายุ เวลาที่มี อุปกรณ์ และสิ่งที่มักทำให้เลิก เพื่อจัดชุดเควสต์ให้เหมาะกับแต่ละคน
- **ข้อมูลอยู่ในเครื่อง 100% (Offline-First)** ไม่ต้องสมัครสมาชิก ไม่มีโฆษณา ส่งออก/นำเข้าข้อมูล JSON ได้เอง (ตัดข้อมูลลับ PIN ออกจากไฟล์สำรองและตรวจสอบโครงสร้างก่อนนำเข้า) พร้อมล็อกแอปด้วย PIN 4/6 หลัก (PBKDF2-HMAC-SHA256 + CSPRNG Salt + รหัสกู้คืนฉุกเฉิน) และสแกนลายนิ้วมือ
- **สมุดบัญชี XP ที่ตรงตามจริง** ค่าประมาณเช่นแคลอรีจากอาหารแก้ไขได้เสมอ และเมื่อลบรายการในประวัติ ระบบจะคำนวณย้อนคืน EXP เลเวล และสถานะเควสต์ให้อัตโนมัติ
- **ปรับสมดุลได้โดยไม่แตะโค้ด** สูตร XP เลเวล แรงค์ และกฎบทลงโทษอยู่ใน `assets/config/xp_config.json`

### ฟีเจอร์หลัก

- **Dashboard (หน้าหลัก):** ดู Rank, เลเวล, XP, เควสต์ประจำวัน, ความต่อเนื่อง (Streak), โล่กันโทษ, โหมดลาพัก/ป่วย และมาสคอต Awaken
- **Activity Log & Timeline (บันทึกกิจกรรม):** บันทึกน้ำ, อาหาร (พร้อมคลังอาหารไทยและการประเมินแคลอรีจากรูปภาพ), ออกกำลังกาย, โฟกัส และกิจกรรมอื่น เรียงเป็น timeline พร้อม XP Ledger และลบย้อนคืน EXP ได้จริง
- **Workout & Focus (ฝึกฝน & โฟกัส):** นับครั้ง/จับเวลาออกกำลังกาย, ตารางฝึกรายสัปดาห์ และตัวจับเวลา Pomodoro พร้อมโหมดหน้าจอไม่ดับ (`expo-keep-awake`)
- **Quest & Trophy Room (ภารกิจ & ถ้วยรางวัล):** เควสต์รายวัน, รายสัปดาห์, ภารกิจส่วนตัว, การ์ดสะสมประจำสัปดาห์ (Weekly Ink Cards) และห้องถ้วยรางวัล (Achievements) หลายระดับ
- **Rank Carousel (แรงค์ทั้งหมด):** 7 แรงค์หลักตั้งแต่ E ถึง SS (พร้อมแรงค์ลับสูงสุดที่จะแสดงเมื่อปลดล็อกตามเกณฑ์) แสดงแบบการ์ดเลื่อนซ้าย-ขวา
- **Journal & Mood (ไดอารี่ & อารมณ์):** เขียนไดอารี่, บันทึกอารมณ์ประจำวัน, ปฏิทินย้อนหลัง และสรุปรายสัปดาห์
- **Theming & Accessibility (ธีมและการเข้าถึง):** รองรับ Light Mode, Dark Mode และชุดสี Accent ที่เลือกเองได้ 6 ชุดสี เปลี่ยนธีมได้ทันทีโดยไม่ต้องรีสตาร์ท พร้อมคำนวณ contrast อัตโนมัติตามเกณฑ์ WCAG 2.1 AA ทั้งในแอปและ Android Widgets
- **Android Home Widgets (วิดเจ็ตหน้าจอหลัก):** 5 รูปแบบ (ภาพรวม, เควสต์ประจำวันกดติ๊กได้, นาฬิกา & ปลุก, แคลอรี & น้ำดื่ม, ถ้วยรางวัล) ดีไซน์ InkCard ตรงธีมแอปทั้ง Light / Dark / 6 Accent ผ่านโทเคนกลางเดียว, ปรับขนาดเล็ก–กลาง–ใหญ่, แสดงสถานะว่าง/ข้อผิดพลาด และแตะเพื่อเปิดหน้าปลายทางในแอปโดยตรง
- **Alarms, Reminders & Security:** นาฬิกาปลุกและแจ้งเตือนเควสต์เช้า/เที่ยง/ค่ำปรับเวลาได้ด้วย **WheelTimePicker** แบบเลื่อนวงล้อวนลูป (รองรับ 12h/24h ตามเครื่อง + haptic + นับถอยหลัง), จัดการผ่าน Native `AlarmManager`, แป้น PIN สไตล์ธนาคาร 3×4, รหัสกู้คืนฉุกเฉิน และสแกนลายนิ้วมือ (`BiometricPrompt`)
- **Stats:** ค่าสถานะ `STR`, `VIT`, `INT`, `WIL` ที่ค่อย ๆ เติบโตตามเควสต์ที่ทำ

### ภาพหน้าจอ / วิดีโอสาธิต

> _ยังไม่มีไฟล์ภาพหน้าจอหรือวิดีโอสาธิตใน repository — สามารถเพิ่มภาพไว้ที่ `docs/screenshots/` แล้วนำมาแทรกในส่วนนี้ได้ (เช่น หน้า Home, Track, Train, Journey, Profile และ Android Widgets)_

<!-- ตัวอย่างเมื่อมีภาพแล้ว:
| Home (Light / Dark) | Track & Train | Profile & Rank Carousel |
|---|---|---|
| ![Home](docs/screenshots/home.png) | ![Train](docs/screenshots/train.png) | ![Profile](docs/screenshots/profile.png) |
-->

### ความต้องการของระบบ

**สำหรับผู้ใช้ทั่วไป (ติดตั้ง APK):**
- ระบบปฏิบัติการ: **Android 7.0 (API 24) ขึ้นไป** (target SDK 34)
- พื้นที่ว่างในเครื่อง: ประมาณ 100 MB ขึ้นไป (ไม่จำเป็นต้องใช้อินเทอร์เน็ตหลังติดตั้ง)

**สำหรับนักพัฒนา (Build จากซอร์สโค้ด):**
- **Node.js 18 ขึ้นไป** และ **npm** (ทดสอบล่าสุดบน Node `v24.21.0`, npm `11.19.0`)
- **OpenJDK 17** (ทดสอบบน OpenJDK `17.0.x`)
- **Android SDK** (`compileSdk 35`, `buildTools 35.0.0`, `NDK 26.1.10909125`)
- **Windows PowerShell** สำหรับสคริปต์ `npm run build:apk` (หรือใช้ Gradle โดยตรงบน macOS/Linux)

### วิธีติดตั้ง

#### แบบที่ 1: ดาวน์โหลดจาก GitHub Releases (แนะนำสำหรับผู้ใช้ Android)
1. ไปที่หน้า [GitHub Releases](https://github.com/PondThiti/Awakened-APP/releases) แล้วดาวน์โหลดไฟล์ `.apk` เวอร์ชันล่าสุด (และ `SHA256SUMS.txt` หากต้องการตรวจความถูกต้องของไฟล์)
2. ตรวจสอบ checksum (ตัวเลือกเสริม):
   ```powershell
   Get-FileHash .\Awakened-v0.10.9-android.apk -Algorithm SHA256
   ```
3. เปิดไฟล์ `.apk` บนเครื่อง Android และอนุญาต **ติดตั้งแอปจากแหล่งที่ไม่รู้จัก (Install unknown apps)** เพื่อติดตั้ง
4. หากอัปเดตจากเวอร์ชันก่อนหน้า แนะนำให้ **สำรองข้อมูล JSON** ในหน้า `โปรไฟล์ > การตั้งค่า > ข้อมูลและการสำรอง` ก่อนติดตั้งทับ

#### แบบที่ 2: รันหรือ Build เองจากซอร์สโค้ด
ดูคำสั่งในหัวข้อ [วิธี Build จากซอร์ส](#วิธี-build-จากซอร์ส) ด้านล่าง

### วิธีใช้งานเบื้องต้น

1. **ทำแบบสอบถามเริ่มต้น (Onboarding):** เปิดแอปครั้งแรก เลือกภาษา (ไทย/อังกฤษ) กรอกข้อมูลพื้นฐาน เป้าหมาย และเวลาที่สะดวก ระบบจะสร้างชุดเควสต์ประจำวันให้โดยอัตโนมัติ
2. **เก็บ XP จากแท็บหลักทั้ง 5 แท็บ:**
   - **Home:** ดูแรงค์ เลเวล เควสต์วันนี้ และกดทำเควสต์ย่อย/เควสต์แบบติ๊กเอง
   - **Track:** บันทึกดื่มน้ำ, มื้ออาหาร, แคลอรี และกิจกรรมต่าง ๆ
   - **Train:** จับเวลาออกกำลังกาย, นับครั้ง และจับเวลาโฟกัส Pomodoro
   - **Journey:** บันทึกอารมณ์ประจำวัน, เขียนไดอารี่ และดูปฏิทินย้อนหลัง
   - **Profile:** ดูภารกิจส่วนตัว, ห้องถ้วยรางวัล, All Ranks, ตั้งค่าธีม (Light / Dark / สี Accent), แจ้งเตือน/นาฬิกาปลุก, ล็อก PIN/ลายนิ้วมือ และสำรอง/กู้คืนข้อมูล
3. **เพิ่มวิดเจ็ตหน้าจอหลัก (Android):** กดค้างที่หน้าโฮม > วิดเจ็ต > ค้นหา **Awakened** แล้วเลือกวิดเจ็ตที่ต้องการวาง

### เทคโนโลยีที่ใช้จริง (Tech Stack)

ใช้เครื่องมือโอเพนซอร์สทั้งหมด ทำงานออฟไลน์ในเครื่อง 100%:

- **Expo ~52.0** + **React Native 0.76** + **TypeScript 5.3**
- **Native Android (Kotlin 1.9.25):** วิดเจ็ตหน้าจอหลัก (`AppWidgetProvider`), นาฬิกาปลุก/แจ้งเตือน (`AlarmManager`), สแกนลายนิ้วมือ (`BiometricPrompt`) และตัวสร้างค่าสุ่มปลอดภัย (`SecureRandom`)
- **Storage:** `AsyncStorage` / `expo-sqlite` / `expo-file-system` พร้อมระบบสำรองและกู้คืนข้อมูล JSON
- **Testing:** `Vitest` สำหรับทดสอบเอนจิน XP, เลเวล, แรงค์, เควสต์, ความสำเร็จ, กฎหัก EXP, ความปลอดภัย PIN/Backup, WCAG 2.1 AA Contrast และระบบจัดตารางแจ้งเตือน/นาฬิกาปลุก (46 unit tests)

### วิธี Build จากซอร์ส

คำสั่งทั้งหมดด้านล่างทดสอบรันได้จริงในโปรเจกต์นี้:

```bash
# 1. ติดตั้ง dependencies
npm install

# 2. ตรวจสอบชนิดข้อมูล TypeScript และรัน unit tests ทั้งหมด
npm run typecheck
npm test

# 3. รันโหมดพัฒนา (Expo Metro)
npx expo start

# 4. สร้างไฟล์ Release APK บน Windows (ใช้ JDK/Android SDK ใน .build-tools/)
npm run build:apk
```

สำหรับ macOS / Linux (หรือเมื่อตั้งค่า `JAVA_HOME` และ `ANDROID_HOME` ไว้ในระบบแล้ว):

```bash
cd android
./gradlew assembleRelease --no-daemon
# ไฟล์ผลลัพธ์อยู่ที่ android/app/build/outputs/apk/release/app-release.apk
```

> **หมายเหตุเรื่องการเซ็น APK:** ค่าเริ่มต้นใน `android/app/build.gradle` ใช้ `debug.keystore` สำหรับเซ็นไฟล์ `assembleRelease` เพื่อใช้ติดตั้งและทดสอบภายในเครื่อง (หากต้องการเผยแพร่ขึ้น Google Play ควรตั้งค่า Release Keystore ส่วนตัวแยกต่างหากและห้าม commit ขึ้น git)

### โครงสร้างโปรเจกต์ (แบบย่อ)

```text
Awakened/
├── App.tsx                       # จุดเริ่มต้นแอป + ErrorBoundary
├── app.json                      # ค่าตั้งค่า Expo / Android package & permissions
├── build-apk.ps1                 # สคริปต์สร้าง Release APK (Windows PowerShell)
├── assets/
│   ├── config/                   # สูตร XP, เควสต์, ถ้วยรางวัล, คลังอาหารไทย (JSON)
│   └── icons/                    # ไอคอนแอปและไอคอนเวกเตอร์
├── src/
│   ├── app/                      # AppShell (รวม widget deep-link), theme.ts (WCAG tokens + widget tokens), ThemeContext
│   ├── components/               # WheelTimePicker กลาง + wheelTimePickerUtils (12h/24h, วนลูป, นับถอยหลัง)
│   ├── core/
│   │   ├── engine/               # เอนจินคำนวณ XP, Level, Rank, Quest, Penalty, Achievement
│   │   └── utils/                # วันที่, ปฏิทิน, ความปลอดภัย PIN และ Backup JSON
│   ├── data/                     # Repository (สถานะแอป + SQLite/AsyncStorage + Backup)
│   ├── features/                 # หน้าจอ Home, Track, Train, Journey, Profile, Onboarding & UI
│   ├── l10n/                     # คำแปลภาษาไทย / อังกฤษ
│   └── services/                 # Central scheduler (แจ้งเตือน/ปลุก), Native bridge, เสียงเอฟเฟกต์, สแกนอาหาร
├── scripts/                      # sync-widget-tokens.mjs (สร้าง Android colors.xml/drawables/icons จาก theme.ts)
├── android/                      # โค้ด Native Kotlin (Themed Widgets, Alarms/AlarmActivity, Biometrics, CSPRNG)
├── test/                         # ชุดทดสอบ Vitest (engines, security, theme/widget contrast, scheduler, wheelTimePicker)
└── topic/                        # เอกสารสเปกการออกแบบระบบ
```

### เอกสารออกแบบ & ประวัติการเปลี่ยนแปลง

| ไฟล์ / ลิงก์ | เนื้อหา |
|---|---|
| [CHANGELOG.md](./CHANGELOG.md) | บันทึกการเปลี่ยนแปลงแยกตามเวอร์ชัน (เพิ่มใหม่ / แก้ไข / แก้บั๊ก) |
| [GitHub Releases](https://github.com/PondThiti/Awakened-APP/releases) | ดาวน์โหลดไฟล์ APK และอ่าน Release Notes ของแต่ละเวอร์ชัน |
| [topic/Awakened.md](./topic/Awakened.md) | สเปกเต็ม สูตร XP และเลเวล ฐานข้อมูล แผนพัฒนา และวิธีสร้างไฟล์ติดตั้ง |
| [topic/Awakened-Onboarding-Questionnaire.md](./topic/Awakened-Onboarding-Questionnaire.md) | แบบสอบถามตอนเริ่มใช้ และกฎสร้างเควสต์จากคำตอบ |
| [topic/Awakened-Achievements.md](./topic/Awakened-Achievements.md) | รายละเอียดเงื่อนไขถ้วยรางวัลและความสำเร็จ |

### License & เครดิต

- ผู้พัฒนาหลักและรายละเอียดไลเซนส์โอเพนซอร์สทั้งหมดดูได้ที่ [CREDITS.md](./CREDITS.md) และ [assets/LICENSES.md](./assets/LICENSES.md) (ไลบรารีและไฟล์คอนฟิกหลักใช้ไลเซนส์ MIT / Apache-2.0 / Public Domain)
- **ข้อควรรู้:** Awakened ไม่ใช่เครื่องมือทางการแพทย์ หากมีโรคประจำตัวหรืออาการผิดปกติ ควรปรึกษาแพทย์ก่อนเริ่มออกกำลังกาย

---

<a id="english"></a>
## English

**Awakened** is a 100% offline-first Life RPG mobile app for Android that turns daily habits—workouts, hydration, meal tracking, focus sessions, and journaling—into XP, levels, ranks, and achievements.

- **Key Features:** Adaptive onboarding & daily/weekly quests, reversible XP Ledger, 3-day grace-period accountability with Penalty Shields & Comeback Quests, workout & Pomodoro timers, mood/journal calendar, 7 visible ranks (`E`–`SS` + hidden top rank), 5 Android Home Widgets, Light / Dark / 6 Custom Accent themes audited for WCAG 2.1 AA contrast, banking-style 4/6-digit PIN + Biometric lock (with CSPRNG salt & recovery code), and validated JSON backup/restore.
- **Requirements:** Android 7.0+ (API 24) for APK installation; Node.js 18+, OpenJDK 17, and Android SDK 35 to build from source.
- **Install:** Download the latest `.apk` from [GitHub Releases](https://github.com/PondThiti/Awakened-APP/releases), or build locally:
  ```bash
  npm install
  npm run typecheck
  npm test
  npx expo start
  npm run build:apk
  ```
- **Credits & Disclaimer:** Open-source stack and attributions are listed in [CREDITS.md](./CREDITS.md) and [assets/LICENSES.md](./assets/LICENSES.md). Awakened is not a medical tool; consult a physician if you have health conditions before starting an exercise routine.

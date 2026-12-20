# Awakened

[![Version](https://img.shields.io/badge/version-0.11.1-FFB88A?style=flat-square&labelColor=16142B)](https://github.com/PondThiti/Awakened-APP/releases)
[![Platform](https://img.shields.io/badge/platform-Android%207.0%2B%20(API%2024)-6EE7B7?style=flat-square&labelColor=16142B)](https://github.com/PondThiti/Awakened-APP/releases)
[![Stack](https://img.shields.io/badge/Expo%2052-React%20Native%200.76-FFE3CC?style=flat-square&labelColor=16142B)](#เทคโนโลยีที่ใช้จริง-tech-stack)
[![Credits & Licenses](https://img.shields.io/badge/licenses-Open%20Source%20(CREDITS.md)-9A4D1C?style=flat-square&labelColor=16142B)](./CREDITS.md)

**[ไทย](#ไทย) · [English](#english)**

> Your life is the game. Every day is a level up.

---

<a id="ไทย"></a>
## ไทย

แอปมือถือ Life RPG แบบ **Offline-First (ข้อมูลอยู่ในเครื่อง 100%)** ที่เปลี่ยนกิจวัตรประจำวันอย่างการออกกำลังกาย ดื่มน้ำ จดอาหาร จับเวลาโฟกัส และเขียนไดอารี ให้กลายเป็นการสะสม XP อัปเลเวล ไต่แรงค์ และเติบโตไปพร้อมตัวละครคู่หูของคุณ

> **หมายเหตุเรื่องการทำงานแบบออฟไลน์:** ฟีเจอร์หลักและข้อมูลผู้ใช้ทั้งหมดเก็บและประมวลผลในเครื่อง 100% ไม่ต้องสมัครสมาชิก ไม่มีคลาวด์ ไม่มีโฆษณา และไม่มีการติดตามพฤติกรรม — แอปใช้การเชื่อมต่ออินเทอร์เน็ต **เฉพาะ** ระบบตรวจสอบและดาวน์โหลดอัปเดตผ่าน GitHub Releases อย่างเป็นทางการเท่านั้น (ซึ่งสามารถปิดการเช็กอัตโนมัติในหน้าตั้งค่าได้)

### สถานะตอนนี้

**เวอร์ชัน `0.11.1`** (`versionCode 13`) — แอป Android (React Native + Expo + Native Kotlin) ที่เซ็นด้วย Release Keystore ส่วนตัว พร้อมตัวละครต้นฉบับ 6 ตัวและธีมประจำตัวละคร, ตัวเลือกสีหลักอิสระ (แถบสี + HEX) ที่ผ่าน WCAG 2.1 AA, ไอคอนแอป 6 แบบ (Adaptive + Monochrome Android 13+), ตัวละครขยับได้บนหน้าจอปลุกและการแจ้งเตือน, วิดเจ็ตหน้าโฮม Android 7 รูปแบบ (รวมวิดเจ็ตตัวละคร 2×2 และ 4×2), **System Mode** พร้อม **System Activation Popup (`SYSTEM INITIALIZED`)** และระบบจัดการคิวเหตุการณ์ (ลำดับความสำคัญ, กันซ้ำ, หมดอายุ, ประวัติเหตุการณ์, Quiet Hours, ผูกเสียง, กันชนหน้าจอปลุก + Schema v2 Migration), หน้าตั้งค่าใหม่ 5 หมวดกระชับ, แปลภาษาไทย/อังกฤษรวมศูนย์ และระบบอัปเดตในแอปผ่าน GitHub Releases ที่ตรวจ SHA-256 ก่อนติดตั้ง

📖 **อ่านเอกสารออกแบบเพิ่มเติมได้ที่ [Wiki](../../wiki)**

### แนวคิดหลัก

- **ระบบวินัยพร้อมระยะผ่อนผัน** หากขาดเควสต์ประจำวันติดต่อกัน 3 วัน ระบบจะใช้โล่กันโทษ (Penalty Shield) หรือหัก 30% ของ EXP พร้อมภารกิจกู้คืน (Comeback Quest) ที่คืน EXP ให้ 50% เมื่อกลับมาทำเควสต์ โดยวันพักที่วางแผนไว้และโหมดลาพัก/ป่วยไม่ถูกนับเป็นวันขาด
- **เควสต์ประจำวันปรับตามคน** แบบสอบถามตอนเริ่มใช้จะถามอายุ เวลาที่มี อุปกรณ์ และสิ่งที่มักทำให้เลิก เพื่อจัดชุดเควสต์ให้เหมาะกับแต่ละคน
- **ข้อมูลอยู่ในเครื่อง 100% (Offline-First & Local Privacy)** ไม่ต้องสมัครสมาชิก ไม่มีโฆษณา ส่งออก/นำเข้าข้อมูล JSON ได้เอง (ตัดข้อมูลลับ PIN ออกจากไฟล์สำรองและตรวจสอบโครงสร้างก่อนนำเข้า) พร้อมล็อกแอปด้วย PIN 4/6 หลัก (PBKDF2-HMAC-SHA256 + CSPRNG Salt + รหัสกู้คืนฉุกเฉิน) และสแกนลายนิ้วมือ
- **สมุดบัญชี XP ที่ตรงตามจริง** ค่าประมาณเช่นแคลอรีจากอาหารแก้ไขได้เสมอ และเมื่อลบรายการในประวัติ ระบบจะคำนวณย้อนคืน EXP เลเวล และสถานะเควสต์ให้อัตโนมัติ
- **ปรับสมดุลได้โดยไม่แตะโค้ด** สูตร XP เลเวล แรงค์ และกฎบทลงโทษอยู่ใน `assets/config/xp_config.json`

### ฟีเจอร์หลัก

- **ตัวละครคู่หู 6 ตัว & ธีมประจำตัวละคร:** เลือกได้ 6 ตัวละครต้นฉบับ (**Inky** ก้อนหมึก, **Mochi** กระต่ายโมจิ, **Sprout** หัวใบไม้, **Nyx** หมาป่าเงา, **Volt** หุ่นยนต์, **Ember** มังกรไฟ) ครบ 6 อารมณ์ พัฒนาร่างตาม Rank `E → M` พร้อมคำพูดไทย/อังกฤษตามบุคลิก และธีม Light/Dark พร้อมลวดลายพื้นหลังประจำตัว (สร้างจากต้นแบบ SVG กลางชุดเดียวทั้ง React Native และ Android VectorDrawables)
- **สีหลักปรับเองได้ (Custom Accent Color):** ค่าเริ่มต้นตามตัวละครที่เลือก หรือเลือกสีเองด้วยแถบเฉดสี/โทน + ช่องรหัส HEX พร้อมพรีวิวคอนทราสต์ WCAG 2.1 AA สดและปุ่มคืนค่า สีที่เลือกมีผลทั้งแอป วิดเจ็ต หน้าจอปลุก และแจ้งเตือน
- **ไอคอนแอป 6 แบบ (Adaptive + Monochrome Android 13+):** สลับไอคอนบนหน้าโฮมตามตัวละครที่เลือกด้วย `activity-alias` อย่างปลอดภัย (ไม่เปลี่ยนตามสีอิสระ ไม่กระทบวิดเจ็ตหรือ deep-link)
- **ตัวละครในการปลุก แจ้งเตือน และวิดเจ็ต 7 รูปแบบ:**
  - หน้าจอปลุกเต็มจอ (`AwakenedAlarmActivity`) แสดงตัวละครขยับได้พร้อมคำพูดและปุ่มปิด/เลื่อนขนาดใหญ่
  - การแจ้งเตือนแสดงรูปและคำพูดของตัวละคร (คงระบบจัดตารางกลางเดียวที่ป้องกันแจ้งเตือนซ้อนกับนาฬิกาปลุก)
  - วิดเจ็ตหน้าโฮม Android **7 รูปแบบ**: ภาพรวม, เควสต์ประจำวันกดติ๊กได้, นาฬิกา & ปลุก, แคลอรี & น้ำดื่ม, ถ้วยรางวัล และ **วิดเจ็ตตัวละครขนาด 2×2 และ 4×2** ที่อารมณ์เปลี่ยนตามความคืบหน้าเควสต์/วันพัก
- **System Mode & System Event Management (แนวหน้าต่างระบบ RPG — เปิด/ปิดได้, ค่าเริ่มต้นปิด):**
  - **System Activation Popup:** เมื่อเปิดใช้งาน System Mode จะแสดงหน้าต่างกึ่งกลางระบุ `SYSTEM INITIALIZED` พร้อมแรงค์และเลเวลปัจจุบัน ปุ่มยืนยัน/ข้าม แอนิเมชันพิมพ์ทีละตัว การตั้งค่าเสียง/สั่นแยกอิสระ โหมดลดแอนิเมชัน และระบบป้องกันเหตุการณ์เปิดใช้งานซ้ำ
  - **System Event Management:** รองรับการจัดลำดับความสำคัญ (`critical / high / normal / low`), ตัดเหตุการณ์ซ้ำด้วย `id` + `dedupeKey` + คูลดาวน์ข้ามการเปิดแอปใหม่, การหมดอายุ (`expiresAtMs`) พร้อมบันทึกประวัติ (`systemEventHistory` สูงสุด 100 รายการ), ช่วงเวลางดรบกวน (`quietHours`), การผูกเสียงตามชนิดเหตุการณ์ (`soundMapping`) และการเลื่อนแสดงผลอัตโนมัติเมื่อหน้าจอนาฬิกาปลุกกำลังทำงาน (ผ่าน `scheduler.ts` ตัวเดียว)
  - **Schema v2 Migration (`src/data/migrations.ts`):** อัปเกรดโครงสร้างบันทึกข้อมูลแบบปลอดภัย รักษาข้อมูลเดิมครบ 100% และรองรับไฟล์สำรอง JSON ทั้งรุ่น v1 และ v2
  - คงหน้าต่างสถานะ `STR / VIT / INT / WIL` ฉายา และ **เควสต์ฉุกเฉินแบบจับเวลา** โดยใช้กฎเควสต์และบทลงโทษเดิม ไม่เพิ่มบทลงโทษให้หนักขึ้น วันพักยังใช้ได้ และตอนอยู่นอกแอปใช้แจ้งเตือนปกติเท่านั้น
- **หน้าตั้งค่าใหม่ 5 หมวด & แปลภาษา TH/EN รวมศูนย์:** แยกออกจากหน้าโปรไฟล์เป็น 5 กลุ่มกระชับ (หน้าตา / การแจ้งเตือน / ความปลอดภัย / ข้อมูล / เกี่ยวกับและอัปเดต) แถวละ 1 หน้าที่ ซ่อนคำอธิบายยาวในปุ่ม `(i)` และรวมศูนย์ข้อความแปลทั้ง TypeScript และ Android XML
- **อัปเดตในแอปผ่าน GitHub Releases:** เช็กเวอร์ชันล่าสุดจาก GitHub Releases สาธารณะอัตโนมัติไม่เกินวันละครั้ง (ปิดได้) + ปุ่มเช็กเอง แสดง changelog สั้น ๆ ดาวน์โหลดพร้อมแถบความคืบหน้า และ **ตรวจ SHA-256 กับ `SHA256SUMS.txt` ทั้งตอนโหลดและก่อนเปิดตัวติดตั้ง** พร้อมจัดการสิทธิ์ติดตั้ง กรณีออฟไลน์ และ GitHub rate limit (ไม่มี token ฝังในแอป)
- **ฟีเจอร์ Life RPG ครบชุด:** Dashboard, Activity Log & XP Ledger (น้ำ อาหาร คลังอาหารไทย ออกกำลังกาย โฟกัส), Workout & Pomodoro Timer, Quest & Trophy Room, Rank Carousel (`E` ถึง `SS` + แรงค์ลับ), Journal & Mood Calendar, WheelTimePicker 12h/24h และ App Lock (PIN 4/6 หลัก + ลายนิ้วมือ)

### ภาพหน้าจอ / วิดีโอสาธิต

> _ยังไม่มีไฟล์ภาพหน้าจอจริงจากอุปกรณ์ใน repository — สามารถเพิ่มภาพหน้าจอจริงไว้ที่ `docs/screenshots/` แล้วนำมาแทรกในส่วนนี้ได้_

### ความต้องการของระบบ

**สำหรับผู้ใช้ทั่วไป (ติดตั้ง APK):**
- ระบบปฏิบัติการ: **Android 7.0 (API 24) ขึ้นไป** (target SDK 34)
- พื้นที่ว่างในเครื่อง: ประมาณ 120 MB ขึ้นไป (ไม่จำเป็นต้องใช้อินเทอร์เน็ตในการใช้งานหลัก ยกเว้นเมื่อเช็กหรือดาวน์โหลดอัปเดตผ่าน GitHub Releases)

**สำหรับนักพัฒนา (Build จากซอร์สโค้ด):**
- **Node.js 18 ขึ้นไป** และ **npm** (ทดสอบล่าสุดบน Node `v24.21.0`, npm `11.19.0`)
- **OpenJDK 17** (ทดสอบบน OpenJDK `17.0.x`)
- **Android SDK** (`compileSdk 35`, `buildTools 35.0.0`, `NDK 26.1.10909125`)
- **Release Keystore ส่วนตัว** (`android/keystore.properties` หรือตัวแปรสภาพแวดล้อม `AWAKENED_UPLOAD_*` สำหรับ release build)
- **Windows PowerShell** สำหรับสคริปต์ `npm run build:apk` (หรือใช้ Gradle โดยตรงบน macOS/Linux)

### วิธีติดตั้งและอัปเกรด

> **การอัปเดตจาก `v0.11.0`:** สามารถอัปเดตทับเป็น `v0.11.1` ได้โดยตรงผ่านระบบอัปเดตในแอป (ตั้งค่า → เกี่ยวกับและอัปเดต) หรือติดตั้ง `Awakened-v0.11.1-android.apk` โดยข้อมูลไม่หาย (ระบบจะไมเกรตเป็น Schema v2 ให้อัตโนมัติ)
>
> **⚠️ สำคัญมาก — ผู้ใช้เวอร์ชันเก่า (`v0.10.9` หรือเก่ากว่า) ต้องถอนการติดตั้งแอปเดิมก่อน:**
> ตั้งแต่เวอร์ชัน **`v0.11.0`** เป็นต้นไป แอปเปลี่ยนไปเซ็น APK ด้วย **Release Keystore ส่วนตัวใหม่** (แทน `debug.keystore` สาธารณะของเวอร์ชันเก่า) เพื่อความปลอดภัยและรองรับการอัปเดตในแอป **จึงไม่สามารถติดตั้งทับเวอร์ชัน `v0.10.9` หรือเก่ากว่าบนเครื่องได้** — กรุณาทำตาม 4 ขั้นตอนนี้เพื่อไม่ให้ข้อมูลหาย:
> 1. **สำรองข้อมูลในแอปเดิม (`v0.10.9`):** เปิดแอปเดิม → **โปรไฟล์** → **ตั้งค่า** → **ข้อมูลและการสำรอง** → กด **ส่งออกข้อมูล (Export JSON)** → กด **คัดลอก** แล้วนำไปวางเก็บไว้ในแอปโน้ตหรือไฟล์นอกแอป
> 2. **ถอนการติดตั้งแอปเดิม:** ลบแอป **Awakened** เวอร์ชันเก่าออกจากเครื่องให้เรียบร้อย
> 3. **ติดตั้งเวอร์ชันใหม่:** ติดตั้งไฟล์ `Awakened-v0.11.1-android.apk`
> 4. **กู้คืนข้อมูล:** เปิดแอปใหม่ → **โปรไฟล์** → **ตั้งค่า** → **ข้อมูล** → **สำรองและกู้คืนข้อมูล** → วางข้อความ JSON ที่สำรองไว้แล้วกด **นำเข้าข้อมูล** *(หากเคยเปิดล็อกแอป ให้ตั้งรหัส PIN ใหม่อีกครั้ง เพราะระบบตัดรหัส PIN ออกจากไฟล์สำรองเพื่อความปลอดภัย)*

#### ขั้นตอนติดตั้ง APK จาก GitHub Releases
1. ไปที่หน้า [GitHub Releases](https://github.com/PondThiti/Awakened-APP/releases) แล้วดาวน์โหลด `Awakened-v0.11.1-android.apk` และ `SHA256SUMS.txt`
2. ตรวจสอบ checksum (ตัวเลือกเสริมบนคอมพิวเตอร์):
   ```powershell
   Get-FileHash .\Awakened-v0.11.1-android.apk -Algorithm SHA256
   ```
   เทียบค่าแฮชที่ได้กับไฟล์ `SHA256SUMS.txt`
3. เปิดไฟล์ `.apk` บนเครื่อง Android และอนุญาต **ติดตั้งแอปที่ไม่รู้จัก (Install unknown apps)** เพื่อติดตั้ง

### สิทธิ์ที่แอปขอ (Android Permissions)

| สิทธิ์ (Permission) | เหตุผลการใช้งานจริง |
|---|---|
| `POST_NOTIFICATIONS` | แสดงการแจ้งเตือนเควสต์ประจำวันและนาฬิกาปลุก (Android 13+) |
| `SCHEDULE_EXACT_ALARM` | ตั้งเวลาปลุกภารกิจและแจ้งเตือนให้ตรงเวลา (Android 12+) |
| `USE_FULL_SCREEN_INTENT` | แสดงหน้าจอนาฬิกาปลุกเต็มจอบนหน้าจอล็อกเท่านั้น (Android 14+) |
| `WAKE_LOCK` | ป้องกันเครื่องพักการทำงานระหว่างที่นาฬิกาปลุกกำลังดัง |
| `VIBRATE` | สั่นเตือนสำหรับนาฬิกาปลุก Haptic วงล้อเวลา และ System Mode |
| `RECEIVE_BOOT_COMPLETED` | ตั้งตารางปลุกและแจ้งเตือนใหม่หลังรีสตาร์ทเครื่องหรือเปลี่ยนเขตเวลา |
| `CAMERA` | ถ่ายรูปอาหารหรือเลือกภาพเพื่อประเมินแคลอรีและตั้งรูปโปรไฟล์ (ไม่บังคับ) |
| `INTERNET` | ใช้เฉพาะเช็กและดาวน์โหลดอัปเดตจาก GitHub Releases อย่างเป็นทางการ (ปิดอัตโนมัติได้) |
| `REQUEST_INSTALL_PACKAGES` | เปิดตัวติดตั้งของ Android หลังจากดาวน์โหลดและตรวจ SHA-256 ไฟล์อัปเดตผ่านแล้ว |
| `INSTALL_SHORTCUT` | ปักหมุดทางลัดโปรไฟล์บนหน้าโฮมเมื่อผู้ใช้กดเลือกเอง |

### เทคโนโลยีที่ใช้จริง (Tech Stack)

- **Expo ~52.0** + **React Native 0.76** + **TypeScript 5.3** + **react-native-svg**
- **Native Android (Kotlin 1.9.25):** วิดเจ็ตหน้าจอหลัก 7 แบบ (`AppWidgetProvider`), นาฬิกาปลุกเต็มจอและแจ้งเตือน (`AlarmManager`), สลับไอคอนแอป (`activity-alias`), อัปเดต APK + ตรวจ SHA-256 (`FileProvider`), สแกนลายนิ้วมือ (`BiometricPrompt`) และ CSPRNG (`SecureRandom`)
- **Storage:** `AsyncStorage` / `expo-sqlite` / `expo-file-system` พร้อม Schema v2 migration (`src/data/migrations.ts`) และระบบสำรอง/กู้คืนข้อมูล JSON
- **Testing:** `Vitest` ครอบคลุม 14 ชุดทดสอบ (**101 unit tests**): engines, security/backup, WCAG 2.1 AA contrast, localization TH/EN parity, settings screen, 6 characters & SVGs, custom accent, companion native/widgets, app icons, System Mode & Schema v2 migration, scheduler, WheelTimePicker, GitHub updater/signing/version parity และ Android native autolinking guard

### วิธี Build จากซอร์ส

1. **ตั้งค่า Release Keystore (จำเป็นสำหรับ `assembleRelease` — ห้าม commit ขึ้น git):**
   คัดลอก `android/keystore.properties.example` เป็น `android/keystore.properties` แล้วใส่ข้อมูล keystore ของคุณ (หรือตั้งค่า environment variables `AWAKENED_UPLOAD_STORE_FILE`, `AWAKENED_UPLOAD_STORE_PASSWORD`, `AWAKENED_UPLOAD_KEY_ALIAS`, `AWAKENED_UPLOAD_KEY_PASSWORD`)
   ```bash
   # สร้าง keystore ใหม่ (ถ้ายังไม่มี)
   keytool -genkeypair -storetype PKCS12 \
     -keystore android/keystore/awakened-release.jks \
     -alias awakened-release -keyalg RSA -keysize 4096 -validity 9125
   ```
   > `android/app/build.gradle` จะปฏิเสธการบิลด์ release ทันทีหากไม่พบคีย์ที่ตั้งค่าไว้ และจะไม่ fallback กลับไปใช้ `debug.keystore`

2. **คำสั่งทดสอบและสร้าง APK:**
   ```bash
   # 1. ติดตั้ง dependencies
   npm install

   # 2. (ถ้าแก้ธีมหรือตัวละคร) ซิงก์โทเคนวิดเจ็ตและสินทรัพย์ตัวละครฝั่ง Android
   npm run sync:widget-tokens
   npm run sync:characters

   # 3. ตรวจสอบ TypeScript และรัน unit tests ทั้งหมด
   npm run typecheck
   npm test

   # 4. สร้างไฟล์ Release APK + SHA256SUMS.txt บน Windows (ใช้ JDK/Android SDK ใน .build-tools/)
   npm run build:apk
   ```

   สำหรับ macOS / Linux (เมื่อตั้งค่า `JAVA_HOME` และ `ANDROID_HOME` ไว้แล้ว):
   ```bash
   cd android
   ./gradlew assembleRelease --no-daemon
   # ไฟล์ผลลัพธ์อยู่ที่ android/app/build/outputs/apk/release/app-release.apk
   ```

### โครงสร้างโปรเจกต์ (แบบย่อ)

```text
Awakened/
├── App.tsx                       # จุดเริ่มต้นแอป + ErrorBoundary
├── app.json                      # ค่าตั้งค่า Expo / Android package & permissions
├── build-apk.ps1                 # สคริปต์สร้าง Release APK + ตรวจลายเซ็น + สร้าง SHA256SUMS.txt
├── assets/
│   ├── config/                   # สูตร XP, เควสต์, ถ้วยรางวัล, คลังอาหารไทย (JSON)
│   └── icons/                    # ไอคอนแอปและไอคอนเวกเตอร์
├── src/
│   ├── app/                      # AppShell, theme.ts (WCAG AA + 6 character themes + custom accent + System HUD tokens)
│   ├── components/               # WheelTimePicker กลาง
│   ├── core/
│   │   ├── engine/               # XP, Level, Rank, Quest, Penalty, Achievement, System Mode engines
│   │   └── utils/                # วันที่, ปฏิทิน, ความปลอดภัย PIN และ Backup JSON
│   ├── data/                     # Repository (สถานะแอป + AsyncStorage/SQLite + Schema v2 migrations + Backup)
│   ├── features/                 # Home, Track, Train, Journey, Profile, Settings (5 groups + AppUpdateModal), Characters (6 SVG companions), SystemMode, Onboarding
│   ├── l10n/                     # คำแปลไทย/อังกฤษรวมศูนย์ (translations.ts)
│   └── services/                 # Central scheduler, GitHub appUpdater, Native bridge, Sound, Food scanner
├── scripts/                      # sync-widget-tokens.mjs, generate-character-assets.mjs
├── android/                      # Native Kotlin (7 Widgets, AlarmActivity, IconSwitcher, AppUpdater + FileProvider, Biometrics, CSPRNG) & keystore.properties.example
├── test/                         # ชุดทดสอบ Vitest (14 suites / 101 tests)
└── topic/                        # เอกสารสเปกการออกแบบระบบ
```

### ข้อจำกัดที่ทราบ (Known Limitations)

- การตั้งค่าเชิงลึกของ System Mode (`SystemModePreferences` เช่น เปิด/ปิดแต่ละชนิดเหตุการณ์, Quiet Hours, sound mapping, สวิตช์เสียง/สั่น/typewriter แยกอิสระ) และประวัติเหตุการณ์ (`systemEventHistory`) เชื่อมต่อครบแล้วในระดับ engine, repository, Schema v2 migration และ JSON backup ส่วนหน้าจอควบคุมเฉพาะ (**System Control Center**) มีแผนเปิดตัวใน **Milestone 2**
- การทดสอบพฤติกรรมรันไทม์บนเครื่อง Android จริง (เช่น การรับ broadcast หลังรีบูตเครื่อง, เสียง/การสั่นบนฮาร์ดแวร์ และหน้าจอนาฬิกาปลุกบนหน้าจอล็อก) ยังไม่สามารถรันอัตโนมัติในสภาพแวดล้อมบิลด์แบบไม่มีอุปกรณ์เชื่อมต่อได้ (ตรวจผ่าน unit tests และ Gradle build แล้ว)

### เอกสารออกแบบ & ประวัติการเปลี่ยนแปลง

| ไฟล์ / ลิงก์ | เนื้อหา |
|---|---|
| [CHANGELOG.md](./CHANGELOG.md) | บันทึกการเปลี่ยนแปลงแยกตามเวอร์ชัน (ไทย / English) |
| [GitHub Releases](https://github.com/PondThiti/Awakened-APP/releases) | ดาวน์โหลดไฟล์ APK, `SHA256SUMS.txt` และ Release Notes |
| [topic/Awakened.md](./topic/Awakened.md) | สเปกเต็ม สูตร XP และเลเวล ฐานข้อมูล และแผนพัฒนา |
| [topic/Awakened-Onboarding-Questionnaire.md](./topic/Awakened-Onboarding-Questionnaire.md) | แบบสอบถามตอนเริ่มใช้ และกฎสร้างเควสต์จากคำตอบ |
| [topic/Awakened-Achievements.md](./topic/Awakened-Achievements.md) | รายละเอียดเงื่อนไขถ้วยรางวัลและความสำเร็จ |

### License & เครดิต

- ผู้พัฒนาหลักและรายละเอียดไลเซนส์โอเพนซอร์สทั้งหมดดูได้ที่ [CREDITS.md](./CREDITS.md) และ [assets/LICENSES.md](./assets/LICENSES.md)
- **ข้อควรรู้:** Awakened ไม่ใช่เครื่องมือทางการแพทย์ หากมีโรคประจำตัวหรืออาการผิดปกติ ควรปรึกษาแพทย์ก่อนเริ่มออกกำลังกาย

---

<a id="english"></a>
## English

**Awakened** is an **offline-first, local-privacy Life RPG** mobile app for Android that turns daily habits—workouts, hydration, meal tracking, focus sessions, and journaling—into XP, levels, ranks, and achievements alongside your own companion character.

> **Offline & Privacy Note:** All user data and core features stay **100% local on your device** (no accounts, no cloud sync, no ads, no analytics/tracking). Internet access is used **only** when checking or downloading official updates from GitHub Releases, and automatic daily checks can be switched off in Settings.

### What's in `v0.11.1` (`versionCode 13`)

- **System Activation Popup (`SYSTEM INITIALIZED`):** Centered HUD popup triggered when enabling System Mode showing `SYSTEM INITIALIZED`, current Player Rank & Level, Confirm and Skip actions, typewriter reveal, independent sound & haptic toggles, reduced-motion support, duplicate activation prevention, and alarm-screen conflict deferral.
- **System Event Management & Schema v2 Migration:** Priority event queue (`critical / high / normal / low`), ID + `dedupeKey` + cooldown deduplication across restarts, TTL expiration pruning, bounded persisted event history (`systemEventHistory`, max 100), Quiet Hours, per-kind sound mapping, native Android alarm-state conflict prevention via the single central `scheduler.ts`, and idempotent Schema v1 → v2 migration (`src/data/migrations.ts`) preserving legacy user data and JSON backups.
- **6 Original Companions & Character Themes:** Choose from **Inky**, **Mochi**, **Sprout**, **Nyx**, **Volt**, and **Ember**—each with 6 moods, rank evolutions (`E → M`), Thai/English dialogue, Light/Dark palettes + background motifs, generated from a single SVG source for both React Native and Android VectorDrawables.
- **Custom Accent Color Picker:** Defaults to your chosen companion's palette or customize freely with Hue/Tone sliders + HEX input, live WCAG 2.1 AA contrast preview, and reset button—synced across the app, widgets, alarm screen, and notifications.
- **6 Adaptive App Icons (with Android 13+ Monochrome):** Automatically switches launcher icons to match your companion via `activity-alias` without breaking widgets or deep links.
- **Companion Alarm, Notifications & 7 Android Home Widgets:** Animated companion with character voice lines on the full-screen alarm (`AwakenedAlarmActivity`), character avatars/lines in notifications, and 7 themed widgets including new **2×2 and 4×2 Companion Widgets** whose mood reflects your daily quest progress.
- **Optional System Mode (Off by Default):** Translucent glowing RPG HUD window with typewriter text, sound/haptics, event queue + skip, `STR / VIT / INT / WIL` status window, title display, and timed Emergency Quests—using the exact same fair quest/penalty rules with rest days respected (outside the app, standard notifications are used; full-screen remains strictly reserved for alarms).
- **Redesigned 5-Group Settings & Centralized TH/EN Localization:** Modular Settings (`Appearance / Notifications / Security / Data / About & Updates`) with compact rows and `(i)` popups, plus 100%-parity TH/EN dictionaries across TypeScript and Android XML.
- **In-App Updates via GitHub Releases:** Optional auto-check (max once per 24h) + manual check, concise changelog, progress bar download, mandatory **SHA-256 verification against `SHA256SUMS.txt`** before launching Android's installer, offline/rate-limit/permission handling, and zero embedded GitHub tokens.

### Upgrading to `v0.11.1`

- **From `v0.11.0`:** Upgrade directly in-place via the in-app GitHub updater (**Settings → About & Updates**) or by installing `Awakened-v0.11.1-android.apk`. Your data stays intact and migrates automatically to Schema v2.
- **From `v0.10.9` or older (Must Uninstall Old App First):** Starting with **`v0.11.0`**, release APKs are signed with a new private release keystore (replacing the old public `debug.keystore`). Follow these 4 steps to keep all your data:
  1. **Back up in your old app (`v0.10.9`):** Open **Profile → Settings → Data & Backup → Export JSON → Copy**, and save the JSON text outside the app.
  2. **Uninstall the old app:** Remove the previous **Awakened** installation from your device.
  3. **Install `v0.11.1`:** Install `Awakened-v0.11.1-android.apk`.
  4. **Restore your data:** Open the new app → **Profile → Settings → Data → Backup & Restore** → paste your saved JSON and tap **Import** *(if you previously enabled App Lock, set up your PIN again, as PIN hashes are intentionally excluded from backups for security)*.

### Known Limitations

- Persisted `SystemModePreferences` (per-kind event toggles, Quiet Hours, sound mapping, independent sound/haptic/typewriter toggles) and `systemEventHistory` are fully implemented in the engine, repository, Schema v2 migration, and JSON backup layers; their dedicated configuration & history UI (**System Control Center**) is planned for **Milestone 2**.
- Live Android hardware/emulator runtime verification (actual reboot broadcasts, physical audio/vibration audition, and lock-screen alarm UI handoff) is not run in headless automated builds (verified via unit tests and Gradle compilation).

### Permissions Used

- `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `USE_FULL_SCREEN_INTENT`, `WAKE_LOCK`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`: Reliable daily reminders and lock-screen mission alarms (with single-scheduler duplicate prevention).
- `CAMERA`: Optional food photo estimation and profile avatar selection.
- `INTERNET`, `REQUEST_INSTALL_PACKAGES`: Checking GitHub Releases and launching Android's installer only after SHA-256 verification passes.
- `INSTALL_SHORTCUT`: Pinning a home-screen profile shortcut when requested.

### Requirements & Build from Source

- **Android APK:** Android 7.0+ (API 24), ~120 MB free storage.
- **Source Build:** Node.js 18+, OpenJDK 17, Android SDK 35, and a private release keystore configured via `android/keystore.properties` (see `android/keystore.properties.example`) or `AWAKENED_UPLOAD_*` environment variables (release builds refuse to fall back to `debug.keystore`).
  ```bash
  npm install
  npm run typecheck
  npm test            # 14 suites / 101 unit tests
  npm run build:apk   # Signed APK + SHA256SUMS.txt on Windows PowerShell
  ```

- **Credits & Disclaimer:** See [CREDITS.md](./CREDITS.md) and [assets/LICENSES.md](./assets/LICENSES.md). Awakened is not a medical tool; consult a physician if you have health conditions before starting an exercise routine.

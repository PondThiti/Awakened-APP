# Awakened

[![Version](https://img.shields.io/badge/version-0.11.4-FFB88A?style=flat-square&labelColor=16142B)](https://github.com/PondThiti/Awakened-APP/releases)
[![Platform](https://img.shields.io/badge/platform-Android%207.0%2B%20(API%2024)-6EE7B7?style=flat-square&labelColor=16142B)](https://github.com/PondThiti/Awakened-APP/releases)
[![Stack](https://img.shields.io/badge/Expo%2052-React%20Native%200.76-FFE3CC?style=flat-square&labelColor=16142B)](#เทคโนโลยีที่ใช้จริง-tech-stack)
[![Credits & Licenses](https://img.shields.io/badge/licenses-Open%20Source%20(CREDITS.md)-9A4D1C?style=flat-square&labelColor=16142B)](./CREDITS.md)

**[ไทย](#ไทย) · [English](#english)**

> Your life is the game. Every day is a level up.

---

<a id="ไทย"></a>
## ไทย

แอปมือถือ Life RPG แบบ **Offline-First (ข้อมูลอยู่ในเครื่อง 100%)** ที่เปลี่ยนกิจวัตรประจำวันอย่างการออกกำลังกาย ดื่มน้ำ จดอาหาร จับเวลาโฟกัส และเขียนไดอารี ให้กลายเป็นการสะสม XP อัปเลเวล ไต่แรงค์ และเติบโตไปพร้อมตัวละครคู่หูของคุณ

> **หมายเหตุเรื่องการทำงานแบบออฟไลน์:** ฟีเจอร์หลักและข้อมูลผู้ใช้ทั้งหมดเก็บและประมวลผลในเครื่อง 100% ไม่ต้องสมัครสมาชิก ไม่มีคลาวด์ ไม่มีโฆษณา และไม่มีการติดตามพฤติกรรม — แอปใช้การเชื่อมต่ออินเทอร์เน็ต **เฉพาะ** ระบบตรวจสอบและดาวน์โหลดอัปเดตผ่าน GitHub Releases อย่างเป็นทางการ (ปิดอัตโนมัติได้ในหน้าตั้งค่า) และปุ่ม **"ค้นหาเพิ่มเติมออนไลน์"** ในหน้าอาหารเมื่อผู้ใช้กดค้นหาด้วยตนเองเท่านั้น (Open Food Facts, ไลเซนส์ ODbL)

### สถานะตอนนี้

**เวอร์ชัน `0.11.4`** (`versionCode 16`) — แอป Android (React Native 0.76.7 + Expo 52 + TypeScript + Native Kotlin) แบบออฟไลน์ 100%, เพิ่มตัวเลือก **สลับรูปแบบหน้าจอ New / Classic (`Beta`)** พร้อมพรีวิวจิ๋วและหน้าต่างเลือกครั้งเดียวสำหรับผู้ใช้เดิมที่อัปเดตจาก `<= 0.11.3`, เพิ่มคลัง **200 บทความ + 200 แผนวันนี้ (~15 นาที)** ครบ 8 หมวด (TH/EN) พร้อมระบบ **สุ่มไม่ซ้ำ (Shuffle Bag)** ที่เปลี่ยนใหม่ทุกวันตามเวลาเครื่องและสำรองลง JSON ได้ คงทุกฟีเจอร์จาก `0.11.3` (ขนาดหน้าจอ UI, System Mode ธีมเต็มแอป, แรงค์รายค่าสถานะ `E → S+`, ค้นหาอาหารล้วน) ครบทั้งสองเลย์เอาต์

📖 **อ่านเอกสารออกแบบเพิ่มเติมได้ที่ [สเปกและเอกสารออกแบบ](./topic/Awakened.md)**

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
- **System Mode & System Event Management (`Beta` — แนวหน้าต่างระบบ RPG, เปิด/ปิดได้ ค่าเริ่มต้นปิด):**
  - **ธีมเต็มแอป & หน้าต่างโฮโลแกรม:** เมื่อเปิด System Mode ทั้งแอปจะสลับเป็นธีม dark navy + แสงสีฟ้าไซแอน + ขอบขาว-ฟ้าบาง (และคืนค่าธีม/สีหลักเดิมทันทีเมื่อปิด) พร้อมหน้าต่าง **NOTIFICATION** และ **STATUS** ที่มีแอนิเมชันเปิด/ปิด 3 ขั้น (เคารพ `reduceEffects`, ไม่มี idle loop), แถบแคปซูล HP/MP และ Fatigue (`Beta` — คำนวณจากข้อมูลจริงของผู้เล่น) รวมถึงระบบคิวเหตุการณ์ (`priority`, `dedupeKey`, `expiresAtMs`, `systemEventHistory`, `quietHours`, `soundMapping`) และป้องกันการแสดงซ้อนหน้าจอนาฬิกาปลุก
  - **Schema v2 Migration (`src/data/migrations.ts`):** อัปเกรดโครงสร้างบันทึกข้อมูลแบบปลอดภัย รักษาข้อมูลเดิมครบ 100% และรองรับไฟล์สำรอง JSON ทั้งรุ่น v1 และ v2
  - คงหน้าต่างสถานะ `STR / VIT / INT / WIL` พร้อม **แรงค์รายค่าสถานะ `E → S+` (เพดาน 999)**, ฉายา และ **เควสต์ฉุกเฉินแบบจับเวลา** โดยใช้กฎเควสต์และบทลงโทษเดิม ไม่เพิ่มบทลงโทษให้หนักขึ้น วันพักยังใช้ได้ และตอนอยู่นอกแอปใช้แจ้งเตือนปกติเท่านั้น
- **หน้าตั้งค่า 5 หมวด, เลย์เอาต์ New / Classic (`Beta`), ขนาดหน้าจอ UI (`Beta`) & แปลภาษา TH/EN รวมศูนย์:** แยกเป็น 5 กลุ่มกระชับ (หน้าตา / การแจ้งเตือน / ความปลอดภัย / ข้อมูล / เกี่ยวกับและอัปเดต) สลับเลย์เอาต์ **ใหม่ (New)** หรือ **คลาสสิก (Classic)** ได้ทันทีพร้อมพรีวิวและบันทึกในไฟล์สำรอง, รองรับปรับขนาด UI (**เล็ก / ปกติ / ใหญ่ / ใหญ่พิเศษ** ผ่าน shared tokens โดยคงปุ่ม ≥ 48dp และไม่ตัดสระไทยที่ฟอนต์ 1.3), ซ่อนคำอธิบายยาวในปุ่ม `(i)` และรวมศูนย์ข้อความแปลทั้ง TypeScript และ Android XML
- **บทความและแผนวันนี้ (200 บทความ + 200 แผน, ระบบสุ่มไม่ซ้ำ TH/EN):** การ์ดหน้าแรกแสดงบทความสั้นและแผน 3 ขั้นตอน (~15 นาที) แยกถุงสุ่มไม่ซ้ำกันครบ 8 หมวดดูแลสุขภาวะทั่วไป เปลี่ยนใหม่ทุกวันตามเวลาเครื่อง คงเดิมเมื่อปิดเปิดแอปใหม่ในวันเดียวกัน กด **อ่านบทความถัดไป** และ **แผนถัดไป** ได้อิสระ พร้อมคำแนะนำปรับแผนอัตโนมัติ (Adaptive Recommendation) และสำรองลำดับในไฟล์ JSON (ไม่บวก XP จากแผน)
- **อัปเดตในแอปผ่าน GitHub Releases (จับคู่ลายเซ็นอัตโนมัติ):** เช็กเวอร์ชันล่าสุดจาก GitHub Releases สาธารณะอัตโนมัติไม่เกินวันละครั้ง (ปิดได้) + ปุ่มเช็กเองในเมนู **อัปเดตแอป** เดียว, ตรวจจับลายเซ็นของแอปในเครื่อง (`Debug` / `Release Key`) แล้วเลือกไฟล์ APK ที่ตรงกันให้อัตโนมัติ, ดาวน์โหลดพร้อมแถบความคืบหน้า และ **ตรวจ SHA-256 กับ `SHA256SUMS.txt` ทั้งตอนโหลดและก่อนเปิดตัวติดตั้ง** (ไม่มี token ฝังในแอป)
- **ฐานข้อมูลอาหารไทยออฟไลน์ (236 รายการ) + ค้นหาออนไลน์เสริม (Open Food Facts ODbL):** แสดงเฉพาะชื่ออาหารล้วนไม่ติดชื่อร้านหรือแบรนด์ (เก็บแบรนด์ไว้เฉพาะในคำค้นลับ), ค้นหาชื่อไทย/อังกฤษและกรองตามหมวดหมู่ ปรับจำนวนหน่วยบริโภคได้อิสระ แสดง kcal โปรตีน คาร์โบไฮเดรต ไขมัน แหล่งข้อมูล และป้าย "ค่าประมาณ" อ้างอิงจาก USDA FoodData Central (CC0) และ Open Food Facts (ODbL) พร้อมปุ่มเสริม **"ค้นหาเพิ่มเติมออนไลน์"** เฉพาะเมื่อผู้ใช้กดเอง
- **ฟีเจอร์ Life RPG ครบชุด:** Dashboard แบบโฟกัสจุดเดียว (หัวกระชับ, เควสต์วันนี้ขึ้นบนสุด, เครื่องมือเสริมในปุ่ม More, การ์ดรองพับได้), Activity Log & XP Ledger, Workout & Pomodoro Timer, Quest & Trophy Room (virtualized `FlatList`), ระบบแรงค์รายค่าสถานะ `E..S+` (0–999) + Rank Carousel (`E` ถึง `SS` + แรงค์ลับ), Journal & Mood Calendar, WheelTimePicker 12h/24h และ App Lock (PIN 4/6 หลัก + ลายนิ้วมือ)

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

> **อัปเกรดจาก `v0.11.3` เป็น `v0.11.4` โดยไม่ต้องลบแอป:**
> - **อัปเดตในแอป:** เข้า **โปรไฟล์ → ตั้งค่า → อัปเดตแอป** ระบบจะจับคู่ไฟล์ APK ให้ตรงกับลายเซ็นของแอปในเครื่องโดยอัตโนมัติและตรวจ SHA-256 ก่อนติดตั้ง
> - **ติดตั้งเองจาก GitHub Releases:**
>   - **`Awakened-v0.11.4-android-debug.apk` (Debug · `debug.keystore` v2):** ติดตั้งทับ `v0.11.3` / `v0.11.2` / `v0.11.1` สาย debug หรือ `v0.10.9` ได้ทันทีโดยไม่ต้องลบแอป
>   - **`Awakened-v0.11.4-release-key.apk` (Release Key · v3):** ติดตั้งทับ `v0.11.3` / `v0.11.2` / `v0.11.1` / `v0.11.0` สาย Release Key ได้โดยตรงโดยไม่ต้องลบแอป

#### ขั้นตอนติดตั้ง APK จาก GitHub Releases
1. ไปที่หน้า [GitHub Releases](https://github.com/PondThiti/Awakened-APP/releases) แล้วดาวน์โหลด **`Awakened-v0.11.4-android-debug.apk`** (ไฟล์หลัก) หรือ **`Awakened-v0.11.4-release-key.apk`** (สาย Release Key) พร้อม `SHA256SUMS.txt`
2. ตรวจสอบ checksum (ตัวเลือกเสริมบนคอมพิวเตอร์):
   ```powershell
   Get-FileHash .\Awakened-v0.11.4-android-debug.apk -Algorithm SHA256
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
| `INTERNET` | ใช้เฉพาะเช็ก/ดาวน์โหลดอัปเดตจาก GitHub Releases (ปิดอัตโนมัติได้) และค้นหาอาหารออนไลน์เมื่อผู้ใช้กดปุ่มเอง |
| `REQUEST_INSTALL_PACKAGES` | เปิดตัวติดตั้งของ Android หลังจากดาวน์โหลดและตรวจ SHA-256 ไฟล์อัปเดตผ่านแล้ว |
| `INSTALL_SHORTCUT` | ปักหมุดทางลัดโปรไฟล์บนหน้าโฮมเมื่อผู้ใช้กดเลือกเอง |

### เทคโนโลยีที่ใช้จริง (Tech Stack)

- **Expo ~52.0** + **React Native 0.76** + **TypeScript 5.3** + **react-native-svg**
- **Native Android (Kotlin 1.9.25):** วิดเจ็ตหน้าจอหลัก 7 แบบ (`AppWidgetProvider`), นาฬิกาปลุกเต็มจอและแจ้งเตือน (`AlarmManager`), สลับไอคอนแอป (`activity-alias`), อัปเดต APK + ตรวจ SHA-256 (`FileProvider`), สแกนลายนิ้วมือ (`BiometricPrompt`) และ CSPRNG (`SecureRandom`)
- **Storage:** `AsyncStorage` / `expo-sqlite` / `expo-file-system` พร้อม Schema v2 migration (`src/data/migrations.ts`) และระบบสำรอง/กู้คืนข้อมูล JSON
- **Testing:** `Vitest` ครอบคลุม 18 ชุดทดสอบ (**124 unit tests**): engines, stat ranks & 999 cap, UI scale & 48dp/Thai line-height guard, quest log enforcement, security/backup, WCAG 2.1 AA contrast, localization TH/EN parity, settings screen, 6 characters & SVGs, custom accent, companion native/widgets, app icons, System Mode & Schema v2 migration, scheduler, WheelTimePicker, GitHub updater/auto signing/version parity, offline Thai food DB (brand-free) + Open Food Facts client และ Android native autolinking guard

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
│   └── services/                 # Central scheduler, GitHub appUpdater, Native bridge, Sound, Thai Food DB & Open Food Facts client
├── scripts/                      # sync-widget-tokens.mjs, generate-character-assets.mjs, validate-daily-content.mjs
├── android/                      # Native Kotlin (7 Widgets, AlarmActivity, IconSwitcher, AppUpdater + FileProvider, Biometrics, CSPRNG) & keystore.properties.example
├── test/                         # ชุดทดสอบ Vitest (21 suites / 136 tests)
└── topic/                        # เอกสารสเปกการออกแบบระบบ
```

### ข้อจำกัดที่ทราบ (Known Limitations)

- **ฟีเจอร์สถานะ `Beta` ใน `v0.11.4`:** ตัวสลับ **รูปแบบหน้าจอ New / Classic (`Layout`)** (ตรวจผ่าน unit tests แล้ว รอทดสอบการแสดงผลบนเครื่อง Android จริง), ค่า HP/MP/Fatigue ในหน้าต่าง System **STATUS** (คำนวณแบบ deterministic จากบันทึกจริงในแอป ไม่ใช่เซนเซอร์ชีวภาพ), **System Mode** ธีมเต็มแอปและหน้าต่างโฮโลแกรมมีแอนิเมชัน (รอทดสอบบนเครื่อง Android จริง และหน้าจอควบคุมเชิงลึก **System Control Center** สำหรับ Quiet Hours/per-kind toggles/ประวัติมีแผนเปิดตัวใน Milestone 2), และ **ขนาดหน้าจอ UI (UI Size)** (ตรวจผ่าน unit test แล้ว รอทดสอบบนเครื่อง Android จริงที่เปิด System Font Scale 1.3)
- การทดสอบพฤติกรรมรันไทม์บนเครื่อง Android จริง (เช่น การอัปเกรดทับ `0.11.3 → 0.11.4`, การรับ broadcast หลังรีบูตเครื่อง, เสียง/การสั่นบนฮาร์ดแวร์ และหน้าจอนาฬิกาปลุกบนหน้าจอล็อก) ยังไม่สามารถรันอัตโนมัติในสภาพแวดล้อมบิลด์แบบไม่มีอุปกรณ์เชื่อมต่อได้ (ตรวจผ่าน unit tests และ Gradle build แล้ว)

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

> **Offline & Privacy Note:** All user data and core features stay **100% local on your device** (no accounts, no cloud sync, no ads, no analytics/tracking). Internet access is used **only** when checking/downloading official updates from GitHub Releases (auto-check can be disabled in Settings) or when you explicitly tap **"Search more online"** in Food Tracking (Open Food Facts, ODbL).

### What's in `v0.11.4` (`versionCode 16`)

- **Classic vs New UI Layout Switcher (`Beta`):** Added **Settings → Appearance → Layout** with schematic previews to switch instantly between **New** (`0.11.3` decluttered layout) and **Classic** (pre-`7c103dd` open layout) without restarting or altering saved data. Existing users upgrading from `<= 0.11.3` see a one-time chooser (dismissing keeps New; new installs default to New without a prompt). All screens share the same state/logic, support all `0.11.3` features (UI size, stat ranks, System Mode theme, food-only search), and keep fixed idle-loop/timer bugs out (`test/uiLayout.test.ts`).
- **200 Articles & 200 Daily Plans (Offline TH/EN):** Added `assets/config/articles.json` (200 general-wellbeing articles, ≤ 60-char titles, 2–3 sentences) and `assets/config/daily_plans.json` (200 doable 3-step ~15-minute plans), evenly balanced across 8 categories (25 each) and verified by `scripts/validate-daily-content.mjs` (`npm run validate:content`, `test/dailyContent.test.ts`) for exact counts, uniqueness, safety rules, and near-duplicate guards.
- **No-Repeat Daily Shuffle Bags:** Added `src/core/engine/dailyContentEngine.ts` with independent shuffle bags for articles and plans (200 unique draws per round, rollover item guaranteed different from the previous round's last item), local-day stability across app restarts, date-change rotation, **Next Article** and **Next Plan** buttons alongside the existing adaptive recommendation (zero XP for plans), JSON backup persistence, and resilient unknown/new ID handling (`test/dailyShuffleBag.test.ts`).
- **Full `0.11.3` Foundation Preserved:** UI Size (`Beta`), full-app holographic System Mode theme & animated NOTIFICATION/STATUS windows (`Beta`), per-stat ranks `E → S+` (hard cap 999), food-only search, and **21 test suites / 136 unit tests**.

### Upgrading to `v0.11.4`

- **In-App Updater:** Open **Profile → Settings → App Updates**. Awakened automatically picks the APK matching your installed signing key and verifies SHA-256 before launching Android's installer.
- **Manual APK Upgrade from GitHub Releases:**
  - **`Awakened-v0.11.4-android-debug.apk` (`debug.keystore` v2):** Installs directly over `v0.11.3` / `v0.11.2` / `v0.11.1` debug builds (or `v0.10.9`) with all data preserved.
  - **`Awakened-v0.11.4-release-key.apk` (Private Release Key v3):** Installs directly over `v0.11.3` / `v0.11.2` / `v0.11.1` / `v0.11.0` Release Key builds with all data preserved.

### Known Limitations

- **Beta Features in `v0.11.4`:** **Layout switcher (New / Classic)** (unit-tested, awaiting physical phone layout verification), derived HP/MP/Fatigue vitals inside System **STATUS** (deterministic formula from local logs, not biometric sensors), full-app **System Mode** theme & animated windows (awaiting physical Android verification; dedicated System Control Center UI planned for Milestone 2), and **UI Size** scaling (verified via automated tests, awaiting physical Android verification at System Font Scale 1.3).
- Live Android hardware/emulator runtime verification (including live `0.11.3 → 0.11.4` in-place upgrade testing, reboot broadcasts, audio/vibration, and lock-screen alarm UI handoff) requires a physical Android device or emulator.

### Permissions Used

- `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `USE_FULL_SCREEN_INTENT`, `WAKE_LOCK`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`: Reliable daily reminders and lock-screen mission alarms (with single-scheduler duplicate prevention).
- `INTERNET`, `REQUEST_INSTALL_PACKAGES`: Checking GitHub Releases (SHA-256 verified before launching Android's installer) and optional user-initiated Open Food Facts food lookup.
- `INSTALL_SHORTCUT`: Pinning a home-screen profile shortcut when requested.

### Requirements & Build from Source

- **Android APK:** Android 7.0+ (API 24), ~120 MB free storage.
- **Source Build:** Node.js 18+, OpenJDK 17, Android SDK 35, and a private release keystore configured via `android/keystore.properties` (see `android/keystore.properties.example`) or `AWAKENED_UPLOAD_*` environment variables (release builds refuse to fall back to `debug.keystore`).
  ```bash
  npm install
  npm run typecheck
  npm run validate:content
  npm test            # 21 suites / 136 unit tests
  npm run build:apk   # Signed APK + SHA256SUMS.txt on Windows PowerShell
  ```

- **Credits & Disclaimer:** See [CREDITS.md](./CREDITS.md) and [assets/LICENSES.md](./assets/LICENSES.md). Awakened is not a medical tool; consult a physician if you have health conditions before starting an exercise routine.

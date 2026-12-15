# Changelog

บันทึกการเปลี่ยนแปลงทั้งหมดของแอป **Awakened** (Life RPG) จัดรูปแบบตามมาตรฐาน Semantic Versioning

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

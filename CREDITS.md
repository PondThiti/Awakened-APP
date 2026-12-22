# Credits & Open-Source Licenses — Awakened (Life RPG)

## 0. Project Creator & Lead Developer
* **นาย ฐิติวุฒน์ วงศ์ละคร (Thitiwut Wonglakhon)** — ผู้สร้างและพัฒนาหลักโปรเจกต์ Awakened (Life RPG)
* การสนับสนุนผู้พัฒนา (Donation): ธนาคารกสิกรไทย (KBANK) `1638680528` นาย ฐิติวุฒน์ วงศ์ละคร

ตามข้อกำหนดใน `Awakened.md` (หัวข้อที่ 19 ไลเซนส์และเครดิต) โปรเจกต์นี้ใช้เฉพาะเครื่องมือและไลบรารีแบบฟรีและโอเพนซอร์สทั้งหมด:

## 1. Core Open-Source Libraries
| ไลบรารี | ไลเซนส์ | หน้าที่ |
|---|---|---|
| **React & React Native** | MIT | โครงสร้าง UI ข้ามแพลตฟอร์ม (Android / iOS / Web) |
| **Expo SDK** (`expo`, `expo-sqlite`, `expo-keep-awake`, `expo-haptics`) | MIT | ระบบฐานข้อมูล SQLite ในเครื่อง, Wakelock, Haptics |
| **AsyncStorage** (`@react-native-async-storage/async-storage`) | MIT | ระบบจัดเก็บสถานะแบบ Offline-first |
| **React Native SVG** (`react-native-svg`) | MIT | กราฟและองค์ประกอบเวกเตอร์ |
| **Vitest & TypeScript** | MIT / Apache-2.0 | ระบบตรวจสอบชนิดข้อมูลและ Unit Testing สำหรับ Core Engines |

## 2. Config & Data Assets (`assets/config/`)
| ไฟล์ | ที่มาและไลเซนส์ |
|---|---|
| `assets/config/xp_config.json` | งานออริจินัลตามสูตรใน `Awakened.md` (MIT) |
| `assets/config/quests.json` | คลังภารกิจออริจินัลตาม `Awakened.md` (MIT) |
| `assets/config/achievements.json` | ระบบเหรียญตราความสำเร็จออริจินัล (MIT) |
| `assets/config/thai_foods.json` | ฐานข้อมูลโภชนาการออฟไลน์ (ค่าประมาณเท่านั้น) อ้างอิงจากแหล่งข้อมูลเปิดที่ตรวจสอบแล้วด้านล่าง |
| `Awakened.ico` & `assets/icon.png` | ไอคอนหลักของแอป Awakened สำหรับติดตั้งบน Android (`mipmap-*`, `drawable-*`) และแสดงผลใน Header |
| `assets/icons/*.svg` (`AppIcons.tsx`) | ชุดไอคอนเวกเตอร์ SVG ดาวน์โหลดจาก [freeicons.io](https://freeicons.io/) (Iconly Essential Icons & Free Vector Sets) แสดงผลผ่าน `react-native-svg` |

## 3. Nutrition Data Sources & Attribution
ข้อมูลพลังงานและสารอาหาร (แคลอรี, โปรตีน, คาร์โบไฮเดรต, ไขมัน) ในแอปแสดงเป็น **ค่าประมาณ (Estimate)** เท่านั้น และใช้ข้อมูลจากแหล่งข้อมูลเปิดต่อไปนี้:

| แหล่งข้อมูล | ไลเซนส์ / เงื่อนไข | การใช้งานใน Awakened |
|---|---|---|
| **[USDA FoodData Central](https://fdc.nal.usda.gov/)** (FNDDS 2021–2023 & SR Legacy) | Public Domain (CC0 1.0) | ฐานข้อมูลออฟไลน์สำหรับวัตถุดิบ ผลไม้ ผัก เครื่องดื่ม และเมนูอาหารที่ตรวจสอบแล้วใน `assets/config/thai_foods.json` |
| **[Open Food Facts](https://world.openfoodfacts.org/)** (`search.openfoodfacts.org`) | [Open Database License (ODbL 1.0)](https://opendatacommons.org/licenses/odbl/) | ฐานข้อมูลออฟไลน์สำหรับสินค้าบรรจุภัณฑ์และอาหารพร้อมทานในไทย และเป็นแหล่งค้นหาเพิ่มเติมแบบออนไลน์เฉพาะเมื่อผู้ใช้กดปุ่มค้นหาเอง |
| **[INMU Thai FCD — สถาบันโภชนาการ มหาวิทยาลัยมหิดล](https://inmu.mahidol.ac.th/thaifcd/)** | Non-commercial use with permission & attribution | อ้างอิงเป็นลิงก์เท่านั้น **ไม่ได้ดูดข้อมูล (No scraping)** และไม่ได้คัดลอกชุดข้อมูล INMU มาใส่ในแอปโดยไม่ได้รับอนุญาต |

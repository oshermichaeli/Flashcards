# עושים החייאה לסיכומים

יחידת למידה (מטלת אמצע, תכנות 3, HIT) עבור בית הספר לאחים ולאחיות וולפסון.

## מבנה
- `index.html` – העמוד
- `css/style.css` – כל העיצוב; משתני העיצוב ב-`:root`
- `js/content-data.js` – כל הטקסטים שנבנים ב-JavaScript
- `js/scorm.js` – שכבת SCORM 1.2 מעל pipwerks, עם עבודה תקינה גם מחוץ ל-Moodle
- `js/state.js` – שמירה אוטומטית והמשך: `cmi.suspend_data` ו-`cmi.core.lesson_location` במודל, `localStorage` מחוץ למודל
- `lib/pipwerks/SCORM_API_wrapper.js` – ספריית pipwerks (MIT), בלי שינויים
- `js/companion.js` – הדמות המלווה, שמגיבה לפעולות הלומד
- `SCORM_SPEC.md` – המפרט: מה מדווחים, מתי, ומקרי קצה
- `js/progress.js` – התקדמות לפי פעילויות שהושלמו + עזרים
- `js/hero.js` – פנקס התלישה
- `js/activities.js` – שלבים 1–4 (סקר, תיקון כרטיסיות, אבחון, הדגמה)
- `js/studio.js` – סטודיו הכרטיסיות: תצוגה מקדימה, עריכה, תרגול, PDF
- `js/quiz.js` – הבוחן, המשוב והדיווח ל-LMS
- `js/main.js` – נקודת הכניסה
- `lib/bootstrap/` – Bootstrap 5.3 RTL (MIT)
- `images/` – דמויות ו-favicon

## צוות
כליל בן יהודה, אושר מיכאלי, אלינה חזנוב · קבוצה 6

## הפעלה
- **ב-Moodle:** מעלים את קובץ ה-ZIP כפעילות SCORM. הקובץ `imsmanifest.xml` נמצא בשורש החבילה.
- **מחוץ ל-Moodle:** פותחים את `index.html` בדפדפן. היחידה עובדת במלואה, והציון פשוט לא נשמר במערכת.

## דיווח ל-LMS (SCORM 1.2)
הפירוט המלא נמצא ב-`SCORM_SPEC.md`. בקצרה:
- `cmi.core.student_name`: השם הפרטי מוצג בפתיחה.
- `cmi.interactions.n`: ארבע שאלות הבוחן, עם id, type, student_response, correct_responses, result, weighting ו-time. נשלחות בהגשה, ומתווספות לפי `_count`.
- `cmi.core.score.raw` (0–100) ו-`cmi.core.lesson_status`: ‏passed או failed, ציון מעבר 70.
- `cmi.core.session_time` ביציאה. במצב צפייה (review) לא נכתב כלום.

## מקורות וזכויות
- Dunlosky et al. (2013), Psychological Science in the Public Interest, 14(1), 4–58.
- World Health Organization (2009), Your 5 Moments for Hand Hygiene.
- pipwerks SCORM API Wrapper (MIT), Philip Hutchison.
- Bootstrap 5.3 (MIT), אייקונים בהשראת Lucide (ISC), פונט Assistant (Google Fonts, OFL).
- איורי הדמויות נוצרו על ידי הצוות ב-ChatGPT; הרקע הוסר בעיבוד תמונה.

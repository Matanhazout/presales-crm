# Presales CRM

<div dir="rtl">

מערכת CRM קלה לצוות פריסייל: לוח Pipeline משותף, היסטוריית סטטוסים מלאה, כניסה מאובטחת עם קוד חד-פעמי (OTP) במייל, והתראות Push לטלפון בכל שינוי סטטוס. **הכול על שכבות חינמיות.**

## מה יש במערכת

| יכולת | איך |
|---|---|
| לוח Kanban לפי שלבי מכירה (גרירה במחשב, בחירה מרשימה בטלפון) | `src/components/board.tsx` |
| מדדים: עסקאות פתוחות, שווי Pipeline, נסגרו החודש, עסקאות תקועות 14+ ימים, צעד הבא באיחור | אותו קובץ |
| סינון לפי סוכן / "הלקוחות שלי" + חיפוש | אותו קובץ |
| עדכון חי – כשסוכן אחד מזיז עסקה, כולם רואים מיד | Supabase Realtime |
| דף לקוח: מסלול שלבים לחיץ, פרטים, צעד הבא, יומן פעילות + היסטוריית סטטוסים (מי ומתי) | `src/app/(app)/customers/[id]` |
| כניסה עם קוד במייל בלבד, רק לסוכנים שהוזמנו | `src/app/login` |
| התראות Push לכל הצוות על שינוי סטטוס (חוץ ממי ששינה) | `src/lib/push.ts`, `public/sw.js` |
| ניהול צוות: מנהל מוסיף סוכנים | `src/app/(app)/settings` |

שלבים ברירת מחדל: ליד חדש → יצירת קשר → Discovery → דמו → POC → הצעת מחיר → משא ומתן → זכייה / הפסד. אפשר לשנות בטבלה `pipeline_stages`.

## אבטחה

- **OTP במייל** דרך Supabase Auth; `shouldCreateUser: false` – אי אפשר להירשם לבד, רק סוכן שמנהל הוסיף.
- **Row Level Security** על כל הטבלאות: רק משתמש מחובר רואה נתונים; מחיקת לקוח – מנהל בלבד; היסטוריית סטטוסים נכתבת רק ע"י טריגר ב-DB ואי אפשר לזייף אותה.
- `SUPABASE_SERVICE_ROLE_KEY` נמצא רק בצד השרת (מסומן `server-only`).
- Proxy (`src/proxy.ts`) מרענן Session ומפנה לא-מחוברים ל-`/login`.

## התקנה (פעם אחת, ~15 דקות)

### 1. Supabase (חינם)
1. פתחו פרויקט ב-[supabase.com](https://supabase.com).
2. **SQL Editor** → הדביקו והריצו את `supabase/migrations/0001_init.sql`.
3. **Authentication → Sign In / Providers → Email**: ודאו ש-Email מופעל. כבו "Allow new users to sign up".
4. **Authentication → Emails → Magic Link** – החליפו את התבנית כך שתשלח קוד ולא קישור:
   ```html
   <h2>קוד הכניסה שלך ל-Presales CRM</h2>
   <p style="font-size:28px;letter-spacing:4px"><b>{{ .Token }}</b></p>
   <p>הקוד בתוקף לזמן קצר. אם לא ביקשת – התעלם.</p>
   ```
5. **SMTP חינמי (מומלץ)**: שרת המייל המובנה של Supabase מוגבל לכמה מיילים בשעה. חברו SMTP חינמי, למשל [Resend](https://resend.com) (3,000 בחודש) או [Brevo](https://brevo.com) (300 ביום), תחת **Authentication → Emails → SMTP Settings**.
6. **Project Settings → API** – העתיקו את ה-URL, את ה-anon key ואת ה-service_role key.

### 2. מפתחות Web Push
```bash
npx web-push generate-vapid-keys
```

### 3. משתני סביבה
```bash
cp .env.example .env.local   # ומלאו את הערכים
```

### 4. המנהל הראשון
ב-Supabase: **Authentication → Users → Add user** עם המייל שלכם, ואז ב-SQL Editor:
```sql
update public.profiles set role = 'admin', full_name = 'השם שלך' where email = 'you@company.com';
```
מעכשיו מוסיפים סוכנים מתוך האפליקציה (**הגדרות → צוות**).

### 5. הרצה מקומית
```bash
npm install
npm run dev
```

### 6. העלאה לאוויר (חינם) – Vercel
1. דחפו את הריפו ל-GitHub.
2. ב-[vercel.com](https://vercel.com) → **Add New Project** → בחרו את הריפו.
3. הוסיפו את כל משתני הסביבה מ-`.env.example`.
4. ב-Supabase → **Authentication → URL Configuration** הגדירו את ה-Site URL לכתובת של Vercel.

> Web Push דורש HTTPS – ב-Vercel זה אוטומטי. ב-`localhost` זה עובד גם בלי.

## התראות בטלפון
- **אנדרואיד (Chrome)**: נכנסים לאתר → **הגדרות** → "הפעל התראות".
- **אייפון (iOS 16.4+)**: פותחים ב-Safari → שיתוף → **הוסף למסך הבית** → פותחים את האפליקציה מהמסך הראשי → **הגדרות** → "הפעל התראות".

## מבנה
```
supabase/migrations/0001_init.sql   סכמת DB, טריגרים, RLS, Realtime
src/proxy.ts                        הגנת נתיבים + רענון Session
src/lib/actions.ts                  Server Actions (יצירה, עדכון, שינוי שלב + Push)
src/lib/push.ts                     שליחת Web Push וניקוי מנויים מתים
src/app/login                       כניסה עם OTP
src/app/(app)/                      לוח, לקוח, הגדרות
public/sw.js                        Service Worker להתראות
```

## רעיונות להמשך
- תזכורת יומית ב-Push על "צעד הבא" שהגיע מועדו (Vercel Cron / Supabase pg_cron).
- ייצוא ל-Excel, דוח המרה בין שלבים.
- Authenticator (TOTP) כשכבת אבטחה שנייה – Supabase MFA תומך בזה בחינם.

</div>

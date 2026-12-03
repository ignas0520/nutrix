# Priminimai (reminders)

## Kas veikia dabar
- Nustatymai: **Nustatymai → Priminimai** (`ReminderSettingsForm`), saugomi `user_preferences.reminders` (jsonb, RLS — tik savininkui). Numatytai **visi išjungti**.
- Kiekvieną priminimą (vanduo, treniruotė pagal dienas, rytinė/vakarinė savijauta, savaitės apžvalga) galima įjungti/išjungti atskirai ir nustatyti laiką; pagrindinis jungiklis išjungia visus.
- Rodymas: **pradžios ekrane** (`ReminderBanner`), kai programa atidaroma po nustatyto laiko ir tas dalykas šiandien dar neįrašytas (`dueReminders()` `src/lib/reminders.ts`, testuota). Paslėptas priminimas nerodomas iki dienos pabaigos (šioje naršyklėje).
- Naršyklės pranešimų leidimas **neprašomas**, nes pranešimai nesiunčiami. UI aiškiai tai sako.

## Ko reikia tikriems telefono pranešimams (kai programa uždaryta)
1. **Web Push raktai (VAPID)**: `npx web-push generate-vapid-keys` → `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (mailto:) Vercel aplinkoje.
2. **Lentelė `push_subscriptions`** (user_id, endpoint, p256dh, auth, created_at) su RLS ir testu `tests/integration/rls.test.ts`.
3. **Prenumerata**: tik vartotojui įjungus „Telefono pranešimai“ — `Notification.requestPermission()` → `registration.pushManager.subscribe()` → išsaugoti serveryje.
4. **`push` įvykis `public/sw.js`**: `self.registration.showNotification(...)` ir `notificationclick` → atidaryti nuorodą.
5. **Planuoklis**: Vercel Cron (pvz. kas 15 min.) → maršrutas su `CRON_SECRET`, kuris service-role klientu randa vartotojus, kuriems priminimas sueina (Vilniaus laikas, tos pačios taisyklės kaip `dueReminders()`), ir siunčia `web-push`. Pažymėti išsiųstus, kad nesikartotų tą dieną.
6. iOS: pranešimai veikia tik įdiegtai PWA (iOS 16.4+), ne Safari skirtuke.

Kol šių dalių nėra, programa niekur neteigia, kad pranešimas išsiųstas.

# Controle en checklijsten

Interne applicatie voor werkeenheden en zuiveringen van Waterschap Vechtstromen.

Fase 2 bevat inloggen, werkeenheden, zuiveringen, gebruikers, dashboard en het wijzigingenlog. Checklijsten uitvoeren en logboeken volgen pas na een aparte goedkeuring. De tabellen daarvoor staan al in de database, met sloten op gepubliceerde versies.

## Lokaal starten

```powershell
copy .env.example .env.local
npm install
npm run dev
```

Vul in `.env.local` alleen de project-URL en de anon key. De service role key hoort niet in de frontend.

## Eenmalig in Supabase

1. Maak een project op [supabase.com](https://supabase.com).
2. Open SQL Editor en voer `supabase/migrations/20261217170000_initial.sql` één keer uit. Voer daarna `supabase/migrations/20261222100500_revoke_public_function_execute.sql` uit.
3. Zet onder Authentication → Providers → Email nieuwe registratie uit. Wachtwoordlengte minimaal 8.
4. Zet onder Authentication → URL Configuration de site-URL op het adres van de app, en voeg `https://jouw-domein/wachtwoord` toe. Lokaal is dat `http://localhost:5173/wachtwoord`.
5. Zet e-mail klaar (SMTP of de ingebouwde mailer). Zonder mail komen uitnodigingen en resetmails niet aan.
6. Maak bij Authentication → Users het eerste account.
7. Voer daarna in de SQL Editor uit, met het echte adres en de echte naam:

```sql
update public.profiles
set role = 'central_admin',
    active = true,
    work_unit_id = null,
    full_name = 'Naam van de beheerder'
where email = 'jouw@adres';
```

8. Publiceer de functie `admin-users` uit `supabase/functions/admin-users`:

```powershell
npx supabase login
npx supabase link --project-ref jouw-project-ref
npx supabase functions deploy admin-users
```

Daarna maakt de centrale beheerder collega’s in de app. Zij kiezen zelf een wachtwoord via de mail.

## Deploy naar Vercel

Koppel de repository en zet daar dezelfde twee variabelen: `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY`. Voeg het Vercel-adres plus `/wachtwoord` toe aan de toegestane redirect-URL’s in Supabase.

## RLS lokaal testen

Met Docker en een draaiende lokale Supabase:

```powershell
npx supabase start
npm run test:rls
```

De test weigert elke URL die niet op localhost draait.

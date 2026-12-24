# The Bridge – Rebuilding Families

**The Bridge (Dildiy)** helps people find their roots and restore family connections in Ethiopia. It serves adoptees searching for their biological families, members of the Ethiopian diaspora, and adoptive families who want to stay connected to a child's heritage. The team is based in Addis Ababa.

This repository holds the organization's website.

## What the site offers

| Page | What it does |
| --- | --- |
| **Home** | Full-screen photo slideshow with the main menu and a "Find My Family" button. |
| **Our Mission** | Explains why The Bridge exists and how it works. |
| **Our Services** | The four services: Find My Family, Support a Family, Visit & Connect, and Explore Ethiopia. |
| **Success Stories** | Example reunion and support stories. |
| **Explore Ethiopia** | Heritage tours: culture, markets and historic sites such as Lalibela, Axum and Gondar. |
| **Get in Touch** | Contact details, office hours, and a message form with an option to request a Google Meet. |
| **Find My Family** | A three-step search request form: your contact details, the person you are looking for, extra details and photo or document uploads. Needs a free account. |
| **Sign In / My Account** | Create an account, sign in, reset a password, and see your requests and their status. |
| **Admin dashboard** | For The Bridge team: every request, with search, status, private files and team notes. Open it from My Account, or at `/?page=admin`. |

## How the forms work

**Find My Family** saves each request in a Supabase database, with uploaded photos and documents in private storage. The team is alerted by email, Telegram and WhatsApp, and manages requests in the admin dashboard. Until the Supabase keys are added (see below), the form falls back to opening the visitor's email app addressed to `info@thebridgeethiopia.com`, as before.

**Send a Message** on the contact page still opens the visitor's email app. To change the address, edit `CONTACT_EMAIL` in `src/contact.ts`.

## Accounts and requests: setup

The site uses [Supabase](https://supabase.com) (free plan) for sign-in, the request database and file storage, and a small Vercel function (`api/notify.ts`) for alerts.

**Who can see what.** A person sees only their own requests and files. Admins see everything. Uploaded files are never public: the dashboard opens them with links that expire after an hour. Team notes are visible to admins only. Alerts contain only the requester's name, who they are looking for and a dashboard link, never the other details or files.

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com). A region in Europe (for example Frankfurt) is closest to Ethiopia.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and press **Run**. This creates the tables, access rules and the private `request-files` storage bucket.
3. Under **Authentication > URL Configuration**, set **Site URL** to the live address (for example `https://thebridgeethiopia.com`) and add it under **Redirect URLs** as `https://thebridgeethiopia.com/**`. Add `http://localhost:3000/**` too if you run the site on your computer.
4. Under **Project Settings > API**, copy the **Project URL**, the **anon public** key and the **service_role** key for step 4.
5. Optional: Supabase's built-in email sender is limited to a few emails per hour. For real use, add your own email server under **Authentication > Emails > SMTP Settings** (Resend from step 2 works for this).

### 2. Email alerts (Resend)

Create a free account at [resend.com](https://resend.com), add and verify the `thebridgeethiopia.com` domain, and create an API key. Until the domain is verified, Resend only delivers to the email you signed up with.

### 3. Telegram alerts

1. In Telegram, message **@BotFather**, send `/newbot`, and copy the bot token it gives you.
2. Create a group for the team, add the bot, and send any message in the group.
3. Open `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser and copy the `chat.id` (a number, often starting with `-`). That is `TELEGRAM_CHAT_IDS`. Several can be separated by commas.

### 4. WhatsApp alerts (Meta WhatsApp Cloud API)

1. At [developers.facebook.com](https://developers.facebook.com), create an app of type **Business** and add **WhatsApp**. This needs a Meta Business account and a phone number for the sender that is not already used on WhatsApp.
2. In **WhatsApp > API Setup**, copy the **Phone number ID**. Create a permanent access token through a **System User** in Meta Business Settings (the temporary token on that page expires after 24 hours).
3. In **WhatsApp Manager > Message templates**, create a **Utility** template named `new_search_request` with this body, and wait for approval:
   `New Find My Family request from {{1}}. Please open the admin dashboard to review it.`
4. The admin numbers go in `WHATSAPP_ADMIN_NUMBERS` in international format without `+` (for example `251911234567`), separated by commas.

### 5. Add the keys in Vercel

In Vercel, open the project, then **Settings > Environment Variables**, and add these for **Production** (and Preview if you use it). Then redeploy.

| Name | Where it comes from | Needed for |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase Project URL | Sign-in and requests |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon public key | Sign-in and requests |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role key. Keep secret. | Alerts |
| `SITE_URL` | The live address, e.g. `https://thebridgeethiopia.com` | Dashboard link in alerts |
| `RESEND_API_KEY` | Resend API key | Email alerts |
| `ADMIN_EMAILS` | Team addresses, comma-separated | Email alerts |
| `NOTIFY_EMAIL_FROM` | e.g. `The Bridge <alerts@thebridgeethiopia.com>` on the verified domain | Email alerts |
| `TELEGRAM_BOT_TOKEN` | From @BotFather | Telegram alerts |
| `TELEGRAM_CHAT_IDS` | From `getUpdates` | Telegram alerts |
| `WHATSAPP_TOKEN` | Meta System User token | WhatsApp alerts |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta API Setup | WhatsApp alerts |
| `WHATSAPP_ADMIN_NUMBERS` | Team numbers, e.g. `251911234567` | WhatsApp alerts |
| `WHATSAPP_TEMPLATE` | Template name, default `new_search_request` | WhatsApp alerts |
| `WHATSAPP_TEMPLATE_LANG` | Template language code, default `en` | WhatsApp alerts |

Each alert channel stays off until its keys are present, so they can be added one at a time. `.env.example` lists the same names for running locally (copy it to `.env.local`).

### 6. Make yourself an admin

Create an account on the live site, then run this in the Supabase SQL Editor with your email:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'you@example.com';
```

Sign out and back in. **My Account** now shows an **Admin dashboard** button. Repeat for each team member.

## Run it on your computer

You need [Node.js](https://nodejs.org) version 20 or newer.

```bash
npm install      # first time only
npm run dev      # start the site at http://localhost:3000
```

Other commands:

```bash
npm run lint     # check the code for type errors
npm run build    # build the finished site into the dist/ folder
npm run preview  # preview the built site
```

Every push and pull request on GitHub runs `lint` and `build` automatically (see `.github/workflows/ci.yml`).

## Project layout

```
index.html                   Page title, description and fonts
src/main.tsx                 Starts the app
src/App.tsx                  Home screen, menu, slideshow and page switching
src/contact.ts               Contact email address and the email hand-off for forms
src/components/              One file per page (Mission, Services, Stories, Explore, Contact, Find My Family,
                             Account, Admin dashboard)
src/lib/                     Supabase connection, sign-in state and request types
api/notify.ts                Vercel function that sends email, Telegram and WhatsApp alerts
supabase/schema.sql          Database tables, access rules and private file storage
src/index.css                Tailwind CSS setup and fonts
```

Built with React 19, TypeScript, Vite, Tailwind CSS 4, Motion (animations), Lucide (icons) and Supabase.

`npm run dev` runs the site but not the alert function. To try alerts locally, use the [Vercel CLI](https://vercel.com/docs/cli): `vercel dev`.

## Before going live

These parts of the site are still placeholders and should be replaced with real information:

- **Phone number** `+251 11 123 4567` and the address on the contact page.
- **Social media buttons** (Instagram, Facebook, Twitter) on the contact page don't link anywhere yet.
- **Photos** come from Unsplash. To use your own, put them in a `public/` folder and change the image links in `src/App.tsx`, `src/components/StoriesPage.tsx`, `src/components/ExploreEthiopiaPage.tsx` and `src/components/MissionPage.tsx`.
- **Success stories** are examples. Replace them with real stories, shared with the families' permission.
- **Contact form** still relies on the visitor's email app.
- **Privacy notice**: since the site now stores personal records, add a short privacy policy saying what is collected, who sees it and how to ask for deletion.

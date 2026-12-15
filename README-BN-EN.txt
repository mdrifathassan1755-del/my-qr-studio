MY QR STUDIO — UPDATED PROJECT PACKAGE
======================================

এই প্যাকেজে আগের My QR Studio ফিচার অক্ষত রেখে Trial, Admin User Management, QR-এর নতুন ধরন, Page Theme/Design এবং Server-side Content Moderation-এর কোড যুক্ত করা হয়েছে।

মূল ফিচার
---------
- Responsive Page QR builder: লেখা, একাধিক ছবি, থিম, ডিজাইন ও social links।
- Login, Gmail registration, password recovery এবং sessionStorage-based tab session।
- নতুন User Registration সম্পন্ন হলেই, Admin Approval ছাড়াই ৭ দিনের Free Trial শুরু।
- Trial শেষ হলে create/edit/delete বন্ধ; QR scan করলে Expired Notice দেখায়। QR ডেটা ও ছবি সংরক্ষিত থাকে; Admin মেয়াদ বাড়ালে আগের QR আবার চালু হয়।
- Admin Dashboard: User ID, Gmail, status, access expiry, QR count এবং Approve/Extend/Unlimited/Suspend/Reactivate/Remove।
- User dashboard-এ Admin WhatsApp Contact: +8801788688667।
- ১০টি selectable color theme এবং ৫টি page layout design, preview-সহ।
- Image Only QR: একটি ছবি; scan করলে site header/title ছাড়াই full-screen image। Trial expiry-তে এটি বন্ধ হয়, data retained থাকে।
- Website QR: scan করলে Netlify redirect endpoint দিয়ে সরাসরি destination website-এ redirect হয়; Trial expiry-তে redirect বন্ধ হয়।
- WhatsApp, Facebook, Telegram, YouTube, TikTok ও custom website social buttons।
- QR PNG download।
- QR public content Netlify function দিয়ে serve হয়; anonymous direct database SELECT বন্ধ। QR image private bucket-এ থাকে এবং স্বল্পমেয়াদি signed URL দিয়ে দেখানো হয়।

DEPLOY করার আগে — জরুরি
----------------------
এই ZIP এখনো তোমার Live Netlify/Supabase project-এ deploy বা live-test করা হয়নি। প্রথমে নিচের ধাপগুলো অনুসরণ করতে হবে।

1) Supabase SQL — শুধু নতুন নিরাপদ Registration migration
   - `supabase/AUTO-TRIAL-REGISTRATION-MIGRATION.sql` একবার Supabase SQL Editor-এ Run করো।
   - `schema.sql`, `MIGRATE-AND-RUN.sql`, `TRIAL-ACCESS-MIGRATION.sql` বা পুরোনো approval migration আবার চালাবে না।
   - নতুন migration শুধু profile-এর trial fields ও registration trigger ঠিক করে; QR table, QR records, image bucket, stored images বা RLS policies পরিবর্তন করে না.

2) Netlify Environment Variables
   আগে থেকে থাকা variables রাখবে:
   - SUPABASE_URL
   - SUPABASE_SERVICE_ROLE_KEY (শুধু Netlify Functions environment-এ; কখনো public file বা chat-এ নয়)

   নতুন variable:
   - OPENAI_MODERATION_API_KEY (server-side content screening চালু করার জন্য; key শুধু Netlify Environment Variables-এ রাখবে, public/supabase-config.js-এ নয়)। Moderation ON থাকলে key না থাকলে বা API ব্যর্থ হলে QR save বন্ধ থাকবে; Moderation OFF থাকলে OpenAI API কল হবে না এবং basic checks চলবে।
   - ADMIN_WHATSAPP optional; international digits only. Default number +8801788688667।

3) Supabase Authentication URL Configuration
   Site URL: https://inquisitive-marzipan-39a62e.netlify.app
   Redirect URLs-এ site root এবং প্রয়োজনীয় wildcard URL রাখবে।

4) Netlify Deploy
   - ZIP extract করে project-এর সব ফাইল (netlify.toml-সহ) deploy করবে; শুধু index.html নয়।
   - Environment variable যোগ/পরিবর্তনের পর নতুন deploy করতে হবে।

5) Live test checklist
   - Existing Admin login ও User Management।
   - নতুন User registration-এ ৭ দিনের trial শুরু হচ্ছে কি না।
   - Page QR create/edit/delete এবং multiple images।
   - Image Only QR scan: header/title ছাড়া image full screen।
   - Website QR scan: target URL-এ redirect।
   - YouTube/TikTok icons and links।
   - Trial expiry হলে তিন ধরনের QR scan-এ access বন্ধ; Admin extend করলে আবার চালু।
   - User যেন অন্য User-এর QR বা Admin Dashboard access করতে না পারে।
   - Password recovery ও PNG download।

SECURITY LIMITATION
-------------------
- QR save server-side-এ moderation endpoint দিয়ে text এবং uploaded images screen করে; obvious adult/sexual product keywords ও domain patterns-ও block করা হয়।
- Automated moderation ১০০% নির্ভুল নয়। URL text/domain check সব destination website-এর সম্পূর্ণ page content পড়ে না; তাই সব ধরনের sexual product/link শনাক্ত হবে—এমন নিশ্চয়তা দেওয়া যায় না। Production ব্যবহারের আগে manual Admin review/report workflow যোগ করা ভালো।
- Moderation API key-এর ব্যবহার অনুযায়ী আলাদা API cost হতে পারে।
- SessionStorage tab-scoped; সাধারণত tab বন্ধ হলে session শেষ হয়, তবে browser tab restore/session restore আচরণে ব্যতিক্রম হতে পারে।

PASSWORD RECOVERY
-----------------
Forgot Password email OTP flow আগের মতোই রাখা হয়েছে। Recovery OTP বা password কাউকে দেবে না।

IMPORTANT
---------
এই প্যাকেজের JavaScript ও Netlify function syntax checks এবং HTML duplicate-ID checks চালানো হয়েছে। কিন্তু live Supabase, Netlify, browser, moderation API, QR scan ও storage flow পরীক্ষা করা হয়নি। SQL migration চালানো এবং deploy করার পর ধাপে ধাপে live test করা আবশ্যক।

IMPORTANT UPDATE NOTES:
- নতুন Registration সঙ্গে সঙ্গে ৭ দিনের Free Trial শুরু করবে; Admin Approval লাগবে না। Email confirmation চালু থাকলে Gmail confirm করে Login করতে হবে, কিন্তু Trial-এর গণনা Registration সময় থেকেই শুরু।
- `AUTO-TRIAL-REGISTRATION-MIGRATION.sql` ছাড়া অন্য কোনো SQL এই আপডেটের জন্য চালাবে না।
- QR listing/editing owner-verified Netlify functions ব্যবহার করে; User শুধু নিজের QR দেখতে/সম্পাদনা করতে পারে।
- মেয়াদ শেষ হলে QR তালিকার রেকর্ড থাকবে, কিন্তু Open/Edit/Delete action বন্ধ থাকবে; public scan-এ expired notice দেখাবে।

IMPORTANT DATABASE SETUP
You have already run AUTO-TRIAL-REGISTRATION-MIGRATION.sql and TRIAL-ACCESS-MIGRATION.sql.
Before deploying this ZIP, also run supabase/MODERATION-TOGGLE-MIGRATION.sql once in Supabase SQL Editor if the global app_settings table has not already been created. The save function intentionally fails closed when the moderation setting is missing.

ADMIN USER MANAGEMENT UPDATE
The dashboard now shows User ID, email, QR count, and access status/expiry. Actions include a fresh 7-day trial, extend by entered days, unlimited access, reactivate, suspend, and remove.

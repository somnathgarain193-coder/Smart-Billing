# Universal Retail — Android + Windows Build Setup

## কী যোগ করা হয়েছে
- Capacitor Android wrapper configuration
- Electron Windows desktop wrapper
- GitHub Actions workflows: `.github/workflows/android.yml` and `windows.yml`
- Web asset preparation script

## মোবাইল থেকে GitHub-এ যোগ করার নিয়ম
1. Repository-এর root-এ এই ZIP extract করে ফাইলগুলো আপলোড/merge করুন; পুরোনো `index.html`, `firebase-config.js`, `manifest.json`, `service-worker.js`, icon এবং database rules overwrite করবেন না।
2. `.github/workflows/`-এর দুই workflow ফাইলও upload করুন।
3. Commit করুন।
4. GitHub → Actions → Android APK → Run workflow।
5. Build শেষ হলে Artifacts থেকে `universal-retail-android-debug-apk` download করুন।
6. Windows build-এর জন্য Actions → Windows Installer → Run workflow; Artifacts থেকে EXE download করুন।

## গুরুত্বপূর্ণ সীমাবদ্ধতা
- এই configuration build pipeline যোগ করে; এটি নিজে থেকে Offline Billing/automatic Firebase sync তৈরি করে না।
- বর্তমান app-এ Firebase Realtime Database calls network-নির্ভর। Offline invoice queue, conflict handling, retry/sync এবং cross-device consistency আলাদাভাবে implement ও test করতে হবে।
- Android build এখানে cloud workflow-এ প্রথমবার Android platform scaffold তৈরি করে।
- Android artifact হলো debug APK, production/release APK নয়।
- Firebase web config-এ API key client-side identifier; Firebase Security Rules-ই access control দেয়। Password/service-account key কখনো repository-তে রাখবেন না।
- Build-এ external Firebase CDN modules ব্যবহৃত হচ্ছে; সম্পূর্ণ offline প্রথম launch/Authentication সমর্থন নিশ্চিত নয়।

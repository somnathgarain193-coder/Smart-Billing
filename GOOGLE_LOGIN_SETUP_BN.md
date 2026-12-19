# CounterStock Android Google Login Setup

এই পরিবর্তনে Capacitor 7-এর সঙ্গে সামঞ্জস্যপূর্ণ Firebase Authentication native plugin ব্যবহার করা হয়েছে। Firebase Spark plan-এ এই Google Authentication flow-এর জন্য Cloud Functions, Firebase Storage বা অন্য কোনো paid Firebase service প্রয়োজন নেই।

## Firebase Console-এ একবারের সেটআপ

1. Firebase Console → Project settings → General → Your apps-এ Android app যোগ করুন।
2. Android package name দিন: `com.universalretail.smartbilling`।
3. Android build-এর SHA-1 fingerprint যোগ করুন। GitHub Actions-এর Android APK build log-এ `signingReport` ধাপ থেকে SHA-1 পাওয়া যাবে।
4. Firebase Console → Authentication → Sign-in method-এ Google provider Enabled রাখুন।
5. Firebase Console-এ Android app-এর জন্য Google configuration সম্পূর্ণ করুন। যদি Console updated `google-services.json` দিতে বলে, সেটি repository root-এ `google-services.json` নামে যোগ করতে হবে এবং Android build workflow-তে `android/app/google-services.json`-এ কপি করতে হবে।

## গুরুত্বপূর্ণ

- এই workflow-এর বর্তমান APK হলো Debug APK। GitHub-hosted runner-এ debug signing certificate পুনরায় তৈরি হতে পারে; তাই নতুন build-এর SHA-1 আগেরটির থেকে আলাদা হতে পারে।
- একই APK-তে Google Login পরীক্ষা করতে হলে সেই APK build-এর SHA-1-ই Firebase-এ যোগ করতে হবে।
- স্থায়ী বিতরণের আগে আলাদা Release keystore তৈরি করে GitHub Actions secrets-এ নিরাপদে রাখতে হবে; keystore কখনো public repository-তে commit করবেন না।
- Chrome Browser-এর Google Login আগের popup flow-তেই থাকবে।
- Email/Password Login, Firebase Realtime Database Rules ও অন্যান্য app feature এই পরিবর্তনে বদলানো হয়নি।

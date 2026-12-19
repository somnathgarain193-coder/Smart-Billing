# CounterStock Android Google Login Setup

এই পরিবর্তনে Capacitor 7-এর সঙ্গে সামঞ্জস্যপূর্ণ Firebase Authentication native plugin ব্যবহার করা হয়েছে। Firebase Spark plan-এ এই Google Authentication flow-এর জন্য Cloud Functions, Firebase Storage বা অন্য কোনো paid Firebase service প্রয়োজন নেই।

## Firebase Console-এ একবারের সেটআপ

1. Firebase Console → Project settings → General → Your apps-এ Android app যোগ করুন।
2. Android package name দিন: `com.universalretail.smartbilling`।
3. Android APK workflow-এর `counterstock-android-signing-report` artifact download করে `Variant: debug` অংশের SHA-1 Firebase Console-এ যোগ করুন।
4. Firebase Console → Authentication → Sign-in method-এ Google provider Enabled রাখুন।
5. SHA-1 যোগ করার পর Firebase Console থেকে updated `google-services.json` download করুন এবং GitHub repository-র root-এ `google-services.json` নামে upload করুন। পরবর্তী Android build workflow এটি `android/app/google-services.json`-এ কপি করে Google services Gradle plugin চালু করবে। এই ফাইল ছাড়া native Google Login runtime-এ সম্পূর্ণ হবে না।

## গুরুত্বপূর্ণ

- এই workflow-এর বর্তমান APK হলো Debug APK। GitHub-hosted runner-এ debug signing certificate পুনরায় তৈরি হতে পারে; তাই নতুন build-এর SHA-1 আগেরটির থেকে আলাদা হতে পারে।
- একই APK-তে Google Login পরীক্ষা করতে হলে সেই APK build-এর SHA-1-ই Firebase-এ যোগ করতে হবে।
- স্থায়ী বিতরণের আগে আলাদা Release keystore তৈরি করে GitHub Actions secrets-এ নিরাপদে রাখতে হবে; keystore কখনো public repository-তে commit করবেন না।
- Chrome Browser-এর Google Login আগের popup flow-তেই থাকবে।
- Email/Password Login, Firebase Realtime Database Rules ও অন্যান্য app feature এই পরিবর্তনে বদলানো হয়নি।

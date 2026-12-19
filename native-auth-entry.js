import { Capacitor } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";

// Expose only the native bridge needed by the existing Firebase web-auth flow.
window.CounterStockNativeAuth = Object.freeze({ Capacitor, FirebaseAuthentication });

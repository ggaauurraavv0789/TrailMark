package in.teamcyprus.trailmark;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.telephony.SmsManager;
import android.telephony.SubscriptionManager;
import android.telephony.TelephonyManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * SMS and phone calls for the Impact check-in (prototype). It does not replace 112.
 * Every method answers with a result and never throws, so a failure here cannot close the app.
 */
@CapacitorPlugin(
    name = "Safety",
    permissions = {
        @Permission(alias = "sms", strings = { Manifest.permission.SEND_SMS }),
        @Permission(alias = "call", strings = { Manifest.permission.CALL_PHONE })
    }
)
public class SafetyPlugin extends Plugin {

    /** Never called by the app itself: only opened in the dialer, so a person decides. */
    private static final Set<String> EMERGENCY = new HashSet<>(Arrays.asList("112", "100", "101", "102", "108"));
    private static final long RETRY_MS = 30000;
    private static final long NO_REPORT_MS = 20000;
    private static final String SENT = "in.teamcyprus.trailmark.SMS_SENT";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<BroadcastReceiver> receivers = new ArrayList<>();
    private int next = 1;
    private int oldVolume = -1;

    private interface Report {
        void done(boolean ok, String reason);
    }

    private boolean has(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED;
    }

    private static String digits(String number) {
        return number == null ? "" : number.replaceAll("[^0-9+]", "");
    }

    private static boolean isEmergency(String number) {
        String n = digits(number);
        if (n.startsWith("+91")) n = n.substring(3);
        return EMERGENCY.contains(n);
    }

    private static JSObject answer(boolean ok, String reason) {
        JSObject o = new JSObject();
        o.put("ok", ok);
        if (reason != null) o.put("reason", reason);
        return o;
    }

    private boolean airplane() {
        return Settings.Global.getInt(getContext().getContentResolver(), Settings.Global.AIRPLANE_MODE_ON, 0) != 0;
    }

    private boolean sim() {
        TelephonyManager phone = (TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
        return phone != null && phone.getSimState() == TelephonyManager.SIM_STATE_READY;
    }

    private String state(String alias, String permission) {
        if (has(permission)) return "granted";
        return getPermissionState(alias) == PermissionState.DENIED ? "denied" : "prompt";
    }

    private JSObject stateNow() {
        JSObject out = new JSObject();
        try {
            out.put("sms", state("sms", Manifest.permission.SEND_SMS));
            out.put("call", state("call", Manifest.permission.CALL_PHONE));
            out.put("sim", sim());
            out.put("airplane", airplane());
        } catch (Throwable e) {
            out.put("error", String.valueOf(e.getMessage()));
        }
        return out;
    }

    /** { sms, call: granted | prompt | denied, sim, airplane }. Never asks. */
    @PluginMethod
    public void check(PluginCall call) {
        call.resolve(stateNow());
    }

    /** Asks for SMS and calls. Only used in the setup screen, after the reason is shown. */
    @PluginMethod
    public void ask(PluginCall call) {
        try {
            if (has(Manifest.permission.SEND_SMS) && has(Manifest.permission.CALL_PHONE)) call.resolve(stateNow());
            else requestPermissionForAliases(new String[] { "sms", "call" }, call, "asked");
        } catch (Throwable e) {
            call.resolve(stateNow());
        }
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        call.resolve(stateNow());
    }

    /**
     * Sends `text` to each of `numbers`. Answers after the first try with { results: [{ number, ok, reason }] }.
     * A failed number is tried once more after 30 seconds, and the result comes as an "sms" event.
     */
    @PluginMethod
    public void sendSms(PluginCall call) {
        List<String> numbers = new ArrayList<>();
        JSArray results = new JSArray();
        try {
            for (Object n : call.getArray("numbers", new JSArray()).toList()) numbers.add(digits(String.valueOf(n)));
            final String text = call.getString("text", "");
            final int[] left = { numbers.size() };
            if (numbers.isEmpty()) {
                finish(call, results);
                return;
            }
            for (final String number : numbers) {
                sendOne(number, text, (ok, reason) -> {
                    JSObject r = answer(ok, reason);
                    r.put("number", number);
                    results.put(r);
                    if (!ok) main.postDelayed(() -> again(number, text), RETRY_MS);
                    if (--left[0] == 0) finish(call, results);
                });
            }
        } catch (Throwable e) {
            JSObject out = answer(false, "failed");
            out.put("results", results);
            call.resolve(out);
        }
    }

    private void finish(PluginCall call, JSArray results) {
        JSObject out = new JSObject();
        out.put("results", results);
        call.resolve(out);
    }

    private void again(String number, String text) {
        sendOne(number, text, (ok, reason) -> {
            JSObject r = answer(ok, reason);
            r.put("number", number);
            r.put("retry", true);
            notifyListeners("sms", r);
        });
    }

    private SmsManager manager() {
        // The SIM chosen for SMS. On a phone set to "ask every time" there is none, so the SIM for calls is used.
        int id = SubscriptionManager.getDefaultSmsSubscriptionId();
        if (id == SubscriptionManager.INVALID_SUBSCRIPTION_ID) id = SubscriptionManager.getDefaultVoiceSubscriptionId();
        if (id == SubscriptionManager.INVALID_SUBSCRIPTION_ID) id = SubscriptionManager.getDefaultSubscriptionId();
        if (Build.VERSION.SDK_INT >= 31) {
            SmsManager m = getContext().getSystemService(SmsManager.class);
            return id == SubscriptionManager.INVALID_SUBSCRIPTION_ID ? m : m.createForSubscriptionId(id);
        }
        return id == SubscriptionManager.INVALID_SUBSCRIPTION_ID ? SmsManager.getDefault() : SmsManager.getSmsManagerForSubscriptionId(id);
    }

    /** One message, split into parts when it is long. `report` is called once, on the main thread. */
    private void sendOne(String number, String text, Report report) {
        final boolean[] told = { false };
        final BroadcastReceiver[] mine = { null };
        final Report once = (ok, reason) -> main.post(() -> {
            if (told[0]) return;
            told[0] = true;
            drop(mine[0]);
            try {
                report.done(ok, reason);
            } catch (Throwable ignored) {
                // The screen may be gone. Nothing more to do.
            }
        });
        try {
            if (isEmergency(number)) { once.done(false, "emergency"); return; }
            if (!has(Manifest.permission.SEND_SMS)) { once.done(false, "permission"); return; }
            if (airplane()) { once.done(false, "airplane"); return; }
            if (!sim()) { once.done(false, "nosim"); return; }
            SmsManager sms = manager();
            ArrayList<String> parts = sms.divideMessage(text);
            final int[] waiting = { parts.size() };
            final String action = SENT + "." + System.currentTimeMillis() + "." + (next++);
            mine[0] = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    int code = getResultCode();
                    if (code != Activity.RESULT_OK) once.done(false, code == SmsManager.RESULT_ERROR_NO_SERVICE || code == SmsManager.RESULT_ERROR_RADIO_OFF ? "nosignal" : "failed");
                    else if (--waiting[0] == 0) once.done(true, null);
                }
            };
            ContextCompat.registerReceiver(getContext(), mine[0], new IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED);
            receivers.add(mine[0]);
            ArrayList<PendingIntent> sent = new ArrayList<>();
            for (int i = 0; i < parts.size(); i++) {
                Intent back = new Intent(action).setPackage(getContext().getPackageName());
                sent.add(PendingIntent.getBroadcast(getContext(), next++, back, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_ONE_SHOT));
            }
            sms.sendMultipartTextMessage(number, null, parts, sent, null);
            main.postDelayed(() -> once.done(false, "noreport"), NO_REPORT_MS);
        } catch (Throwable e) {
            once.done(false, "failed");
        }
    }

    private void drop(BroadcastReceiver r) {
        if (r == null || !receivers.remove(r)) return;
        try {
            getContext().unregisterReceiver(r);
        } catch (Throwable ignored) {
            // Already gone.
        }
    }

    /** Places a call at once. Emergency numbers are refused here and only opened in the dialer. ok means the phone started the call, not that anyone answered. */
    @PluginMethod
    public void callNumber(PluginCall call) {
        String number = digits(call.getString("number", ""));
        try {
            if (isEmergency(number)) {
                JSObject out = answer(false, "emergency");
                out.put("dialer", openDialer(number));
                call.resolve(out);
                return;
            }
            String no = number.isEmpty() ? "failed" : !has(Manifest.permission.CALL_PHONE) ? "permission" : airplane() ? "airplane" : !sim() ? "nosim" : null;
            if (no != null) {
                call.resolve(answer(false, no));
                return;
            }
            open(new Intent(Intent.ACTION_CALL, Uri.fromParts("tel", number, null)));
            call.resolve(answer(true, null));
        } catch (Throwable e) {
            call.resolve(answer(false, "failed"));
        }
    }

    /** Opens the dialer with the number filled in. The person presses call. */
    @PluginMethod
    public void dial(PluginCall call) {
        boolean ok = openDialer(digits(call.getString("number", "")));
        call.resolve(answer(ok, ok ? null : "failed"));
    }

    private boolean openDialer(String number) {
        try {
            open(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", number, null)));
            return true;
        } catch (Throwable e) {
            return false;
        }
    }

    /** Opens the SMS app with the numbers and the text filled in. The person presses send. */
    @PluginMethod
    public void openSms(PluginCall call) {
        try {
            List<String> numbers = new ArrayList<>();
            for (Object n : call.getArray("numbers", new JSArray()).toList()) numbers.add(digits(String.valueOf(n)));
            Intent i = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + String.join(";", numbers)));
            i.putExtra("sms_body", call.getString("text", ""));
            open(i);
            call.resolve(answer(true, null));
        } catch (Throwable e) {
            call.resolve(answer(false, "failed"));
        }
    }

    private void open(Intent i) {
        Activity a = getActivity();
        if (a != null) {
            a.startActivity(i);
        } else {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }
    }

    /** on: full media volume for the countdown voice. off: back to how it was. */
    @PluginMethod
    public void loud(PluginCall call) {
        boolean ok = setLoud(Boolean.TRUE.equals(call.getBoolean("on", false)));
        call.resolve(answer(ok, ok ? null : "failed"));
    }

    private boolean setLoud(boolean on) {
        try {
            AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (audio == null) return false;
            if (on && oldVolume < 0) {
                oldVolume = audio.getStreamVolume(AudioManager.STREAM_MUSIC);
                audio.setStreamVolume(AudioManager.STREAM_MUSIC, audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC), 0);
            } else if (!on && oldVolume >= 0) {
                audio.setStreamVolume(AudioManager.STREAM_MUSIC, oldVolume, 0);
                oldVolume = -1;
            }
            return true;
        } catch (Throwable e) {
            return false;
        }
    }

    @Override
    protected void handleOnDestroy() {
        setLoud(false);
        for (BroadcastReceiver r : new ArrayList<>(receivers)) drop(r);
    }
}

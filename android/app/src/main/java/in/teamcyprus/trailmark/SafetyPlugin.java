package in.teamcyprus.trailmark;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.net.Uri;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;

/**
 * Opens the SMS app and the dialer for the Impact check-in (prototype). A person always presses send and call, so no permission is needed.
 * It does not replace 112. Every method answers with a result and never throws, so a failure here cannot close the app.
 */
@CapacitorPlugin(name = "Safety")
public class SafetyPlugin extends Plugin {

    private int oldVolume = -1;

    private static String digits(String number) {
        return number == null ? "" : number.replaceAll("[^0-9+]", "");
    }

    private static JSObject answer(boolean ok, String reason) {
        JSObject o = new JSObject();
        o.put("ok", ok);
        if (reason != null) o.put("reason", reason);
        return o;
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
    }
}

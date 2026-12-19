package in.teamcyprus.trailmark;

import android.Manifest;
import android.app.UiModeManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.location.LocationRequest;
import android.net.Uri;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Looper;
import android.provider.Settings;
import android.view.WindowManager;
import androidx.activity.OnBackPressedCallback;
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

/** Live GPS, steps and compass for a walk. Uses only Android framework classes. */
@CapacitorPlugin(
    name = "Walk",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "activity", strings = { Manifest.permission.ACTIVITY_RECOGNITION })
    }
)
public class WalkPlugin extends Plugin implements SensorEventListener {

    private LocationManager locations;
    private SensorManager sensors;
    private LocationListener listener;
    private boolean running = false;
    private boolean counting = false;
    private float firstSteps = -1;
    private long lastHeading = 0;
    private final float[] rot = new float[9];
    private final float[] upright = new float[9];
    private final float[] angles = new float[3];

    // When on, the phone's Back button is sent to the screen as a "back" event instead of closing the app.
    private final OnBackPressedCallback back = new OnBackPressedCallback(false) {
        @Override
        public void handleOnBackPressed() {
            notifyListeners("back", new JSObject());
        }
    };

    @Override
    public void load() {
        locations = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        sensors = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        getActivity().runOnUiThread(() -> getActivity().getOnBackPressedDispatcher().addCallback(getActivity(), back));
    }

    @PluginMethod
    public void guardBack(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> back.setEnabled(on));
        call.resolve();
    }

    private boolean has(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (has(Manifest.permission.ACCESS_FINE_LOCATION)) {
            askForSteps(call);
        } else {
            requestPermissionForAlias("location", call, "afterLocation");
        }
    }

    @PermissionCallback
    private void afterLocation(PluginCall call) {
        if (has(Manifest.permission.ACCESS_FINE_LOCATION)) {
            askForSteps(call);
        } else if (has(Manifest.permission.ACCESS_COARSE_LOCATION)) {
            call.reject("Only approximate location was allowed", "approximate");
        } else {
            call.reject("Location permission was refused", "denied");
        }
    }

    private boolean mayCountSteps() {
        return Build.VERSION.SDK_INT < 29 || has(Manifest.permission.ACTIVITY_RECOGNITION);
    }

    // Steps need their own permission on Android 10 and newer. The walk carries on if it is refused.
    // With askSteps false nothing is asked here: the follow screen explains first and then calls askSteps().
    private void askForSteps(PluginCall call) {
        if (Boolean.TRUE.equals(call.getBoolean("askSteps", true)) && !mayCountSteps() && getPermissionState("activity") != PermissionState.DENIED) {
            requestPermissionForAlias("activity", call, "afterSteps");
        } else {
            begin(call);
        }
    }

    @PermissionCallback
    private void afterSteps(PluginCall call) {
        begin(call);
    }

    /** { state }: granted, prompt, denied, or none when the phone has no step sensor. Never asks. */
    @PluginMethod
    public void stepsState(PluginCall call) {
        JSObject out = new JSObject();
        boolean sensor = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null || sensors.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR) != null;
        out.put("state", !sensor ? "none" : mayCountSteps() ? "granted" : getPermissionState("activity") == PermissionState.DENIED ? "denied" : "prompt");
        call.resolve(out);
    }

    /** Asks for the physical activity permission. If allowed, steps are counted from now on in the walk that is running. */
    @PluginMethod
    public void askSteps(PluginCall call) {
        if (mayCountSteps()) afterAskSteps(call);
        else requestPermissionForAlias("activity", call, "afterAskSteps");
    }

    @PermissionCallback
    private void afterAskSteps(PluginCall call) {
        JSObject out = new JSObject();
        out.put("steps", running && countSteps());
        call.resolve(out);
    }

    /** Starts the step sensors if they are allowed and not already on. */
    private boolean countSteps() {
        if (counting || !mayCountSteps()) return counting;
        firstSteps = -1;
        Sensor counter = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (counter != null) counting = sensors.registerListener(this, counter, SensorManager.SENSOR_DELAY_NORMAL);
        // The counter may report up to 10 seconds late. The detector tells of each step within about 2 seconds.
        Sensor detector = sensors.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR);
        if (detector != null) counting |= sensors.registerListener(this, detector, SensorManager.SENSOR_DELAY_NORMAL);
        return counting;
    }

    private void begin(PluginCall call) {
        if (running) stopAll();
        boolean on = Build.VERSION.SDK_INT >= 28 ? locations.isLocationEnabled() : locations.isProviderEnabled(LocationManager.GPS_PROVIDER);
        if (!on) {
            call.reject("Location is turned off on this phone", "off");
            return;
        }
        String provider = LocationManager.GPS_PROVIDER;
        if (Build.VERSION.SDK_INT >= 31 && locations.hasProvider(LocationManager.FUSED_PROVIDER)) {
            provider = LocationManager.FUSED_PROVIDER;
        }
        listener = new LocationListener() {
            @Override
            public void onLocationChanged(Location l) {
                sendFix(l);
            }

            @Override
            public void onStatusChanged(String p, int s, Bundle b) {}

            @Override
            public void onProviderEnabled(String p) {}

            @Override
            public void onProviderDisabled(String p) {}
        };
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                // Without QUALITY_HIGH_ACCURACY the fused provider may save power and leave real GPS off.
                LocationRequest request = new LocationRequest.Builder(1000)
                    .setQuality(LocationRequest.QUALITY_HIGH_ACCURACY)
                    .setMinUpdateIntervalMillis(1000)
                    .setMinUpdateDistanceMeters(0)
                    .build();
                locations.requestLocationUpdates(provider, request, getContext().getMainExecutor(), listener);
            } else {
                locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, listener, Looper.getMainLooper());
            }
        } catch (SecurityException e) {
            call.reject("Location permission was refused", "denied");
            return;
        }
        boolean steps = countSteps();
        Sensor rotation = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        boolean compass = rotation != null && sensors.registerListener(this, rotation, SensorManager.SENSOR_DELAY_UI);
        keepScreenOn(true);
        running = true;
        JSObject out = new JSObject();
        out.put("provider", provider);
        out.put("steps", steps);
        out.put("compass", compass);
        call.resolve(out);
    }

    private void sendFix(Location l) {
        JSObject f = new JSObject();
        f.put("lat", l.getLatitude());
        f.put("lng", l.getLongitude());
        f.put("acc", l.hasAccuracy() ? (double) l.getAccuracy() : 999.0);
        if (l.hasSpeed()) f.put("speed", (double) l.getSpeed());
        // The direction of movement, when the phone is sure enough of it.
        if (l.hasBearing() && (!l.hasBearingAccuracy() || l.getBearingAccuracyDegrees() <= 45)) f.put("course", (double) l.getBearing());
        f.put("t", l.getTime());
        boolean mock = Build.VERSION.SDK_INT >= 31 ? l.isMock() : l.isFromMockProvider();
        f.put("mock", mock);
        notifyListeners("fix", f);
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        if (e.sensor.getType() == Sensor.TYPE_STEP_COUNTER) {
            if (firstSteps < 0) firstSteps = e.values[0];
            JSObject s = new JSObject();
            s.put("count", Math.round(e.values[0] - firstSteps));
            notifyListeners("steps", s);
        } else if (e.sensor.getType() == Sensor.TYPE_STEP_DETECTOR) {
            notifyListeners("step", new JSObject());
        } else if (e.sensor.getType() == Sensor.TYPE_ROTATION_VECTOR) {
            long now = System.currentTimeMillis();
            if (now - lastHeading < 100) return; // at most 10 a second
            lastHeading = now;
            SensorManager.getRotationMatrixFromVector(rot, e.values);
            float[] use = rot;
            // rot[8] is near 1 when the phone lies flat. Held upright, measure where the back of the phone points.
            if (Math.abs(rot[8]) < 0.5f) {
                SensorManager.remapCoordinateSystem(rot, SensorManager.AXIS_X, SensorManager.AXIS_Z, upright);
                use = upright;
            }
            SensorManager.getOrientation(use, angles);
            double deg = (Math.toDegrees(angles[0]) + 360) % 360;
            JSObject h = new JSObject();
            h.put("deg", Math.round(deg * 10) / 10.0);
            notifyListeners("heading", h);
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    @PluginMethod
    public void stop(PluginCall call) {
        stopAll();
        call.resolve();
    }

    private void stopAll() {
        if (listener != null) locations.removeUpdates(listener);
        listener = null;
        sensors.unregisterListener(this);
        keepScreenOn(false);
        running = counting = false;
    }

    private void keepScreenOn(boolean on) {
        if (getActivity() == null) return;
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    /**
     * Nearby Wi-Fi routers: hardware id (BSSID) and signal only, never network names.
     * Returns the phone's latest scan and asks for a fresh one. Empty if Wi-Fi or location is off or refused.
     */
    @PluginMethod
    public void wifiScan(PluginCall call) {
        JSArray list = new JSArray();
        try {
            WifiManager wifi = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifi != null && has(Manifest.permission.ACCESS_FINE_LOCATION)) {
                wifi.startScan(); // may be skipped by Android's limit of 4 scans in 2 minutes; the last results are still used
                for (ScanResult r : wifi.getScanResults()) {
                    JSObject o = new JSObject();
                    o.put("bssid", r.BSSID);
                    o.put("level", r.level);
                    list.put(o);
                }
            }
        } catch (SecurityException e) {
            // No permission: return an empty list, Wi-Fi is only a supporting signal.
        }
        JSObject out = new JSObject();
        out.put("list", list);
        call.resolve(out);
    }

    /** Keeps the screen on without GPS, for the guard's gate code screen. */
    @PluginMethod
    public void keepAwake(PluginCall call) {
        keepScreenOn(Boolean.TRUE.equals(call.getBoolean("on", false)));
        call.resolve();
    }

    /** The theme chosen in the app. Android 12 and newer remember it, so the start screen before the app loads matches. */
    @PluginMethod
    public void nightMode(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31) {
            UiModeManager modes = (UiModeManager) getContext().getSystemService(Context.UI_MODE_SERVICE);
            int mode = Boolean.TRUE.equals(call.getBoolean("dark", false)) ? UiModeManager.MODE_NIGHT_YES : UiModeManager.MODE_NIGHT_NO;
            if (modes != null) modes.setApplicationNightMode(mode);
        }
        call.resolve();
    }

    /** Opens this app's page in Android settings, so a refused permission can be turned on. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** Opens the phone's location switch. */
    @PluginMethod
    public void openLocationSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** Google Maps in two-wheeler mode to a gate, or the web link if the app is missing. */
    @PluginMethod
    public void openMaps(PluginCall call) {
        Double lat = call.getDouble("lat"), lng = call.getDouble("lng");
        if (lat == null || lng == null) {
            call.reject("Missing lat or lng");
            return;
        }
        String to = lat + "," + lng;
        Intent nav = new Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=" + to + "&mode=l"));
        nav.setPackage("com.google.android.apps.maps");
        nav.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(nav);
        } catch (ActivityNotFoundException e) {
            Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/dir/?api=1&destination=" + to + "&travelmode=two-wheeler"));
            web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(web);
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        stopAll();
    }
}

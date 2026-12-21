package fr.mrkazar.petra;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Compte à rebours du repos sur l'écran verrouillé : une notification dont le chronomètre défile
 * tout seul (Android l'anime, sans service au premier plan), avec les boutons « +15 s » et « Passer ».
 * La notification de fin de repos (sonnerie, vibration) reste programmée à part par l'appli.
 */
@CapacitorPlugin(name = "RestTimer")
public class RestTimerPlugin extends Plugin {

    static final String CHANNEL = "repos_chrono";
    static final int NOTIF_ID = 1003;
    static final String EXTRA_KIND = "kind";

    private static RestTimerPlugin instance;

    @Override
    public void load() {
        instance = this;
        createChannel(getContext());
        try {
            createEndChannels(getContext());
        } catch (Exception ignored) {
            // réessayé par ensureChannels() avant chaque programmation
        }
    }

    static void createChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Repos en cours", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Compte à rebours du repos, visible écran verrouillé");
        ch.setSound(null, null);
        ch.enableVibration(false);
        ch.setShowBadge(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    /**
     * Canaux sonores joués sur le flux ALARME : ils sonnent fort même pendant une vidéo (YouTube…)
     * ou quand le volume des notifications est bas. Le plugin LocalNotifications impose le flux
     * notification, d'où ces canaux créés ici. Android fige un canal : changer le son = nouvel id.
     */
    static void createEndChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        // id, nom, son (res/raw)
        String[][] defs = {
            { "repos_alarme", "Fin du repos (double ding)", "double_ding" },
            { "minuteur_alarme", "Minuteur : changement d’étape (ding)", "ding" },
            { "minuteur_fin_alarme", "Minuteur : fin d’un exercice (triple ding)", "triple_ding" },
        };
        // Fin du repos / étapes sans son : le ding est joué par DingReceiver sur le volume média.
        for (boolean vibrate : new boolean[] { true, false }) {
            String id = vibrate ? "fin_silence" : "fin_silence_muet";
            if (nm.getNotificationChannel(id) != null) continue;
            NotificationChannel ch = new NotificationChannel(id, vibrate ? "Fin du repos et minuteur" : "Fin du repos et minuteur sans vibration", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Alerte visuelle ; le ding est joué par PETRA sur le volume média");
            ch.setSound(null, null);
            ch.enableVibration(vibrate);
            if (vibrate) ch.setVibrationPattern(new long[] { 0, 250, 150, 250 });
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        for (String[] d : defs) {
            Uri sound = Uri.parse("android.resource://" + ctx.getPackageName() + "/raw/" + d[2]);
            for (boolean vibrate : new boolean[] { true, false }) {
                String id = vibrate ? d[0] : d[0] + "_muet";
                if (nm.getNotificationChannel(id) != null) continue;
                NotificationChannel ch = new NotificationChannel(id, vibrate ? d[1] : d[1] + " sans vibration", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("Sonne fort même hors de l’appli, pendant une vidéo ou de la musique");
                ch.setSound(sound, attrs);
                ch.enableVibration(vibrate);
                if (vibrate) ch.setVibrationPattern(new long[] { 0, 250, 150, 250 });
                ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                nm.createNotificationChannel(ch);
            }
        }
    }

    /** Recrée au besoin les canaux sonores et dit lesquels existent vraiment (sinon Android jette la notification). */
    @PluginMethod
    public void ensureChannels(PluginCall call) {
        JSObject out = new JSObject();
        try {
            createEndChannels(getContext());
        } catch (Exception e) {
            out.put("error", String.valueOf(e));
        }
        NotificationManager nm = getContext().getSystemService(NotificationManager.class);
        JSObject ok = new JSObject();
        String[] ids = { "fin_silence", "fin_silence_muet", "repos_alarme", "repos_alarme_muet", "minuteur_alarme", "minuteur_alarme_muet", "minuteur_fin_alarme", "minuteur_fin_alarme_muet" };
        for (String id : ids) ok.put(id, Build.VERSION.SDK_INT < Build.VERSION_CODES.O || (nm != null && nm.getNotificationChannel(id) != null));
        out.put("channels", ok);
        call.resolve(out);
    }

    /** Programme des dings : items [{ id, at, sound }], volume 0..1. */
    @PluginMethod
    public void scheduleDings(PluginCall call) {
        JSArray items = call.getArray("items");
        Double vol = call.getDouble("volume");
        float volume = vol == null ? 0.8f : vol.floatValue();
        try {
            for (int k = 0; items != null && k < items.length(); k++) {
                org.json.JSONObject o = items.getJSONObject(k);
                DingReceiver.schedule(getContext(), o.getInt("id"), o.getLong("at"), o.getString("sound"), volume);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject(String.valueOf(e));
        }
    }

    @PluginMethod
    public void cancelDings(PluginCall call) {
        JSArray ids = call.getArray("ids");
        try {
            for (int k = 0; ids != null && k < ids.length(); k++) DingReceiver.cancel(getContext(), ids.getInt(k));
            call.resolve();
        } catch (Exception e) {
            call.reject(String.valueOf(e));
        }
    }

    /** Son importé par l'utilisateur (base64), rejoué 1, 2 ou 3 fois selon le moment. Sans data : retour au son par défaut. */
    @PluginMethod
    public void setCustomSound(PluginCall call) {
        String data = call.getString("data");
        android.content.SharedPreferences prefs = getContext().getSharedPreferences(DingReceiver.PREFS, Context.MODE_PRIVATE);
        try {
            if (data == null || data.isEmpty()) {
                prefs.edit().putBoolean(DingReceiver.PREF_CUSTOM, false).apply();
                DingReceiver.customFile(getContext()).delete();
            } else {
                byte[] bytes = android.util.Base64.decode(data, android.util.Base64.DEFAULT);
                try (java.io.FileOutputStream out = new java.io.FileOutputStream(DingReceiver.customFile(getContext()))) {
                    out.write(bytes);
                }
                prefs.edit().putBoolean(DingReceiver.PREF_CUSTOM, true).apply();
            }
            call.resolve();
        } catch (Exception e) {
            call.reject(String.valueOf(e));
        }
    }

    @PluginMethod
    public void playDing(PluginCall call) {
        Double vol = call.getDouble("volume");
        DingReceiver.play(getContext().getApplicationContext(), call.getString("sound"), vol == null ? 0.8f : vol.floatValue(), null);
        call.resolve();
    }

    private PendingIntent action(Context ctx, String kind, int code) {
        Intent i = new Intent(ctx, RestActionReceiver.class);
        i.putExtra(EXTRA_KIND, kind);
        return PendingIntent.getBroadcast(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @PluginMethod
    public void show(PluginCall call) {
        Double endsAtD = call.getDouble("endsAt");
        if (endsAtD == null) {
            call.reject("endsAt manquant");
            return;
        }
        long endsAt = endsAtD.longValue();
        long left = endsAt - System.currentTimeMillis();
        Context ctx = getContext();
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (left <= 0 || nm == null) {
            if (nm != null) nm.cancel(NOTIF_ID);
            call.resolve();
            return;
        }
        createChannel(ctx);
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        PendingIntent openPi = open == null ? null : PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ? new Notification.Builder(ctx, CHANNEL) : new Notification.Builder(ctx);
        b.setSmallIcon(R.drawable.ic_stat_petra)
            .setContentTitle(call.getString("title", "Repos"))
            .setContentText(call.getString("body", ""))
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setWhen(endsAt)
            .setShowWhen(true)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_STOPWATCH)
            .setPriority(Notification.PRIORITY_LOW)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(new Notification.Action.Builder(null, "+15 s", action(ctx, "add", 1)).build())
            .addAction(new Notification.Action.Builder(null, "Passer", action(ctx, "skip", 2)).build());
        // Disparaît toute seule à la fin du repos (sinon le chronomètre passerait en négatif).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) b.setTimeoutAfter(left);
        if (openPi != null) b.setContentIntent(openPi);
        try {
            nm.notify(NOTIF_ID, b.build());
        } catch (SecurityException e) {
            // Notifications refusées : le minuteur à l'écran reste la référence.
        }
        call.resolve();
    }

    @PluginMethod
    public void hide(PluginCall call) {
        cancel(getContext());
        call.resolve();
    }

    static void cancel(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(NOTIF_ID);
    }

    /** Bouton de la notification : transmis à l'appli (gardé jusqu'à ce qu'elle l'écoute). */
    static void onAction(String kind) {
        RestTimerPlugin p = instance;
        if (p == null) return;
        JSObject data = new JSObject();
        data.put("kind", kind);
        p.notifyListeners("action", data, true);
    }
}

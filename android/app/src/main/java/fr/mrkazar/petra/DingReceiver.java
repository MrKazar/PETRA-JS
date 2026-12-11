package fr.mrkazar.petra;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;

/**
 * Joue les dings (fin du repos, étapes du minuteur) sur le volume MÉDIA, comme YouTube :
 * ils s'entendent même téléphone en vibreur, appli en arrière-plan ou écran verrouillé.
 * Programmés à la seconde près par AlarmManager ; la vidéo en cours baisse le temps du ding.
 */
public class DingReceiver extends BroadcastReceiver {

    static final String EXTRA_SOUND = "sound";
    static final String EXTRA_VOLUME = "volume";

    @Override
    public void onReceive(Context context, Intent intent) {
        final PendingResult pending = goAsync();
        play(context.getApplicationContext(), intent.getStringExtra(EXTRA_SOUND), intent.getFloatExtra(EXTRA_VOLUME, 0.8f), pending::finish);
    }

    static void play(Context ctx, String sound, float volume, Runnable done) {
        if (sound == null || volume <= 0f) {
            if (done != null) done.run();
            return;
        }
        int res = ctx.getResources().getIdentifier(sound, "raw", ctx.getPackageName());
        if (res == 0) {
            if (done != null) done.run();
            return;
        }
        AudioAttributes attrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        AudioFocusRequest focus = null;
        if (am != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attrs).build();
            am.requestAudioFocus(focus);
        }
        final AudioFocusRequest f = focus;
        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(attrs);
            mp.setDataSource(ctx, Uri.parse("android.resource://" + ctx.getPackageName() + "/" + res));
            float v = Math.min(1f, volume);
            mp.setVolume(v, v);
            mp.setOnCompletionListener((p) -> {
                p.release();
                if (am != null && f != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) am.abandonAudioFocusRequest(f);
                if (done != null) done.run();
            });
            mp.setOnErrorListener((p, what, extra) -> {
                p.release();
                if (done != null) done.run();
                return true;
            });
            mp.prepare();
            mp.start();
        } catch (Exception e) {
            if (done != null) done.run();
        }
    }

    private static PendingIntent intent(Context ctx, int id, String sound, float volume, int flags) {
        Intent i = new Intent(ctx, DingReceiver.class);
        i.setData(Uri.parse("petra://ding/" + id));
        if (sound != null) i.putExtra(EXTRA_SOUND, sound);
        i.putExtra(EXTRA_VOLUME, volume);
        return PendingIntent.getBroadcast(ctx, 5000 + id, i, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    static void schedule(Context ctx, int id, long at, String sound, float volume) {
        AlarmManager alarms = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        PendingIntent pi = intent(ctx, id, sound, volume, PendingIntent.FLAG_UPDATE_CURRENT);
        boolean exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms();
        if (exact) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }

    static void cancel(Context ctx, int id) {
        AlarmManager alarms = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = intent(ctx, id, null, 0f, PendingIntent.FLAG_NO_CREATE);
        if (alarms != null && pi != null) {
            alarms.cancel(pi);
            pi.cancel();
        }
    }
}

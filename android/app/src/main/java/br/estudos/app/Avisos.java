package br.estudos.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Avisos no celular (véspera e dia das provas, avaliações abertas no COC).
 * A tela manda a lista inteira; aqui cancelamos os antigos e marcamos os novos.
 * A lista fica guardada para remarcar depois que o celular reinicia.
 */
public final class Avisos {
    static final String CANAL = "avisos";
    static final String EXTRA_WHATSAPP = "whatsapp";

    private Avisos() { }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("avisos", Context.MODE_PRIVATE); }

    /** json: [{id, quando (ms), titulo, texto, whatsapp}] */
    static void agendar(Context c, String json) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        try {
            JSONArray velhos = new JSONArray(prefs(c).getString("lista", "[]"));
            for (int i = 0; i < velhos.length(); i++) am.cancel(intencao(c, velhos.getJSONObject(i)));
        } catch (Exception e) { }
        prefs(c).edit().putString("lista", json).apply();
        marcar(c, json);
    }

    static void remarcarDepoisDeReiniciar(Context c) {
        marcar(c, prefs(c).getString("lista", "[]"));
    }

    private static void marcar(Context c, String json) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        long agora = System.currentTimeMillis();
        try {
            JSONArray l = new JSONArray(json);
            for (int i = 0; i < l.length() && i < 200; i++) {
                JSONObject a = l.getJSONObject(i);
                long quando = a.optLong("quando");
                if (quando < agora - 60000) continue;
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, Math.max(quando, agora + 2000), intencao(c, a));
            }
        } catch (Exception e) { }
    }

    private static PendingIntent intencao(Context c, JSONObject a) {
        Intent i = new Intent(c, AvisoReceiver.class)
            .putExtra("id", a.optString("id"))
            .putExtra("titulo", a.optString("titulo"))
            .putExtra("texto", a.optString("texto"))
            .putExtra(EXTRA_WHATSAPP, a.optString("whatsapp"));
        return PendingIntent.getBroadcast(c, a.optString("id").hashCode(), i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Mostra o aviso, com o botão "Mandar no grupo" (abre o WhatsApp com a mensagem pronta). */
    static void mostrar(Context c, String id, String titulo, String texto, String whatsapp) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CANAL) == null) {
            NotificationChannel ch = new NotificationChannel(CANAL, "Provas e avaliações", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Avaliações abertas no COC e provas de amanhã e de hoje");
            nm.createNotificationChannel(ch);
        }
        Intent abrir = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent piAbrir = PendingIntent.getActivity(c, ("a" + id).hashCode(), abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CANAL) : new Notification.Builder(c);
        b.setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setStyle(new Notification.BigTextStyle().bigText(texto))
            .setAutoCancel(true)
            .setContentIntent(piAbrir);
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        if (whatsapp != null && !whatsapp.isEmpty()) {
            Intent grupo = new Intent(c, MainActivity.class).putExtra(EXTRA_WHATSAPP, whatsapp)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent piGrupo = PendingIntent.getActivity(c, ("w" + id).hashCode(), grupo, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.addAction(new Notification.Action.Builder(null, "Mandar no grupo", piGrupo).build());
        }
        try { nm.notify(id.hashCode(), b.build()); } catch (SecurityException e) { }
    }
}

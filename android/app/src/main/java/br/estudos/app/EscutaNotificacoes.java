package br.estudos.app;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Parcelable;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.Normalizer;

/**
 * Copia as notificações dos apps da escola (ClassApp e os que o usuário escolher) para o Estudos.
 * Tudo fica só no celular (SharedPreferences); a tela principal lê com Ponte.capturas().
 * Do WhatsApp, só conversas de grupo cujo nome bate com os grupos escolhidos.
 */
public class EscutaNotificacoes extends NotificationListenerService {
    static final String PREFS = "escuta";
    private static final int MAXIMO = 300;

    static boolean permitida(Context c) {
        String l = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        return l != null && l.contains(new ComponentName(c, EscutaNotificacoes.class).flattenToString());
    }

    static void configurar(Context c, String pacotes, String grupos) {
        c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("pacotes", pacotes).putString("grupos", grupos).apply();
    }

    static String capturas(Context c, long desde) {
        try {
            JSONArray todas = new JSONArray(c.getSharedPreferences(PREFS, MODE_PRIVATE).getString("capturas", "[]"));
            JSONArray r = new JSONArray();
            for (int i = 0; i < todas.length(); i++) if (todas.getJSONObject(i).optLong("quando") > desde) r.put(todas.get(i));
            return r.toString();
        } catch (Exception e) { return "[]"; }
    }

    private static String sem(String s) {
        return Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase();
    }
    private static String txt(Bundle b, String k) { CharSequence s = b.getCharSequence(k); return s == null ? "" : s.toString().trim(); }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
            String pacote = sbn.getPackageName();
            JSONArray pacotes = new JSONArray(p.getString("pacotes", "[]"));
            boolean serve = false;
            for (int i = 0; i < pacotes.length(); i++) if (pacote.equals(pacotes.optString(i))) serve = true;
            if (!serve) return;
            Notification n = sbn.getNotification();
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle x = n.extras;
            String titulo = txt(x, Notification.EXTRA_TITLE);
            String conversa = txt(x, Notification.EXTRA_CONVERSATION_TITLE);
            String texto = txt(x, Notification.EXTRA_BIG_TEXT);
            if (texto.isEmpty()) {
                CharSequence[] linhas = x.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
                if (linhas != null && linhas.length > 0) {
                    StringBuilder sb = new StringBuilder();
                    for (CharSequence l : linhas) sb.append(sb.length() > 0 ? "\n" : "").append(l);
                    texto = sb.toString();
                }
            }
            // conversa (MessagingStyle): a última mensagem é a nova
            Parcelable[] msgs = x.getParcelableArray(Notification.EXTRA_MESSAGES);
            if (texto.isEmpty() && msgs != null && msgs.length > 0 && msgs[msgs.length - 1] instanceof Bundle) {
                Bundle m = (Bundle) msgs[msgs.length - 1];
                CharSequence t = m.getCharSequence("text"), s = m.getCharSequence("sender");
                if (t != null) texto = (s != null ? s + ": " : "") + t;
            }
            if (texto.isEmpty()) texto = txt(x, Notification.EXTRA_TEXT);
            if (texto.isEmpty() && titulo.isEmpty()) return;

            if (pacote.startsWith("com.whatsapp")) {
                boolean grupo = x.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false) || !conversa.isEmpty();
                if (!grupo) return;
                String nome = sem(conversa.isEmpty() ? titulo : conversa);
                JSONArray grupos = new JSONArray(p.getString("grupos", "[]"));
                boolean bate = false;
                for (int i = 0; i < grupos.length(); i++) { String g = sem(grupos.optString(i)).trim(); if (!g.isEmpty() && nome.contains(g)) bate = true; }
                if (!bate) return;
            }

            String app = pacote;
            try { PackageManager pm = getPackageManager(); app = pm.getApplicationLabel(pm.getApplicationInfo(pacote, 0)).toString(); } catch (Exception ignorada) { }

            synchronized (EscutaNotificacoes.class) {
                JSONArray todas = new JSONArray(p.getString("capturas", "[]"));
                for (int i = Math.max(0, todas.length() - 60); i < todas.length(); i++) {
                    JSONObject o = todas.getJSONObject(i);
                    if (pacote.equals(o.optString("pacote")) && texto.equals(o.optString("texto")) && titulo.equals(o.optString("titulo"))) return;
                }
                JSONObject o = new JSONObject();
                o.put("quando", Math.max(System.currentTimeMillis(), sbn.getPostTime()));
                o.put("pacote", pacote); o.put("app", app); o.put("titulo", titulo); o.put("texto", texto); o.put("conversa", conversa);
                todas.put(o);
                JSONArray guardar = new JSONArray();
                for (int i = Math.max(0, todas.length() - MAXIMO); i < todas.length(); i++) guardar.put(todas.get(i));
                p.edit().putString("capturas", guardar.toString()).apply();
            }
        } catch (Exception ignorada) { }
    }
}

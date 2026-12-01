package br.estudos.app;

import android.app.Notification;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/**
 * Copia as notificações dos apps da escola (Eduxe Go, ClassApp...) e dos grupos escolhidos do WhatsApp
 * para o app Estudos. Só lê os apps que o usuário marcou; do WhatsApp, só os grupos cujo nome
 * contém uma das palavras escolhidas (conversas particulares nunca entram).
 */
public class Ouvinte extends NotificationListenerService {

    static final String PREFS = "estudos";
    static final String CAPTURAS = "capturas";
    static final String PACOTES = "pacotes";        // JSON: ["br.com.eduxego.app", ...]
    static final String GRUPOS = "gruposWhats";     // JSON: ["8º ano", "5º ano"]
    private static final int MAXIMO = 300;

    static boolean ehWhatsApp(String p) {
        return "com.whatsapp".equals(p) || "com.whatsapp.w4b".equals(p);
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            String pacote = sbn.getPackageName();
            if (!lista(prefs, PACOTES).contains("\"" + pacote + "\"")) return;

            Notification n = sbn.getNotification();
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle e = n.extras;
            if (e == null) return;
            String titulo = texto(e.getCharSequence(Notification.EXTRA_TITLE));
            String corpo = texto(e.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if (corpo.isEmpty()) corpo = texto(e.getCharSequence(Notification.EXTRA_TEXT));
            String conversa = texto(e.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE));
            if (corpo.isEmpty()) return;
            if (corpo.matches("(?i)^\\d+ (novas )?mensage.*") || corpo.matches("(?i)^\\d+ new messages.*")) return;

            if (ehWhatsApp(pacote)) {
                String onde = (conversa + " " + titulo).toLowerCase(Locale.ROOT);
                JSONArray grupos = new JSONArray(lista(prefs, GRUPOS));
                boolean doGrupo = false;
                for (int i = 0; i < grupos.length(); i++) {
                    String g = grupos.optString(i).trim().toLowerCase(Locale.ROOT);
                    if (!g.isEmpty() && onde.contains(g)) { doGrupo = true; break; }
                }
                if (!doGrupo) return;
            }

            String app;
            try {
                app = getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pacote, 0)).toString();
            } catch (Exception ex) {
                app = pacote;
            }

            synchronized (Ouvinte.class) {
                JSONArray caps = new JSONArray(prefs.getString(CAPTURAS, "[]"));
                String chave = pacote + "|" + titulo + "|" + corpo;
                for (int i = Math.max(0, caps.length() - 50); i < caps.length(); i++) {
                    if (chave.equals(caps.getJSONObject(i).optString("chave"))) return;   // repetida
                }
                JSONObject c = new JSONObject();
                c.put("chave", chave);
                c.put("app", app);
                c.put("pacote", pacote);
                c.put("conversa", conversa);
                c.put("titulo", titulo);
                c.put("texto", corpo);
                c.put("quando", sbn.getPostTime());
                caps.put(c);
                while (caps.length() > MAXIMO) caps.remove(0);
                prefs.edit().putString(CAPTURAS, caps.toString()).apply();
            }
        } catch (Exception ignorada) {
            // Nunca derruba o serviço por causa de uma notificação estranha.
        }
    }

    private static String lista(SharedPreferences p, String chave) {
        return p.getString(chave, "[]");
    }

    private static String texto(CharSequence c) {
        return c == null ? "" : c.toString().trim();
    }
}

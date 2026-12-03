package br.estudos.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.StringReader;
import java.util.Iterator;
import java.util.Set;

/**
 * Guarda a sessão do portal do COC de cada filha (cookies + armazenamento do site), para o app
 * conseguir verificar as avaliações sozinho. Fica só neste celular. Nunca guarda senha.
 */
final class SessoesCoc {
    static final String COC = "https://jornada.coc.com.br";
    private SessoesCoc() { }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("sessoes_coc", Context.MODE_PRIVATE); }

    /** Lê a sessão aberta agora no WebView (depois de um Verificar/Trazer feito à mão). */
    static void capturar(WebView w, Set<String> hosts, ValueCallback<JSONObject> pronto) {
        w.evaluateJavascript("(function(){try{return JSON.stringify({ls:Object.assign({},localStorage),ss:Object.assign({},sessionStorage)});}catch(e){return '{}';}})()", v -> {
            JSONObject snap = new JSONObject();
            try {
                android.util.JsonReader r = new android.util.JsonReader(new StringReader(v));
                r.setLenient(true);
                JSONObject st = new JSONObject(r.nextString());
                snap.put("ls", st.optJSONObject("ls"));
                snap.put("ss", st.optJSONObject("ss"));
            } catch (Exception e) { }
            try {
                JSONObject ck = new JSONObject();
                CookieManager cm = CookieManager.getInstance();
                hosts.add(COC);
                for (String h : hosts) { String c = cm.getCookie(h); if (c != null && !c.isEmpty()) ck.put(h, c); }
                snap.put("cookies", ck);
                snap.put("em", System.currentTimeMillis());
            } catch (Exception e) { }
            pronto.onReceiveValue(snap);
        });
    }

    static void guardar(Context c, String chave, JSONObject snap) {
        prefs(c).edit().putString("s_" + chave, snap.toString()).apply();
    }

    static JSONObject ler(Context c, String chave) {
        try { String s = prefs(c).getString("s_" + chave, null); return s == null ? null : new JSONObject(s); } catch (Exception e) { return null; }
    }

    static void copiar(Context c, String de, String para) {
        String s = prefs(c).getString("s_" + de, null);
        if (s != null) prefs(c).edit().putString("s_" + para, s).apply();
    }

    static void apagar(Context c, String chave) { prefs(c).edit().remove("s_" + chave).apply(); }

    /** Filhas com sessão guardada (as chaves que não são "ultima"). */
    static JSONArray filhas(Context c) {
        JSONArray l = new JSONArray();
        for (String k : prefs(c).getAll().keySet()) if (k.startsWith("s_") && !k.equals("s_ultima")) l.put(k.substring(2));
        return l;
    }

    /** Põe a sessão de volta no WebView (cookies + localStorage do portal) e chama 'depois'. */
    static void restaurar(WebView w, JSONObject snap, Runnable depois) {
        CookieManager cm = CookieManager.getInstance();
        cm.removeAllCookies(ok -> {
            try {
                JSONObject ck = snap.optJSONObject("cookies");
                if (ck != null) for (Iterator<String> it = ck.keys(); it.hasNext(); ) {
                    String host = it.next();
                    for (String par : ck.getString(host).split(";\\s*")) if (par.contains("=")) cm.setCookie(host, par.trim() + "; path=/");
                }
            } catch (Exception e) { }
            cm.flush();
            StringBuilder js = new StringBuilder("(function(){try{localStorage.clear();sessionStorage.clear();");
            for (String tipo : new String[]{"ls", "ss"}) {
                JSONObject o = snap.optJSONObject(tipo);
                if (o == null) continue;
                for (Iterator<String> it = o.keys(); it.hasNext(); ) {
                    String k = it.next();
                    js.append(tipo.equals("ls") ? "localStorage" : "sessionStorage").append(".setItem(")
                      .append(JSONObject.quote(k)).append(",").append(JSONObject.quote(o.optString(k))).append(");");
                }
            }
            js.append("}catch(e){}return 1;})()");
            // página vazia "dentro" do portal, só para gravar o armazenamento dele
            w.setWebViewClient(new android.webkit.WebViewClient() {
                boolean feito;
                @Override public void onPageFinished(WebView v, String url) {
                    if (feito) return; feito = true;
                    v.evaluateJavascript(js.toString(), r -> depois.run());
                }
            });
            w.loadDataWithBaseURL(COC + "/", "<html><body></body></html>", "text/html", "utf-8", null);
        });
    }
}

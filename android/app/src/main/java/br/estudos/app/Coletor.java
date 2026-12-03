package br.estudos.app;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;

/**
 * Percorre as páginas do portal num WebView invisível (verificação automática):
 * mesma leitura do botão "Verificar avaliações", sem ninguém olhando.
 */
final class Coletor {
    interface Fim { void pronto(JSONArray lidos, String erro); }

    private final Context ctx;
    private final WebView web;
    private final JSONArray passos;
    private final Fim fim;
    private final JSONArray lidos = new JSONArray();
    private final Handler relogio = new Handler(Looper.getMainLooper());
    private int passo;
    private boolean acabou;
    private Runnable depoisDetalhes;
    private String nomeDetalhes;

    private static final String JS_TEXTO =
        "(function(){var t=[];function ler(d){try{t.push(d.body?d.body.innerText:'');" +
        "var f=d.querySelectorAll('iframe,frame');for(var i=0;i<f.length;i++){try{ler(f[i].contentDocument);}catch(e){}}}catch(e){}}" +
        "ler(document);return document.title+'\\n'+location.href+'\\n'+t.join('\\n');})()";

    Coletor(Context ctx, WebView web, JSONArray passos, Fim fim) {
        this.ctx = ctx; this.web = web; this.passos = passos; this.fim = fim;
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public void pronto(String json) { relogio.post(() -> receberDetalhes(json == null ? "[]" : json)); }
        }, "EstudosColeta");
    }

    void iniciar() {
        web.setWebViewClient(new WebViewClient());
        relogio.postDelayed(() -> terminar("tempo"), 6 * 60 * 1000);
        executar();
    }

    private void terminar(String erro) {
        if (acabou) return;
        acabou = true;
        fim.pronto(lidos, erro);
    }

    private void executar() {
        if (acabou) return;
        if (passo >= passos.length()) { terminar(null); return; }
        JSONObject p = passos.optJSONObject(passo);
        web.loadUrl(p.optString("url"));
        esperar(System.currentTimeMillis(), -1, () -> ler(p));
    }

    private void esperar(long inicio, int ultimo, Runnable depois) {
        relogio.postDelayed(() -> web.evaluateJavascript("(function(){return document.body?document.body.innerText.length:0;})()", v -> {
            int n = 0;
            try { n = Integer.parseInt(v.replaceAll("[^0-9]", "")); } catch (Exception e) { }
            long passou = System.currentTimeMillis() - inicio;
            if ((passou > 3500 && n > 150 && n == ultimo) || passou > 20000) depois.run();
            else esperar(inicio, n, depois);
        }), 900);
    }

    private boolean naTelaDeLogin() {
        String u = web.getUrl() == null ? "" : web.getUrl().toLowerCase();
        return u.contains("login") || u.contains("/auth") || u.contains("sso") || u.contains("signin") || u.contains("entrar");
    }

    private void ler(JSONObject p) {
        if (acabou) return;
        if (naTelaDeLogin()) { terminar("login"); return; }
        guardar(p.optString("nome"), () -> {
            if (p.has("detalhes")) {
                String modo = "futuras".equals(p.optString("detalhes")) ? "futuras" : "finalizadas";
                lerDetalhes(p.optString("nome") + "_detalhes", modo, () -> { passo++; executar(); });
            } else { passo++; executar(); }
        });
    }

    private void guardar(String nome, Runnable depois) {
        web.evaluateJavascript(JS_TEXTO, valor -> {
            String texto = "";
            try { android.util.JsonReader r = new android.util.JsonReader(new StringReader(valor)); r.setLenient(true); texto = r.nextString(); } catch (Exception e) { }
            if (texto.length() > 60000) texto = texto.substring(0, 60000);
            try { lidos.put(new JSONObject().put("nome", nome).put("url", web.getUrl()).put("texto", texto)); } catch (Exception e) { }
            depois.run();
        });
    }

    private void lerDetalhes(String nome, String modo, Runnable depois) {
        String js;
        try (InputStream in = ctx.getAssets().open("coletor_coc.js")) {
            java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            js = new String(b.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) { depois.run(); return; }
        nomeDetalhes = nome;
        depoisDetalhes = depois;
        web.evaluateJavascript("window.__modoColeta=" + JSONObject.quote(modo) + ";" + js, null);
        relogio.postDelayed(() -> receberDetalhes("[]"), 120000);
    }

    private void receberDetalhes(String json) {
        if (depoisDetalhes == null) return;
        Runnable r = depoisDetalhes;
        depoisDetalhes = null;
        try { lidos.put(new JSONObject().put("nome", nomeDetalhes).put("url", web.getUrl()).put("texto", json)); } catch (Exception e) { }
        r.run();
    }
}

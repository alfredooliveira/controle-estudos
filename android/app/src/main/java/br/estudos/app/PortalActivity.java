package br.estudos.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.JsonReader;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;

/**
 * Abre o portal da escola (ex.: Jornada COC) DENTRO do app.
 * O login fica guardado neste celular (cookies do próprio app), nunca vai para o GitHub.
 * O botão "Trazer para o Estudos" copia o texto da página aberta e devolve para a tela principal,
 * que encontra as avaliações (data, matéria) e pergunta o que anotar.
 */
public class PortalActivity extends Activity {

    static final String EXTRA_URL = "url";
    static final String ARQUIVO_TEXTO = "portal.txt";
    private static final int LIMITE = 300000;

    private WebView web;
    private TextView endereco;
    private SharedPreferences prefs;

    // Junta o texto da página e dos quadros internos (iframes) do mesmo site.
    private static final String JS_TEXTO =
        "(function(){var t=[];function ler(d){try{t.push(d.body?d.body.innerText:'');" +
        "var f=d.querySelectorAll('iframe,frame');for(var i=0;i<f.length;i++){try{ler(f[i].contentDocument);}catch(e){}}}catch(e){}}" +
        "ler(document);return document.title+'\\n'+location.href+'\\n'+t.join('\\n');})()";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(Color.parseColor("#2B3A8C"));
        prefs = getSharedPreferences("portal", MODE_PRIVATE);
        float dp = getResources().getDisplayMetrics().density;

        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);

        LinearLayout barra = new LinearLayout(this);
        barra.setOrientation(LinearLayout.HORIZONTAL);
        barra.setGravity(Gravity.CENTER_VERTICAL);
        barra.setBackgroundColor(Color.parseColor("#2B3A8C"));
        int p = (int) (8 * dp);
        barra.setPadding(p, p, p, p);

        Button voltar = new Button(this);
        voltar.setText("✕");
        voltar.setTextColor(Color.WHITE);
        voltar.setBackgroundColor(Color.TRANSPARENT);
        voltar.setOnClickListener(v -> { setResult(RESULT_CANCELED); finish(); });
        barra.addView(voltar, new LinearLayout.LayoutParams((int) (48 * dp), LinearLayout.LayoutParams.WRAP_CONTENT));

        endereco = new TextView(this);
        endereco.setTextColor(Color.parseColor("#C9D0F5"));
        endereco.setTextSize(12);
        endereco.setSingleLine(true);
        barra.addView(endereco, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        Button trazer = new Button(this);
        trazer.setText("Trazer para o Estudos");
        trazer.setAllCaps(false);
        trazer.setTypeface(Typeface.DEFAULT_BOLD);
        trazer.setTextColor(Color.parseColor("#2B3A8C"));
        trazer.setBackgroundColor(Color.WHITE);
        trazer.setPadding(p * 2, p, p * 2, p);
        trazer.setOnClickListener(v -> trazerTexto());
        barra.addView(trazer, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        raiz.addView(barra, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setDatabaseEnabled(true);
        // O login do Eduxe Go puxa scripts em http:// mesmo na página https: sem isso o botão de entrar não funciona.
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        // Alguns portais (e o login com conta Google) recusam páginas abertas "dentro de app":
        // tiramos a marca "wv" para o portal ver um Chrome comum.
        s.setUserAgentString(s.getUserAgentString().replace("; wv)", ")").replace(" wv", ""));
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icone) {
                if (url.startsWith("http")) {
                    deuErro = false;
                    endereco.setText("Abrindo " + url.replaceFirst("^https?://", "") + "…");
                    anotarCaminho(url);
                }
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (!url.startsWith("http")) return;
                endereco.setText(url.replaceFirst("^https?://", ""));
                if (!deuErro) prefs.edit().putString("ultima_" + dominio(url), url).apply();
                CookieManager.getInstance().flush();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest r) {
                String u = r.getUrl().toString();
                // O Eduxe Go funciona em http:// (como no Chrome); não trocamos o endereço.
                if (u.startsWith("http")) return false;
                if (u.startsWith("estudos:")) { acaoDoErro(u); return true; }
                // links de outros apps (e-mail, telefone, intent://): manda para o Android
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, android.webkit.WebResourceRequest r, android.webkit.WebResourceError e) {
                if (!r.isForMainFrame()) anotarProblema(e.getDescription() + " — " + r.getUrl());
                if (r.isForMainFrame()) mostrarErro(r.getUrl().toString(), e.getDescription() + " (código " + e.getErrorCode() + ")");
            }

            @Override
            public void onReceivedHttpError(WebView v, android.webkit.WebResourceRequest r, android.webkit.WebResourceResponse resp) {
                int st = resp.getStatusCode();
                if (!r.isForMainFrame() && st >= 400) anotarProblema("arquivo respondeu " + st + ": " + r.getUrl());
                if (r.isForMainFrame() && (st == 403 || st == 404 || st >= 500))
                    mostrarErro(r.getUrl().toString(), "o site respondeu " + resp.getStatusCode() + " " + (resp.getReasonPhrase() == null ? "" : resp.getReasonPhrase()));
            }

            @Override
            public void onReceivedSslError(WebView v, android.webkit.SslErrorHandler h, android.net.http.SslError e) {
                h.cancel();   // nunca abre site com certificado inválido
                String[] tipos = {"certificado ainda não válido", "certificado vencido", "certificado de outro endereço", "certificado não confiável (cadeia incompleta)", "data do certificado inválida", "certificado inválido"};
                int t = e.getPrimaryError();
                mostrarErro(e.getUrl(), "problema no certificado de segurança: " + (t >= 0 && t < tipos.length ? tipos[t] : "tipo " + t));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                if (m.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR)
                    anotarProblema("erro: " + m.message() + " [" + String.valueOf(m.sourceId()).replaceFirst("^https?://[^/]+", "") + ":" + m.lineNumber() + "]");
                return true;
            }
        });
        raiz.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        problemas = new TextView(this);
        problemas.setBackgroundColor(Color.parseColor("#FDE8E8"));
        problemas.setTextColor(Color.parseColor("#8E1B1B"));
        problemas.setTextSize(12);
        problemas.setPadding(p * 2, p, p * 2, p);
        problemas.setVisibility(View.GONE);
        problemas.setOnClickListener(v -> problemas.setVisibility(View.GONE));
        raiz.addView(problemas, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        setContentView(raiz);

        String url = getIntent().getStringExtra(EXTRA_URL);
        if (url == null || url.isEmpty()) url = "https://jornada.coc.com.br";
        urlInicial = url;
        // Volta na última página aberta do mesmo portal (onde ficam as avaliações).
        // (cada portal guarda a sua: COC e Eduxe Go não se misturam)
        String ultima = prefs.getString("ultima_" + dominio(url), "");
        if (!ultima.isEmpty() && !ultima.contains("Login") && !ultima.contains("login")) url = ultima;
        if (!prefs.getBoolean("limpouCookies110", false)) {
            CookieManager.getInstance().removeAllCookies(null);
            prefs.edit().putBoolean("limpouCookies110", true).apply();
        }
        web.loadUrl(url);
    }

    private boolean deuErro;
    private final java.util.LinkedList<String> caminho = new java.util.LinkedList<>();

    /** Guarda as últimas páginas abertas; se o site voltar para o Login, mostra o caminho e os cookies (só os nomes). */
    private void anotarCaminho(String url) {
        String curto = url.replaceFirst("^(https?)://[^/]+", "$1:");
        if (curto.length() > 70) curto = curto.substring(0, 70) + "…";
        caminho.addLast(curto);
        while (caminho.size() > 5) caminho.removeFirst();
        boolean voltouAoLogin = url.contains("/Login") && caminho.size() >= 2 && !caminho.get(caminho.size() - 2).contains("/Login?ReturnUrl=%2FPivot");
        if (!voltouAoLogin) return;
        StringBuilder nomes = new StringBuilder();
        try {
            String c = CookieManager.getInstance().getCookie(url);
            if (c != null) for (String par : c.split(";")) { String n = par.split("=")[0].trim(); if (!n.isEmpty()) nomes.append(nomes.length() > 0 ? ", " : "").append(n); }
        } catch (Exception e) { }
        anotarProblema("o site voltou para o login. Caminho: " + android.text.TextUtils.join(" → ", caminho)
            + " | cookies guardados: " + (nomes.length() > 0 ? nomes : "nenhum"));
    }
    private TextView problemas;
    private final java.util.Map<String, Integer> tentativasHttps = new java.util.HashMap<>();
    private final java.util.LinkedList<String> ultimosProblemas = new java.util.LinkedList<>();

    /** Mostra, numa faixa vermelha embaixo, o que a página tentou e não conseguiu (para foto/diagnóstico). */
    private void anotarProblema(String texto) {
        runOnUiThread(() -> {
            String t = texto.length() > 420 ? texto.substring(0, 420) + "…" : texto;
            if (ultimosProblemas.contains(t)) return;
            ultimosProblemas.addFirst(t);
            while (ultimosProblemas.size() > 4) ultimosProblemas.removeLast();
            StringBuilder b = new StringBuilder("⚠ A página tentou e não conseguiu (toque para fechar):");
            for (String x : ultimosProblemas) b.append("\n• ").append(x);
            problemas.setText(b.toString());
            problemas.setVisibility(View.VISIBLE);
        });
    }
    private String urlInicial;

    /** Mostra o erro na tela (em vez de uma página em branco) com o que fazer. */
    private void mostrarErro(String url, String motivo) {
        deuErro = true;
        endereco.setText("Erro ao abrir");
        String u = url == null ? "" : url;
        String html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
            + "<body style='font-family:sans-serif;padding:20px;color:#1E2233;line-height:1.45'>"
            + "<h2 style='color:#C62828;margin-top:0'>Não consegui abrir o portal</h2>"
            + "<p><b>Motivo:</b> " + android.text.Html.escapeHtml(motivo) + "</p>"
            + "<p style='font-size:13px;color:#6B7090;word-break:break-all'>" + android.text.Html.escapeHtml(u) + "</p>"
            + "<p><a href='estudos:inicio' style='display:block;background:#2B3A8C;color:#fff;padding:14px;border-radius:10px;text-align:center;text-decoration:none;font-weight:bold'>Tentar de novo pelo começo</a></p>"
            + "<p><a href='estudos:chrome' style='display:block;background:#EEF0F8;color:#2B3A8C;padding:14px;border-radius:10px;text-align:center;text-decoration:none;font-weight:bold'>Abrir no Chrome</a></p>"
            + "<p style='font-size:13px;color:#6B7090'>Se não resolver, mande uma foto desta tela para o Claude.</p></body></html>";
        web.loadDataWithBaseURL("about:blank", html, "text/html", "utf-8", null);
    }

    private void acaoDoErro(String acao) {
        if ("estudos:inicio".equals(acao)) {
            prefs.edit().remove("ultima_" + dominio(urlInicial)).apply();
            CookieManager.getInstance().removeAllCookies(null);
            CookieManager.getInstance().flush();
            web.clearHistory();
            web.loadUrl(urlInicial);
        } else if ("estudos:chrome".equals(acao)) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(urlInicial))); } catch (Exception e) { }
        }
    }

    private static String dominio(String u) {
        try { return android.net.Uri.parse(u).getHost().replaceFirst("^www\\.", ""); } catch (Exception e) { return ""; }
    }

    private void trazerTexto() {
        web.evaluateJavascript(JS_TEXTO, valor -> {
            String texto = "";
            try {
                JsonReader r = new JsonReader(new StringReader(valor));
                r.setLenient(true);
                texto = r.nextString();
            } catch (Exception e) { }
            if (texto.length() > LIMITE) texto = texto.substring(0, LIMITE);
            try (FileOutputStream o = new FileOutputStream(new File(getCacheDir(), ARQUIVO_TEXTO))) {
                o.write(texto.getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) { }
            setResult(RESULT_OK, new Intent());
            finish();
        });
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else { setResult(RESULT_CANCELED); finish(); }
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}

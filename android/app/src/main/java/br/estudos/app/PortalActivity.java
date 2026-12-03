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
    static final String EXTRA_ROTEIRO = "roteiro";   // páginas que o "Trazer tudo" percorre sozinho (JSON)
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
        roteiro = getIntent().getStringExtra(EXTRA_ROTEIRO);
        if (roteiro != null) trazer.setText("Trazer tudo do COC");
        botaoTrazer = trazer;
        trazer.setOnClickListener(v -> { if (roteiro != null) iniciarRoteiro(); else trazerTexto(); });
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
        uaPortal = s.getUserAgentString();
        web.addJavascriptInterface(new Coleta(), "EstudosColeta");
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
                    try { android.net.Uri u = android.net.Uri.parse(url); hostsVistos.add(u.getScheme() + "://" + u.getHost()); } catch (Exception e) { }
                }
            }

            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, android.webkit.WebResourceRequest r) {
                // Arquivos do Eduxe Go pedidos em http:// (scripts, estilos): busca a versão https, como o Chrome.
                String u = r.getUrl().toString();
                if (r.isForMainFrame() || !"GET".equalsIgnoreCase(r.getMethod()) || !u.startsWith("http://") || !sempreSeguro(r.getUrl().getHost())) return null;
                return buscarSeguro("https://" + u.substring(7), r.getRequestHeaders());
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (url.startsWith("https://") && sempreSeguro(android.net.Uri.parse(url).getHost())) v.evaluateJavascript(JS_SEGURO, null);
                if (!url.startsWith("http")) return;
                endereco.setText(url.replaceFirst("^https?://", ""));
                if (!deuErro) prefs.edit().putString("ultima_" + dominio(url), url).apply();
                CookieManager.getInstance().flush();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest r) {
                String u = r.getUrl().toString();
                // Como o Chrome: páginas do Eduxe Go em http:// abrem em https:// (com trava contra voltas infinitas).
                if (u.startsWith("http://") && r.isForMainFrame() && sempreSeguro(r.getUrl().getHost())) {
                    String seguro = "https://" + u.substring(7);
                    Integer n = tentativasHttps.get(seguro);
                    if (n == null || n < 2) {
                        tentativasHttps.put(seguro, n == null ? 1 : n + 1);
                        v.loadUrl(seguro);
                        return true;
                    }
                    anotarProblema("o site insiste em abrir sem cadeado: " + u);
                }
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

    /** Sites que funcionam inteiros em https no Chrome, mas cujas páginas ainda apontam para http://. */
    private static boolean sempreSeguro(String host) {
        return host != null && (host.equals("eduxego.com.br") || host.endsWith(".eduxego.com.br"));
    }

    // Na página já aberta: formulários e chamadas internas (XHR/fetch) que apontam para http:// passam a usar https://.
    private static final String JS_SEGURO =
        "(function(){if(window.__estudosSeguro)return;window.__estudosSeguro=1;var h='http://'+location.host;" +
        "function up(u){return (typeof u==='string'&&u.indexOf(h)===0)?'https://'+u.substring(7):u;}" +
        "function forms(){var f=document.querySelectorAll('form');for(var i=0;i<f.length;i++){var a=f[i].getAttribute('action');if(a&&a.indexOf(h)===0)f[i].setAttribute('action',up(a));}}" +
        "forms();document.addEventListener('submit',forms,true);" +
        "var o=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u){arguments[1]=up(u);return o.apply(this,arguments);};" +
        "if(window.fetch){var f0=window.fetch;window.fetch=function(u,i){return f0.call(this,up(u),i);};}})()";

    /** Busca um arquivo pela conexão segura, levando e guardando os cookies do portal. */
    private android.webkit.WebResourceResponse buscarSeguro(String url, java.util.Map<String, String> cabecalhos) {
        try {
            java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            if (cabecalhos != null) for (java.util.Map.Entry<String, String> e : cabecalhos.entrySet()) {
                if (!"Cookie".equalsIgnoreCase(e.getKey())) c.setRequestProperty(e.getKey(), e.getValue());
            }
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) c.setRequestProperty("Cookie", cookie);
            c.setRequestProperty("User-Agent", uaPortal);
            int cod = c.getResponseCode();
            java.util.List<String> novos = c.getHeaderFields().get("Set-Cookie");
            if (novos != null) for (String n : novos) CookieManager.getInstance().setCookie(url, n);
            String tipo = c.getContentType() == null ? "application/octet-stream" : c.getContentType();
            String mime = tipo.split(";")[0].trim();
            String charset = null;
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("charset=([^;]+)").matcher(tipo);
            if (m.find()) charset = m.group(1).trim();
            java.io.InputStream in = cod >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in == null) in = new java.io.ByteArrayInputStream(new byte[0]);
            java.util.Map<String, String> h = new java.util.HashMap<>();
            h.put("Access-Control-Allow-Origin", "*");
            String motivo = c.getResponseMessage();
            if (cod >= 400) anotarProblema("arquivo respondeu " + cod + ": " + url);
            return new android.webkit.WebResourceResponse(mime, charset, cod, motivo == null || motivo.isEmpty() ? "OK" : motivo, h, in);
        } catch (Exception e) {
            anotarProblema("não consegui buscar " + url + " (" + e.getMessage() + ")");
            return null;
        }
    }
    private String uaPortal = "";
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

    // ------------------------------------------------ "Trazer tudo": percorre as páginas do portal e lê cada uma
    private String roteiro;
    private Button botaoTrazer;
    private org.json.JSONArray passos, lidos;
    private int passo;
    private boolean rodando;
    private final android.os.Handler relogio = new android.os.Handler(android.os.Looper.getMainLooper());

    private static final String JS_TAMANHO = "(function(){return document.body?document.body.innerText.length:0;})()";
    // clica em todos os "Mostrar mais" da página (recomendações escondidas)
    private static final String JS_MOSTRAR_MAIS =
        "(function(){var n=0,a=document.querySelectorAll('button,a,[role=button],span,div,p');" +
        "for(var i=0;i<a.length;i++){var e=a[i];var t=(e.innerText||'').trim();" +
        "if(e.children.length<=2&&/^mostrar mais/i.test(t)){try{e.click();n++;}catch(x){}}}return n;})()";

    private static String jsClicar(String texto) {
        return "(function(t){var a=document.querySelectorAll('button,a,[role=tab],[role=button],li,span,div,p');" +
            "for(var i=0;i<a.length;i++){var e=a[i];if(e.children.length<=2&&(e.innerText||'').trim()===t){e.click();return true;}}return false;})("
            + org.json.JSONObject.quote(texto) + ")";
    }

    private void iniciarRoteiro() {
        if (rodando) return;
        try { passos = new org.json.JSONArray(roteiro); } catch (Exception e) { trazerTexto(); return; }
        lidos = new org.json.JSONArray();
        passo = 0;
        rodando = true;
        botaoTrazer.setEnabled(false);
        botaoTrazer.setText("Lendo…");
        executarPasso();
    }

    private void executarPasso() {
        if (passo >= passos.length()) { terminarRoteiro(); return; }
        org.json.JSONObject p = passos.optJSONObject(passo);
        endereco.setText("Lendo " + p.optString("titulo", p.optString("nome")) + " (" + (passo + 1) + " de " + passos.length() + ")…");
        web.loadUrl(p.optString("url"));
        esperarPagina(System.currentTimeMillis(), -1, () -> lerPasso(p));
    }

    /** Espera a página (feita em React) terminar de montar: texto do mesmo tamanho duas vezes seguidas. */
    private void esperarPagina(long inicio, int ultimo, Runnable depois) {
        relogio.postDelayed(() -> web.evaluateJavascript(JS_TAMANHO, v -> {
            int n = 0;
            try { n = Integer.parseInt(v.replaceAll("[^0-9]", "")); } catch (Exception e) { }
            long passou = System.currentTimeMillis() - inicio;
            if ((passou > 3000 && n > 150 && n == ultimo) || passou > 15000) depois.run();
            else esperarPagina(inicio, n, depois);
        }), 800);
    }

    private boolean naTelaDeLogin() {
        String u = web.getUrl() == null ? "" : web.getUrl().toLowerCase();
        return u.contains("login") || u.contains("/auth") || u.contains("sso") || u.contains("signin") || u.contains("entrar");
    }

    private void lerPasso(org.json.JSONObject p) {
        if (naTelaDeLogin()) {
            rodando = false;
            botaoTrazer.setEnabled(true);
            botaoTrazer.setText("Trazer tudo do COC");
            endereco.setText("Faça o login primeiro");
            android.widget.Toast.makeText(this, "Entre com o login do COC e toque em Trazer tudo de novo.", android.widget.Toast.LENGTH_LONG).show();
            return;
        }
        web.evaluateJavascript(JS_MOSTRAR_MAIS, cliques -> relogio.postDelayed(() -> guardarTexto(p.optString("nome"), () -> {
            if (p.has("detalhes")) {
                String modo = p.optString("detalhes", "true");
                lerDetalhes(p.optString("nome") + "_detalhes", "futuras".equals(modo) ? "futuras" : "finalizadas", () -> { passo++; executarPasso(); });
                return;
            }
            String clicar = p.optString("clicar", "");
            if (clicar.isEmpty()) { passo++; executarPasso(); return; }
            web.evaluateJavascript(jsClicar(clicar), ok -> esperarPagina(System.currentTimeMillis(), -1, () ->
                guardarTexto(p.optString("nome") + "_2", () -> { passo++; executarPasso(); })));
        }), "0".equals(cliques) ? 300 : 1800));
    }

    private void guardarTexto(String nome, Runnable depois) {
        web.evaluateJavascript(JS_TEXTO, valor -> {
            String texto = "";
            try { JsonReader r = new JsonReader(new StringReader(valor)); r.setLenient(true); texto = r.nextString(); } catch (Exception e) { }
            if (texto.length() > 60000) texto = texto.substring(0, 60000);
            try { lidos.put(new org.json.JSONObject().put("nome", nome).put("url", web.getUrl()).put("texto", texto)); } catch (Exception e) { }
            depois.run();
        });
    }

    // ------------------------------------------------ detalhes de cada avaliação (coletor_coc.js)
    private Runnable depoisDetalhes;
    private String nomeDetalhes;

    private void lerDetalhes(String nome, String modo, Runnable depois) {
        String js;
        try (java.io.InputStream in = getAssets().open("coletor_coc.js")) {
            java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            js = new String(b.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) { depois.run(); return; }
        nomeDetalhes = nome;
        depoisDetalhes = depois;
        endereco.setText("Abrindo cada avaliação para ler a nota…");
        web.evaluateJavascript("window.__modoColeta=" + org.json.JSONObject.quote(modo) + ";" + js, null);
        // se o portal não responder em 2 minutos, segue sem os detalhes
        relogio.postDelayed(() -> receberDetalhes("[]"), 120000);
    }

    private void receberDetalhes(String json) {
        if (depoisDetalhes == null) return;
        Runnable r = depoisDetalhes;
        depoisDetalhes = null;
        try { lidos.put(new org.json.JSONObject().put("nome", nomeDetalhes).put("url", web.getUrl()).put("texto", json)); } catch (Exception e) { }
        r.run();
    }

    /** Recebe o que o coletor_coc.js leu dentro do portal (só durante o "Trazer tudo"). */
    private class Coleta {
        @android.webkit.JavascriptInterface
        public void pronto(String json) {
            runOnUiThread(() -> { if (rodando) receberDetalhes(json == null ? "[]" : json); });
        }
    }

    private final java.util.Set<String> hostsVistos = new java.util.HashSet<>();

    private void terminarRoteiro() {
        rodando = false;
        // guarda a sessão deste login (para a verificação automática); o app diz depois de qual filha é
        SessoesCoc.capturar(web, hostsVistos, snap -> { SessoesCoc.guardar(this, "ultima", snap); fecharRoteiro(); });
    }

    private void fecharRoteiro() {
        String saida = "##ESTUDOS-COC##\n" + lidos.toString();
        try (FileOutputStream o = new FileOutputStream(new File(getCacheDir(), ARQUIVO_TEXTO))) {
            o.write(saida.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) { }
        setResult(RESULT_OK, new Intent());
        finish();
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

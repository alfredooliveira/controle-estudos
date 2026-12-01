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
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                endereco.setText(url.replaceFirst("^https?://", ""));
                if (url.startsWith("http")) prefs.edit().putString("ultima_" + dominio(url), url).apply();
                CookieManager.getInstance().flush();
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        raiz.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(raiz);

        String url = getIntent().getStringExtra(EXTRA_URL);
        if (url == null || url.isEmpty()) url = "https://jornada.coc.com.br";
        // Volta na última página aberta do mesmo portal (onde ficam as avaliações).
        // (cada portal guarda a sua: COC e Eduxe Go não se misturam)
        String ultima = prefs.getString("ultima_" + dominio(url), "");
        if (!ultima.isEmpty() && !ultima.contains("Login") && !ultima.contains("login")) url = ultima;
        web.loadUrl(url);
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

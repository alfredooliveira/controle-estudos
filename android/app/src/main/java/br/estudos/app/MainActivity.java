package br.estudos.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.Signature;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.content.SharedPreferences;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * App "Estudos": reúne agenda, provas, notas, recados e atalhos da escola num lugar só.
 * A interface fica em assets/index.html. Os dados ficam só neste celular.
 * As versões novas são compiladas pelo GitHub (página Releases) e instaladas por cima,
 * sem apagar os dados, pelo aviso "Versão nova" da tela inicial.
 */
public class MainActivity extends Activity {

    private static final int PEDIDO_SALVAR_BACKUP = 1;
    private static final int PEDIDO_ABRIR_BACKUP = 2;

    private WebView web;
    private String backupPendente;
    private volatile String textoRecebido;
    private final ExecutorService rede = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        escutarInstalacao();
        getWindow().setStatusBarColor(Color.parseColor("#2B3A8C"));
        guardarTextoCompartilhado(getIntent());

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.startsWith("file:")) return false;
                abrirUrl(u);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Ponte(), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (guardarTextoCompartilhado(intent)) chamarJs("__recadoRecebido");
    }

    private boolean guardarTextoCompartilhado(Intent i) {
        if (i == null || !Intent.ACTION_SEND.equals(i.getAction())) return false;
        String t = i.getStringExtra(Intent.EXTRA_TEXT);
        if (t == null || t.trim().isEmpty()) return false;
        textoRecebido = t;
        return true;
    }

    @Override
    protected void onResume() {
        super.onResume();
        chamarJs("__voltouAoApp");
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.__voltar && window.__voltar()", valor -> {
            if (!"true".equals(valor)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        try { if (receptorInstalacao != null) unregisterReceiver(receptorInstalacao); } catch (Exception e) { }
        super.onDestroy();
    }

    /** Chama uma função do JavaScript com argumentos (texto, número ou booleano). */
    private void chamarJs(String funcao, Object... args) {
        StringBuilder b = new StringBuilder("window.").append(funcao).append(" && window.").append(funcao).append("(");
        for (int i = 0; i < args.length; i++) {
            if (i > 0) b.append(",");
            Object a = args[i];
            if (a == null) b.append("null");
            else if (a instanceof String) b.append(JSONObject.quote((String) a));
            else b.append(a.toString());
        }
        b.append(")");
        final String js = b.toString();
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    private void abrirUrl(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception e) {
            chamarJs("__aviso", "Não consegui abrir o link.");
        }
    }

    private String repositorio() {
        try (InputStream in = getAssets().open("repositorio.txt")) {
            return new String(lerTudo(in), StandardCharsets.UTF_8).trim();
        } catch (Exception e) {
            return "";
        }
    }

    private static byte[] lerTudo(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        return b.toByteArray();
    }

    private static byte[] baixar(String url, boolean json) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", "Estudos-app");
        if (json) c.setRequestProperty("Accept", "application/vnd.github+json");
        int cod = c.getResponseCode();
        // O GitHub manda o arquivo por outro endereço; segue manualmente se precisar.
        if (cod == 301 || cod == 302 || cod == 303 || cod == 307 || cod == 308) {
            String destino = c.getHeaderField("Location");
            c.disconnect();
            return baixar(destino, json);
        }
        if (cod != 200) throw new Exception("O GitHub respondeu " + cod + ".");
        try (InputStream in = c.getInputStream()) { return lerTudo(in); }
        finally { c.disconnect(); }
    }

    private int codigoVersao() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    /** Ponte entre a tela (JavaScript) e o Android. */
    private class Ponte {

        @JavascriptInterface
        public String versao() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "?";
            }
        }

        @JavascriptInterface
        public int codigoVersao() {
            return MainActivity.this.codigoVersao();
        }

        @JavascriptInterface
        public String repositorio() {
            return MainActivity.this.repositorio();
        }

        /** Consulta a última versão publicada no GitHub. Resposta em window.__versaoGithub(json) ou (null, erro). */
        @JavascriptInterface
        public void verificarAtualizacao() {
            rede.execute(() -> {
                try {
                    String repo = MainActivity.this.repositorio();
                    String txt = new String(baixar("https://api.github.com/repos/" + repo + "/releases/latest", true), StandardCharsets.UTF_8);
                    JSONObject r = new JSONObject(txt);
                    JSONObject saida = new JSONObject();
                    String tag = r.optString("tag_name", "");
                    saida.put("versao", tag.startsWith("v") ? tag.substring(1) : tag);
                    saida.put("pagina", r.optString("html_url", ""));
                    saida.put("notas", r.optString("body", ""));
                    saida.put("data", r.optString("published_at", ""));
                    JSONArray assets = r.optJSONArray("assets");
                    if (assets != null) for (int i = 0; i < assets.length(); i++) {
                        JSONObject a = assets.getJSONObject(i);
                        if (a.optString("name").endsWith(".apk")) {
                            saida.put("apk", a.optString("browser_download_url"));
                            saida.put("tamanho", a.optLong("size"));
                        }
                    }
                    chamarJs("__versaoGithub", saida.toString(), null);
                } catch (Exception e) {
                    chamarJs("__versaoGithub", null, e.getMessage() == null ? "Sem internet." : e.getMessage());
                }
            });
        }

        /** Baixa o APK do GitHub e abre o instalador do Android. Resposta em window.__atualizacao(ok, msg). */
        @JavascriptInterface
        public void atualizarApp(final String urlApk) {
            rede.execute(() -> {
                try {
                    if (urlApk == null || !urlApk.startsWith("https://github.com/")) throw new Exception("Endereço da versão nova inválido.");
                    byte[] apk = baixar(urlApk, false);
                    if (apk.length < 10000) throw new Exception("Arquivo do app incompleto.");
                    File destino = new File(getCacheDir(), "atualizacao.apk");
                    try (FileOutputStream o = new FileOutputStream(destino)) { o.write(apk); }
                    boolean valido = mesmaAssinaturaEMaisNova(destino);
                    destino.delete();
                    if (!valido) throw new Exception("O arquivo baixado não é uma versão nova e autêntica do app Estudos. Não instalei.");
                    instalarPorSessao(apk);
                    chamarJs("__atualizacao", true, "");
                } catch (Exception e) {
                    chamarJs("__atualizacao", false, e.getMessage() == null ? "Não consegui baixar a versão nova." : e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public void abrirLink(final String url) {
            runOnUiThread(() -> abrirUrl(url));
        }

        /** Abre um app instalado (ex.: agenda da escola) pelo nome do pacote. */
        @JavascriptInterface
        public boolean abrirApp(final String pacote) {
            try {
                Intent i = getPackageManager().getLaunchIntentForPackage(pacote);
                if (i == null) {
                    abrirUrl("market://details?id=" + pacote);
                    return false;
                }
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** Lista os apps instalados, para escolher os da escola. Resposta em window.__appsInstalados(json). */
        @JavascriptInterface
        public void listarApps() {
            rede.execute(() -> {
                try {
                    PackageManager pm = getPackageManager();
                    Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
                    List<ResolveInfo> lista = pm.queryIntentActivities(i, 0);
                    Collections.sort(lista, new ResolveInfo.DisplayNameComparator(pm));
                    JSONArray a = new JSONArray();
                    for (ResolveInfo r : lista) {
                        String p = r.activityInfo.packageName;
                        if (p.equals(getPackageName())) continue;
                        JSONObject o = new JSONObject();
                        o.put("nome", r.loadLabel(pm).toString());
                        o.put("pacote", p);
                        a.put(o);
                    }
                    chamarJs("__appsInstalados", a.toString());
                } catch (Exception e) {
                    chamarJs("__appsInstalados", "[]");
                }
            });
        }

        /** Texto recebido do WhatsApp (Compartilhar > Estudos). Devolve uma vez e limpa. */
        @JavascriptInterface
        public String textoRecebido() {
            String t = textoRecebido;
            textoRecebido = null;
            return t == null ? "" : t;
        }

        /** Manda um texto pelo WhatsApp ou outro app. */
        @JavascriptInterface
        public void compartilhar(final String texto) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, texto);
                startActivity(Intent.createChooser(i, "Mandar por"));
            });
        }

        /** Salva uma cópia de segurança dos dados num arquivo escolhido (ex.: Google Drive). */
        @JavascriptInterface
        public void salvarBackup(final String texto, final String nome) {
            runOnUiThread(() -> {
                backupPendente = texto;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/json");
                i.putExtra(Intent.EXTRA_TITLE, nome);
                startActivityForResult(i, PEDIDO_SALVAR_BACKUP);
            });
        }

        @JavascriptInterface
        public void abrirBackup() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                startActivityForResult(i, PEDIDO_ABRIR_BACKUP);
            });
        }

        // ---------------- leitura das notificações dos apps da escola

        /** O usuário já deu "Acesso a notificações" para o Estudos? */
        @JavascriptInterface
        public boolean escutaPermitida() {
            String s = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
            return s != null && s.contains(getPackageName());
        }

        @JavascriptInterface
        public void abrirPermissaoEscuta() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                } catch (Exception e) {
                    chamarJs("__aviso", "Abra Configurações › Notificações › Acesso a notificações e ligue o Estudos.");
                }
            });
        }

        /** Quais apps escutar e, no WhatsApp, quais grupos (listas em JSON). */
        @JavascriptInterface
        public void configurarEscuta(String pacotesJson, String gruposJson) {
            getSharedPreferences(Ouvinte.PREFS, MODE_PRIVATE).edit()
                .putString(Ouvinte.PACOTES, pacotesJson)
                .putString(Ouvinte.GRUPOS, gruposJson)
                .apply();
        }

        /** Notificações copiadas depois do instante "desde" (milissegundos). */
        @JavascriptInterface
        public String capturas(String desde) {
            try {
                long d = Long.parseLong(desde);
                SharedPreferences p = getSharedPreferences(Ouvinte.PREFS, MODE_PRIVATE);
                JSONArray todas = new JSONArray(p.getString(Ouvinte.CAPTURAS, "[]"));
                JSONArray novas = new JSONArray();
                for (int i = 0; i < todas.length(); i++) {
                    JSONObject c = todas.getJSONObject(i);
                    if (c.optLong("quando") > d) novas.put(c);
                }
                return novas.toString();
            } catch (Exception e) {
                return "[]";
            }
        }
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        if (resultado != RESULT_OK || dados == null || dados.getData() == null) return;
        Uri uri = dados.getData();
        if (pedido == PEDIDO_SALVAR_BACKUP && backupPendente != null) {
            try (OutputStream o = getContentResolver().openOutputStream(uri, "wt")) {
                o.write(backupPendente.getBytes(StandardCharsets.UTF_8));
                chamarJs("__aviso", "Cópia de segurança salva.");
            } catch (Exception e) {
                chamarJs("__aviso", "Não consegui salvar a cópia.");
            }
            backupPendente = null;
        } else if (pedido == PEDIDO_ABRIR_BACKUP) {
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                chamarJs("__backupAberto", new String(lerTudo(in), StandardCharsets.UTF_8));
            } catch (Exception e) {
                chamarJs("__aviso", "Não consegui ler o arquivo.");
            }
        }
    }

    // ---------------------------------------------- instalação pelo PackageInstaller
    private static final String ACAO_INSTALOU = "br.estudos.app.INSTALOU";
    private BroadcastReceiver receptorInstalacao;

    private void instalarPorSessao(byte[] apk) throws Exception {
        PackageInstaller pi = getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(getPackageName());
        params.setSize(apk.length);
        int idSessao = pi.createSession(params);
        try (PackageInstaller.Session sessao = pi.openSession(idSessao)) {
            try (OutputStream out = sessao.openWrite("estudos.apk", 0, apk.length)) {
                out.write(apk);
                sessao.fsync(out);
            }
            Intent aviso = new Intent(ACAO_INSTALOU).setPackage(getPackageName());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent pend = PendingIntent.getBroadcast(this, idSessao, aviso, flags);
            sessao.commit(pend.getIntentSender());
        }
    }

    private void escutarInstalacao() {
        receptorInstalacao = new BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, Intent intent) {
                int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, -999);
                if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                    @SuppressWarnings("deprecation")
                    Intent confirmar = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                    if (confirmar != null) {
                        confirmar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        try { startActivity(confirmar); } catch (Exception e) { chamarJs("__atualizacao", false, "Não consegui abrir a confirmação."); }
                    }
                } else if (status != PackageInstaller.STATUS_SUCCESS) {
                    String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                    chamarJs("__atualizacao", false, status == PackageInstaller.STATUS_FAILURE_ABORTED
                        ? "Atualização cancelada."
                        : "A instalação não foi feita (código " + status + (msg != null ? ": " + msg : "") + ").");
                }
            }
        };
        IntentFilter f = new IntentFilter(ACAO_INSTALOU);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(receptorInstalacao, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(receptorInstalacao, f);
    }

    /** Só instala se o arquivo for do mesmo app, assinado com a mesma chave e com versão maior que a instalada. */
    @SuppressWarnings("deprecation")
    private boolean mesmaAssinaturaEMaisNova(File apk) {
        try {
            PackageManager pm = getPackageManager();
            int flag = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            PackageInfo novo = pm.getPackageArchiveInfo(apk.getAbsolutePath(), flag);
            PackageInfo atual = pm.getPackageInfo(getPackageName(), flag);
            if (novo == null || !getPackageName().equals(novo.packageName)) return false;
            if (novo.versionCode <= atual.versionCode) return false;
            Signature[] a = assinaturas(novo), b = assinaturas(atual);
            if (a == null || b == null || a.length == 0 || a.length != b.length) return false;
            for (int i = 0; i < a.length; i++) if (!a[i].equals(b[i])) return false;
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private static Signature[] assinaturas(PackageInfo p) {
        if (Build.VERSION.SDK_INT >= 28) {
            if (p.signingInfo == null) return null;
            return p.signingInfo.hasMultipleSigners() ? p.signingInfo.getApkContentsSigners() : p.signingInfo.getSigningCertificateHistory();
        }
        return p.signatures;
    }
}

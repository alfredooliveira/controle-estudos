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
    private static final int PEDIDO_PORTAL = 3;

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
        mandarNoGrupoSePedido(getIntent());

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
        mandarNoGrupoSePedido(intent);
    }

    /** Botão "Mandar no grupo" do aviso: abre o WhatsApp com a mensagem pronta (você escolhe o grupo). */
    private void mandarNoGrupoSePedido(Intent i) {
        String t = i == null ? null : i.getStringExtra(Avisos.EXTRA_WHATSAPP);
        if (t == null || t.isEmpty()) return;
        i.removeExtra(Avisos.EXTRA_WHATSAPP);
        abrirWhatsApp(t);
    }

    private void abrirWhatsApp(String texto) {
        Intent w = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto);
        for (String pacote : new String[]{"com.whatsapp", "com.whatsapp.w4b"}) {
            try { getPackageManager().getPackageInfo(pacote, 0); startActivity(new Intent(w).setPackage(pacote)); return; } catch (Exception e) { }
        }
        startActivity(Intent.createChooser(w, "Mandar por"));
    }

    private volatile String imagemRecebida;
    private volatile String anexosRecebidos;   // JSON: [{tipo:"imagem"|"pdf"|"arquivo", uri, nome, paginas:[uri…]}]

    /**
     * Recebe o que foi compartilhado do WhatsApp/ClassApp: o texto (legenda do aviso) e os anexos
     * (fotos, PDFs). Os arquivos são copiados para o app; cada PDF vira imagens das páginas,
     * para ler dentro do próprio app. Termina em segundo plano e avisa a tela.
     */
    private boolean guardarTextoCompartilhado(Intent i) {
        if (i == null) return false;
        String acao = i.getAction();
        if (!Intent.ACTION_SEND.equals(acao) && !Intent.ACTION_SEND_MULTIPLE.equals(acao)) return false;
        final String texto = textosDoIntent(i);
        final java.util.ArrayList<Uri> uris = new java.util.ArrayList<>();
        try {
            if (Intent.ACTION_SEND_MULTIPLE.equals(acao)) {
                @SuppressWarnings("deprecation")
                java.util.ArrayList<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (l != null) uris.addAll(l);
            } else {
                @SuppressWarnings("deprecation")
                Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
                if (u != null) uris.add(u);
            }
        } catch (Exception e) { }
        if (texto.trim().isEmpty() && uris.isEmpty()) return false;
        if (uris.isEmpty()) { textoRecebido = texto; return true; }
        final String tipoGeral = i.getType() == null ? "" : i.getType();
        rede.execute(() -> {
            JSONArray anexos = new JSONArray();
            StringBuilder extra = new StringBuilder(texto);
            for (Uri u : uris) {
                try {
                    String tipo = getContentResolver().getType(u);
                    if (tipo == null) tipo = tipoGeral;
                    String nome = nomeDoArquivo(u);
                    byte[] dados;
                    try (InputStream in = getContentResolver().openInputStream(u)) { dados = lerTudo(in); }
                    if (tipo.startsWith("text/")) { extra.append(extra.length() > 0 ? "\n" : "").append(new String(dados, StandardCharsets.UTF_8)); continue; }
                    File pasta = new File(getFilesDir(), "recados");
                    pasta.mkdirs();
                    String base = System.currentTimeMillis() + "-" + anexos.length();
                    boolean pdf = tipo.equals("application/pdf") || nome.toLowerCase().endsWith(".pdf");
                    String ext = pdf ? ".pdf" : tipo.contains("png") ? ".png" : tipo.startsWith("image/") ? ".jpg" : "";
                    File f = new File(pasta, base + ext);
                    try (FileOutputStream o = new FileOutputStream(f)) { o.write(dados); }
                    JSONObject a = new JSONObject().put("uri", Uri.fromFile(f).toString()).put("nome", nome);
                    if (tipo.startsWith("image/")) a.put("tipo", "imagem");
                    else if (pdf) { a.put("tipo", "pdf"); a.put("paginas", paginasDoPdf(f, pasta, base)); }
                    else a.put("tipo", "arquivo");
                    anexos.put(a);
                } catch (Exception e) { }
            }
            textoRecebido = extra.toString();
            anexosRecebidos = anexos.toString();
            chamarJs("__recadoRecebido");
        });
        return false;   // a tela é avisada quando os anexos terminarem de ser copiados
    }

    /**
     * Junta todo texto que veio no compartilhamento. O WhatsApp manda a legenda de jeitos diferentes:
     * como texto simples, como lista de textos (vários itens) ou dentro do ClipData.
     */
    private String textosDoIntent(Intent i) {
        java.util.LinkedHashSet<String> partes = new java.util.LinkedHashSet<>();
        try { CharSequence c = i.getCharSequenceExtra(Intent.EXTRA_TEXT); if (c != null) partes.add(c.toString().trim()); } catch (Exception e) { }
        try {
            java.util.ArrayList<CharSequence> l = i.getCharSequenceArrayListExtra(Intent.EXTRA_TEXT);
            if (l != null) for (CharSequence c : l) if (c != null) partes.add(c.toString().trim());
        } catch (Exception e) { }
        try {
            java.util.ArrayList<String> l = i.getStringArrayListExtra(Intent.EXTRA_TEXT);
            if (l != null) for (String c : l) if (c != null) partes.add(c.trim());
        } catch (Exception e) { }
        try {
            android.content.ClipData cd = i.getClipData();
            if (cd != null) for (int k = 0; k < cd.getItemCount(); k++) {
                CharSequence c = cd.getItemAt(k).getText();
                if (c != null) partes.add(c.toString().trim());
            }
        } catch (Exception e) { }
        if (partes.isEmpty() || (partes.size() == 1 && partes.contains(""))) {
            try { CharSequence c = i.getCharSequenceExtra(Intent.EXTRA_SUBJECT); if (c != null) partes.add(c.toString().trim()); } catch (Exception e) { }
        }
        partes.remove("");
        return android.text.TextUtils.join("\n\n", partes);
    }

    private String nomeDoArquivo(Uri u) {
        try (android.database.Cursor c = getContentResolver().query(u, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) { String n = c.getString(0); if (n != null) return n; }
        } catch (Exception e) { }
        String s = u.getLastPathSegment();
        return s == null ? "anexo" : s;
    }

    /** Transforma as páginas do PDF em imagens (até 15), para ler o aviso dentro do app. */
    private JSONArray paginasDoPdf(File pdf, File pasta, String base) {
        JSONArray l = new JSONArray();
        try (android.os.ParcelFileDescriptor fd = android.os.ParcelFileDescriptor.open(pdf, android.os.ParcelFileDescriptor.MODE_READ_ONLY);
             android.graphics.pdf.PdfRenderer r = new android.graphics.pdf.PdfRenderer(fd)) {
            for (int k = 0; k < r.getPageCount() && k < 15; k++) {
                try (android.graphics.pdf.PdfRenderer.Page pg = r.openPage(k)) {
                    int w = 1200, h = Math.max(1, (int) (w * (pg.getHeight() / (float) pg.getWidth())));
                    android.graphics.Bitmap bmp = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888);
                    bmp.eraseColor(Color.WHITE);
                    pg.render(bmp, null, null, android.graphics.pdf.PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                    File img = new File(pasta, base + "-p" + (k + 1) + ".jpg");
                    try (FileOutputStream o = new FileOutputStream(img)) { bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, o); }
                    bmp.recycle();
                    l.put(Uri.fromFile(img).toString());
                }
            }
        } catch (Exception e) { }
        return l;
    }

    // ---------------------------------------------- texto copiado (ex.: recado copiado no WhatsApp)
    @Override
    public void onWindowFocusChanged(boolean temFoco) {
        super.onWindowFocusChanged(temFoco);
        if (!temFoco) return;
        try {
            android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
            if (cm == null || !cm.hasPrimaryClip() || cm.getPrimaryClip().getItemCount() == 0) return;
            CharSequence c = cm.getPrimaryClip().getItemAt(0).coerceToText(this);
            String texto = c == null ? "" : c.toString().trim();
            if (texto.length() < 15) return;
            android.content.SharedPreferences p = getSharedPreferences("copiado", MODE_PRIVATE);
            String marca = String.valueOf(texto.hashCode());
            if (marca.equals(p.getString("ultimo", ""))) return;      // já oferecido uma vez
            p.edit().putString("ultimo", marca).apply();
            chamarJs("__textoCopiado", texto);
        } catch (Exception e) { }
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

        // ---- notificações dos apps da escola (ClassApp…) copiadas para Recados
        @JavascriptInterface
        public boolean escutaPermitida() { return EscutaNotificacoes.permitida(MainActivity.this); }
        @JavascriptInterface
        public void configurarEscuta(String pacotes, String grupos) { EscutaNotificacoes.configurar(MainActivity.this, pacotes, grupos); }
        @JavascriptInterface
        public String capturas(String desde) {
            long d = 0; try { d = Long.parseLong(desde); } catch (Exception ignorada) { }
            return EscutaNotificacoes.capturas(MainActivity.this, d);
        }
        @JavascriptInterface
        public void abrirPermissaoEscuta() {
            runOnUiThread(() -> {
                try {
                    Intent i;
                    if (Build.VERSION.SDK_INT >= 30) {
                        i = new Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
                        i.putExtra(android.provider.Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                                new android.content.ComponentName(MainActivity.this, EscutaNotificacoes.class).flattenToString());
                    } else i = new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS");
                    startActivity(i);
                } catch (Exception e) {
                    try { startActivity(new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")); } catch (Exception ignorada) { }
                }
            });
        }
        /** Tela "Informações do app" (no Android 13+, o ⋮ › "Permitir configurações restritas" fica lá). */
        @JavascriptInterface
        public void abrirInfoDoApp() {
            runOnUiThread(() -> {
                try { startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Exception ignorada) { }
            });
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
        public String imagemRecebida() {
            String t = imagemRecebida;
            imagemRecebida = null;
            return t == null ? "" : t;
        }

        @JavascriptInterface
        public String anexosRecebidos() {
            String t = anexosRecebidos;
            anexosRecebidos = null;
            return t == null ? "[]" : t;
        }

        @JavascriptInterface
        public void abrirArquivo(final String uri) {
            runOnUiThread(() -> {
                try {
                    // fotos e PDFs guardados no app: mostra dentro da própria tela
                    chamarJs("__mostrarArquivo", uri);
                } catch (Exception e) { }
            });
        }

        @JavascriptInterface
        public String textoRecebido() {
            String t = textoRecebido;
            textoRecebido = null;
            return t == null ? "" : t;
        }

        @JavascriptInterface
        public void mandarWhatsApp(final String texto) { runOnUiThread(() -> abrirWhatsApp(texto)); }

        /** A sessão do último Verificar passa a ser a desta filha (verificação automática). */
        @JavascriptInterface
        public void guardarSessaoCoc(String fid, String nome) {
            SessoesCoc.copiar(MainActivity.this, "ultima", fid);
            VerificadorCoc.prefs(MainActivity.this).edit().putString("nome_" + fid, nome).apply();
        }

        @JavascriptInterface
        public void esquecerSessaoCoc(String fid) { SessoesCoc.apagar(MainActivity.this, fid); }

        @JavascriptInterface
        public void configurarVerificacao(int minutos, int horaIni, int horaFim) { VerificadorCoc.configurar(MainActivity.this, minutos, horaIni, horaFim); }

        @JavascriptInterface
        public String estadoVerificacao() { return VerificadorCoc.estado(MainActivity.this); }

        /** Marca os avisos no celular (substitui os anteriores). */
        @JavascriptInterface
        public void agendarAvisos(final String json) { Avisos.agendar(MainActivity.this, json); }

        @JavascriptInterface
        public boolean avisosPermitidos() {
            if (Build.VERSION.SDK_INT < 33) return true;
            return checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void pedirPermissaoAvisos() {
            if (Build.VERSION.SDK_INT >= 33) runOnUiThread(() -> requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 9));
        }

        @JavascriptInterface
        public void avisoDeTeste(final String titulo, final String texto, final String whatsapp) {
            Avisos.mostrar(MainActivity.this, "teste", titulo, texto, whatsapp);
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

        /** Abre o portal e, com o botão "Trazer tudo", percorre as páginas do roteiro (JSON) e devolve tudo junto. */
        @JavascriptInterface
        public void abrirPortalCompleto(final String url, final String roteiro) {
            runOnUiThread(() -> {
                Intent i = new Intent(MainActivity.this, PortalActivity.class);
                i.putExtra(PortalActivity.EXTRA_URL, url);
                i.putExtra(PortalActivity.EXTRA_ROTEIRO, roteiro);
                startActivityForResult(i, PEDIDO_PORTAL);
            });
        }

        /** Abre o portal da escola dentro do app; a página volta em window.__textoPortal(texto). */
        @JavascriptInterface
        public void abrirPortal(final String url) {
            runOnUiThread(() -> {
                Intent i = new Intent(MainActivity.this, PortalActivity.class);
                i.putExtra(PortalActivity.EXTRA_URL, url);
                startActivityForResult(i, PEDIDO_PORTAL);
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
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        if (pedido == PEDIDO_PORTAL) {
            if (resultado != RESULT_OK) return;
            File f = new File(getCacheDir(), PortalActivity.ARQUIVO_TEXTO);
            try (InputStream in = new java.io.FileInputStream(f)) {
                chamarJs("__textoPortal", new String(lerTudo(in), StandardCharsets.UTF_8));
            } catch (Exception e) {
                chamarJs("__aviso", "Não consegui ler a página do portal.");
            }
            f.delete();
            return;
        }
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

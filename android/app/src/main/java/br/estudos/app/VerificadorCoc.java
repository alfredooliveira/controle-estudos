package br.estudos.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * Verificação automática do portal do COC (de tempo em tempo, escolhido em Ajustes).
 * Para cada filha com sessão guardada: abre o portal escondido, lê Disponíveis e Programadas
 * (com o detalhe de cada avaliação), e a própria tela do app (também escondida) anota na Agenda
 * e marca os avisos. Ninguém precisa abrir o app.
 */
public class VerificadorCoc extends JobService {
    static final int ID = 7101;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("verificador_coc", Context.MODE_PRIVATE); }

    /** minutos = 0 desliga. Janela: só entre horaIni e horaFim (ex.: 6 e 22). */
    static void configurar(Context c, int minutos, int horaIni, int horaFim) {
        prefs(c).edit().putInt("minutos", minutos).putInt("ini", horaIni).putInt("fim", horaFim).apply();
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        js.cancel(ID);
        if (minutos <= 0) return;
        JobInfo.Builder b = new JobInfo.Builder(ID, new ComponentName(c, VerificadorCoc.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true)
            .setPeriodic(Math.max(15, minutos) * 60_000L);
        js.schedule(b.build());
    }

    static String estado(Context c) {
        SharedPreferences p = prefs(c);
        try {
            return new JSONObject().put("minutos", p.getInt("minutos", 0)).put("ini", p.getInt("ini", 6)).put("fim", p.getInt("fim", 22))
                .put("ultima", p.getLong("ultima", 0)).put("resultado", p.getString("resultado", ""))
                .put("filhas", SessoesCoc.filhas(c)).toString();
        } catch (Exception e) { return "{}"; }
    }

    private JobParameters params;
    private WebView portal, tela;
    private JSONArray fila;
    private int atual;
    private final StringBuilder resumo = new StringBuilder();

    @Override
    public boolean onStartJob(JobParameters p) {
        params = p;
        SharedPreferences pr = prefs(this);
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        if (h < pr.getInt("ini", 6) || h >= pr.getInt("fim", 22)) return false;      // fora do horário escolhido
        fila = SessoesCoc.filhas(this);
        if (fila.length() == 0) { anotar("sem login guardado"); return false; }
        try {
            portal = criarWebView(true);
            tela = criarWebView(false);
        } catch (Exception e) { anotar("erro: " + e.getMessage()); return false; }
        atual = 0;
        proxima();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) { limpar(); return true; }

    private WebView criarWebView(boolean doPortal) {
        WebView w = new WebView(getApplicationContext());
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        if (doPortal) {
            s.setUserAgentString(s.getUserAgentString().replace("; wv)", ")").replace(" wv", ""));
            CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        }
        w.measure(1080, 2400);
        w.layout(0, 0, 1080, 2400);   // tamanho de celular, mesmo sem aparecer na tela
        return w;
    }

    private void proxima() {
        if (atual >= fila.length()) { terminar(); return; }
        final String fid = fila.optString(atual++);
        JSONObject snap = SessoesCoc.ler(this, fid);
        if (snap == null) { proxima(); return; }
        SessoesCoc.restaurar(portal, snap, () -> {
            JSONArray passos = new JSONArray();
            try {
                passos.put(new JSONObject().put("nome", "inicio").put("url", SessoesCoc.COC + "/painel/"));
                passos.put(new JSONObject().put("nome", "disponiveis").put("url", SessoesCoc.COC + "/atividades/avaliacoes/?aba=disponiveis").put("detalhes", "futuras"));
                passos.put(new JSONObject().put("nome", "programadas").put("url", SessoesCoc.COC + "/atividades/avaliacoes/?aba=programadas").put("detalhes", "futuras"));
            } catch (Exception e) { }
            new Coletor(this, portal, passos, (lidos, erro) -> {
                if ("login".equals(erro)) { avisarLogin(fid); resumo.append(fid).append(": login vencido; "); proxima(); return; }
                processar(fid, lidos);
            }).iniciar();
        });
    }

    /** A própria tela do app (escondida) lê o que veio, anota na Agenda e marca os avisos. */
    private void processar(String fid, JSONArray lidos) {
        tela.removeJavascriptInterface("Android");
        tela.addJavascriptInterface(new PonteFundo(fid), "Android");
        tela.setWebViewClient(new WebViewClient() {
            boolean feito;
            @Override public void onPageFinished(WebView v, String url) {
                if (feito) return; feito = true;
                v.evaluateJavascript("window.__processarFundo && window.__processarFundo(" + JSONObject.quote("##ESTUDOS-COC##\n" + lidos) + "," + JSONObject.quote(fid) + ")", null);
                v.postDelayed(() -> { if (!terminou(fid)) { resumo.append(fid).append(": sem resposta; "); proxima(); } }, 60000);
            }
        });
        comecou(fid);
        tela.loadUrl("file:///android_asset/index.html?fundo=1");
    }

    private void terminar() {
        // volta a sessão do último login feito à mão, para o portal dentro do app continuar como estava
        JSONObject ultima = SessoesCoc.ler(this, "ultima");
        if (ultima != null && portal != null) SessoesCoc.restaurar(portal, ultima, this::fim); else fim();
    }

    private void fim() {
        anotar(resumo.length() == 0 ? "ok" : resumo.toString());
        limpar();
        jobFinished(params, false);
    }

    private void limpar() {
        for (WebView w : new WebView[]{portal, tela}) if (w != null) try { w.destroy(); } catch (Exception e) { }
        portal = tela = null;
    }

    private void anotar(String r) { prefs(this).edit().putLong("ultima", System.currentTimeMillis()).putString("resultado", r).apply(); }

    private void avisarLogin(String fid) {
        SharedPreferences p = prefs(this);
        long antes = p.getLong("avisouLogin_" + fid, 0);
        if (System.currentTimeMillis() - antes < 24 * 3600_000L) return;         // no máximo 1 aviso por dia
        p.edit().putLong("avisouLogin_" + fid, System.currentTimeMillis()).apply();
        String nome = p.getString("nome_" + fid, "sua filha");
        Avisos.mostrar(this, "login-" + fid, "COC: entre de novo com o login de " + nome,
            "O portal encerrou a sessão. Abra o Estudos › Escola › Verificar avaliações e entre de novo, para o app voltar a conferir sozinho.", null);
    }

    /** O que a tela escondida pode pedir ao Android durante a verificação. */
    private final java.util.Set<String> prontos = new java.util.HashSet<>();
    private void comecou(String f) { synchronized (prontos) { prontos.remove(f); } }
    private boolean terminou(String f) { synchronized (prontos) { return prontos.contains(f); } }

    private class PonteFundo {
        private final String fid;
        PonteFundo(String fid) { this.fid = fid; }

        @JavascriptInterface public void agendarAvisos(String json) { Avisos.agendar(VerificadorCoc.this, json); }
        @JavascriptInterface public boolean avisosPermitidos() { return true; }
        @JavascriptInterface public String versao() { return ""; }
        @JavascriptInterface public int codigoVersao() { return 0; }
        @JavascriptInterface public String repositorio() { return ""; }
        @JavascriptInterface public void guardarNome(String nome) { prefs(VerificadorCoc.this).edit().putString("nome_" + fid, nome).apply(); }
        @JavascriptInterface public void fundoPronto(String json) {
            synchronized (prontos) { if (prontos.contains(fid)) return; prontos.add(fid); }
            resumo.append(fid).append(": ").append(json).append("; ");
            if (tela != null) tela.post(VerificadorCoc.this::proxima);
        }
    }
}

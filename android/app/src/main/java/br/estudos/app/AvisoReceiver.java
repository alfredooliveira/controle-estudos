package br.estudos.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Recebe a hora marcada de um aviso (e remarca tudo quando o celular liga de novo). */
public class AvisoReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String acao = i.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(acao) || "android.intent.action.MY_PACKAGE_REPLACED".equals(acao)) {
            Avisos.remarcarDepoisDeReiniciar(c);
            return;
        }
        Avisos.mostrar(c, String.valueOf(i.getStringExtra("id")), i.getStringExtra("titulo"), i.getStringExtra("texto"), i.getStringExtra(Avisos.EXTRA_WHATSAPP));
    }
}

package com.cookieflow.app;

import android.app.Activity;
import android.content.Intent;
import android.webkit.CookieManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "CookieBrowser")
public class CookieBrowserPlugin extends Plugin {

    @PluginMethod
    public void openBrowser(PluginCall call) {
        String url = call.getString("url", "https://example.com");
        Intent intent = new Intent(getContext(), NativeBrowserActivity.class);
        intent.putExtra(NativeBrowserActivity.EXTRA_URL, url);
        startActivityForResult(call, intent, "handleBrowserResult");
    }

    @ActivityCallback
    private void handleBrowserResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }

        JSObject ret = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            String cookies = result.getData().getStringExtra(NativeBrowserActivity.RESULT_COOKIES);
            String url = result.getData().getStringExtra(NativeBrowserActivity.RESULT_URL);
            if ((cookies == null || cookies.isEmpty()) && url != null) {
                cookies = CookieManager.getInstance().getCookie(url);
            }
            ret.put("cancelled", false);
            ret.put("cookies", cookies != null ? cookies : "");
            ret.put("url", url != null ? url : "");
        } else {
            ret.put("cancelled", true);
            ret.put("cookies", "");
            ret.put("url", "");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getCookies(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.isEmpty()) {
            call.reject("URL requise");
            return;
        }
        CookieManager.getInstance().flush();
        String cookies = CookieManager.getInstance().getCookie(url);
        JSObject ret = new JSObject();
        ret.put("cookies", cookies != null ? cookies : "");
        ret.put("url", url);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearCookies(PluginCall call) {
        CookieManager.getInstance().removeAllCookies(value -> {
            CookieManager.getInstance().flush();
            JSObject ret = new JSObject();
            ret.put("cleared", value);
            call.resolve(ret);
        });
    }
}

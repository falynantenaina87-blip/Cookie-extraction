package com.cookieflow.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;

public class NativeBrowserActivity extends AppCompatActivity {

    public static final String EXTRA_URL = "url";
    public static final String RESULT_COOKIES = "cookies";
    public static final String RESULT_URL = "url";

    private WebView webView;
    private EditText urlInput;
    private ProgressBar progressBar;
    private String currentUrl = "https://example.com";

    private int dp(int value) {
        return (int) TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        );
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String initialUrl = getIntent().getStringExtra(EXTRA_URL);
        if (initialUrl != null && !initialUrl.trim().isEmpty()) {
            currentUrl = normalizeUrl(initialUrl.trim());
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#090D16"));
        root.setFitsSystemWindows(true);

        // Top Navigation Bar
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setBackgroundColor(Color.parseColor("#0F172A"));
        toolbar.setPadding(dp(8), dp(8), dp(8), dp(8));

        Button backBtn = makeToolbarButton("←", "#1E293B", "#E2E8F0");
        backBtn.setOnClickListener(v -> {
            if (webView.canGoBack()) webView.goBack();
        });

        Button fwdBtn = makeToolbarButton("→", "#1E293B", "#E2E8F0");
        fwdBtn.setOnClickListener(v -> {
            if (webView.canGoForward()) webView.goForward();
        });

        urlInput = new EditText(this);
        urlInput.setText(currentUrl);
        urlInput.setSingleLine(true);
        urlInput.setTextColor(Color.WHITE);
        urlInput.setHintTextColor(Color.parseColor("#64748B"));
        urlInput.setBackgroundColor(Color.parseColor("#020617"));
        urlInput.setPadding(dp(10), dp(6), dp(10), dp(6));
        urlInput.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        urlInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        urlInput.setImeOptions(EditorInfo.IME_ACTION_GO);
        urlInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO) {
                loadAddress(urlInput.getText().toString());
                return true;
            }
            return false;
        });

        LinearLayout.LayoutParams urlParams = new LinearLayout.LayoutParams(
            0,
            LinearLayout.LayoutParams.WRAP_CONTENT,
            1.0f
        );
        urlParams.setMargins(dp(6), 0, dp(6), 0);
        urlInput.setLayoutParams(urlParams);

        Button goBtn = makeToolbarButton("OK", "#1E293B", "#E2E8F0");
        goBtn.setOnClickListener(v -> loadAddress(urlInput.getText().toString()));

        Button extractBtn = makeToolbarButton("Extraire", "#4F46E5", "#FFFFFF");
        extractBtn.setOnClickListener(v -> extractAndReturn());

        Button closeBtn = makeToolbarButton("✕", "#1E293B", "#94A3B8");
        closeBtn.setOnClickListener(v -> {
            setResult(Activity.RESULT_CANCELED);
            finish();
        });

        toolbar.addView(backBtn);
        toolbar.addView(fwdBtn);
        toolbar.addView(urlInput);
        toolbar.addView(goBtn);
        toolbar.addView(extractBtn);
        toolbar.addView(closeBtn);

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setLayoutParams(new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            dp(3)
        ));
        progressBar.setVisibility(View.GONE);

        webView = new WebView(this);
        LinearLayout.LayoutParams webParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            0,
            1.0f
        );
        webView.setLayoutParams(webParams);

        setupWebView();

        root.addView(toolbar);
        root.addView(progressBar);
        root.addView(webView);
        setContentView(root);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    extractAndReturn();
                }
            }
        });

        webView.loadUrl(currentUrl);
    }

    private Button makeToolbarButton(String label, String bgHex, String fgHex) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setAllCaps(false);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        btn.setTextColor(Color.parseColor(fgHex));
        btn.setBackgroundColor(Color.parseColor(bgHex));
        btn.setPadding(dp(8), dp(4), dp(8), dp(4));
        btn.setMinimumWidth(0);
        btn.setMinWidth(dp(34));
        btn.setMinimumHeight(0);
        btn.setMinHeight(dp(34));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            dp(34)
        );
        lp.setMargins(dp(2), 0, dp(2), 0);
        btn.setLayoutParams(lp);
        return btn;
    }

    private void setupWebView() {
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        // Present as standard Android Chrome browser (strip "; wv" marker)
        String ua = settings.getUserAgentString();
        if (ua != null) {
            settings.setUserAgentString(ua.replace("; wv)", ")"));
        }

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress < 100) {
                    progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(newProgress);
                } else {
                    progressBar.setVisibility(View.GONE);
                }
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme();
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    return false;
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url != null && !url.isEmpty()) {
                    currentUrl = url;
                    urlInput.setText(url);
                }
                CookieManager.getInstance().flush();
            }
        });
    }

    private void loadAddress(String raw) {
        String target = normalizeUrl(raw.trim());
        currentUrl = target;
        urlInput.setText(target);
        webView.loadUrl(target);
    }

    private String normalizeUrl(String raw) {
        if (raw.isEmpty()) return "https://example.com";
        if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
        return "https://" + raw;
    }

    private void extractAndReturn() {
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.flush();

        String active = webView.getUrl();
        if (active != null && !active.isEmpty()) {
            currentUrl = active;
        }

        String cookies = cookieManager.getCookie(currentUrl);
        if (cookies == null) {
            cookies = "";
        }

        Intent data = new Intent();
        data.putExtra(RESULT_COOKIES, cookies);
        data.putExtra(RESULT_URL, currentUrl);
        setResult(Activity.RESULT_OK, data);
        finish();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}

package az.clan.game;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class MainActivity extends Activity {
  private WebView web;
  private LinearLayout root;
  private LinearLayout errorView;
  private String retryUrl = "https://clan.az/";

  private boolean isGameUrl(Uri uri) {
    return "https".equals(uri.getScheme()) && "clan.az".equals(uri.getHost()) && (uri.getPort() == -1 || uri.getPort() == 443);
  }

  private void openExternal(Uri uri) {
    String scheme = uri.getScheme();
    if (!"https".equals(scheme) && !"http".equals(scheme) && !"mailto".equals(scheme) && !"tel".equals(scheme)) return;
    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
    catch (android.content.ActivityNotFoundException ignored) { }
  }

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setBackgroundColor(getResources().getColor(az.clan.game.R.color.clan_background, getTheme()));
    root.setFitsSystemWindows(true);
    setContentView(root);
    web = new WebView(this);
    root.addView(web, new LinearLayout.LayoutParams(-1, -1));
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setJavaScriptCanOpenWindowsAutomatically(false);
    settings.setMediaPlaybackRequiresUserGesture(true);
    settings.setUserAgentString(settings.getUserAgentString() + " ClanAndroid/1.0");
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        if (isGameUrl(request.getUrl())) return false;
        openExternal(request.getUrl());
        return true;
      }
      @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
        Uri uri = Uri.parse(url);
        if (isGameUrl(uri)) return false;
        openExternal(uri);
        return true;
      }
      @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        if (request.isForMainFrame()) showError(request.getUrl().toString());
      }
      @Override public void onPageFinished(WebView view, String url) { CookieManager.getInstance().flush(); }
    });
    web.setDownloadListener((url, userAgent, disposition, mime, length) -> openExternal(Uri.parse(url)));
    if (android.os.Build.VERSION.SDK_INT >= 33) {
      getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
    }
    if (state == null || web.restoreState(state) == null) web.loadUrl("https://clan.az/");
  }

  private void showError(String url) {
    if (isGameUrl(Uri.parse(url))) retryUrl = url;
    web.setVisibility(View.GONE);
    if (errorView != null) return;
    errorView = new LinearLayout(this);
    errorView.setOrientation(LinearLayout.VERTICAL);
    errorView.setGravity(android.view.Gravity.CENTER);
    errorView.setPadding(24, 24, 24, 24);
    TextView message = new TextView(this);
    message.setText("İnternet bağlantısını yoxlayın.");
    message.setTextColor(android.graphics.Color.WHITE);
    message.setTextSize(18);
    errorView.addView(message);
    Button retry = new Button(this);
    retry.setText("Yenidən aç");
    retry.setOnClickListener(v -> {
      root.removeView(errorView);
      errorView = null;
      web.setVisibility(View.VISIBLE);
      web.loadUrl(retryUrl);
    });
    errorView.addView(retry);
    root.addView(errorView, new LinearLayout.LayoutParams(-1, -1));
  }

  private void goBack() {
    if (web.canGoBack() && errorView == null) web.goBack();
    else finish();
  }
  @Override public void onBackPressed() { goBack(); }
  @Override protected void onSaveInstanceState(Bundle state) { web.saveState(state); super.onSaveInstanceState(state); }
  @Override protected void onPause() { web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }
  @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
  @Override protected void onDestroy() { root.removeAllViews(); web.destroy(); super.onDestroy(); }
}
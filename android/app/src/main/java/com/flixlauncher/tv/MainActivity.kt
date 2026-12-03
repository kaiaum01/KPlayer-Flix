package com.flixlauncher.tv

import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.provider.Settings
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewAssetLoader

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private val prefs by lazy { getSharedPreferences("flix_tv_prefs", Context.MODE_PRIVATE) }

    companion object {
        private const val KEY_SERVER_URL = "server_url"
        private const val KEY_GITHUB_REPO = "github_repo"
        private const val BUNDLED_URL = "https://appassets.androidplatform.net/index.html"
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.BLACK)
            isFocusable = true
            isFocusableInTouchMode = true

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                loadWithOverviewMode = true
                useWideViewPort = true
                cacheMode = WebSettings.LOAD_DEFAULT
                userAgentString = "$userAgentString FlixLauncherTV/${BuildConfig.VERSION_NAME}"
            }

            addJavascriptInterface(TvJsBridge(), "AndroidTvBridge")

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
            }
        }

        setContentView(webView)
        loadAppUrl()

        // Automatic background update check from own GitHub repository
        val repo = getConfiguredGithubRepo()
        if (repo.isNotEmpty()) {
            GithubApkUpdater.checkLatestRelease(this, repo, silentIfUpToDate = true)
        }
    }

    private fun getConfiguredServerUrl(): String {
        val saved = prefs.getString(KEY_SERVER_URL, "")?.trim().orEmpty()
        if (saved.startsWith("http://") || saved.startsWith("https://")) return saved
        val built = BuildConfig.DEFAULT_SERVER_URL.trim()
        if (built.startsWith("http://") || built.startsWith("https://")) return built
        return ""
    }

    private fun getConfiguredGithubRepo(): String {
        val saved = prefs.getString(KEY_GITHUB_REPO, "")?.trim().orEmpty()
        if (saved.isNotEmpty()) return saved
        return BuildConfig.GITHUB_REPO.trim()
    }

    private fun loadAppUrl() {
        val server = getConfiguredServerUrl()
        if (server.isNotEmpty()) {
            webView.loadUrl(server)
        } else {
            webView.loadUrl(BUNDLED_URL)
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            // Long-press or Menu button opens native Android TV config dialog (Server URL + GitHub Auto-Update)
            if (event.keyCode == KeyEvent.KEYCODE_MENU || event.keyCode == KeyEvent.KEYCODE_SETTINGS) {
                showTvConfigDialog()
                return true
            }
            if (event.keyCode == KeyEvent.KEYCODE_BACK) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));",
                    null
                )
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    private fun showTvConfigDialog() {
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 32, 48, 16)
        }

        val serverInput = EditText(this).apply {
            hint = "URL do Servidor Flix (opcional, ex: https://seu-app.run.app)"
            setText(getConfiguredServerUrl())
        }
        val repoInput = EditText(this).apply {
            hint = "Repositório GitHub (ex: seu-usuario/flix-launcher)"
            setText(getConfiguredGithubRepo())
        }
        layout.addView(serverInput)
        layout.addView(repoInput)

        AlertDialog.Builder(this)
            .setTitle("Flix Launcher TV v${BuildConfig.VERSION_NAME}")
            .setMessage("Configure dentro do app — sem precisar de chaves da API Tuya ou NewsData.")
            .setView(layout)
            .setPositiveButton("Salvar e Recarregar") { _, _ ->
                prefs.edit()
                    .putString(KEY_SERVER_URL, serverInput.text.toString().trim())
                    .putString(KEY_GITHUB_REPO, repoInput.text.toString().trim())
                    .apply()
                loadAppUrl()
                Toast.makeText(this, "Configuração salva!", Toast.LENGTH_SHORT).show()
            }
            .setNeutralButton("Verificar Atualização") { _, _ ->
                val repo = repoInput.text.toString().trim().ifEmpty { getConfiguredGithubRepo() }
                prefs.edit().putString(KEY_GITHUB_REPO, repo).apply()
                GithubApkUpdater.checkLatestRelease(this, repo, silentIfUpToDate = false)
            }
            .setNegativeButton("Fechar", null)
            .show()
    }

    private fun hideSystemUi() {
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        )
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
    }

    inner class TvJsBridge {
        @JavascriptInterface
        fun isAndroidTv(): Boolean = true

        @JavascriptInterface
        fun getAppVersion(): String = BuildConfig.VERSION_NAME

        @JavascriptInterface
        fun getGithubRepo(): String = getConfiguredGithubRepo()

        @JavascriptInterface
        fun setGithubRepo(repo: String) {
            prefs.edit().putString(KEY_GITHUB_REPO, repo.trim()).apply()
        }

        @JavascriptInterface
        fun getServerUrl(): String = getConfiguredServerUrl()

        @JavascriptInterface
        fun setServerUrl(url: String) {
            prefs.edit().putString(KEY_SERVER_URL, url.trim()).apply()
            runOnUiThread { loadAppUrl() }
        }

        @JavascriptInterface
        fun checkGithubApkUpdate() {
            GithubApkUpdater.checkLatestRelease(
                this@MainActivity,
                getConfiguredGithubRepo(),
                silentIfUpToDate = false
            )
        }

        @JavascriptInterface
        fun downloadAndInstallApk(apkUrl: String) {
            GithubApkUpdater.downloadAndInstall(this@MainActivity, apkUrl)
        }

        @JavascriptInterface
        fun openHomeLauncherSettings() {
            runOnUiThread {
                try {
                    startActivity(Intent(Settings.ACTION_HOME_SETTINGS))
                } catch (_: Exception) {
                    Toast.makeText(
                        this@MainActivity,
                        "Abra Configurações do Android TV → Apps → Apps padrão → App de início.",
                        Toast.LENGTH_LONG
                    ).show()
                }
            }
        }
    }
}

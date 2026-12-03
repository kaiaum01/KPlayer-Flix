package com.flixlauncher.tv

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

object GithubApkUpdater {

    private val repoRegex = Regex("^[A-Za-z0-9_.-]{1,100}/[A-Za-z0-9_.-]{1,100}$")

    fun checkLatestRelease(activity: Activity, repo: String, silentIfUpToDate: Boolean = true) {
        val cleanRepo = repo.trim()
        if (!repoRegex.matches(cleanRepo)) {
            if (!silentIfUpToDate) {
                activity.runOnUiThread {
                    Toast.makeText(activity, "Configure seu repositório GitHub nas Configurações.", Toast.LENGTH_LONG).show()
                }
            }
            return
        }

        thread {
            try {
                val conn = (URL("https://api.github.com/repos/$cleanRepo/releases/latest").openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "FlixLauncherTV/${BuildConfig.VERSION_NAME}")
                }
                if (conn.responseCode != 200) {
                    if (!silentIfUpToDate) {
                        activity.runOnUiThread {
                            Toast.makeText(activity, "Nenhuma release publicada ainda em $cleanRepo.", Toast.LENGTH_SHORT).show()
                        }
                    }
                    return@thread
                }

                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(body)
                val tag = json.optString("tag_name", "").trim()
                val remoteVer = tag.removePrefix("v").removePrefix("V")
                val notes = json.optString("body", "Nova versão disponível no GitHub.").take(400)

                val assets = json.optJSONArray("assets")
                var apkUrl: String? = null
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val asset = assets.optJSONObject(i) ?: continue
                        val name = asset.optString("name", "").lowercase()
                        val url = asset.optString("browser_download_url", "")
                        if (name.endsWith(".apk") && isAllowedApkUrl(url)) {
                            apkUrl = url
                            break
                        }
                    }
                }

                if (remoteVer.isNotEmpty() && compareSemver(remoteVer, BuildConfig.VERSION_NAME) > 0 && apkUrl != null) {
                    val downloadLink = apkUrl
                    activity.runOnUiThread {
                        AlertDialog.Builder(activity)
                            .setTitle("Atualização disponível ($tag)")
                            .setMessage("Nova versão encontrada no seu repositório $cleanRepo.\n\n$notes")
                            .setPositiveButton("Baixar e Instalar") { _, _ ->
                                downloadAndInstall(activity, downloadLink)
                            }
                            .setNegativeButton("Depois", null)
                            .show()
                    }
                } else if (!silentIfUpToDate) {
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Flix Launcher TV já está atualizado (v${BuildConfig.VERSION_NAME}).", Toast.LENGTH_SHORT).show()
                    }
                }
            } catch (e: Exception) {
                if (!silentIfUpToDate) {
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Erro ao verificar atualização: ${e.message}", Toast.LENGTH_SHORT).show()
                    }
                }
            }
        }
    }

    fun downloadAndInstall(activity: Activity, apkUrl: String) {
        if (!isAllowedApkUrl(apkUrl)) {
            activity.runOnUiThread {
                Toast.makeText(activity, "URL de APK bloqueada por segurança.", Toast.LENGTH_LONG).show()
            }
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            activity.runOnUiThread {
                Toast.makeText(activity, "Autorize a instalação de atualizações para o Flix Launcher TV.", Toast.LENGTH_LONG).show()
                val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
                    data = Uri.parse("package:${activity.packageName}")
                }
                activity.startActivity(intent)
            }
            return
        }

        activity.runOnUiThread {
            Toast.makeText(activity, "Baixando atualização do GitHub...", Toast.LENGTH_SHORT).show()
        }

        thread {
            try {
                val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
                val apkFile = File(updatesDir, "flix-launcher-update.apk")

                var currentUrl = apkUrl
                var hops = 0
                lateinit var conn: HttpURLConnection
                while (hops < 5) {
                    conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = false
                        connectTimeout = 15000
                        readTimeout = 30000
                        setRequestProperty("User-Agent", "FlixLauncherTV/${BuildConfig.VERSION_NAME}")
                    }
                    val code = conn.responseCode
                    if (code in 300..399) {
                        val loc = conn.getHeaderField("Location") ?: break
                        if (!isAllowedApkUrl(loc)) throw SecurityException("Redirecionamento não permitido")
                        currentUrl = loc
                        hops++
                    } else {
                        break
                    }
                }

                if (conn.responseCode != 200) {
                    throw RuntimeException("HTTP ${conn.responseCode}")
                }

                conn.inputStream.use { input ->
                    FileOutputStream(apkFile).use { output ->
                        input.copyTo(output)
                    }
                }

                val apkUri = FileProvider.getUriForFile(
                    activity,
                    "${activity.packageName}.fileprovider",
                    apkFile
                )

                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(apkUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }

                activity.runOnUiThread {
                    activity.startActivity(installIntent)
                }
            } catch (e: Exception) {
                activity.runOnUiThread {
                    Toast.makeText(activity, "Falha ao baixar APK: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    private fun isAllowedApkUrl(url: String): Boolean {
        return url.startsWith("https://github.com/") ||
            url.startsWith("https://objects.githubusercontent.com/") ||
            url.startsWith("https://release-assets.githubusercontent.com/")
    }

    private fun compareSemver(a: String, b: String): Int {
        val pa = a.split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        val pb = b.split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        for (i in 0..2) {
            val diff = (pa.getOrNull(i) ?: 0) - (pb.getOrNull(i) ?: 0)
            if (diff != 0) return diff
        }
        return 0
    }
}

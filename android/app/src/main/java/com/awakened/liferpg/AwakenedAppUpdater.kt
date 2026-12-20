package com.awakened.liferpg

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.BufferedInputStream
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.UnknownHostException
import java.security.MessageDigest
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

object AwakenedAppUpdater {
  private const val UPDATES_DIR_NAME = "updates"
  private const val MAX_APK_BYTES = 250L * 1024L * 1024L // 250 MB safety cap
  private const val MAX_REDIRECTS = 5
  private const val CONNECT_TIMEOUT_MS = 15_000
  private const val READ_TIMEOUT_MS = 30_000

  private val SHA256_REGEX = Regex("^[0-9a-fA-F]{64}$")
  private val SAFE_APK_NAME_REGEX = Regex("^[A-Za-z0-9._-]+\\.apk$")

  private val cancelRequested = AtomicBoolean(false)
  private val downloadGeneration = AtomicInteger(0)

  data class DownloadResult(
    val ok: Boolean,
    val code: String,
    val filePath: String? = null,
    val sha256: String? = null,
    val bytesDownloaded: Long = 0L,
    val httpStatus: Int = 0
  )

  data class InstalledSigningInfo(
    val signingType: String,
    val certSha256: String? = null,
    val subject: String? = null,
    val isDebuggable: Boolean = false
  )

  private const val KNOWN_ANDROID_DEBUG_CERT_SHA256 =
    "fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c"

  @Suppress("DEPRECATION")
  fun getInstalledSigningInfo(context: Context): InstalledSigningInfo {
    val isDebuggable = try {
      (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
    } catch (_: Throwable) {
      false
    }
    return try {
      val pm = context.packageManager
      val pkgName = context.packageName
      val sigBytes: ByteArray? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val pkgInfo = pm.getPackageInfo(pkgName, PackageManager.GET_SIGNING_CERTIFICATES)
        val signingInfo = pkgInfo.signingInfo
        val signers = if (signingInfo != null && signingInfo.hasMultipleSigners()) {
          signingInfo.apkContentsSigners
        } else {
          signingInfo?.signingCertificateHistory ?: signingInfo?.apkContentsSigners
        }
        // The latest signer in signingCertificateHistory is the active signing certificate
        signers?.lastOrNull()?.toByteArray()
      } else {
        val pkgInfo = pm.getPackageInfo(pkgName, PackageManager.GET_SIGNATURES)
        pkgInfo.signatures?.firstOrNull()?.toByteArray()
      }

      if (sigBytes == null || sigBytes.isEmpty()) {
        return InstalledSigningInfo(
          signingType = if (isDebuggable) "debug" else "unknown",
          isDebuggable = isDebuggable
        )
      }

      val digest = MessageDigest.getInstance("SHA-256").digest(sigBytes)
      val certSha256 = bytesToHex(digest)
      val subject = try {
        val factory = CertificateFactory.getInstance("X.509")
        val cert = factory.generateCertificate(ByteArrayInputStream(sigBytes)) as? X509Certificate
        cert?.subjectX500Principal?.name
      } catch (_: Throwable) {
        null
      }

      val isDebugCert =
        certSha256.equals(KNOWN_ANDROID_DEBUG_CERT_SHA256, ignoreCase = true) ||
          (subject?.contains("CN=Android Debug", ignoreCase = true) == true)

      val signingType = if (isDebugCert) "debug" else "release"
      InstalledSigningInfo(
        signingType = signingType,
        certSha256 = certSha256,
        subject = subject,
        isDebuggable = isDebuggable
      )
    } catch (_: Throwable) {
      InstalledSigningInfo(
        signingType = if (isDebuggable) "debug" else "unknown",
        isDebuggable = isDebuggable
      )
    }
  }

  fun canRequestPackageInstalls(context: Context): Boolean {
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.packageManager.canRequestPackageInstalls()
      } else {
        true
      }
    } catch (_: Throwable) {
      false
    }
  }

  fun openInstallUnknownAppsSettings(context: Context): Boolean {
    return try {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
          data = Uri.parse("package:${context.packageName}")
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = Uri.parse("package:${context.packageName}")
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
      }
      context.startActivity(intent)
      true
    } catch (_: Throwable) {
      try {
        val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = Uri.parse("package:${context.packageName}")
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        context.startActivity(fallback)
        true
      } catch (_: Throwable) {
        false
      }
    }
  }

  fun cancelActiveDownload() {
    cancelRequested.set(true)
    downloadGeneration.incrementAndGet()
  }

  fun clearCachedUpdates(context: Context): Boolean {
    return try {
      val dir = File(context.cacheDir, UPDATES_DIR_NAME)
      if (dir.exists()) {
        dir.listFiles()?.forEach { f ->
          try {
            f.delete()
          } catch (_: Throwable) {
          }
        }
      }
      true
    } catch (_: Throwable) {
      false
    }
  }

  fun isAllowedGitHubUrl(rawUrl: String): Boolean {
    return try {
      val url = URL(rawUrl)
      if (!url.protocol.equals("https", ignoreCase = true)) return false
      val host = (url.host ?: "").lowercase(Locale.US)
      host == "github.com" ||
        host == "api.github.com" ||
        host == "objects.githubusercontent.com" ||
        host == "release-assets.githubusercontent.com" ||
        host == "github-releases.githubusercontent.com" ||
        host.endsWith(".githubusercontent.com")
    } catch (_: Throwable) {
      false
    }
  }

  fun downloadAndVerifyApk(
    context: Context,
    downloadUrl: String,
    fileName: String,
    expectedSha256: String,
    userAgent: String,
    onProgress: (bytesDownloaded: Long, totalBytes: Long, percent: Int, phase: String) -> Unit
  ): DownloadResult {
    val cleanSha = expectedSha256.trim().lowercase(Locale.US)
    if (!SHA256_REGEX.matches(cleanSha)) {
      return DownloadResult(ok = false, code = "INVALID_CHECKSUM")
    }

    val safeName = fileName.trim()
    if (!SAFE_APK_NAME_REGEX.matches(safeName) || safeName.contains("..")) {
      return DownloadResult(ok = false, code = "INVALID_FILENAME")
    }

    if (!isAllowedGitHubUrl(downloadUrl)) {
      return DownloadResult(ok = false, code = "INVALID_URL")
    }

    val myGen = downloadGeneration.incrementAndGet()
    cancelRequested.set(false)

    val updatesDir = File(context.cacheDir, UPDATES_DIR_NAME)
    if (!updatesDir.exists() && !updatesDir.mkdirs()) {
      return DownloadResult(ok = false, code = "IO_ERROR")
    }

    // Remove older cached update files to avoid wasting storage
    updatesDir.listFiles()?.forEach { old ->
      try {
        old.delete()
      } catch (_: Throwable) {
      }
    }

    val partFile = File(updatesDir, "$safeName.part")
    val finalFile = File(updatesDir, safeName)

    var connection: HttpURLConnection? = null
    try {
      connection = openValidatedConnection(downloadUrl, userAgent)
      val status = connection.responseCode
      if (status == 403 || status == 429) {
        return DownloadResult(ok = false, code = "RATE_LIMITED", httpStatus = status)
      }
      if (status !in 200..299) {
        return DownloadResult(ok = false, code = "HTTP_ERROR", httpStatus = status)
      }

      val totalBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        connection.contentLengthLong
      } else {
        connection.contentLength.toLong()
      }
      if (totalBytes > MAX_APK_BYTES) {
        return DownloadResult(ok = false, code = "FILE_TOO_LARGE")
      }

      val digest = MessageDigest.getInstance("SHA-256")
      var downloaded = 0L
      var lastEmitMs = 0L
      var lastPercent = -1

      onProgress(0L, totalBytes, 0, "downloading")

      BufferedInputStream(connection.inputStream, 16 * 1024).use { input ->
        FileOutputStream(partFile).use { output ->
          val buffer = ByteArray(16 * 1024)
          while (true) {
            if (cancelRequested.get() || downloadGeneration.get() != myGen) {
              safeDelete(partFile)
              return DownloadResult(ok = false, code = "CANCELLED")
            }
            val read = input.read(buffer)
            if (read == -1) break
            output.write(buffer, 0, read)
            digest.update(buffer, 0, read)
            downloaded += read
            if (downloaded > MAX_APK_BYTES) {
              safeDelete(partFile)
              return DownloadResult(ok = false, code = "FILE_TOO_LARGE")
            }

            val pct = if (totalBytes > 0L) {
              ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
            } else {
              -1
            }
            val now = System.currentTimeMillis()
            if (now - lastEmitMs >= 100L || (pct >= 0 && pct != lastPercent)) {
              lastEmitMs = now
              lastPercent = pct
              onProgress(downloaded, totalBytes, pct, "downloading")
            }
          }
          output.flush()
        }
      }

      if (cancelRequested.get() || downloadGeneration.get() != myGen) {
        safeDelete(partFile)
        return DownloadResult(ok = false, code = "CANCELLED")
      }

      onProgress(downloaded, totalBytes, 100, "verifying")

      val computedBytes = digest.digest()
      val expectedBytes = hexToBytes(cleanSha)
      val computedHex = bytesToHex(computedBytes)

      if (expectedBytes == null || !MessageDigest.isEqual(computedBytes, expectedBytes)) {
        safeDelete(partFile)
        return DownloadResult(
          ok = false,
          code = "CHECKSUM_MISMATCH",
          sha256 = computedHex,
          bytesDownloaded = downloaded
        )
      }

      if (finalFile.exists()) safeDelete(finalFile)
      if (!partFile.renameTo(finalFile)) {
        // Fallback copy if rename fails across filesystem boundaries
        partFile.copyTo(finalFile, overwrite = true)
        safeDelete(partFile)
      }

      return DownloadResult(
        ok = true,
        code = "OK",
        filePath = finalFile.absolutePath,
        sha256 = computedHex,
        bytesDownloaded = downloaded
      )
    } catch (_: UnknownHostException) {
      safeDelete(partFile)
      return DownloadResult(ok = false, code = "OFFLINE")
    } catch (e: IOException) {
      safeDelete(partFile)
      val msg = (e.message ?: "").lowercase(Locale.US)
      val code = if (msg.contains("unreachable") || msg.contains("timeout") || msg.contains("failed to connect")) {
        "OFFLINE"
      } else {
        "IO_ERROR"
      }
      return DownloadResult(ok = false, code = code)
    } catch (_: SecurityException) {
      safeDelete(partFile)
      return DownloadResult(ok = false, code = "INVALID_URL")
    } catch (_: Throwable) {
      safeDelete(partFile)
      return DownloadResult(ok = false, code = "IO_ERROR")
    } finally {
      try {
        connection?.disconnect()
      } catch (_: Throwable) {
      }
    }
  }

  /**
   * Re-verifies SHA-256 right before handing the APK to Android's package installer via FileProvider.
   */
  fun installVerifiedApk(
    context: Context,
    filePath: String,
    expectedSha256: String
  ): String {
    if (!canRequestPackageInstalls(context)) {
      return "PERMISSION_REQUIRED"
    }

    val cleanSha = expectedSha256.trim().lowercase(Locale.US)
    val expectedBytes = if (SHA256_REGEX.matches(cleanSha)) hexToBytes(cleanSha) else null
    if (expectedBytes == null) {
      return "INVALID_CHECKSUM"
    }

    val updatesDir = File(context.cacheDir, UPDATES_DIR_NAME).canonicalFile
    val apkFile = File(filePath).canonicalFile
    if (!apkFile.path.startsWith(updatesDir.path + File.separator) || !apkFile.exists()) {
      return "FILE_NOT_FOUND"
    }

    val actualBytes = computeFileSha256(apkFile) ?: return "IO_ERROR"
    if (!MessageDigest.isEqual(actualBytes, expectedBytes)) {
      safeDelete(apkFile)
      return "CHECKSUM_MISMATCH"
    }

    return try {
      val authority = "${context.packageName}.update.fileprovider"
      val contentUri = FileProvider.getUriForFile(context, authority, apkFile)
      val installIntent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(installIntent)
      "LAUNCHED"
    } catch (_: Throwable) {
      "INSTALLER_ERROR"
    }
  }

  private fun openValidatedConnection(initialUrl: String, userAgent: String): HttpURLConnection {
    var currentUrl = initialUrl
    for (hop in 0..MAX_REDIRECTS) {
      if (!isAllowedGitHubUrl(currentUrl)) {
        throw SecurityException("Disallowed redirect host")
      }
      val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
        instanceFollowRedirects = false
        connectTimeout = CONNECT_TIMEOUT_MS
        readTimeout = READ_TIMEOUT_MS
        requestMethod = "GET"
        setRequestProperty("User-Agent", userAgent)
        setRequestProperty("Accept", "application/octet-stream")
      }
      val code = conn.responseCode
      if (code in 301..303 || code == 307 || code == 308) {
        val location = conn.getHeaderField("Location")
        conn.disconnect()
        if (location.isNullOrBlank()) {
          throw IOException("Empty redirect location")
        }
        currentUrl = URL(URL(currentUrl), location).toString()
        continue
      }
      return conn
    }
    throw IOException("Too many redirects")
  }

  private fun computeFileSha256(file: File): ByteArray? {
    return try {
      val digest = MessageDigest.getInstance("SHA-256")
      BufferedInputStream(FileInputStream(file), 16 * 1024).use { input ->
        val buf = ByteArray(16 * 1024)
        while (true) {
          val read = input.read(buf)
          if (read == -1) break
          digest.update(buf, 0, read)
        }
      }
      digest.digest()
    } catch (_: Throwable) {
      null
    }
  }

  private fun hexToBytes(hex: String): ByteArray? {
    if (hex.length != 64) return null
    val out = ByteArray(32)
    for (i in 0 until 32) {
      val hi = Character.digit(hex[i * 2], 16)
      val lo = Character.digit(hex[i * 2 + 1], 16)
      if (hi < 0 || lo < 0) return null
      out[i] = ((hi shl 4) or lo).toByte()
    }
    return out
  }

  private fun bytesToHex(bytes: ByteArray): String {
    val sb = StringBuilder(bytes.size * 2)
    for (b in bytes) {
      sb.append(String.format(Locale.US, "%02x", b))
    }
    return sb.toString()
  }

  private fun safeDelete(file: File) {
    try {
      if (file.exists()) file.delete()
    } catch (_: Throwable) {
    }
  }
}

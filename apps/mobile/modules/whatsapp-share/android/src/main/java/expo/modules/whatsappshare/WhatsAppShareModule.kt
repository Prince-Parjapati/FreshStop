package expo.modules.whatsappshare

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.View
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.content.FileProvider
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import kotlin.math.ceil

private val WHATSAPP_PACKAGES = listOf("com.whatsapp", "com.whatsapp.w4b")
private const val MEASURE_TIMEOUT_MS = 8000L

class ShareFileOptions : Record {
  @Field val uri: String = ""
  @Field val mimeType: String = "application/octet-stream"
  @Field val phone: String? = null
  @Field val caption: String? = null
}

class WhatsAppNotInstalledException : CodedException("ERR_WHATSAPP_NOT_INSTALLED", "WhatsApp is not installed", null)
class NoActivityException : CodedException("ERR_NO_ACTIVITY", "No foreground activity to launch WhatsApp from", null)
class FileMissingException(path: String) : CodedException("ERR_FILE_MISSING", "File not found: $path", null)
class LaunchFailedException(cause: Throwable) : CodedException("ERR_LAUNCH_FAILED", "Could not open WhatsApp: ${cause.message}", cause)
class MeasureFailedException(reason: String) : CodedException("ERR_MEASURE_FAILED", "Could not measure HTML: $reason", null)

class WhatsAppShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WhatsAppShare")

    /** Package names of installed WhatsApp apps, in order of preference. */
    Function("getInstalledPackages") {
      val pm = appContext.reactContext?.packageManager
      if (pm == null) emptyList() else WHATSAPP_PACKAGES.filter { isInstalled(pm, it) }
    }

    /**
     * Opens the given contact's WhatsApp chat with the file attached, landing on
     * WhatsApp's own send-preview screen. Resolves with the WhatsApp package used.
     */
    AsyncFunction("shareFile") { options: ShareFileOptions ->
      val activity = appContext.currentActivity ?: throw NoActivityException()
      val pkg = WHATSAPP_PACKAGES.firstOrNull { isInstalled(activity.packageManager, it) }
        ?: throw WhatsAppNotInstalledException()

      val file = File(Uri.parse(options.uri).path ?: options.uri)
      if (!file.isFile) throw FileMissingException(file.path)

      val contentUri = try {
        FileProvider.getUriForFile(activity, "${activity.packageName}.whatsappshare", file)
      } catch (e: IllegalArgumentException) {
        throw LaunchFailedException(e) // file lives outside cache/ and files/
      }
      val digits = options.phone?.filter(Char::isDigit).orEmpty()

      val intent = Intent(Intent.ACTION_SEND).apply {
        setPackage(pkg)
        type = options.mimeType
        putExtra(Intent.EXTRA_STREAM, contentUri)
        clipData = ClipData.newUri(activity.contentResolver, file.name, contentUri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        if (!options.caption.isNullOrBlank()) putExtra(Intent.EXTRA_TEXT, options.caption)
        // "jid" targets a specific chat, skipping WhatsApp's contact picker.
        if (digits.length >= 10) putExtra("jid", "$digits@s.whatsapp.net")
      }

      try {
        activity.grantUriPermission(pkg, contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        activity.startActivity(intent)
      } catch (e: ActivityNotFoundException) {
        throw LaunchFailedException(e)
      } catch (e: SecurityException) {
        throw LaunchFailedException(e)
      }
      pkg
    }.runOnQueue(Queues.MAIN)

    /**
     * Lays out HTML offscreen at the given CSS width and resolves with its content
     * height in CSS px. Used to size a PDF page exactly to the slip it contains.
     */
    AsyncFunction("measureHtmlHeight") { html: String, cssWidth: Double, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject(MeasureFailedException("no context"))
        return@AsyncFunction
      }
      val density = context.resources.displayMetrics.density
      val widthPx = ceil(cssWidth * density).toInt()
      val webView = WebView(context)
      webView.settings.javaScriptEnabled = true
      webView.settings.defaultTextEncodingName = "UTF-8"
      webView.settings.textZoom = 100
      // 1px tall viewport so scrollHeight reflects content height, not viewport height.
      webView.measure(
        View.MeasureSpec.makeMeasureSpec(widthPx, View.MeasureSpec.EXACTLY),
        View.MeasureSpec.makeMeasureSpec(1, View.MeasureSpec.EXACTLY),
      )
      webView.layout(0, 0, widthPx, 1)

      val handler = Handler(Looper.getMainLooper())
      var settled = false
      fun finish(height: Double?, error: String?) {
        if (settled) return
        settled = true
        handler.removeCallbacksAndMessages(null)
        webView.stopLoading()
        webView.destroy()
        if (height != null && height > 0) promise.resolve(height)
        else promise.reject(MeasureFailedException(error ?: "invalid height"))
      }

      webView.webViewClient = object : WebViewClient() {
        override fun onPageFinished(view: WebView, url: String?) {
          view.evaluateJavascript(
            "(function(){var d=document.documentElement,b=document.body;" +
              "return Math.ceil(Math.max(d.scrollHeight,b?b.scrollHeight:0,d.getBoundingClientRect().height));})()",
          ) { value -> finish(value?.toDoubleOrNull(), "unexpected result: $value") }
        }
      }
      handler.postDelayed({ finish(null, "timed out") }, MEASURE_TIMEOUT_MS)
      webView.loadDataWithBaseURL(null, html, "text/html; charset=utf-8", "UTF-8", null)
    }.runOnQueue(Queues.MAIN)
  }

  private fun isInstalled(pm: PackageManager, pkg: String): Boolean = try {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
    } else {
      @Suppress("DEPRECATION")
      pm.getPackageInfo(pkg, 0)
    }
    true
  } catch (e: PackageManager.NameNotFoundException) {
    false
  }
}

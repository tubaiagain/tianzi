package xyz.a2633310.tianzi

import android.Manifest
import android.annotation.SuppressLint
import android.app.AppOpsManager
import android.app.DownloadManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Process
import android.os.SystemClock
import android.provider.Settings
import android.view.ActionMode
import android.view.HapticFeedbackConstants
import android.view.View
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.ProgressBar
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsAnimationCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Calendar

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private var pendingDownloadId: Long = -1L
    private var pendingApkFile: File? = null
    private var downloadReceiverRegistered = false
    private var webImeBridgeReady = false
    private var imeAnimationCount = 0
    private var pendingImeOpening: Boolean? = null
    private var preAnimImeVisible = false
    private var imeAnimOpening = true
    private var imeAnimTargetBottomPx = 0
    private var imeAnimStartMs = 0L
    private var imeAnimDurationMs = 250L
    private var lastSentImeBottomPx = Int.MIN_VALUE
    private var lastSettledImeBottomPx = 0
    private var pendingAudioPermissionRequest: PermissionRequest? = null

    private fun hasRecordAudioPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun hasUsageStatsAccess(): Boolean {
        return try {
            val appOps = getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), packageName)
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), packageName)
            }
            mode == AppOpsManager.MODE_ALLOWED
        } catch (_: Exception) {
            false
        }
    }

    private fun parseYmdRangeMs(dateYmd: String?): Pair<Long, Long> {
        val cal = Calendar.getInstance()
        val parts = dateYmd?.trim()?.split("-")
        if (parts != null && parts.size == 3) {
            val y = parts[0].toIntOrNull()
            val m = parts[1].toIntOrNull()
            val d = parts[2].toIntOrNull()
            if (y != null && m != null && d != null) {
                cal.set(Calendar.YEAR, y)
                cal.set(Calendar.MONTH, (m - 1).coerceIn(0, 11))
                cal.set(Calendar.DAY_OF_MONTH, d.coerceIn(1, 31))
            }
        }
        cal.set(Calendar.HOUR_OF_DAY, 0)
        cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0)
        cal.set(Calendar.MILLISECOND, 0)
        val startMs = cal.timeInMillis
        cal.add(Calendar.DAY_OF_MONTH, 1)
        val endOfDayMs = cal.timeInMillis - 1L
        val nowMs = System.currentTimeMillis()
        val endMs = if (startMs <= nowMs && nowMs < endOfDayMs) nowMs else endOfDayMs
        return startMs to endMs.coerceAtLeast(startMs)
    }

    private fun classifyAppCategory(pkg: String, label: String, appInfo: ApplicationInfo?): Pair<String, String> {
        val lowerPkg = pkg.lowercase()
        val lowerLbl = label.lowercase()
        val shortVideoPkgs = setOf(
            "com.ss.android.ugc.aweme",
            "com.ss.android.ugc.aweme.lite",
            "com.smile.gifmaker",
            "com.kuaishou.nebula",
            "tv.danmaku.bili",
            "com.bilibili.app.in",
            "com.ss.android.article.video",
            "com.tencent.weishi",
            "com.zhiliaoapp.musically",
            "com.google.android.youtube"
        )
        if (lowerPkg in shortVideoPkgs || lowerLbl.contains("抖音") || lowerLbl.contains("快手") || lowerLbl.contains("哔哩") || lowerLbl.contains("短视频")) {
            return "短视频" to "video"
        }
        val isGameApi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && appInfo != null) {
            appInfo.category == ApplicationInfo.CATEGORY_GAME
        } else {
            @Suppress("DEPRECATION")
            appInfo != null && (appInfo.flags and ApplicationInfo.FLAG_IS_GAME) != 0
        }
        if (
            isGameApi ||
            lowerPkg.contains("tmgp") ||
            lowerPkg.contains("mihoyo") ||
            lowerPkg.contains("game") ||
            lowerPkg.contains("netease.dwrg") ||
            lowerPkg.contains("netease.hyxd") ||
            lowerLbl.contains("游戏") ||
            lowerLbl.contains("荣耀") ||
            lowerLbl.contains("原神") ||
            lowerLbl.contains("精英") ||
            lowerLbl.contains("金铲铲")
        ) {
            return "游戏" to "game"
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && appInfo != null) {
            if (appInfo.category == ApplicationInfo.CATEGORY_VIDEO) {
                return "短视频" to "video"
            }
            if (appInfo.category == ApplicationInfo.CATEGORY_SOCIAL || appInfo.category == ApplicationInfo.CATEGORY_NEWS) {
                return "社交影音" to "social"
            }
        }
        return "社交影音" to "social"
    }

    private fun queryDailyUsageJson(dateYmd: String?): String {
        if (!hasUsageStatsAccess()) return "[]"
        return try {
            val usm = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return "[]"
            val (startMs, endMs) = parseYmdRangeMs(dateYmd)
            val usageMsByPkg = HashMap<String, Long>()

            // Prefer UsageEvents for crisp local-day boundaries (zero background polling)
            val activeStarts = HashMap<String, Long>()
            val events = usm.queryEvents(startMs, endMs)
            val evt = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(evt)
                val p = evt.packageName ?: continue
                @Suppress("DEPRECATION")
                when (evt.eventType) {
                    UsageEvents.Event.ACTIVITY_RESUMED,
                    UsageEvents.Event.MOVE_TO_FOREGROUND -> {
                        activeStarts[p] = evt.timeStamp
                    }
                    UsageEvents.Event.ACTIVITY_PAUSED,
                    UsageEvents.Event.MOVE_TO_BACKGROUND -> {
                        val s = activeStarts.remove(p)
                        if (s != null && evt.timeStamp > s) {
                            usageMsByPkg[p] = (usageMsByPkg[p] ?: 0L) + (evt.timeStamp - s)
                        }
                    }
                }
            }
            activeStarts.forEach { (p, s) ->
                if (endMs > s) {
                    usageMsByPkg[p] = (usageMsByPkg[p] ?: 0L) + (endMs - s)
                }
            }

            if (usageMsByPkg.isEmpty()) {
                val stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startMs, endMs)
                stats?.forEach { st ->
                    if (st.totalTimeInForeground > 0) {
                        usageMsByPkg[st.packageName] = (usageMsByPkg[st.packageName] ?: 0L) + st.totalTimeInForeground
                    }
                }
            }

            val launcherIntent = Intent(Intent.ACTION_MAIN, null).apply {
                addCategory(Intent.CATEGORY_LAUNCHER)
            }
            val launchables = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                packageManager.queryIntentActivities(launcherIntent, PackageManager.ResolveInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                packageManager.queryIntentActivities(launcherIntent, 0)
            }

            val seen = HashSet<String>()
            val items = ArrayList<JSONObject>()
            for (ri in launchables) {
                val pkg = ri.activityInfo?.packageName ?: continue
                if (pkg == packageName || !seen.add(pkg)) continue
                val appInfo = ri.activityInfo?.applicationInfo
                val label = ri.loadLabel(packageManager)?.toString()?.trim().orEmpty().ifEmpty { pkg }
                val (catLabel, catKey) = classifyAppCategory(pkg, label, appInfo)
                val mins = ((usageMsByPkg[pkg] ?: 0L) / 60000L).toInt().coerceAtLeast(0)
                items.add(
                    JSONObject().apply {
                        put("packageName", pkg)
                        put("name", label)
                        put("category", catLabel)
                        put("categoryKey", catKey)
                        put("minutes", mins)
                    }
                )
            }
            items.sortWith(compareByDescending<JSONObject> { it.optInt("minutes", 0) }.thenBy { it.optString("name") })
            val arr = JSONArray()
            items.forEach { arr.put(it) }
            arr.toString()
        } catch (_: Exception) {
            "[]"
        }
    }

    private val micPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val pending = pendingAudioPermissionRequest
        pendingAudioPermissionRequest = null
        if (pending != null) {
            try {
                if (granted) {
                    pending.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                } else {
                    pending.deny()
                }
            } catch (_: Exception) {
                // Ignore if request already expired
            }
        }
        if (::webView.isInitialized) {
            webView.evaluateJavascript(
                "window.__tzNativeMicPermission&&window.__tzNativeMicPermission(${if (granted) "true" else "false"})",
                null
            )
        }
    }

    private fun readSystemAndImeBottomPx(insets: WindowInsetsCompat): Pair<Int, Int> {
        val sysBottom = insets.getInsets(WindowInsetsCompat.Type.systemBars()).bottom
        val imeBottom = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
        return sysBottom to imeBottom
    }

    private fun applyRootPadding(view: View, insets: WindowInsetsCompat) {
        val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        val bottomPadding = if (webImeBridgeReady) {
            // Web layer handles IME displacement via GPU transform & scroll padding — avoid resizing WebView
            systemBars.bottom
        } else {
            maxOf(systemBars.bottom, ime.bottom)
        }
        if (
            view.paddingLeft != systemBars.left ||
            view.paddingTop != systemBars.top ||
            view.paddingRight != systemBars.right ||
            view.paddingBottom != bottomPadding
        ) {
            view.setPadding(
                systemBars.left,
                systemBars.top,
                systemBars.right,
                bottomPadding
            )
        }
    }

    private fun dispatchNativeImeEvent(fn: String, vararg args: Any) {
        if (!webImeBridgeReady || !::webView.isInitialized) return
        val argStr = args.joinToString(",")
        webView.evaluateJavascript(
            "window.__tzNativeIme&&window.__tzNativeIme.$fn($argStr)",
            null
        )
    }

    private fun dispatchNativeImeSettled(insets: WindowInsetsCompat, isEnd: Boolean) {
        val (sysBottom, imeBottom) = readSystemAndImeBottomPx(insets)
        lastSettledImeBottomPx = imeBottom
        lastSentImeBottomPx = imeBottom
        val wvHeight = if (::webView.isInitialized && webView.height > 0) webView.height else 1
        dispatchNativeImeEvent(if (isEnd) "end" else "apply", imeBottom, sysBottom, wvHeight)
    }

    private val downloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (id != pendingDownloadId || id == -1L) return
            pendingDownloadId = -1L
            val file = pendingApkFile
            if (file != null && file.exists()) {
                installApkFile(file)
            } else {
                Toast.makeText(this@MainActivity, "安装包下载未完成，请重试", Toast.LENGTH_SHORT).show()
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        )
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val rootContainer = findViewById<View>(R.id.root_container)

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime())
            if (imeAnimationCount > 0) {
                pendingImeOpening = imeVisible
                if (webImeBridgeReady) {
                    applyRootPadding(view, windowInsets)
                }
            } else {
                applyRootPadding(view, windowInsets)
                if (webImeBridgeReady) {
                    dispatchNativeImeSettled(windowInsets, isEnd = false)
                }
            }
            WindowInsetsCompat.CONSUMED
        }

        ViewCompat.setWindowInsetsAnimationCallback(
            rootContainer,
            object : WindowInsetsAnimationCompat.Callback(DISPATCH_MODE_STOP) {
                override fun onPrepare(animation: WindowInsetsAnimationCompat) {
                    if ((animation.typeMask and WindowInsetsCompat.Type.ime()) != 0) {
                        if (imeAnimationCount == 0) {
                            val rootInsets = ViewCompat.getRootWindowInsets(rootContainer)
                            preAnimImeVisible = rootInsets?.isVisible(WindowInsetsCompat.Type.ime())
                                ?: (lastSettledImeBottomPx > 0)
                        }
                        imeAnimationCount += 1
                        pendingImeOpening = null
                    }
                }

                override fun onStart(
                    animation: WindowInsetsAnimationCompat,
                    bounds: WindowInsetsAnimationCompat.BoundsCompat
                ): WindowInsetsAnimationCompat.BoundsCompat {
                    if ((animation.typeMask and WindowInsetsCompat.Type.ime()) != 0 && webImeBridgeReady) {
                        val rootInsets = ViewCompat.getRootWindowInsets(rootContainer)
                        val sysBottom = rootInsets?.getInsets(WindowInsetsCompat.Type.systemBars())?.bottom
                            ?: rootContainer.paddingBottom
                        val targetBottomPx = bounds.upperBound.bottom.coerceAtLeast(0)
                        val opening = pendingImeOpening ?: (!preAnimImeVisible && targetBottomPx > 0)
                        pendingImeOpening = null
                        imeAnimOpening = opening
                        imeAnimTargetBottomPx = targetBottomPx
                        imeAnimStartMs = SystemClock.uptimeMillis()
                        val rawDur = animation.durationMillis
                        imeAnimDurationMs = if (rawDur in 80L..1000L) rawDur else if (opening) 250L else 210L
                        lastSentImeBottomPx = Int.MIN_VALUE
                        val wvHeight = if (::webView.isInitialized && webView.height > 0) webView.height else 1
                        dispatchNativeImeEvent(
                            "start",
                            if (opening) 1 else 0,
                            imeAnimTargetBottomPx,
                            sysBottom,
                            wvHeight,
                            imeAnimDurationMs
                        )
                    }
                    return bounds
                }

                override fun onProgress(
                    insets: WindowInsetsCompat,
                    runningAnimations: MutableList<WindowInsetsAnimationCompat>
                ): WindowInsetsCompat {
                    val imeAnim = runningAnimations.firstOrNull {
                        (it.typeMask and WindowInsetsCompat.Type.ime()) != 0
                    } ?: return insets
                    if (webImeBridgeReady) {
                        val (sysBottom, imeBottom) = readSystemAndImeBottomPx(insets)
                        val frac = imeAnim.interpolatedFraction.coerceIn(0f, 1f)
                        // Skip redundant Frame-0 imeBottom=0 directly after start() when opening
                        if (imeAnimOpening && lastSentImeBottomPx == Int.MIN_VALUE && imeBottom == 0 && frac <= 0.001f) {
                            return insets
                        }
                        if (imeBottom != lastSentImeBottomPx || frac == 1f) {
                            lastSentImeBottomPx = imeBottom
                            val elapsedMs = (SystemClock.uptimeMillis() - imeAnimStartMs).coerceAtLeast(0L)
                            val wvHeight = if (::webView.isInitialized && webView.height > 0) webView.height else 1
                            webView.evaluateJavascript(
                                "window.__tzNativeIme&&window.__tzNativeIme.progress($imeBottom,$imeBottom,$sysBottom,$frac,$wvHeight,$elapsedMs,$imeAnimDurationMs)",
                                null
                            )
                        }
                    }
                    return insets
                }

                override fun onEnd(animation: WindowInsetsAnimationCompat) {
                    if ((animation.typeMask and WindowInsetsCompat.Type.ime()) != 0) {
                        imeAnimationCount = (imeAnimationCount - 1).coerceAtLeast(0)
                        pendingImeOpening = null
                        if (imeAnimationCount == 0) {
                            val latestInsets = ViewCompat.getRootWindowInsets(rootContainer)
                            if (latestInsets != null) {
                                applyRootPadding(rootContainer, latestInsets)
                                if (webImeBridgeReady) {
                                    dispatchNativeImeSettled(latestInsets, isEnd = true)
                                }
                            } else {
                                ViewCompat.requestApplyInsets(rootContainer)
                            }
                        }
                    }
                }
            }
        )

        webView = findViewById(R.id.web_view)
        progressBar = findViewById(R.id.loading_progress)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.addJavascriptInterface(AndroidBridge(), "TianziAndroid")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progressBar.progress = newProgress
                progressBar.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                runOnUiThread {
                    val origin = request.origin
                    val allowedOrigin = origin != null &&
                        origin.scheme == "https" &&
                        origin.host in setOf("2633310.xyz", "www.2633310.xyz")
                    val wantsAudio = PermissionRequest.RESOURCE_AUDIO_CAPTURE in request.resources
                    if (!allowedOrigin || !wantsAudio) {
                        request.deny()
                        return@runOnUiThread
                    }
                    if (hasRecordAudioPermission()) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    } else {
                        pendingAudioPermissionRequest?.deny()
                        pendingAudioPermissionRequest = request
                        micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    }
                }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest?) {
                if (pendingAudioPermissionRequest == request) {
                    pendingAudioPermissionRequest = null
                }
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.scheme == "https" && uri.host in setOf("2633310.xyz", "www.2633310.xyz")) {
                    return false
                }
                if (uri.scheme == "http" && uri.host in setOf("2633310.xyz", "www.2633310.xyz")) {
                    view.loadUrl("https://2633310.xyz${uri.path.orEmpty()}${uri.query?.let { "?$it" }.orEmpty()}")
                    return true
                }
                return openExternal(uri)
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                webImeBridgeReady = false
                lastSentImeBottomPx = Int.MIN_VALUE
                progressBar.visibility = View.VISIBLE
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                if (request.isForMainFrame) {
                    Toast.makeText(this@MainActivity, "网页暂时无法连接，请检查网络后重试", Toast.LENGTH_LONG).show()
                }
            }
        }

        if (savedInstanceState == null) {
            webView.loadUrl(HOME_URL)
        } else {
            webView.restoreState(savedInstanceState)
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!::webView.isInitialized) {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    return
                }
                webView.evaluateJavascript(
                    "(function(){return Boolean(window.__tianziHandleBack&&window.__tianziHandleBack());})()"
                ) { result ->
                    if (result == "true") return@evaluateJavascript
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        })
    }

    private fun openExternal(uri: Uri): Boolean {
        return when (uri.scheme) {
            "https", "http", "mailto", "tel" -> {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                } catch (_: Exception) {
                    Toast.makeText(this, "没有可打开此链接的应用", Toast.LENGTH_SHORT).show()
                }
                true
            }
            else -> true
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onActionModeStarted(mode: ActionMode?) {
        super.onActionModeStarted(mode)
        if (!::webView.isInitialized) return
        webView.evaluateJavascript(
            "(function(){var a=document.activeElement;return Boolean(a&&(a.isContentEditable||a.tagName==='INPUT'||a.tagName==='TEXTAREA'));})()"
        ) { result ->
            if (result != "true") {
                mode?.finish()
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            webView.evaluateJavascript(
                "window.__tzNativeUsageResume&&window.__tzNativeUsageResume()",
                null
            )
        }
    }

    override fun onDestroy() {
        pendingAudioPermissionRequest?.deny()
        pendingAudioPermissionRequest = null
        if (downloadReceiverRegistered) {
            unregisterReceiver(downloadReceiver)
            downloadReceiverRegistered = false
        }
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.destroy()
        }
        super.onDestroy()
    }

    private fun installApkFile(file: File) {
        try {
            val contentUri = FileProvider.getUriForFile(this, "${packageName}.fileprovider", file)
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(installIntent)
        } catch (_: Exception) {
            Toast.makeText(this, "无法调起安装界面，请在系统设置中允许安装未知应用", Toast.LENGTH_LONG).show()
        }
    }

    private inner class AndroidBridge {
        @JavascriptInterface
        fun enableNativeImeBridge(): Boolean {
            runOnUiThread {
                webImeBridgeReady = true
                val rootContainer = findViewById<View>(R.id.root_container)
                val latestInsets = ViewCompat.getRootWindowInsets(rootContainer)
                if (latestInsets != null) {
                    applyRootPadding(rootContainer, latestInsets)
                    if (imeAnimationCount == 0) {
                        dispatchNativeImeSettled(latestInsets, isEnd = false)
                    }
                }
            }
            return true
        }

        @JavascriptInterface
        fun hasMicPermission(): Boolean {
            return hasRecordAudioPermission()
        }

        @JavascriptInterface
        fun requestMicPermission(): Boolean {
            if (hasRecordAudioPermission()) return true
            runOnUiThread {
                micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
            }
            return false
        }

        @JavascriptInterface
        fun hapticTick(kind: String?): Boolean {
            runOnUiThread {
                if (::webView.isInitialized) {
                    val feedback = if (kind == "cancel") {
                        HapticFeedbackConstants.CLOCK_TICK
                    } else {
                        HapticFeedbackConstants.LONG_PRESS
                    }
                    webView.performHapticFeedback(feedback)
                }
            }
            return true
        }

        @JavascriptInterface
        fun hasUsageStatsPermission(): Boolean {
            return hasUsageStatsAccess()
        }

        @JavascriptInterface
        fun openUsageStatsSettings(): Boolean {
            runOnUiThread {
                try {
                    val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                        data = Uri.parse("package:$packageName")
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                    try {
                        startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                    } catch (_: Exception) {
                        Toast.makeText(this@MainActivity, "请在系统设置中手动开启「使用情况访问权限」", Toast.LENGTH_LONG).show()
                    }
                }
            }
            return true
        }

        @JavascriptInterface
        fun getAppUsageForDate(dateYmd: String?): String {
            return queryDailyUsageJson(dateYmd)
        }

        @JavascriptInterface
        fun getAppVersionName(): String {
            return try {
                val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    packageManager.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    packageManager.getPackageInfo(packageName, 0)
                }
                info.versionName ?: "1.0"
            } catch (_: Exception) {
                "1.0"
            }
        }

        @JavascriptInterface
        fun getAppVersionCode(): Long {
            return try {
                val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    packageManager.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    packageManager.getPackageInfo(packageName, 0)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
            } catch (_: Exception) {
                1L
            }
        }

        @JavascriptInterface
        fun downloadAndInstallApk(url: String, fileName: String?): Boolean {
            val uri = try { Uri.parse(url) } catch (_: Exception) { return false }
            val allowedHosts = setOf("2633310.xyz", "www.2633310.xyz", "github.com", "objects.githubusercontent.com")
            if (uri.scheme != "https" || uri.host !in allowedHosts) return false

            val safeName = (fileName ?: "tianzi-latest.apk").replace(Regex("[^a-zA-Z0-9._-]"), "_")
            val targetDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: return false
            val targetFile = File(targetDir, safeName)
            if (targetFile.exists()) targetFile.delete()

            val dm = getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager ?: return false
            if (!downloadReceiverRegistered) {
                ContextCompat.registerReceiver(
                    this@MainActivity,
                    downloadReceiver,
                    IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE),
                    ContextCompat.RECEIVER_NOT_EXPORTED
                )
                downloadReceiverRegistered = true
            }

            val request = DownloadManager.Request(uri).apply {
                setTitle("天资更新包")
                setDescription("正在下载最新版本…")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalFilesDir(this@MainActivity, Environment.DIRECTORY_DOWNLOADS, safeName)
                setMimeType("application/vnd.android.package-archive")
            }
            pendingApkFile = targetFile
            pendingDownloadId = dm.enqueue(request)
            return true
        }
    }

    private companion object {
        const val HOME_URL = "https://2633310.xyz/"
    }
}

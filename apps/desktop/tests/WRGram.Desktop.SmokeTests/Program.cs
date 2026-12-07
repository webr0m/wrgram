using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using WRGram.Desktop;

internal static class Program
{
    [STAThread]
    private static int Main()
    {
        var result = 1;
        var app = new System.Windows.Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        app.Startup += async (_, _) =>
        {
            // Never use the owner's persistent browser profile or authenticate an account.
            var profile = Path.Combine(Path.GetTempPath(), "wrgram-desktop-smoke-" + Guid.NewGuid().ToString("N"));
            var live = Environment.GetEnvironmentVariable("WRGRAM_SMOKE_LIVE") == "1";
            var fixture = live ? null : new FixtureGateway();
            var window = new MainWindow(profile, core => fixture?.Attach(core));
            var checks = 0;
            void Check(bool ok, string name)
            {
                if (!ok) throw new InvalidOperationException(name);
                Console.WriteLine("PASS " + name); checks++;
            }
            async Task<JsonElement> Eval(string script)
            {
                using var doc = JsonDocument.Parse(await window.Browser!.ExecuteScriptAsync(script));
                return doc.RootElement.Clone();
            }
            async Task Until(string expression)
            {
                var watch = Stopwatch.StartNew();
                while (watch.Elapsed < TimeSpan.FromSeconds(30))
                {
                    if ((await Eval(expression)).ValueKind == JsonValueKind.True) return;
                    await Task.Delay(250);
                }
                throw new TimeoutException("WebView2 did not reach the expected state: " + expression);
            }
            try
            {
                window.Show();
                await window.Started.WaitAsync(TimeSpan.FromSeconds(30));
                await Until("location.pathname.startsWith('/app/') && typeof window.WRGramNative?.onmessage === 'function' && !!window.wrgramDesktop");
                Check(DesktopPolicy.IsApp(window.Browser.Source), "PWA HTTPS origin, not a disconnected local bundle");
                Check(!window.Browser.Settings.AreHostObjectsAllowed, "Host objects disabled");
                await Until("!!document.querySelector('img[alt=\"Código QR temporal para vincular Telegram\"]')?.naturalWidth");
                Check(true, live ? "Real QR rendered without authenticating an account" : "Fixture QR rendered from the compiled PWA");
                await Eval("window.wrgramDesktop.info().then(value => window.__desktopSmokeInfo = value); undefined");
                await Until("window.__desktopSmokeInfo?.platform === 'windows' && window.__desktopSmokeInfo?.transport === 'web'");
                Check(true, "Native bridge roundtrip resolves its promise");
                Check((await Eval("performance.getEntriesByType('resource').some(r=>r.name.includes('/api/v1/telegram/session')&&r.responseStatus===200)")).GetBoolean(),
                    "HTTP session transport responds 200");
                var reloaded = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
                void Reloaded(object? sender, Microsoft.Web.WebView2.Core.CoreWebView2NavigationCompletedEventArgs e) =>
                    reloaded.TrySetResult();
                window.Browser.NavigationCompleted += Reloaded;
                window.Browser.Reload();
                await reloaded.Task.WaitAsync(TimeSpan.FromSeconds(30));
                window.Browser.NavigationCompleted -= Reloaded;
                await Until("!!document.querySelector('img[alt=\"Código QR temporal para vincular Telegram\"]')?.naturalWidth && typeof window.WRGramNative?.onmessage === 'function'");
                Check(true, "Reload keeps the HTTP bridge and pending QR access");
                if (fixture != null) Check(fixture.SawSessionCookie, "HttpOnly session cookie survives reload");
                if (fixture != null)
                {
                    Check((await Eval("document.featurePolicy.allowsFeature('camera') && document.featurePolicy.allowsFeature('microphone')")).GetBoolean(),
                        "App response headers permit requesting capture (not automatic access)");
                    var failed = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
                    void FailedNavigation(object? sender, Microsoft.Web.WebView2.Core.CoreWebView2NavigationCompletedEventArgs e) => failed.TrySetResult();
                    window.Browser.NavigationCompleted += FailedNavigation;
                    fixture.FailNextAppNavigation = true;
                    window.Browser.Navigate(DesktopPolicy.AppAddress + "?smoke=offline");
                    await failed.Task.WaitAsync(TimeSpan.FromSeconds(30));
                    window.Browser.NavigationCompleted -= FailedNavigation;
                    var retry = (System.Windows.Controls.Button)window.FindName("RetryButton");
                    Check(retry.Visibility == Visibility.Visible, "HTTP 503 shows recovery instead of a blank window");
                    retry.RaiseEvent(new RoutedEventArgs(System.Windows.Controls.Button.ClickEvent));
                    await Until("!!document.querySelector('img[alt=\"Código QR temporal para vincular Telegram\"]')?.naturalWidth && typeof window.WRGramNative?.onmessage === 'function'");
                    Check(true, "Retry recovers the compiled client and HTTP bridge");
                }
                await Eval("window.open('/android/privacy/', '_blank'); undefined");
                var deadline = Stopwatch.StartNew();
                DesktopPopup? popup = null;
                while (deadline.Elapsed < TimeSpan.FromSeconds(15))
                {
                    popup = app.Windows.OfType<DesktopPopup>().FirstOrDefault();
                    if (popup?.Browser != null && popup.Browser.Source.Contains("/android/privacy/")) break;
                    await Task.Delay(250);
                }
                Check(popup?.Browser != null && popup.Browser.Source.Contains("/android/privacy/"), "Links stay in an owned in-app window");
                Check(!popup!.Browser.Settings.IsWebMessageEnabled && !popup.Browser.Settings.AreHostObjectsAllowed,
                    "Linked document has no native bridge or host objects");
                popup.Close();
                var resources = typeof(DesktopBridge).Assembly.GetManifestResourceNames();
                Check(resources.Contains("desktop-shell.js") && resources.All(n => n == "desktop-shell.js" || n.EndsWith(".g.resources", StringComparison.Ordinal)),
                    "No Telegram application secrets or obsolete UI embedded");
                Console.WriteLine($"WebView2 smoke ({(live ? "live" : "fixture")}): {checks} checks passed. Isolated profile: {profile}");
                result = 0;
            }
            catch (Exception error)
            {
                Console.Error.WriteLine(error);
                if (window.IsLoaded && DesktopPolicy.IsApp(window.Browser?.Source))
                {
                    Console.Error.WriteLine(await Eval("""
                        ({heading:document.querySelector('h1')?.textContent,
                          error:document.querySelector('[role="alert"]')?.textContent,
                          status:document.querySelector('[role="status"]')?.textContent,
                          toast:document.querySelector('.toast')?.textContent,
                          api:performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/')).map(r=>({path:new URL(r.name).pathname,status:r.responseStatus}))})
                        """));
                }
            }
            finally
            {
                // Only discard this never-authenticated test access. A ready session is protected by the gateway.
                if (window.IsLoaded && DesktopPolicy.IsApp(window.Browser?.Source))
                {
                    try
                    {
                        await window.Browser!.ExecuteScriptAsync("""
                            fetch('/api/v1/telegram/session/logout', {
                              method:'POST', credentials:'same-origin',
                              headers:{'content-type':'application/json','x-wrgram-client':'web'},
                              body:JSON.stringify({onlyPending:true})
                            }).then(r=>window.__desktopSmokeCleaned=r.ok);
                            """);
                        await Until("window.__desktopSmokeCleaned === true");
                    }
                    catch (Exception error) { Console.Error.WriteLine("Test access cleanup failed: " + error.Message); result = 1; }
                }
                window.Close();
                app.Shutdown();
            }
        };
        app.Run();
        return result;
    }
}

using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace WRGram.Desktop;

internal static class DesktopWebView
{
    internal static void Configure(CoreWebView2 core, Window owner, bool allowAppPermissions = false)
    {
        core.Settings.AreHostObjectsAllowed = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.AreDevToolsEnabled = Environment.GetEnvironmentVariable("WRGRAM_DEBUG") == "1";
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.IsSwipeNavigationEnabled = false;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.PermissionRequested += async (_, e) =>
        {
            // A remote site never receives Windows permissions through this container.
            e.State = CoreWebView2PermissionState.Deny;
            e.SavesInProfile = false;
            if (!allowAppPermissions || !DesktopPolicy.IsOrigin(e.Uri) || !DesktopPolicy.IsApp(core.Source)) return;
            var capability = e.PermissionKind switch
            {
                CoreWebView2PermissionKind.Microphone => "usar el micrófono",
                CoreWebView2PermissionKind.Camera => "usar la cámara",
                CoreWebView2PermissionKind.Geolocation => "acceder a tu ubicación",
                CoreWebView2PermissionKind.Notifications => "mostrar notificaciones",
                CoreWebView2PermissionKind.ClipboardRead => "leer el portapapeles",
                _ => null,
            };
            if (capability == null) return;
            using var deferral = e.GetDeferral();
            try
            {
                // Modal UI must run after returning from the WebView2 callback (no nested event loop).
                await owner.Dispatcher.InvokeAsync(() =>
                {
                    if (!owner.IsVisible || !DesktopPolicy.IsApp(core.Source)) return;
                    if (System.Windows.MessageBox.Show(owner,
                        $"WRGram solicita permiso para {capability}.\n\nSe concede durante el uso de esta página. Puedes denegarlo.",
                        "Permisos de WRGram", MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No)
                        == MessageBoxResult.Yes && DesktopPolicy.IsApp(core.Source))
                        e.State = CoreWebView2PermissionState.Allow;
                });
            }
            catch (Exception) { /* Closing/navigating the window never grants permission. */ }
        };
        core.DownloadStarting += async (_, e) =>
        {
            using var deferral = e.GetDeferral();
            if (!DesktopPolicy.IsOrigin(core.Source) || !DesktopPolicy.IsDownload(e.DownloadOperation.Uri))
            {
                e.Cancel = true;
                return;
            }
            try
            {
                // No base64 or arbitrary disk paths. Ask outside the WebView2 event callback.
                await owner.Dispatcher.InvokeAsync(() =>
                {
                    if (!owner.IsVisible || !DesktopPolicy.IsOrigin(core.Source)) { e.Cancel = true; return; }
                    var save = new Microsoft.Win32.SaveFileDialog
                    {
                        FileName = System.IO.Path.GetFileName(e.ResultFilePath),
                        Filter = "Todos los archivos (*.*)|*.*",
                        OverwritePrompt = true,
                    };
                    if (save.ShowDialog(owner) != true) { e.Cancel = true; return; }
                    e.ResultFilePath = save.FileName;
                    e.Handled = false; // Keep the native download progress UI.
                });
            }
            catch (Exception) { e.Cancel = true; }
        };
        core.WindowCloseRequested += (_, _) => owner.Close();
    }
}

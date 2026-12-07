using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace WRGram.Desktop;

/// <summary>An unprivileged in-app browser for links, privacy pages and media.</summary>
internal sealed class DesktopPopup : Window
{
    private readonly WebView2 _web = new();
    private Task? _initializing;
    internal CoreWebView2 Browser => _web.CoreWebView2;

    internal DesktopPopup()
    {
        Title = "WRGram · Vista interna";
        Width = 960; Height = 720; MinWidth = 480; MinHeight = 360;
        Content = _web;
        Closed += (_, _) => _web.Dispose();
    }

    internal Task InitializeAsync(CoreWebView2Environment environment) =>
        _initializing ??= InitializeCoreAsync(environment);

    private async Task InitializeCoreAsync(CoreWebView2Environment environment)
    {
        await _web.EnsureCoreWebView2Async(environment);
        DesktopWebView.Configure(Browser, this);
        // No native bridge, no host objects, no shim in linked documents.
        Browser.Settings.IsWebMessageEnabled = false;
        Browser.NavigationStarting += (_, e) => { if (!DesktopPolicy.IsPopup(e.Uri)) e.Cancel = true; };
        Browser.NewWindowRequested += (_, e) =>
        {
            e.Handled = true;
            if (DesktopPolicy.IsPopup(e.Uri)) Browser.Navigate(e.Uri);
        };
    }
}

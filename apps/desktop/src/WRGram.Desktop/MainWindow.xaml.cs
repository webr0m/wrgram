using System.IO;
using System.Windows;
using Microsoft.Web.WebView2.Core;

namespace WRGram.Desktop;

public partial class MainWindow : Window
{
    private readonly string _profileFolder;
    private readonly Action<CoreWebView2>? _beforeNavigation;
    private readonly HashSet<DesktopPopup> _popups = new();
    private DesktopBridge? _bridge;
    private bool _closed;
    private readonly TaskCompletionSource _started = new(TaskCreationOptions.RunContinuationsAsynchronously);
    internal Task Started => _started.Task;
    internal CoreWebView2 Browser => Web.CoreWebView2;

    public MainWindow() : this(Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "WRGram", "WebView2-PWA")) { }

    internal MainWindow(string profileFolder, Action<CoreWebView2>? beforeNavigation = null)
    {
        _profileFolder = profileFolder;
        _beforeNavigation = beforeNavigation;
        InitializeComponent();
        Loaded += OnLoaded;
    }

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        Loaded -= OnLoaded;
        try
        {
            Directory.CreateDirectory(_profileFolder);
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: _profileFolder);
            if (_closed) return;
            await Web.EnsureCoreWebView2Async(environment);
            if (_closed) return;
            var core = Web.CoreWebView2;
            DesktopWebView.Configure(core, this, allowAppPermissions: true);
            core.NavigationStarting += OnNavigationStarting;
            core.NavigationCompleted += OnNavigationCompleted;
            core.NewWindowRequested += OnNewWindowRequested;
            core.ProcessFailed += (_, _) => ShowError("El motor web se interrumpió. Puedes volver a cargar WRGram.");
            core.DocumentTitleChanged += (_, _) => Title = "WRGram · Windows";
            _bridge = new DesktopBridge(core, this);
            await core.AddScriptToExecuteOnDocumentCreatedAsync(DesktopBridge.LoadScript());
            if (_closed) return;
            _beforeNavigation?.Invoke(core);
            core.Navigate(DesktopPolicy.AppAddress);
            _started.TrySetResult();
        }
        catch (Exception ex)
        {
            if (!_closed) ShowError("No se pudo iniciar WebView2. Comprueba que WebView2 Runtime esté instalado.\n" + ex.Message);
            _started.TrySetException(ex);
            // Observe the error even when there is no diagnostic runner.
            _ = _started.Task.Exception;
        }
    }

    private void ShowError(string message)
    {
        if (_closed) return;
        SplashText.Text = message;
        Splash.Visibility = Visibility.Visible;
        RetryButton.Visibility = Visibility.Visible;
    }

    private void OnNavigationCompleted(object? sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (_closed) return;
        if (e.IsSuccess && e.HttpStatusCode < 400 && DesktopPolicy.IsApp(Web.CoreWebView2.Source))
        {
            Splash.Visibility = Visibility.Collapsed;
            RetryButton.Visibility = Visibility.Collapsed;
        }
        else ShowError("No se pudo cargar WRGram. Revisa tu conexión y vuelve a intentarlo.\n" + e.WebErrorStatus);
    }

    private void OnNavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e)
    {
        if (DesktopPolicy.IsApp(e.Uri) || DesktopPolicy.IsDownload(e.Uri)) return;
        e.Cancel = true;
        // No external browser or protocol launch. An explicit link opens an unprivileged in-app view.
        if (e.IsUserInitiated && DesktopPolicy.IsPopup(e.Uri)) OpenPopup(e.Uri);
    }

    private async void OnNewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        if (!DesktopPolicy.IsPopup(e.Uri)) return;
        using var deferral = e.GetDeferral();
        try
        {
            var popup = OpenPopup(null);
            await popup.InitializeAsync(Web.CoreWebView2.Environment);
            if (_closed || !popup.IsVisible) return;
            e.NewWindow = popup.Browser;
        }
        catch (Exception)
        {
            if (!_closed) System.Windows.MessageBox.Show(this, "No se pudo abrir la vista interna.",
                "WRGram", MessageBoxButton.OK, MessageBoxImage.Warning);
        }
    }

    private DesktopPopup OpenPopup(string? address)
    {
        var popup = new DesktopPopup { Owner = this };
        _popups.Add(popup);
        popup.Closed += (_, _) => _popups.Remove(popup);
        popup.Show();
        if (address != null) _ = NavigatePopupAsync(popup, address);
        return popup;
    }

    private async Task NavigatePopupAsync(DesktopPopup popup, string address)
    {
        try
        {
            await popup.InitializeAsync(Web.CoreWebView2.Environment);
            if (!_closed && popup.IsVisible) popup.Browser.Navigate(address);
        }
        catch (Exception) { if (popup.IsVisible) popup.Close(); }
    }

    private void RetryClick(object sender, RoutedEventArgs e)
    {
        if (Web.CoreWebView2 == null)
        {
            System.Windows.MessageBox.Show(this, "Cierra y abre WRGram después de instalar WebView2 Runtime.");
            return;
        }
        RetryButton.Visibility = Visibility.Collapsed;
        SplashText.Text = "Conectando con WRGram…";
        Web.CoreWebView2.Navigate(DesktopPolicy.AppAddress);
    }

    protected override void OnClosed(EventArgs e)
    {
        _closed = true;
        _bridge?.Dispose();
        _bridge = null;
        foreach (var popup in _popups.ToArray()) popup.Close();
        Web.Dispose();
        base.OnClosed(e);
    }
}

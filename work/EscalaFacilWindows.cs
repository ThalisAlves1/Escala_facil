using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal static class EscalaFacil
{
    private static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
    private static readonly Regex SessionPath = new Regex(@"/app/[0-9a-f]{64}/\z");

    [STAThread]
    private static int Main(string[] args)
    {
#if VALIDATION
        using (var local = new LocalSchedule(Path.GetFullPath(args[0])))
        {
            Console.WriteLine(local.Address);
            Console.Out.Flush();
            Console.ReadLine();
        }
        return 0;
#else
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            var localFolder = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (String.IsNullOrEmpty(localFolder)) throw new IOException("A pasta local do usuário não está disponível.");
            var appFolder = Path.Combine(localFolder, "EscalaFacil");
            Directory.CreateDirectory(appFolder);
            var sessionFile = Path.Combine(appFolder, "sessao.txt");
            bool first;
            var mutexName = @"Local\EscalaFacil-" + LocalSchedule.Digest(Utf8.GetBytes(appFolder.ToUpperInvariant()));
            using (var owner = new Mutex(true, mutexName, out first))
            {
                if (!first)
                {
                    OpenExistingSession(sessionFile);
                    return 0;
                }
                try
                {
                    using (var local = new LocalSchedule(Path.Combine(appFolder, "Dados")))
                    {
                        File.WriteAllText(sessionFile, local.Address, Utf8);
                        try { Application.Run(new LauncherWindow(local)); }
                        finally { TryDelete(sessionFile); }
                    }
                }
                finally { owner.ReleaseMutex(); }
            }
            return 0;
        }
        catch (Exception error)
        {
            MessageBox.Show("Não foi possível iniciar o EscalaFácil.\n\n" + error.Message,
                "EscalaFácil", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
#endif
    }

    private static void OpenExistingSession(string sessionFile)
    {
        string address = null;
        for (var attempt = 0; attempt < 12 && address == null; attempt++)
        {
            try { address = File.ReadAllText(sessionFile, Utf8).Trim(); }
            catch (IOException) { Thread.Sleep(100); }
        }
        Uri parsed;
        if (Uri.TryCreate(address, UriKind.Absolute, out parsed) && parsed.Scheme == "http" &&
            parsed.Host == "127.0.0.1" && String.IsNullOrEmpty(parsed.UserInfo) && SessionPath.IsMatch(parsed.AbsolutePath))
        {
            OpenInWindows(parsed.AbsoluteUri);
            return;
        }
        MessageBox.Show("O EscalaFácil já está em execução. Use o botão Abrir escala na janela do programa.", "EscalaFácil");
    }

    internal static void OpenInWindows(string value)
    {
        Process.Start(new ProcessStartInfo(value) { UseShellExecute = true });
    }

    internal static void TryDelete(string path)
    {
        try { File.Delete(path); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}

internal sealed class LauncherWindow : Form
{
    internal LauncherWindow(LocalSchedule local)
    {
        Text = "EscalaFácil";
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(460, 258);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        Font = new Font("Segoe UI", 10);
        BackColor = Color.FromArgb(248, 248, 248);

        var title = new Label {
            Text = "EscalaFácil", Font = new Font("Segoe UI", 22, FontStyle.Bold),
            ForeColor = Color.FromArgb(11, 58, 105), AutoSize = true,
            Location = new Point(22, 17)
        };
        var description = new Label {
            Text = "A escala abre no seu navegador. Mantenha esta janela aberta enquanto estiver trabalhando.",
            Location = new Point(24, 65), Size = new Size(410, 51)
        };
        var folder = new TextBox {
            Text = local.Folder, ReadOnly = true,
            Location = new Point(24, 135), Size = new Size(410, 27)
        };
        var folderLabel = new Label {
            Text = "Pasta de dados deste usuário", Location = new Point(24, 113), AutoSize = true
        };
        var launch = new Button {
            Text = "Abrir escala", Location = new Point(24, 181), Size = new Size(116, 38),
            BackColor = Color.FromArgb(8, 117, 104), ForeColor = Color.White, FlatStyle = FlatStyle.Flat
        };
        var browse = new Button {
            Text = "Abrir pasta de dados", Location = new Point(150, 181), Size = new Size(163, 38)
        };
        var exit = new Button { Text = "Sair", Location = new Point(326, 181), Size = new Size(108, 38) };
        launch.Click += delegate { Open(local.Address); };
        browse.Click += delegate { Open(local.Folder); };
        exit.Click += delegate { Close(); };
        Shown += delegate { Open(local.Address); };
        AcceptButton = launch;
        Controls.AddRange(new Control[] { title, description, folderLabel, folder, launch, browse, exit });
    }

    private static void Open(string value)
    {
        try { EscalaFacil.OpenInWindows(value); }
        catch (Exception error)
        {
            MessageBox.Show("O Windows não conseguiu abrir este item.\n\n" + error.Message,
                "EscalaFácil", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }
}

internal sealed class LocalSchedule : IDisposable
{
    private const int MaxBytes = 25 * 1024 * 1024;
    private const string Marker = "<script id=\"desktop-state\" type=\"application/json\"></script>";
    private static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
    private readonly object fileGate = new object();
    private readonly HttpListener listener;
    private readonly string database;
    private readonly string route;
    private readonly string authority;
    private readonly string page;
    private readonly Thread listenerThread;
    private bool disposed;
    internal string Folder { get; private set; }
    internal string Address { get; private set; }

    internal LocalSchedule(string folder)
    {
        Folder = Path.GetFullPath(folder);
        Directory.CreateDirectory(Folder);
        database = Path.Combine(Folder, "escala.json");
        if (!File.Exists(database)) Publish(Utf8.GetBytes("null"));
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("EscalaFacil.html"))
        using (var reader = new StreamReader(stream, Utf8))
            page = reader.ReadToEnd();
        if (!page.Contains(Marker)) throw new InvalidDataException("O aplicativo não contém a interface esperada.");
        route = "/app/" + NewSecret() + "/";
        listener = StartListener(out authority);
        Address = "http://" + authority + route;
        listenerThread = new Thread(Listen) { IsBackground = true, Name = "EscalaFácil loopback" };
        listenerThread.Start();
    }

    private static HttpListener StartListener(out string authority)
    {
        for (var attempt = 0; attempt < 5; attempt++)
        {
            int port;
            var picker = new TcpListener(IPAddress.Loopback, 0);
            try { picker.Start(); port = ((IPEndPoint)picker.LocalEndpoint).Port; }
            finally { picker.Stop(); }
            var address = "127.0.0.1:" + port;
            var candidate = new HttpListener();
            candidate.Prefixes.Add("http://" + address + "/");
            try
            {
                candidate.Start();
                authority = address;
                return candidate;
            }
            catch (HttpListenerException)
            {
                candidate.Close();
                if (attempt == 4) throw;
            }
        }
        throw new IOException("Não foi possível abrir o endereço local.");
    }

    private void Listen()
    {
        while (listener.IsListening)
        {
            try
            {
                var context = listener.GetContext();
                ThreadPool.QueueUserWorkItem(delegate { Handle(context); });
            }
            catch (HttpListenerException) { return; }
            catch (ObjectDisposedException) { return; }
        }
    }

    private void Handle(HttpListenerContext context)
    {
        var request = context.Request;
        var response = context.Response;
        try
        {
            response.Headers["Cache-Control"] = "no-store";
            response.Headers["X-Content-Type-Options"] = "nosniff";
            response.Headers["Referrer-Policy"] = "no-referrer";
            response.Headers["Content-Security-Policy"] =
                "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
            if (request.Headers["Host"] != authority || !IPAddress.IsLoopback(request.RemoteEndPoint.Address))
            {
                Reply(response, 404);
                return;
            }
            if (request.RawUrl == route && request.HttpMethod == "GET")
            {
                ShowPage(response);
                return;
            }
            if (request.RawUrl == route + "database" && request.HttpMethod == "PUT")
            {
                SaveRequest(request, response);
                return;
            }
            Reply(response, 404);
        }
        catch (Exception error)
        {
            if (!(error is IOException || error is UnauthorizedAccessException || error is HttpListenerException ||
                error is ObjectDisposedException || error is InvalidOperationException)) throw;
            try { Reply(response, 503); }
            catch (Exception responseError)
            {
                if (!(responseError is IOException || responseError is HttpListenerException ||
                    responseError is ObjectDisposedException || responseError is InvalidOperationException)) throw;
            }
        }
        finally { response.Close(); }
    }

    private void ShowPage(HttpListenerResponse response)
    {
        var state = new Dictionary<string, string> { { "revision", "" }, { "raw", "" } };
        try
        {
            lock (fileGate)
            {
                var current = ReadDatabase();
                state["revision"] = ETag(current);
                state["raw"] = Utf8.GetString(current);
            }
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
        catch (DecoderFallbackException) { }
        // Escape tag starts in imported values before embedding JSON in the HTML.
        var json = Serializer().Serialize(state).Replace("<", "\\u003c");
        var content = page.Replace(Marker,"<script id=\"desktop-state\" type=\"application/json\">" + json + "</script>");
        Reply(response, 200, Utf8.GetBytes(content), "text/html; charset=utf-8");
    }

    private void SaveRequest(HttpListenerRequest request, HttpListenerResponse response)
    {
        if (request.Headers["Origin"] != "http://" + authority || request.Headers["X-EscalaFacil"] != "database" ||
            !String.Equals(request.ContentType, "application/json", StringComparison.OrdinalIgnoreCase))
        {
            Reply(response, 403);
            return;
        }
        var match = request.Headers["If-Match"];
        if (String.IsNullOrWhiteSpace(match)) { Reply(response, 428); return; }
        var length = request.ContentLength64;
        if (length <= 0 || length > MaxBytes)
        {
            Reply(response, length > MaxBytes ? 413 : 400);
            return;
        }
        var incoming = new byte[(int)length];
        var read = 0;
        while (read < incoming.Length)
        {
            var count = request.InputStream.Read(incoming, read, incoming.Length - read);
            if (count == 0) { Reply(response, 400); return; }
            read += count;
        }
        if (!ValidData(incoming)) { Reply(response, 422); return; }
        lock (fileGate)
        {
            if (disposed) { Reply(response, 503); return; }
            if (match != ETag(ReadDatabase())) { Reply(response, 412); return; }
            Publish(incoming);
            response.Headers["ETag"] = ETag(incoming);
        }
        Reply(response, 204);
    }

    private byte[] ReadDatabase()
    {
        using (var source = new FileStream(database, FileMode.Open, FileAccess.Read, FileShare.Read,
            8192, FileOptions.SequentialScan))
        {
            if (source.Length > MaxBytes) throw new IOException("O banco local excede o tamanho suportado.");
            using (var output = new MemoryStream())
            {
                source.CopyTo(output);
                return output.ToArray();
            }
        }
    }

    private void Publish(byte[] data)
    {
        var pending = Path.Combine(Folder, ".escala-" + Guid.NewGuid().ToString("N") + ".tmp");
        try
        {
            using (var stream = new FileStream(pending,FileMode.CreateNew,FileAccess.Write,FileShare.None,8192,FileOptions.WriteThrough))
            {
                stream.Write(data,0,data.Length);
                stream.Flush(true);
            }
            if (File.Exists(database)) File.Replace(pending,database,Path.Combine(Folder,"escala-anterior.json"));
            else File.Move(pending,database);
        }
        finally { EscalaFacil.TryDelete(pending); }
    }

    private static JavaScriptSerializer Serializer()
    {
        return new JavaScriptSerializer { MaxJsonLength = 64 * 1024 * 1024, RecursionLimit = 48 };
    }

    private static bool ValidData(byte[] bytes)
    {
        try
        {
            var input = Serializer().DeserializeObject(Utf8.GetString(bytes)) as Dictionary<string, object>;
            object version, schedules, active, sector, sectors, patterns;
            return input != null && input.TryGetValue("version", out version) && version is int && (int)version == 2 &&
                input.TryGetValue("active", out active) && active is string &&
                input.TryGetValue("activeSector", out sector) && sector is string &&
                input.TryGetValue("sectors", out sectors) && sectors is Dictionary<string, object> &&
                input.TryGetValue("schedules", out schedules) && schedules is Dictionary<string, object> &&
                input.TryGetValue("patterns", out patterns) && patterns is object[];
        }
        catch (ArgumentException) { return false; }
        catch (InvalidOperationException) { return false; }
    }

    private static void Reply(HttpListenerResponse response, int status, byte[] content = null, string type = null)
    {
        response.StatusCode = status;
        response.ContentLength64 = content == null ? 0 : content.Length;
        if (content == null) return;
        response.ContentType = type;
        response.OutputStream.Write(content,0,content.Length);
    }

    internal static string Digest(byte[] bytes)
    {
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
    }

    private static string ETag(byte[] bytes) { return "\"" + Digest(bytes) + "\""; }

    private static string NewSecret()
    {
        var bytes = new byte[32];
        using (var random = RandomNumberGenerator.Create()) random.GetBytes(bytes);
        return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant();
    }

    public void Dispose()
    {
        lock (fileGate) disposed = true;
        listener.Close();
        listenerThread.Join(1000);
    }
}

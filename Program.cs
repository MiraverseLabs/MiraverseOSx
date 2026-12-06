using System;
using System.IO;
using System.Diagnostics;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using Microsoft.Data.Sqlite;
using Dapper;
using Photino.NET;
using DotNetEnv;
using MiraverseOSx.Ai;
using MiraverseOSx.Realtime;

namespace MiraverseOSx
{
    // C# Model mapped to your SQLite Documents table
    public class Document
    {
        public string Id { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string Extension { get; set; } = string.Empty;
        public string Folder { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public string Content { get; set; } = string.Empty;
        public string Author { get; set; } = string.Empty;
        public int Is_Encrypted { get; set; }
        public int Is_Prism_Flagged { get; set; }
        public string Faction_Origin { get; set; } = string.Empty;
        public string Region_Origin { get; set; } = string.Empty;
        public string Created_At { get; set; } = string.Empty;
    }

    class Program
    {
        private static PhotinoWindow? _mainWindow;
        private static HttpListener? _httpServer;
        private static int _activePort = 5000;
        private static WorldSaveApi? _worldApi;
        private static MediaAssetApi? _mediaApi;
        private static LivingWorldApi? _livingWorldApi;
        private static MiraverseOSx.LivingWorld.NativeLivingWorldService? _nativeLivingWorld;
        private static WorldRealtimeServer? _worldRealtimeServer;
        private static MaiTtsProxyApi? _maiTtsApi;
        private static Process? _livingWorldProcess;
        private static ObservatoryApi? _observatoryApi;
        private static CanonicalDataApi? _canonicalDataApi;
        private static SpeciesRegistryApi? _speciesRegistryApi;
        private static AiHttpHandler? _aiHttpHandler;
        private static MiraverseOSx.Ai.Mai.MaiHttpHandler? _maiHttpHandler;
        private static MiraverseOSx.LivingWorld.Dga.DgaInstitutionalService? _dgaInstitutionalService;
        private static MiraverseOSx.LivingWorld.Dga.Scenario.DgaScenarioEngine? _dgaScenarioEngine;
        private static readonly HttpClient _httpClient = new HttpClient();
        private static readonly string _externalLaunchToken = Guid.NewGuid().ToString("N");

        [STAThread]
        static void Main(string[] args)
        {
            using var instanceGuard = new System.Threading.Mutex(true, "MiraverseOSx.LivingWorld.Host", out bool isFirstInstance);
            if (!isFirstInstance)
            {
                Console.Error.WriteLine("MiraverseOSx is already running. Stop the existing backend before starting another instance.");
                Environment.ExitCode = 1;
                return;
            }

            // 1. Load .env environment variables immediately
            try
            {
                string envPath = Path.Combine(Directory.GetCurrentDirectory(), ".env");
                if (File.Exists(envPath))
                {
                    Env.Load(envPath);
                }
                else
                {
                    Env.Load();
                }
                Console.WriteLine("[Environment] Loaded .env configuration.");

            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Environment Warning] Failed to load .env: {ex.Message}");
            }

            string? Argument(string name) { int index = Array.IndexOf(args, name); return index >= 0 && index + 1 < args.Length ? args[index + 1] : null; }
            if (Array.Exists(args, value => value == "--init-only"))
            {
                var initDb = Argument("--database") ?? DatabasePaths.ResolveSourceDatabase();
                using var svc = new MiraverseOSx.LivingWorld.NativeLivingWorldService(initDb, startRealtimeWorker: false);
                var secondPass = MiraverseOSx.LivingWorld.UnifiedWorldInitializer.Initialize(initDb, svc);
                Console.WriteLine(JsonSerializer.Serialize(new { firstPass = svc.LastInitializationReport, secondPass }, new JsonSerializerOptions { WriteIndented = true }));
                return;
            }
            var dataDirectory = Argument("--data-dir") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MiraverseOSx");
            _worldApi = new WorldSaveApi(dataDirectory);
            _mediaApi = new MediaAssetApi(dataDirectory);
            var signalRPort = int.TryParse(Environment.GetEnvironmentVariable("MIRAVERSE_SIGNALR_PORT"), out var configuredSignalRPort) ? configuredSignalRPort : 5005;
            _worldRealtimeServer = new WorldRealtimeServer(signalRPort);
            _worldRealtimeServer.StartInBackground();

            var livingWorldPort = int.TryParse(Environment.GetEnvironmentVariable("MIRAVERSE_LIVINGWORLD_PORT"), out var configuredPort) ? configuredPort : 5010;
            var usePythonLivingWorld = Environment.GetEnvironmentVariable("MIRAVERSE_USE_PYTHON_LIVINGWORLD") == "1";
            if (!usePythonLivingWorld)
            {
                var sourceDb = DatabasePaths.ResolveSourceDatabase();
                if (File.Exists(sourceDb))
                {
                    _nativeLivingWorld = new MiraverseOSx.LivingWorld.NativeLivingWorldService(sourceDb, startRealtimeWorker: true, realtimeServer: _worldRealtimeServer);
                    Console.WriteLine("[LivingWorld] Running native C# / .NET Living World Engine + SignalR WorldHub.");
                }
            }
            _livingWorldApi = new LivingWorldApi(livingWorldPort, _nativeLivingWorld is not null ? _nativeLivingWorld.TryHandleAsync : null);
            var maiTtsPort = int.TryParse(Environment.GetEnvironmentVariable("MIRAVERSE_MAI_TTS_PORT"), out var configuredTtsPort) ? configuredTtsPort : 5015;
            _maiTtsApi = new MaiTtsProxyApi(Directory.GetCurrentDirectory(), maiTtsPort);
            _observatoryApi = new ObservatoryApi(dataDirectory);
            _canonicalDataApi = new CanonicalDataApi();
            _speciesRegistryApi = new SpeciesRegistryApi();
            if (usePythonLivingWorld)
            {
                EnsureLivingWorldService(livingWorldPort);
            }
            var memoryRepo = new NpcMemoryRepository(dataDirectory);
            var costController = new AiCostController(memoryRepo);
            var geminiProvider = new GeminiProvider(_httpClient);
            var openAiProvider = new OpenAiProvider(_httpClient);
            var routerService = new AiRouterService(memoryRepo, costController, geminiProvider, openAiProvider, new OpenAiProvider(_httpClient, isGroq: true));
            _aiHttpHandler = new AiHttpHandler(routerService);
            var maiWorldBible = new MiraverseOSx.Ai.Mai.WorldBibleIndex(Directory.GetCurrentDirectory());
            _dgaInstitutionalService = new MiraverseOSx.LivingWorld.Dga.DgaInstitutionalService(dataDirectory, _nativeLivingWorld);
            _dgaScenarioEngine = new MiraverseOSx.LivingWorld.Dga.Scenario.DgaScenarioEngine(dataDirectory, _nativeLivingWorld);
            var maiGateway = new MiraverseOSx.Ai.Mai.MaiDataGateway(DatabasePaths.ResolveSourceDatabase(), _nativeLivingWorld, _dgaInstitutionalService);
            var maiStore = new MiraverseOSx.Ai.Mai.MaiStore(dataDirectory);
            _maiHttpHandler = new MiraverseOSx.Ai.Mai.MaiHttpHandler(routerService, maiWorldBible, maiGateway, maiStore);
            var serverOnly = Array.Exists(args, value => value == "--server-only");
            int requestedPort = int.TryParse(Argument("--port"), out var parsedPort) && parsedPort is >= 1024 and <= 65535 ? parsedPort : 5000;
            // Native windows use their server's own origin; Vite targets the fixed development port.
            _activePort = StartLocalWebServer(requestedPort, serverOnly);
            if (serverOnly)
            {
                using var shutdown = new System.Threading.ManualResetEventSlim();
                Console.CancelKeyPress += (_, eventArgs) => { eventArgs.Cancel = true; shutdown.Set(); };
                shutdown.Wait(); StopLocalWebServer(); return;
            }

            // 3. Initialize Photino native desktop window
            _mainWindow = new PhotinoWindow()
                .SetTitle("Miraverse OS x - Celestial Operating System")
                .SetUseOsDefaultSize(false)
                .SetSize(1920, 1080)
                .Center()
                .SetResizable(true);

            // 4. Register web message IPC bridge handler
            _mainWindow.RegisterWebMessageReceivedHandler(OnWebMessageReceived);

            // 5. Load app from local web server
            string localUrl = $"http://localhost:{_activePort}/index.html";
            _mainWindow.Load($"{localUrl}?nativeLaunchToken={_externalLaunchToken}");

            _mainWindow.WaitForClose();

            // 6. Cleanup server on exit
            StopLocalWebServer();
        }

        private static int StartLocalWebServer(int requestedPort, bool fixedPort)
        {
            string wwwroot = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "wwwroot");
            if (!Directory.Exists(wwwroot))
            {
                wwwroot = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
            }

            int port = requestedPort;
            for (int p = requestedPort; p <= (fixedPort ? requestedPort : Math.Min(requestedPort + 15, 65535)); p++)
            {
                try
                {
                    _httpServer = new HttpListener();
                    _httpServer.Prefixes.Add($"http://localhost:{p}/");
                    _httpServer.Start();
                    port = p;
                    Console.WriteLine($"[Local Server] Serving wwwroot from '{wwwroot}' on http://localhost:{p}/");
                    break;
                }
                catch
                {
                    try { _httpServer?.Close(); } catch { }
                    _httpServer = null;
                }
            }

            if (_httpServer != null)
            {
                Task.Run(() =>
                {
                    while (_httpServer != null && _httpServer.IsListening)
                    {
                        try
                        {
                            var context = _httpServer.GetContext();
                            Task.Run(() => ProcessHttpRequest(context, wwwroot));
                        }
                        catch { }
                    }
                });
            }

            if (_httpServer == null) throw new InvalidOperationException($"Could not start the local backend on port {requestedPort}.");
            return port;
        }

        private static async void ProcessHttpRequest(HttpListenerContext context, string wwwroot)
        {
            try
            {
                string relPath = context.Request.Url?.AbsolutePath.TrimStart('/') ?? "index.html";

                if (_worldApi != null && await _worldApi.Handle(context, relPath)) return;
                if (_mediaApi != null && await _mediaApi.Handle(context, relPath)) return;
                if (_livingWorldApi != null && await _livingWorldApi.Handle(context, relPath)) return;
                if (_maiTtsApi != null && await _maiTtsApi.Handle(context, relPath)) return;
                if (_observatoryApi != null && await _observatoryApi.Handle(context, relPath)) return;
                if (_canonicalDataApi != null && await _canonicalDataApi.Handle(context, relPath)) return;
                if (_speciesRegistryApi != null && (relPath.Equals("api/species", StringComparison.OrdinalIgnoreCase) || relPath.StartsWith("api/species/", StringComparison.OrdinalIgnoreCase)))
                {
                    var sub = relPath.Length > "api/species".Length ? relPath["api/species".Length..].TrimStart('/') : "";
                    if (await _speciesRegistryApi.HandleRoute(context, sub)) return;
                }
                if (_aiHttpHandler != null && await _aiHttpHandler.Handle(context, relPath)) return;
                if (_maiHttpHandler != null && await _maiHttpHandler.Handle(context, relPath)) return;
                if (_dgaScenarioEngine != null && await _dgaScenarioEngine.Handle(context, relPath)) return;
                if (_dgaInstitutionalService != null && await _dgaInstitutionalService.Handle(context, relPath)) return;

                // --- SQLITE API ROUTE INTERCEPTOR ---
                if (relPath.Equals("api/documents", StringComparison.OrdinalIgnoreCase))
                {
                    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
                    var docOrigin = context.Request.Headers["Origin"];
                    var docPort = context.Request.Url?.Port ?? 5000;
                    bool originAllowed = string.IsNullOrEmpty(docOrigin)
                        || (Uri.TryCreate(docOrigin, UriKind.Absolute, out var docUri)
                            && docUri.Scheme == "http"
                            && (docUri.Host == "localhost" || docUri.Host == "127.0.0.1" || docUri.Host == "[::1]")
                            && (docUri.Port == docPort || docUri.Port is >= 3000 and <= 3099));
                    if (!context.Request.IsLocal || !originAllowed)
                    {
                        context.Response.StatusCode = 403;
                        context.Response.Close();
                        return;
                    }
                    string dbPath = DatabasePaths.ResolveSourceDatabase();

                    using var connection = new SqliteConnection($"Data Source={dbPath};Mode=ReadOnly");
                    var docs = connection.Query<Document>(
                        """
                        SELECT id AS Id, name AS Name, COALESCE(extension,'.arch') AS Extension,
                               COALESCE(folder,'') AS Folder, COALESCE(title,name) AS Title,
                               COALESCE(content,'') AS Content, COALESCE(author,'') AS Author,
                               COALESCE(is_encrypted,0) AS Is_Encrypted, COALESCE(is_prism_flagged,0) AS Is_Prism_Flagged,
                               COALESCE(faction_origin,'') AS Faction_Origin, COALESCE(region_origin,'') AS Region_Origin,
                               COALESCE(created_at,'') AS Created_At
                        FROM Documents
                        WHERE COALESCE(is_encrypted, 0) = 0
                          AND COALESCE(folder, '') NOT LIKE '/Development Archives/%'
                        ORDER BY folder, title
                        """);

                    byte[] jsonBytes = JsonSerializer.SerializeToUtf8Bytes(docs);

                    context.Response.ContentType = "application/json";
                    context.Response.ContentLength64 = jsonBytes.Length;
                    context.Response.OutputStream.Write(jsonBytes, 0, jsonBytes.Length);
                    context.Response.OutputStream.Close();
                    return;
                }

                // --- BLOCKCHAIR SECURE CRYPTO ROUTE ---
                if (relPath.Equals("api/crypto", StringComparison.OrdinalIgnoreCase))
                {
                    // Safely grab key from environment variable
                    string apiKey = Environment.GetEnvironmentVariable("BLOCKCHAIR_API_KEY") ?? "";
                    string blockchairUrl = string.IsNullOrWhiteSpace(apiKey)
                        ? "https://api.blockchair.com/bitcoin/stats"
                        : $"https://api.blockchair.com/bitcoin/stats?key={apiKey}";

                    try
                    {
                        HttpResponseMessage response = await _httpClient.GetAsync(blockchairUrl);
                        string jsonResponse = await response.Content.ReadAsStringAsync();

                        byte[] responseBytes = Encoding.UTF8.GetBytes(jsonResponse);
                        context.Response.ContentType = "application/json";
                        context.Response.ContentLength64 = responseBytes.Length;
                        using var output = context.Response.OutputStream;
                        output.Write(responseBytes, 0, responseBytes.Length);
                    }
                    catch (Exception ex)
                    {
                        context.Response.StatusCode = 500;
                        Console.WriteLine($"[Crypto API Error] Error fetching crypto data: {ex.Message}");
                        byte[] errBytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new { error = ex.Message }));
                        context.Response.ContentType = "application/json";
                        context.Response.ContentLength64 = errBytes.Length;
                        using var output = context.Response.OutputStream;
                        output.Write(errBytes, 0, errBytes.Length);
                    }
                    finally
                    {
                        try { context.Response.Close(); } catch { }
                    }
                    return;
                }

                if (relPath.StartsWith("api/", StringComparison.OrdinalIgnoreCase)) { await WorldSaveApi.Reply(context.Response, 404, new { error = "Unknown API route." }); return; }

                // --- STATIC FILE HANDLING ---
                if (string.IsNullOrEmpty(relPath)) relPath = "index.html";

                string filePath = Path.GetFullPath(Path.Combine(wwwroot, Uri.UnescapeDataString(relPath).Replace('/', Path.DirectorySeparatorChar)));
                string allowedRoot = Path.GetFullPath(wwwroot).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
                if (!filePath.StartsWith(allowedRoot, StringComparison.OrdinalIgnoreCase)) { context.Response.StatusCode = 403; context.Response.Close(); return; }
                if (!File.Exists(filePath))
                {
                    if (Path.HasExtension(relPath)) { context.Response.StatusCode = 404; context.Response.Close(); return; }
                    filePath = Path.Combine(wwwroot, "index.html");
                }

                context.Response.Headers["X-Content-Type-Options"] = "nosniff";
                if (relPath == "sw.js" || relPath == "index.html") context.Response.Headers["Cache-Control"] = "no-cache";
                byte[] bytes = File.ReadAllBytes(filePath);
                string ext = Path.GetExtension(filePath).ToLowerInvariant();
                context.Response.ContentType = ext switch
                {
                    ".html" => "text/html",
                    ".js" => "application/javascript",
                    ".css" => "text/css",
                    ".png" => "image/png",
                    ".jpg" or ".jpeg" => "image/jpeg",
                    ".webp" => "image/webp",
                    ".svg" => "image/svg+xml",
                    ".json" => "application/json",
                    ".mp4" => "video/mp4",
                    ".wav" => "audio/wav",
                    ".mp3" => "audio/mpeg",
                    ".ogg" => "audio/ogg",
                    ".oga" => "audio/ogg",
                    ".m4a" => "audio/mp4",
                    ".aac" => "audio/aac",
                    ".flac" => "audio/flac",
                    ".woff" => "font/woff",
                    ".woff2" => "font/woff2",
                    ".otf" => "font/otf",
                    ".ttf" => "font/ttf",
                    _ => "application/octet-stream"
                };

                context.Response.ContentLength64 = bytes.Length;
                context.Response.OutputStream.Write(bytes, 0, bytes.Length);
                context.Response.OutputStream.Close();
            }
            catch
            {
                try { context.Response.StatusCode = 404; context.Response.Close(); } catch { }
            }
        }

        private static void EnsureLivingWorldService(int port)
        {
            if (Environment.GetEnvironmentVariable("MIRAVERSE_LIVINGWORLD_AUTOSTART") == "0") return;
            try
            {
                using var probe = new System.Net.Sockets.TcpClient();
                try { probe.Connect("127.0.0.1", port); return; } catch { }
                var root = Directory.GetCurrentDirectory();
                var directory = Environment.GetEnvironmentVariable("MIRAVERSE_SIMULATION_DIRECTORY");
                if (string.IsNullOrEmpty(directory))
                    directory = Directory.Exists(Path.Combine(root, "simulation")) ? Path.Combine(root, "simulation") : Path.Combine(AppContext.BaseDirectory, "simulation");
                var script = Path.Combine(directory, "living_world_api.py");
                if (!File.Exists(script)) throw new FileNotFoundException("Versioned simulation service not found. Configure MIRAVERSE_SIMULATION_DIRECTORY.", script);
                var python = Environment.GetEnvironmentVariable("MIRAVERSE_PYTHON");
                if (string.IsNullOrEmpty(python))
                {
                    var candidates = new[] { Path.Combine(root, ".venv", "Scripts", "python.exe"),
                        Path.Combine(AppContext.BaseDirectory, ".venv", "Scripts", "python.exe") };
                    python = candidates.FirstOrDefault(File.Exists) ?? "python";
                }
                var start = new ProcessStartInfo { FileName = python, UseShellExecute = false,
                    CreateNoWindow = true, WorkingDirectory = directory };
                start.ArgumentList.Add(script); start.ArgumentList.Add("--port"); start.ArgumentList.Add(port.ToString());
                if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("MIRAVERSE_SOURCE_DATABASE")))
                {
                    var source = DatabasePaths.ResolveSourceDatabase();
                    if (!File.Exists(source)) throw new FileNotFoundException("Canonical database missing. Configure MIRAVERSE_SOURCE_DATABASE.", source);
                    start.Environment["MIRAVERSE_SOURCE_DATABASE"] = source;
                }
                _livingWorldProcess = Process.Start(start);
                Console.WriteLine($"[LivingWorld] Launching versioned simulation service on port {port}.");
            }
            catch (Exception ex) { Console.WriteLine($"[LivingWorld Warning] {ex.Message}"); }
        }

        private static void StopLocalWebServer()
        {
            try { _nativeLivingWorld?.Dispose(); _nativeLivingWorld = null; } catch { }
            try { _worldRealtimeServer?.Dispose(); _worldRealtimeServer = null; } catch { }
            try { _maiTtsApi?.Dispose(); } catch { }
            try
            {
                if (_livingWorldProcess != null && !_livingWorldProcess.HasExited) _livingWorldProcess.Kill(entireProcessTree: true);
                _livingWorldProcess?.Dispose();
                _livingWorldProcess = null;
                _httpServer?.Stop();
                _httpServer?.Close();
            }
            catch { }
        }

        private static void OnWebMessageReceived(object? sender, string rawMessage)
        {
            try
            {
                var jsonNode = JsonNode.Parse(rawMessage);
                if (jsonNode == null) return;

                string action = jsonNode["action"]?.ToString() ?? "";
                var payload = jsonNode["payload"]?.AsObject();

                if (action == "open_external")
                {
                    var status = "rejected";
                    var target = payload?["url"]?.ToString() ?? "";
                    if (payload?["token"]?.ToString() == _externalLaunchToken && TryExternalLaunchTarget(target, out var launchTarget))
                    {
                        try { Process.Start(new ProcessStartInfo(launchTarget) { UseShellExecute = true }); status = "opened"; }
                        catch { status = "failed"; }
                    }
                    _mainWindow?.SendWebMessage(JsonSerializer.Serialize(new { action = "open_external_ack", requestId = jsonNode["requestId"]?.ToString(), payload = new { status } }));
                    return;
                }

                // Echo back native system acknowledgment
                var ack = JsonSerializer.Serialize(new
                {
                    action = $"{action}_ack",
                    payload = new { status = "received", timestamp = DateTimeOffset.UtcNow.ToUnixTimeSeconds() }
                });

                _mainWindow?.SendWebMessage(ack);
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[IPC Error] {ex.Message}");
            }
        }

        internal static bool TryExternalLaunchTarget(string target, out string launchTarget)
        {
            launchTarget = "";
            if (target.Length > 4096 || !Uri.TryCreate(target, UriKind.Absolute, out var uri) || !string.IsNullOrEmpty(uri.UserInfo)) return false;
            if (uri.Scheme == "http" || uri.Scheme == "https")
            {
                var host = uri.Host.ToLowerInvariant();
                if (host.EndsWith(".aure") || host.EndsWith(".mer") || host.EndsWith(".onion") || new[] { "versenet", "civinet", "questnotice", "royalhistory", "dga.gov", "cyacademy.edu", "records.orynvell.gov", "finance.oryn.gov", "mai.space", "meridian.mer", "socialregister.mer" }.Contains(host)) return false;
                launchTarget = uri.AbsoluteUri; return true;
            }
            // Explicit local HTML links only; never hand executable paths or network shares to the shell.
            if (!uri.IsFile || uri.IsUnc || !string.IsNullOrEmpty(uri.Host) || uri.Query.Length > 0 || uri.Fragment.Length > 0) return false;
            var extension = Path.GetExtension(uri.LocalPath);
            if (!extension.Equals(".html", StringComparison.OrdinalIgnoreCase) && !extension.Equals(".htm", StringComparison.OrdinalIgnoreCase)) return false;
            if (!File.Exists(uri.LocalPath)) return false;
            launchTarget = uri.LocalPath; return true;
        }
    }
}

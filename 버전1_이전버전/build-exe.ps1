[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Stop"
$utf8Bom = New-Object System.Text.UTF8Encoding($true)

$workDir = $PSScriptRoot
$cssContent = [System.IO.File]::ReadAllText((Join-Path $workDir "src\App.css"), [System.Text.Encoding]::UTF8)
$previewContent = [System.IO.File]::ReadAllText((Join-Path $workDir "preview.html"), [System.Text.Encoding]::UTF8)

$appHtmlContent = $previewContent.Replace('<link rel="stylesheet" href="./src/App.css" />', "<style>`r`n$cssContent`r`n</style>")
$appHtmlPath = Join-Path $env:TEMP "app.html"
[System.IO.File]::WriteAllText($appHtmlPath, $appHtmlContent, $utf8Bom)

$manifestPath = Join-Path $env:TEMP "manifest.json"
$iconSvgPath = Join-Path $env:TEMP "icon.svg"
$swJsPath = Join-Path $env:TEMP "sw.js"
$icoPath = Join-Path $env:TEMP "app.ico"

Copy-Item -Path (Join-Path $workDir "manifest.json") -Destination $manifestPath -Force
Copy-Item -Path (Join-Path $workDir "icon.svg") -Destination $iconSvgPath -Force
Copy-Item -Path (Join-Path $workDir "sw.js") -Destination $swJsPath -Force
Copy-Item -Path (Join-Path $workDir "app.ico") -Destination $icoPath -Force

$appCs = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Media;
using System.Net;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace TodoReactApp
{
    public class TodoItem
    {
        public string id { get; set; }
        public string title { get; set; }
        public string memo { get; set; }
        public string category { get; set; }
        public string priority { get; set; }
        public string dueDate { get; set; }
        public string reminderTime { get; set; }
        public bool completed { get; set; }
        public long createdAt { get; set; }
    }

    public class AppStateData
    {
        public List<TodoItem> todos { get; set; }
        public bool notifyEnabled { get; set; }
    }

    public class TestAlarmPayload
    {
        public string id { get; set; }
        public string title { get; set; }
        public string memo { get; set; }
        public string reminderTime { get; set; }
    }

    public class AlarmPopupForm : Form
    {
        public AlarmPopupForm(string todoId, string headerText, string timeBadgeText, string todoTitle, string todoMemo, Action<string> onCompleteTodo, Action onOpenApp)
        {
            this.Text = "\uC624\uB298\uC758 \uD560 \uC77C \uC54C\uB78C";
            this.Size = new Size(460, 330);
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.MinimizeBox = false;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.TopMost = true;
            this.BackColor = Color.White;
            this.Font = new Font("Malgun Gothic", 9.5f);

            Icon appIcon = Program.LoadEmbeddedIcon();
            if (appIcon != null) this.Icon = appIcon;

            Panel header = new Panel
            {
                Dock = DockStyle.Top,
                Height = 64,
                BackColor = Color.FromArgb(79, 70, 229)
            };

            Label lblHeader = new Label
            {
                Text = string.IsNullOrEmpty(headerText) ? "\u23F0 \uC624\uB298\uC758 \uD560 \uC77C \uC54C\uB78C" : headerText,
                ForeColor = Color.White,
                Font = new Font("Malgun Gothic", 13f, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(20, 19)
            };

            Label lblTime = new Label
            {
                Text = string.IsNullOrEmpty(timeBadgeText) ? DateTime.Now.ToString("HH:mm") : timeBadgeText,
                ForeColor = Color.FromArgb(224, 231, 255),
                BackColor = Color.FromArgb(55, 48, 163),
                Font = new Font("Malgun Gothic", 9.5f, FontStyle.Bold),
                AutoSize = true,
                Padding = new Padding(8, 4, 8, 4),
                Location = new Point(345, 19)
            };

            header.Controls.Add(lblHeader);
            header.Controls.Add(lblTime);
            this.Controls.Add(header);

            Label lblTitle = new Label
            {
                Text = string.IsNullOrEmpty(todoTitle) ? "\uC9C0\uC815\uD55C \uC54C\uB78C \uC2DC\uAC04\uC774 \uB418\uC5C8\uC2B5\uB2C8\uB2E4!" : todoTitle,
                ForeColor = Color.FromArgb(15, 23, 42),
                Font = new Font("Malgun Gothic", 12.5f, FontStyle.Bold),
                Location = new Point(22, 80),
                Size = new Size(408, 48),
                AutoEllipsis = true
            };
            this.Controls.Add(lblTitle);

            TextBox txtMemo = new TextBox
            {
                Multiline = true,
                ReadOnly = true,
                ScrollBars = ScrollBars.Vertical,
                BackColor = Color.FromArgb(248, 250, 252),
                ForeColor = Color.FromArgb(51, 65, 85),
                BorderStyle = BorderStyle.FixedSingle,
                Font = new Font("Malgun Gothic", 9.5f),
                Location = new Point(22, 134),
                Size = new Size(408, 92),
                Text = string.IsNullOrEmpty(todoMemo)
                    ? "\uBA54\uBAA8 \uB0B4\uC6A9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4. (\uD504\uB85C\uADF8\uB7A8 \uCC3D\uC744 \uB2EB\uC544\uB450\uC5B4\uB3C4 \uBC31\uADF8\uB77C\uC6B4\uB4DC\uC5D0\uC11C \uC54C\uB78C\uC774 \uC791\uB3D9\uD569\uB2C8\uB2E4.)"
                    : todoMemo.Replace("\n", "\r\n")
            };
            this.Controls.Add(txtMemo);

            int btnY = 240;

            if (!string.IsNullOrEmpty(todoId) && onCompleteTodo != null)
            {
                Button btnComplete = new Button
                {
                    Text = "\u2705 \uC644\uB8CC \uCC98\uB9AC",
                    Location = new Point(22, btnY),
                    Size = new Size(128, 36),
                    BackColor = Color.FromArgb(5, 150, 105),
                    ForeColor = Color.White,
                    FlatStyle = FlatStyle.Flat,
                    Font = new Font("Malgun Gothic", 9.5f, FontStyle.Bold),
                    Cursor = Cursors.Hand
                };
                btnComplete.FlatAppearance.BorderSize = 0;
                btnComplete.Click += (s, e) =>
                {
                    onCompleteTodo(todoId);
                    this.Close();
                };
                this.Controls.Add(btnComplete);
            }

            Button btnOpen = new Button
            {
                Text = "\uD83D\uDCC2 \uD560 \uC77C \uCC3D \uC5F4\uAE30",
                Location = new Point(160, btnY),
                Size = new Size(132, 36),
                BackColor = Color.FromArgb(241, 245, 249),
                ForeColor = Color.FromArgb(51, 65, 85),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Malgun Gothic", 9.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnOpen.FlatAppearance.BorderColor = Color.FromArgb(203, 213, 225);
            btnOpen.Click += (s, e) =>
            {
                if (onOpenApp != null) onOpenApp();
                this.Close();
            };
            this.Controls.Add(btnOpen);

            Button btnClose = new Button
            {
                Text = "\uD655\uC778 (\uB2EB\uAE30)",
                Location = new Point(302, btnY),
                Size = new Size(128, 36),
                BackColor = Color.FromArgb(79, 70, 229),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Malgun Gothic", 9.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnClose.FlatAppearance.BorderSize = 0;
            btnClose.Click += (s, e) => this.Close();
            this.Controls.Add(btnClose);

            this.Shown += (s, e) =>
            {
                this.TopMost = true;
                this.Activate();
                this.BringToFront();
                txtMemo.SelectionLength = 0;
                Program.PlayChimeSound();
            };
        }
    }

    public class TrayAppContext : ApplicationContext
    {
        private NotifyIcon trayIcon;
        private System.Windows.Forms.Timer alarmTimer;
        private Control invoker;
        private HashSet<string> notifiedKeys = new HashSet<string>();

        public TrayAppContext(bool startMinimized)
        {
            invoker = new Control();
            invoker.CreateControl();
            Program.UiInvoker = invoker;

            Icon ico = Program.LoadEmbeddedIcon() ?? SystemIcons.Application;

            ContextMenuStrip menu = new ContextMenuStrip();
            ToolStripMenuItem openItem = new ToolStripMenuItem("\uD83D\uDCC2 \uC624\uB298\uC758 \uD560 \uC77C \uC5F4\uAE30");
            openItem.Font = new Font(menu.Font, FontStyle.Bold);
            openItem.Click += (s, e) => Program.OpenAppWindow("http://localhost:" + Program.Port + "/");

            ToolStripMenuItem testAlarmItem = new ToolStripMenuItem("\uD83D\uDD0A \uC815\uC911\uC559 \uC54C\uB78C \uD31D\uC5C5 \uD14C\uC2A4\uD2B8");
            testAlarmItem.Click += (s, e) => Program.ShowTestAlarmOnUiThread(null);

            ToolStripMenuItem startupItem = new ToolStripMenuItem("\uD83D\uDE80 \uC708\uB3C4\uC6B0 \uC2DC\uC791 \uC2DC \uC790\uB3D9 \uC2E4\uD589")
            {
                Checked = Program.IsStartupRegistered()
            };
            startupItem.Click += (s, e) =>
            {
                bool next = !startupItem.Checked;
                Program.SetStartupRegistration(next);
                startupItem.Checked = next;
            };

            ToolStripMenuItem exitItem = new ToolStripMenuItem("\u274C \uD504\uB85C\uADF8\uB7A8 \uC644\uC804 \uC885\uB8CC (\uBC31\uADF8\uB77C\uC6B4\uB4DC \uC54C\uB78C \uB044\uAE30)");
            exitItem.Click += (s, e) =>
            {
                trayIcon.Visible = false;
                Program.StopServer();
                ExitThread();
            };

            menu.Items.Add(openItem);
            menu.Items.Add(testAlarmItem);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(startupItem);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(exitItem);

            trayIcon = new NotifyIcon
            {
                Icon = ico,
                Text = "\uC624\uB298\uC758 \uD560 \uC77C (\uCC3D\uC744 \uB2EB\uC544\uB3C4 \uBC31\uADF8\uB77C\uC6B4\uB4DC \uC54C\uB78C \uC791\uB3D9 \uC911)",
                ContextMenuStrip = menu,
                Visible = true
            };
            trayIcon.DoubleClick += (s, e) => Program.OpenAppWindow("http://localhost:" + Program.Port + "/");

            alarmTimer = new System.Windows.Forms.Timer { Interval = 5000 };
            alarmTimer.Tick += (s, e) => CheckScheduledAlarms();
            alarmTimer.Start();

            if (!startMinimized)
            {
                Program.OpenAppWindow("http://localhost:" + Program.Port + "/");
            }
        }

        private void CheckScheduledAlarms()
        {
            try
            {
                AppStateData state = Program.GetCurrentState();
                if (state == null || !state.notifyEnabled || state.todos == null) return;

                string nowDate = DateTime.Now.ToString("yyyy-MM-dd");
                string nowTime = DateTime.Now.ToString("HH:mm");

                foreach (TodoItem todo in state.todos)
                {
                    if (todo == null || todo.completed || string.IsNullOrEmpty(todo.reminderTime))
                        continue;

                    string targetDate = string.IsNullOrEmpty(todo.dueDate) ? nowDate : todo.dueDate;
                    if (targetDate == nowDate && todo.reminderTime == nowTime)
                    {
                        string key = todo.id + "_" + nowDate + "_" + todo.reminderTime;
                        if (!notifiedKeys.Contains(key))
                        {
                            notifiedKeys.Add(key);
                            TodoItem captured = todo;
                            AlarmPopupForm popup = new AlarmPopupForm(
                                captured.id,
                                "\u23F0 \uC624\uB298\uC758 \uD560 \uC77C \uC54C\uB78C \uB3C4\uCC29!",
                                captured.reminderTime + " \uC54C\uB78C",
                                captured.title,
                                captured.memo,
                                Program.MarkTodoCompleted,
                                () => Program.OpenAppWindow("http://localhost:" + Program.Port + "/")
                            );
                            popup.Show();
                        }
                    }
                }
            }
            catch
            {
            }
        }
    }

    static class Program
    {
        private static HttpListener listener;
        public static int Port = 18080;
        public static Control UiInvoker;
        private static readonly object stateLock = new object();
        private static AppStateData cachedState;
        private static JavaScriptSerializer serializer = new JavaScriptSerializer { MaxJsonLength = 10485760 };

        public static string DataDir
        {
            get
            {
                string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TodoReactApp");
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                return dir;
            }
        }

        public static string StateFilePath
        {
            get { return Path.Combine(DataDir, "todos-data.json"); }
        }

        public static string PortFilePath
        {
            get { return Path.Combine(DataDir, "port_v1.txt"); }
        }

        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool startMinimized = false;
            if (args != null)
            {
                foreach (string a in args)
                {
                    if (a == "--background") startMinimized = true;
                }
            }

            // Always terminate any obsolete background instance whose executable was renamed to .bak/.old
            try
            {
                Process current = Process.GetCurrentProcess();
                foreach (Process p in Process.GetProcessesByName(current.ProcessName))
                {
                    if (p.Id != current.Id)
                    {
                        try
                        {
                            string modFile = p.MainModule.FileName;
                            if (modFile.EndsWith(".bak", StringComparison.OrdinalIgnoreCase) || modFile.Contains(".old_"))
                            {
                                p.Kill();
                                p.WaitForExit(2000);
                            }
                        }
                        catch { }
                    }
                }
            }
            catch { }

            bool createdNew;
            using (Mutex mutex = new Mutex(true, "AntigravityTodoReactAppMutexV1_Saved", out createdNew))
            {
                if (!createdNew)
                {
                    int activePort = 18085;
                    try
                    {
                        if (File.Exists(PortFilePath))
                            int.TryParse(File.ReadAllText(PortFilePath).Trim(), out activePort);
                    }
                    catch { }

                    OpenAppWindow("http://localhost:" + activePort + "/");
                    return;
                }

                LoadStateFromDisk();

                for (int p = 18085; p < 18110; p++)
                {
                    try
                    {
                        listener = new HttpListener();
                        listener.Prefixes.Add("http://localhost:" + p + "/");
                        listener.Start();
                        Port = p;
                        File.WriteAllText(PortFilePath, Port.ToString(), Encoding.UTF8);
                        break;
                    }
                    catch
                    {
                    }
                }

                Thread serverThread = new Thread(ServeLoop);
                serverThread.IsBackground = true;
                serverThread.Start();

                Application.Run(new TrayAppContext(startMinimized));
            }
        }

        public static void StopServer()
        {
            try { if (listener != null) listener.Stop(); } catch { }
        }

        public static bool IsStartupRegistered()
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", false))
                {
                    return key != null && key.GetValue("TodoReactApp") != null;
                }
            }
            catch
            {
                return false;
            }
        }

        public static void SetStartupRegistration(bool enable)
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", true))
                {
                    if (key == null) return;
                    if (enable)
                    {
                        string exePath = Application.ExecutablePath;
                        key.SetValue("TodoReactApp", "\"" + exePath + "\" --background");
                    }
                    else
                    {
                        key.DeleteValue("TodoReactApp", false);
                    }
                }
            }
            catch
            {
            }
        }

        public static AppStateData GetCurrentState()
        {
            lock (stateLock)
            {
                return cachedState;
            }
        }

        private static void LoadStateFromDisk()
        {
            lock (stateLock)
            {
                try
                {
                    if (File.Exists(StateFilePath))
                    {
                        string json = File.ReadAllText(StateFilePath, Encoding.UTF8);
                        cachedState = serializer.Deserialize<AppStateData>(json);
                    }
                }
                catch
                {
                }

                if (cachedState == null)
                {
                    cachedState = new AppStateData { todos = new List<TodoItem>(), notifyEnabled = true };
                }
            }
        }

        private static void SaveStateToDisk(AppStateData nextState)
        {
            lock (stateLock)
            {
                cachedState = nextState;
                try
                {
                    string json = serializer.Serialize(cachedState);
                    File.WriteAllText(StateFilePath, json, Encoding.UTF8);
                }
                catch
                {
                }
            }
        }

        public static void MarkTodoCompleted(string todoId)
        {
            if (string.IsNullOrEmpty(todoId)) return;
            lock (stateLock)
            {
                if (cachedState != null && cachedState.todos != null)
                {
                    foreach (TodoItem t in cachedState.todos)
                    {
                        if (t != null && t.id == todoId)
                        {
                            t.completed = true;
                        }
                    }
                    SaveStateToDisk(cachedState);
                }
            }
        }

        public static void ShowTestAlarmOnUiThread(TestAlarmPayload payload)
        {
            if (UiInvoker == null) return;
            UiInvoker.BeginInvoke(new Action(() =>
            {
                string id = payload != null ? payload.id : null;
                string title = payload != null && !string.IsNullOrEmpty(payload.title)
                    ? payload.title
                    : "\uC815\uC911\uC559 \uC708\uB3C4\uC6B0 \uC54C\uB78C \uD31D\uC5C5\uCC3D \uD14C\uC2A4\uD2B8\uC785\uB2C8\uB2E4!";
                string memo = payload != null && !string.IsNullOrEmpty(payload.memo)
                    ? payload.memo
                    : "\uD504\uB85C\uADF8\uB7A8 \uCC3D\uC744 \uB2EB\uC544\uB450\uC5B4\uB3C4 \uC9C0\uC815\uD55C \uC54C\uB78C \uC2DC\uAC04\uC774 \uB418\uBA74 \uBAA8\uB2C8\uD130 \uC815\uC911\uC559\uC5D0 \uC774 \uC54C\uB78C\uCC3D\uC774 \uB098\uD0C0\uB0A9\uB2C8\uB2E4.";
                string timeStr = payload != null && !string.IsNullOrEmpty(payload.reminderTime)
                    ? payload.reminderTime
                    : DateTime.Now.ToString("HH:mm");

                AlarmPopupForm popup = new AlarmPopupForm(
                    id,
                    "\u23F0 [\uC624\uB298\uC758 \uD560 \uC77C] \uC815\uC911\uC559 \uC54C\uB78C \uD31D\uC5C5",
                    timeStr + " \uC54C\uB78C",
                    title,
                    memo,
                    MarkTodoCompleted,
                    () => OpenAppWindow("http://localhost:" + Port + "/")
                );
                popup.Show();
            }));
        }

        public static Icon LoadEmbeddedIcon()
        {
            try
            {
                Assembly asm = Assembly.GetExecutingAssembly();
                using (Stream s = asm.GetManifestResourceStream("app.ico"))
                {
                    if (s != null) return new Icon(s);
                }
            }
            catch { }
            return null;
        }

        public static void PlayChimeSound()
        {
            ThreadPool.QueueUserWorkItem(_ =>
            {
                try
                {
                    int sampleRate = 22050;
                    double durationSec = 0.75;
                    int totalSamples = (int)(sampleRate * durationSec);
                    byte[] wav = new byte[44 + totalSamples * 2];

                    Encoding.ASCII.GetBytes("RIFF").CopyTo(wav, 0);
                    BitConverter.GetBytes(36 + totalSamples * 2).CopyTo(wav, 4);
                    Encoding.ASCII.GetBytes("WAVEfmt ").CopyTo(wav, 8);
                    BitConverter.GetBytes(16).CopyTo(wav, 16);
                    BitConverter.GetBytes((short)1).CopyTo(wav, 20);
                    BitConverter.GetBytes((short)1).CopyTo(wav, 22);
                    BitConverter.GetBytes(sampleRate).CopyTo(wav, 24);
                    BitConverter.GetBytes(sampleRate * 2).CopyTo(wav, 28);
                    BitConverter.GetBytes((short)2).CopyTo(wav, 32);
                    BitConverter.GetBytes((short)16).CopyTo(wav, 34);
                    Encoding.ASCII.GetBytes("data").CopyTo(wav, 36);
                    BitConverter.GetBytes(totalSamples * 2).CopyTo(wav, 40);

                    double[] freqs = new double[] { 523.25, 659.25, 783.99, 1046.50 };
                    for (int i = 0; i < totalSamples; i++)
                    {
                        double t = (double)i / sampleRate;
                        double sample = 0;
                        for (int n = 0; n < freqs.Length; n++)
                        {
                            double start = n * 0.11;
                            if (t >= start)
                            {
                                double localT = t - start;
                                double env = Math.Exp(-localT * 6.5);
                                sample += Math.Sin(2.0 * Math.PI * freqs[n] * localT) * env * 0.28;
                            }
                        }
                        if (sample > 1.0) sample = 1.0;
                        if (sample < -1.0) sample = -1.0;
                        short val = (short)(sample * 32767);
                        wav[44 + i * 2] = (byte)(val & 0xff);
                        wav[44 + i * 2 + 1] = (byte)((val >> 8) & 0xff);
                    }

                    using (MemoryStream ms = new MemoryStream(wav))
                    using (SoundPlayer sp = new SoundPlayer(ms))
                    {
                        sp.PlaySync();
                    }
                }
                catch
                {
                    try { SystemSounds.Asterisk.Play(); } catch { }
                }
            });
        }

        private static byte[] GetResourceBytes(string name)
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream s = asm.GetManifestResourceStream(name))
            {
                if (s == null) return null;
                using (MemoryStream ms = new MemoryStream())
                {
                    s.CopyTo(ms);
                    return ms.ToArray();
                }
            }
        }

        private static void ServeLoop()
        {
            while (listener != null && listener.IsListening)
            {
                try
                {
                    HttpListenerContext ctx = listener.GetContext();
                    string path = ctx.Request.Url.LocalPath.TrimStart('/');

                    if (path == "api/state")
                    {
                        if (ctx.Request.HttpMethod == "POST")
                        {
                            using (StreamReader sr = new StreamReader(ctx.Request.InputStream, Encoding.UTF8))
                            {
                                string body = sr.ReadToEnd();
                                AppStateData incoming = serializer.Deserialize<AppStateData>(body);
                                if (incoming != null)
                                {
                                    SaveStateToDisk(incoming);
                                }
                            }
                        }

                        string jsonOut = serializer.Serialize(GetCurrentState());
                        byte[] outBytes = Encoding.UTF8.GetBytes(jsonOut);
                        ctx.Response.ContentType = "application/json; charset=utf-8";
                        ctx.Response.ContentLength64 = outBytes.Length;
                        ctx.Response.StatusCode = 200;
                        ctx.Response.OutputStream.Write(outBytes, 0, outBytes.Length);
                        ctx.Response.OutputStream.Close();
                        continue;
                    }

                    if (path == "api/test-alarm" && ctx.Request.HttpMethod == "POST")
                    {
                        TestAlarmPayload payload = null;
                        try
                        {
                            using (StreamReader sr = new StreamReader(ctx.Request.InputStream, Encoding.UTF8))
                            {
                                payload = serializer.Deserialize<TestAlarmPayload>(sr.ReadToEnd());
                            }
                        }
                        catch { }

                        ShowTestAlarmOnUiThread(payload);

                        byte[] okBytes = Encoding.UTF8.GetBytes("{\"ok\":true}");
                        ctx.Response.ContentType = "application/json; charset=utf-8";
                        ctx.Response.ContentLength64 = okBytes.Length;
                        ctx.Response.StatusCode = 200;
                        ctx.Response.OutputStream.Write(okBytes, 0, okBytes.Length);
                        ctx.Response.OutputStream.Close();
                        continue;
                    }

                    string resName = "app.html";
                    string contentType = "text/html; charset=utf-8";

                    if (path == "manifest.json") { resName = "manifest.json"; contentType = "application/json; charset=utf-8"; }
                    else if (path == "icon.svg") { resName = "icon.svg"; contentType = "image/svg+xml"; }
                    else if (path == "sw.js") { resName = "sw.js"; contentType = "application/javascript; charset=utf-8"; }

                    byte[] data = GetResourceBytes(resName) ?? GetResourceBytes("app.html");
                    if (data != null)
                    {
                        ctx.Response.Headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
                        ctx.Response.ContentType = contentType;
                        ctx.Response.ContentLength64 = data.Length;
                        ctx.Response.StatusCode = 200;
                        ctx.Response.OutputStream.Write(data, 0, data.Length);
                    }
                    else
                    {
                        ctx.Response.StatusCode = 404;
                    }
                    ctx.Response.OutputStream.Close();
                }
                catch
                {
                    if (listener == null || !listener.IsListening) break;
                }
            }
        }

        public static Process OpenAppWindow(string url)
        {
            string[] candidates = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe")
            };

            foreach (string exe in candidates)
            {
                if (File.Exists(exe))
                {
                    ProcessStartInfo psi = new ProcessStartInfo
                    {
                        FileName = exe,
                        Arguments = "--app=" + url + " --window-size=900,920",
                        UseShellExecute = false
                    };
                    return Process.Start(psi);
                }
            }

            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            return null;
        }
    }
}
'@

$appCsPath = Join-Path $env:TEMP "TodoApp.cs"
[System.IO.File]::WriteAllText($appCsPath, $appCs, $utf8Bom)

$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$tempTodoAppExe = Join-Path $env:TEMP "TodoApp.exe"

& $csc /nologo /utf8output /target:winexe /out:"$tempTodoAppExe" /win32icon:"$icoPath" `
  /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll `
  /resource:"$appHtmlPath,app.html" `
  /resource:"$manifestPath,manifest.json" `
  /resource:"$iconSvgPath,icon.svg" `
  /resource:"$swJsPath,sw.js" `
  /resource:"$icoPath,app.ico" `
  "$appCsPath"

$setupCs = @'
using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Diagnostics;
using System.Windows.Forms;

namespace TodoSetup
{
    public class SetupForm : Form
    {
        private TextBox txtPath;
        private CheckBox chkDesktop;
        private CheckBox chkStartMenu;
        private CheckBox chkRunNow;
        private Button btnInstall;
        private ProgressBar progressBar;

        public SetupForm()
        {
            this.Text = "\uC624\uB298\uC758 \uD560 \uC77C v1.2.0 \uC124\uCE58 \uB9C8\uBC95\uC0AC";
            this.Size = new Size(480, 360);
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.White;
            this.Font = new Font("Malgun Gothic", 9.5f);

            Panel header = new Panel { Dock = DockStyle.Top, Height = 72, BackColor = Color.FromArgb(79, 70, 229) };
            Label title = new Label
            {
                Text = "\uC624\uB298\uC758 \uD560 \uC77C (Smart Todo App) \uC124\uCE58",
                ForeColor = Color.White,
                Font = new Font("Malgun Gothic", 13f, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(20, 14)
            };
            Label sub = new Label
            {
                Text = "\uC815\uC911\uC559 \uC54C\uB78C \uD31D\uC5C5 \u00B7 \uCC3D \uB2EB\uC544\uB3C4 \uBC31\uADF8\uB77C\uC6B4\uB4DC \uC54C\uB78C \u00B7 \uB2E4\uD06C\uBAA8\uB4DC \u00B7 \uC5D1\uC140\uC800\uC7A5",
                ForeColor = Color.FromArgb(224, 231, 255),
                Font = new Font("Malgun Gothic", 9f),
                AutoSize = true,
                Location = new Point(22, 42)
            };
            header.Controls.Add(title);
            header.Controls.Add(sub);
            this.Controls.Add(header);

            Label lblDir = new Label { Text = "\uC124\uCE58 \uD3F4\uB354 \uACBD\uB85C:", Location = new Point(24, 90), AutoSize = true };
            txtPath = new TextBox
            {
                Text = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TodoReactApp"),
                Location = new Point(24, 114),
                Width = 330
            };
            Button btnBrowse = new Button { Text = "\uCC3E\uC544\uBCF4\uAE30...", Location = new Point(362, 112), Width = 80, Height = 26 };
            btnBrowse.Click += (s, e) =>
            {
                using (FolderBrowserDialog fbd = new FolderBrowserDialog())
                {
                    if (fbd.ShowDialog() == DialogResult.OK)
                        txtPath.Text = Path.Combine(fbd.SelectedPath, "TodoReactApp");
                }
            };

            chkDesktop = new CheckBox { Text = "\uBC14\uD0D5\uD654\uBA74\uC5D0 [\uC624\uB298\uC758 \uD560 \uC77C] \uBC14\uB85C\uAC00\uAE30 \uC544\uC774\uCF58 \uB9CC\uB4E4\uAE30", Checked = true, Location = new Point(24, 154), AutoSize = true };
            chkStartMenu = new CheckBox { Text = "\uC2DC\uC791 \uBA54\uB274 \uD504\uB85C\uADF8\uB7A8 \uD3F4\uB354\uC5D0 \uBC14\uB85C\uAC00\uAE30 \uB4F1\uB85D", Checked = true, Location = new Point(24, 182), AutoSize = true };
            chkRunNow = new CheckBox { Text = "\uC124\uCE58 \uC644\uB8CC \uD6C4 \uBC14\uB85C [\uC624\uB298\uC758 \uD560 \uC77C] \uC2E4\uD589\uD558\uAE30", Checked = true, Location = new Point(24, 210), AutoSize = true };

            progressBar = new ProgressBar { Location = new Point(24, 244), Width = 418, Height = 18, Visible = false };

            btnInstall = new Button
            {
                Text = "\uC124\uCE58 \uC2DC\uC791",
                Location = new Point(240, 274),
                Width = 110,
                Height = 34,
                BackColor = Color.FromArgb(79, 70, 229),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            btnInstall.FlatAppearance.BorderSize = 0;
            btnInstall.Click += OnInstallClick;

            Button btnCancel = new Button { Text = "\uB2EB\uAE30", Location = new Point(358, 274), Width = 84, Height = 34 };
            btnCancel.Click += (s, e) => this.Close();

            this.Controls.AddRange(new Control[] { lblDir, txtPath, btnBrowse, chkDesktop, chkStartMenu, chkRunNow, progressBar, btnInstall, btnCancel });
        }

        private void OnInstallClick(object sender, EventArgs e)
        {
            try
            {
                btnInstall.Enabled = false;
                progressBar.Visible = true;
                progressBar.Value = 20;

                string appFileName = "\uC624\uB298\uC758 \uD560 \uC77C.exe";
                foreach (Process p in Process.GetProcessesByName("\uC624\uB298\uC758 \uD560 \uC77C"))
                {
                    try { p.Kill(); p.WaitForExit(2000); } catch { }
                }

                string installDir = txtPath.Text.Trim();
                if (!Directory.Exists(installDir))
                    Directory.CreateDirectory(installDir);

                string targetExe = Path.Combine(installDir, appFileName);
                string targetIco = Path.Combine(installDir, "app.ico");

                ExtractResource("TodoApp.exe", targetExe);
                ExtractResource("app.ico", targetIco);
                progressBar.Value = 70;

                string lnkName = "\uC624\uB298\uC758 \uD560 \uC77C.lnk";
                if (chkDesktop.Checked)
                {
                    string desktopLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), lnkName);
                    CreateShortcut(desktopLink, targetExe, installDir, targetIco);
                }

                if (chkStartMenu.Checked)
                {
                    string startMenuLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), lnkName);
                    CreateShortcut(startMenuLink, targetExe, installDir, targetIco);
                }

                progressBar.Value = 100;
                MessageBox.Show("\uC624\uB298\uC758 \uD560 \uC77C \uC124\uCE58\uAC00 \uC644\uB8CC\uB418\uC5C8\uC2B5\uB2C8\uB2E4!\n(\uCC3D\uC744 \uB2EB\uC544\uB3C4 \uBC31\uADF8\uB77C\uC6B4\uB4DC\uC5D0\uC11C \uC815\uC911\uC559 \uC54C\uB78C\uCC3D\uC774 \uC791\uB3D9\uD569\uB2C8\uB2E4.)", "\uC124\uCE58 \uC644\uB8CC", MessageBoxButtons.OK, MessageBoxIcon.Information);

                if (chkRunNow.Checked && File.Exists(targetExe))
                {
                    Process.Start(new ProcessStartInfo(targetExe) { WorkingDirectory = installDir, UseShellExecute = true });
                }

                this.Close();
            }
            catch (Exception ex)
            {
                MessageBox.Show("\uC124\uCE58 \uC911 \uC624\uB958\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4:\n" + ex.Message, "\uC624\uB958", MessageBoxButtons.OK, MessageBoxIcon.Error);
                btnInstall.Enabled = true;
            }
        }

        private void ExtractResource(string resName, string outPath)
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream s = asm.GetManifestResourceStream(resName))
            using (FileStream fs = new FileStream(outPath, FileMode.Create, FileAccess.Write))
            {
                s.CopyTo(fs);
            }
        }

        private void CreateShortcut(string shortcutPath, string targetExe, string workDir, string iconPath)
        {
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            dynamic shell = Activator.CreateInstance(shellType);
            dynamic shortcut = shell.CreateShortcut(shortcutPath);
            shortcut.TargetPath = targetExe;
            shortcut.WorkingDirectory = workDir;
            shortcut.IconLocation = iconPath;
            shortcut.Description = "\uC624\uB298\uC758 \uD560 \uC77C - \uC2A4\uB9C8\uD2B8 \uD560 \uC77C \uAD00\uB9AC";
            shortcut.Save();
        }

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm());
        }
    }
}
'@

$setupCsPath = Join-Path $env:TEMP "TodoSetup.cs"
[System.IO.File]::WriteAllText($setupCsPath, $setupCs, $utf8Bom)

$tempSetupExe = Join-Path $env:TEMP "TodoSetup.exe"

& $csc /nologo /utf8output /target:winexe /out:"$tempSetupExe" /win32icon:"$icoPath" `
  /resource:"$tempTodoAppExe,TodoApp.exe" `
  /resource:"$icoPath,app.ico" `
  /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:Microsoft.CSharp.dll `
  "$setupCsPath"

$appFileName = [char]0xC624 + [char]0xB298 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + ".exe"
$setupFileName = [char]0xC624 + [char]0xB298 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + "_" + [char]0xC124 + [char]0xCE58 + [char]0xD504 + [char]0xB85C + [char]0xADF8 + [char]0xB7A8 + "(Setup).exe"

$releaseDir = Join-Path $workDir "release"
if (!(Test-Path $releaseDir)) { New-Item -ItemType Directory -Path $releaseDir | Out-Null }

function Copy-SafeExe($src, $dest) {
    try {
        Copy-Item -Path $src -Destination $dest -Force
    } catch {
        $oldBackup = Join-Path $releaseDir (".old_todo_" + [Guid]::NewGuid().ToString("N").Substring(0, 8) + ".bak")
        Move-Item -Path $dest -Destination $oldBackup -Force
        Copy-Item -Path $src -Destination $dest -Force
        try { Remove-Item -Path $oldBackup -Force -ErrorAction SilentlyContinue } catch {}
    }
}

Get-ChildItem -Path $workDir -Filter "*.old_*" -ErrorAction SilentlyContinue | ForEach-Object {
    $tmpTarget = Join-Path $releaseDir (".old_todo_" + [Guid]::NewGuid().ToString("N").Substring(0, 8) + ".bak")
    try { Move-Item -Path $_.FullName -Destination $tmpTarget -Force } catch {}
}

Copy-SafeExe $tempTodoAppExe (Join-Path $workDir $appFileName)
Copy-SafeExe $tempSetupExe (Join-Path $workDir $setupFileName)
Copy-SafeExe $tempTodoAppExe (Join-Path $releaseDir $appFileName)
Copy-SafeExe $tempSetupExe (Join-Path $releaseDir $setupFileName)

Write-Output "BUILD_SUCCESS"

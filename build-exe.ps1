[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$utf8Bom = New-Object System.Text.UTF8Encoding($true)

$workDir = $PSScriptRoot
$jsxRaw = [System.IO.File]::ReadAllText((Join-Path $workDir "src\App.jsx"), [System.Text.Encoding]::UTF8)
$jsxBody = $jsxRaw.Replace("import React, { useState, useEffect, useMemo, useRef } from 'react';", "const { useState, useEffect, useMemo, useRef } = React;").Replace("export default function App()", "function App()")
$prevRaw = [System.IO.File]::ReadAllText((Join-Path $workDir "preview.html"), [System.Text.Encoding]::UTF8)
$babelMarker = '<script type="text/babel">'
$markerIdx = $prevRaw.IndexOf($babelMarker)
if ($markerIdx -ge 0) {
    $prevHead = $prevRaw.Substring(0, $markerIdx + $babelMarker.Length)
    $prevTail = "`r`n`r`nconst root = ReactDOM.createRoot(document.getElementById('root'));`r`nroot.render(<App />);`r`n    </script>`r`n  </body>`r`n</html>"
    $syncedPreview = $prevHead + "`r`n" + $jsxBody + $prevTail
    [System.IO.File]::WriteAllText((Join-Path $workDir "preview.html"), $syncedPreview, $utf8Bom)
}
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
        public string repeatType { get; set; }
        public int repeatDay { get; set; }
        public string repeatStartDate { get; set; }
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

    public class DesktopWidgetForm : Form
    {
        private Panel scrollPanel;
        private Label lblSummary;
        private CheckBox chkTopMost;
        private CheckBox chkAutoScroll;
        private System.Windows.Forms.Timer scrollTimer;
        private int waitTicks = 0;
        private int secOverdueY = 0;
        private int secTodayY = 0;
        private int secTomorrowY = 0;

        public DesktopWidgetForm()
        {
            this.Text = "\uD83D\uDCCC \uC0C1\uD601\uC774\uC758 \uD560 \uC77C \uC704\uC82F (\uAE30\uD55C\uC9C0\uB0A8 \u2192 \uC624\uB298 \u2192 \uB0B4\uC77C)";
            this.Size = new Size(390, 620);
            this.MinimumSize = new Size(340, 420);
            this.FormBorderStyle = FormBorderStyle.SizableToolWindow;
            this.StartPosition = FormStartPosition.Manual;
            Rectangle wa = Screen.PrimaryScreen.WorkingArea;
            this.Location = new Point(Math.Max(20, wa.Right - 410), Math.Max(20, wa.Top + 40));
            this.TopMost = true;
            this.BackColor = Color.FromArgb(248, 250, 252);
            this.Font = new Font("Malgun Gothic", 9f);

            Icon appIcon = Program.LoadEmbeddedIcon();
            if (appIcon != null) this.Icon = appIcon;

            Panel topBar = new Panel
            {
                Dock = DockStyle.Top,
                Height = 112,
                BackColor = Color.FromArgb(30, 41, 59),
                Padding = new Padding(10)
            };

            Label lblTitle = new Label
            {
                Text = "\uD83D\uDCCC \uD560 \uC77C \uC2A4\uD06C\uB864 \uC704\uC82F",
                ForeColor = Color.White,
                Font = new Font("Malgun Gothic", 11.5f, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(12, 10)
            };

            Button btnOpenMain = new Button
            {
                Text = "\uD83D\uDCC2 \uC804\uCCB4\uCC3D \uC5F4\uAE30",
                Size = new Size(96, 26),
                Location = new Point(264, 8),
                BackColor = Color.FromArgb(79, 70, 229),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Malgun Gothic", 8.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnOpenMain.FlatAppearance.BorderSize = 0;
            btnOpenMain.Click += (s, e) => Program.OpenAppWindow("http://localhost:" + Program.Port + "/");

            lblSummary = new Label
            {
                Text = "\uAE30\uD55C\uC9C0\uB0A8 0 \u00B7 \uC624\uB298\uD560\uC77C 0 \u00B7 \uB0B4\uC77C\uD560\uC77C 0",
                ForeColor = Color.FromArgb(199, 210, 254),
                Font = new Font("Malgun Gothic", 8.5f, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(12, 38)
            };

            chkTopMost = new CheckBox
            {
                Text = "\uD83D\uDCCC \uD56D\uC0C1 \uC704",
                ForeColor = Color.White,
                Font = new Font("Malgun Gothic", 8.5f, FontStyle.Bold),
                Checked = true,
                AutoSize = true,
                Location = new Point(12, 62)
            };
            chkTopMost.CheckedChanged += (s, e) => { this.TopMost = chkTopMost.Checked; };

            chkAutoScroll = new CheckBox
            {
                Text = "\uD83D\uDD04 \uC704\u2192\uC544\uB798 \uC790\uB3D9\uC2A4\uD06C\uB864",
                ForeColor = Color.FromArgb(167, 243, 208),
                Font = new Font("Malgun Gothic", 8.5f, FontStyle.Bold),
                Checked = true,
                AutoSize = true,
                Location = new Point(104, 62)
            };

            Button btnJumpOverdue = new Button
            {
                Text = "1.\uAE30\uD55C\uC9C0\uB0A8",
                Size = new Size(76, 22),
                Location = new Point(12, 85),
                BackColor = Color.FromArgb(220, 38, 38),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Malgun Gothic", 8f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnJumpOverdue.FlatAppearance.BorderSize = 0;
            btnJumpOverdue.Click += (s, e) => ScrollToY(secOverdueY);

            Button btnJumpToday = new Button
            {
                Text = "2.\uC624\uB298\uD560\uC77C",
                Size = new Size(76, 22),
                Location = new Point(94, 85),
                BackColor = Color.FromArgb(79, 70, 229),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Malgun Gothic", 8f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnJumpToday.FlatAppearance.BorderSize = 0;
            btnJumpToday.Click += (s, e) => ScrollToY(secTodayY);

            Button btnJumpTomorrow = new Button
            {
                Text = "3.\uB0B4\uC77C\uD560\uC77C",
                Size = new Size(76, 22),
                Location = new Point(176, 85),
                BackColor = Color.FromArgb(5, 150, 105),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Malgun Gothic", 8f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnJumpTomorrow.FlatAppearance.BorderSize = 0;
            btnJumpTomorrow.Click += (s, e) => ScrollToY(secTomorrowY);

            Button btnTop = new Button
            {
                Text = "\u25B2\uB9E8\uC704",
                Size = new Size(50, 22),
                Location = new Point(258, 85),
                BackColor = Color.FromArgb(51, 65, 85),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Malgun Gothic", 7.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnTop.FlatAppearance.BorderSize = 0;
            btnTop.Click += (s, e) => ScrollToY(0);

            Button btnBottom = new Button
            {
                Text = "\u25BC\uC544\uB798",
                Size = new Size(50, 22),
                Location = new Point(312, 85),
                BackColor = Color.FromArgb(51, 65, 85),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Malgun Gothic", 7.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnBottom.FlatAppearance.BorderSize = 0;
            btnBottom.Click += (s, e) => ScrollToY(99999);

            topBar.Controls.AddRange(new Control[] {
                lblTitle, btnOpenMain, lblSummary, chkTopMost, chkAutoScroll,
                btnJumpOverdue, btnJumpToday, btnJumpTomorrow, btnTop, btnBottom
            });

            scrollPanel = new Panel
            {
                Dock = DockStyle.Fill,
                AutoScroll = true,
                BackColor = Color.FromArgb(241, 245, 249),
                Padding = new Padding(10)
            };

            this.Controls.Add(scrollPanel);
            this.Controls.Add(topBar);

            scrollTimer = new System.Windows.Forms.Timer { Interval = 65 };
            scrollTimer.Tick += OnScrollTimerTick;
            scrollTimer.Start();

            this.FormClosing += (s, e) =>
            {
                if (e.CloseReason == CloseReason.UserClosing)
                {
                    e.Cancel = true;
                    this.Hide();
                }
            };

            this.Resize += (s, e) => RebuildTodoCards();
            RebuildTodoCards();
        }

        private void ScrollToY(int targetY)
        {
            try
            {
                if (!scrollPanel.VerticalScroll.Visible) return;
                int max = scrollPanel.VerticalScroll.Maximum - scrollPanel.VerticalScroll.LargeChange + 1;
                if (max < 0) max = 0;
                int next = Math.Max(0, Math.Min(max, targetY));
                scrollPanel.VerticalScroll.Value = next;
                scrollPanel.PerformLayout();
                waitTicks = 25;
            }
            catch { }
        }

        private void OnScrollTimerTick(object sender, EventArgs e)
        {
            try
            {
                if (!this.Visible || !chkAutoScroll.Checked) return;
                if (!scrollPanel.VerticalScroll.Visible) return;

                Rectangle screenRect = scrollPanel.RectangleToScreen(scrollPanel.ClientRectangle);
                if (screenRect.Contains(Cursor.Position)) return;

                if (waitTicks > 0)
                {
                    waitTicks--;
                    return;
                }

                int cur = scrollPanel.VerticalScroll.Value;
                int max = scrollPanel.VerticalScroll.Maximum - scrollPanel.VerticalScroll.LargeChange + 1;
                if (max <= 4) return;

                if (cur >= max - 2)
                {
                    scrollPanel.VerticalScroll.Value = 0;
                    scrollPanel.PerformLayout();
                    waitTicks = 30;
                }
                else
                {
                    int next = Math.Min(max, cur + 2);
                    scrollPanel.VerticalScroll.Value = next;
                    scrollPanel.PerformLayout();
                    if (next >= max - 2) waitTicks = 28;
                }
            }
            catch { }
        }

        public void RebuildTodoCards()
        {
            if (this.InvokeRequired)
            {
                this.BeginInvoke(new Action(RebuildTodoCards));
                return;
            }

            int savedScroll = 0;
            try { savedScroll = scrollPanel.VerticalScroll.Value; } catch { }

            scrollPanel.SuspendLayout();
            scrollPanel.Controls.Clear();

            AppStateData state = Program.GetCurrentState();
            List<TodoItem> all = (state != null && state.todos != null) ? state.todos : new List<TodoItem>();

            DateTime now = DateTime.Now;
            string todayStr = now.ToString("yyyy-MM-dd");
            DateTime tmr = now.AddDays(1);
            string tomorrowStr = tmr.ToString("yyyy-MM-dd");

            List<TodoItem> overdueList = new List<TodoItem>();
            HashSet<string> overdueIds = new HashSet<string>();
            foreach (TodoItem t in all)
            {
                if (t == null) continue;
                if (!t.completed && !string.IsNullOrEmpty(t.dueDate) && string.CompareOrdinal(t.dueDate, todayStr) < 0)
                {
                    overdueList.Add(t);
                    if (!string.IsNullOrEmpty(t.id)) overdueIds.Add(t.id);
                }
            }

            List<TodoItem> todayList = new List<TodoItem>();
            List<TodoItem> tomorrowList = new List<TodoItem>();
            foreach (TodoItem t in all)
            {
                if (t == null) continue;
                if (!string.IsNullOrEmpty(t.id) && overdueIds.Contains(t.id)) continue;
                if (Program.DoesTodoApplyOnDate(t, now, todayStr))
                    todayList.Add(t);
                if (Program.DoesTodoApplyOnDate(t, tmr, tomorrowStr))
                    tomorrowList.Add(t);
            }

            lblSummary.Text = string.Format(
                "\uD83D\uDEA8 \uAE30\uD55C\uC9C0\uB0A8 {0}\uAC74  \u2192  \uD83D\uDD25 \uC624\uB298\uD560\uC77C {1}\uAC74  \u2192  \uD83D\uDCC5 \uB0B4\uC77C\uD560\uC77C {2}\uAC74",
                overdueList.Count, todayList.Count, tomorrowList.Count
            );

            int cardWidth = Math.Max(260, scrollPanel.ClientSize.Width - 28);
            int curY = 8;

            secOverdueY = Math.Max(0, curY - 6);
            curY = AddSectionBlock(
                "\uD83D\uDEA8 1. \uAE30\uD55C \uC9C0\uB0A8 (" + overdueList.Count + "\uAC74)",
                Color.FromArgb(220, 38, 38),
                overdueList,
                "\uAE30\uD55C\uC774 \uC9C0\uB09C \uBBF8\uC644\uB8CC \uD560 \uC77C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.",
                cardWidth,
                curY
            );

            secTodayY = Math.Max(0, curY - 6);
            curY = AddSectionBlock(
                "\uD83D\uDD25 2. \uC624\uB298 \uD560 \uC77C (" + todayStr + ") (" + todayList.Count + "\uAC74)",
                Color.FromArgb(79, 70, 229),
                todayList,
                "\uC624\uB298 \uC608\uC815\uB41C \uD560 \uC77C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.",
                cardWidth,
                curY
            );

            secTomorrowY = Math.Max(0, curY - 6);
            curY = AddSectionBlock(
                "\uD83D\uDCC5 3. \uB0B4\uC77C \uD560 \uC77C (" + tomorrowStr + ") (" + tomorrowList.Count + "\uAC74)",
                Color.FromArgb(5, 150, 105),
                tomorrowList,
                "\uB0B4\uC77C \uC608\uC815\uB41C \uD560 \uC77C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.",
                cardWidth,
                curY
            );

            Label bottomSpacer = new Label
            {
                Text = "\u25B2 \uAE30\uD55C\uC9C0\uB0A8 \u00B7 \uC624\uB298\uD560\uC77C \u00B7 \uB0B4\uC77C\uD560\uC77C \uBAA9\uB85D \uB05D \u25B2",
                ForeColor = Color.FromArgb(148, 163, 184),
                Font = new Font("Malgun Gothic", 8f, FontStyle.Bold),
                TextAlign = ContentAlignment.MiddleCenter,
                Location = new Point(10, curY + 8),
                Size = new Size(cardWidth, 40)
            };
            scrollPanel.Controls.Add(bottomSpacer);

            scrollPanel.ResumeLayout();
            try
            {
                if (savedScroll > 0 && savedScroll <= scrollPanel.VerticalScroll.Maximum)
                {
                    scrollPanel.VerticalScroll.Value = savedScroll;
                    scrollPanel.PerformLayout();
                }
            }
            catch { }
        }

        private int AddSectionBlock(string bannerTitle, Color bannerColor, List<TodoItem> items, string emptyText, int width, int startY)
        {
            Panel banner = new Panel
            {
                Location = new Point(10, startY),
                Size = new Size(width, 32),
                BackColor = bannerColor
            };
            Label lblBanner = new Label
            {
                Text = bannerTitle,
                ForeColor = Color.White,
                Font = new Font("Malgun Gothic", 9.5f, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(10, 7)
            };
            banner.Controls.Add(lblBanner);
            scrollPanel.Controls.Add(banner);
            startY += 38;

            if (items == null || items.Count == 0)
            {
                Label lblEmpty = new Label
                {
                    Text = emptyText,
                    ForeColor = Color.FromArgb(100, 116, 139),
                    BackColor = Color.White,
                    BorderStyle = BorderStyle.FixedSingle,
                    TextAlign = ContentAlignment.MiddleCenter,
                    Location = new Point(10, startY),
                    Size = new Size(width, 38)
                };
                scrollPanel.Controls.Add(lblEmpty);
                return startY + 48;
            }

            foreach (TodoItem item in items)
            {
                TodoItem captured = item;
                bool hasMemo = !string.IsNullOrEmpty(captured.memo);
                int cardH = hasMemo ? 76 : 56;

                Panel card = new Panel
                {
                    Location = new Point(10, startY),
                    Size = new Size(width, cardH),
                    BackColor = captured.completed ? Color.FromArgb(248, 250, 252) : Color.White,
                    BorderStyle = BorderStyle.FixedSingle
                };

                Panel leftStripe = new Panel
                {
                    Dock = DockStyle.Left,
                    Width = 5,
                    BackColor = bannerColor
                };
                card.Controls.Add(leftStripe);

                CheckBox chk = new CheckBox
                {
                    Checked = captured.completed,
                    Location = new Point(13, 11),
                    Size = new Size(18, 18),
                    Cursor = Cursors.Hand
                };
                chk.CheckedChanged += (s, e) =>
                {
                    Program.ToggleTodoCompleted(captured.id, chk.Checked);
                };
                card.Controls.Add(chk);

                Font titleFont = captured.completed
                    ? new Font("Malgun Gothic", 9.5f, FontStyle.Strikeout)
                    : new Font("Malgun Gothic", 9.5f, FontStyle.Bold);

                Label lblItemTitle = new Label
                {
                    Text = captured.title,
                    ForeColor = captured.completed ? Color.FromArgb(148, 163, 184) : Color.FromArgb(15, 23, 42),
                    Font = titleFont,
                    Location = new Point(34, 8),
                    Size = new Size(width - 44, 20),
                    AutoEllipsis = true,
                    Cursor = Cursors.Hand
                };
                lblItemTitle.Click += (s, e) => Program.OpenAppWindow("http://localhost:" + Program.Port + "/");
                card.Controls.Add(lblItemTitle);

                string catKr = "\uC5C5\uBB34";
                if (captured.category == "personal") catKr = "\uAC1C\uC778";
                else if (captured.category == "study") catKr = "\uACF5\uBD80";
                else if (captured.category == "health") catKr = "\uC6B4\uB3D9/\uAC74\uAC15";

                string priKr = "\uBCF4\uD1B5";
                if (captured.priority == "high") priKr = "\uB192\uC74C";
                else if (captured.priority == "low") priKr = "\uB0AE\uC74C";

                string meta = "[" + catKr + "] \uC6B0\uC120\uC21C\uC704:" + priKr;
                if (!string.IsNullOrEmpty(captured.dueDate)) meta += " \u00B7 \uD83D\uDCC5 " + captured.dueDate;
                if (!string.IsNullOrEmpty(captured.reminderTime)) meta += " \u00B7 \u23F0 " + captured.reminderTime;

                Label lblMeta = new Label
                {
                    Text = meta,
                    ForeColor = Color.FromArgb(100, 116, 139),
                    Font = new Font("Malgun Gothic", 8f),
                    Location = new Point(34, 30),
                    Size = new Size(width - 44, 16),
                    AutoEllipsis = true
                };
                card.Controls.Add(lblMeta);

                if (hasMemo)
                {
                    Label lblMemo = new Label
                    {
                        Text = "\uD83D\uDCDD " + captured.memo.Replace("\r", " ").Replace("\n", " "),
                        ForeColor = Color.FromArgb(71, 85, 105),
                        Font = new Font("Malgun Gothic", 8f),
                        Location = new Point(34, 49),
                        Size = new Size(width - 44, 18),
                        AutoEllipsis = true
                    };
                    card.Controls.Add(lblMemo);
                }

                scrollPanel.Controls.Add(card);
                startY += cardH + 6;
            }

            return startY + 8;
        }
    }

    public class TrayAppContext : ApplicationContext
    {
        private NotifyIcon trayIcon;
        private System.Windows.Forms.Timer alarmTimer;
        private Control invoker;
        private HashSet<string> notifiedKeys = new HashSet<string>();

        public TrayAppContext(bool startMinimized, bool startWidgetOnly = false)
        {
            invoker = new Control();
            invoker.CreateControl();
            Program.UiInvoker = invoker;

            Icon ico = Program.LoadEmbeddedIcon() ?? SystemIcons.Application;

            ContextMenuStrip menu = new ContextMenuStrip();
            ToolStripMenuItem openItem = new ToolStripMenuItem("\uD83D\uDCC2 \uC0C1\uD601\uC774\uC758 \uD560 \uC77C \uC5F4\uAE30");
            openItem.Font = new Font(menu.Font, FontStyle.Bold);
            openItem.Click += (s, e) => Program.OpenAppWindow("http://localhost:" + Program.Port + "/");

            ToolStripMenuItem widgetItem = new ToolStripMenuItem("\uD83D\uDCCC \uBC14\uD0D5\uD654\uBA74 \uD560 \uC77C \uC704\uC82F \uC5F4\uAE30 (\uAE30\uD55C\uC9C0\uB0A8 \u2192 \uC624\uB298 \u2192 \uB0B4\uC77C)");
            widgetItem.Font = new Font(menu.Font, FontStyle.Bold);
            widgetItem.Click += (s, e) => Program.ShowDesktopWidgetOnUiThread();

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
            menu.Items.Add(widgetItem);
            menu.Items.Add(testAlarmItem);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(startupItem);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(exitItem);

            trayIcon = new NotifyIcon
            {
                Icon = ico,
                Text = "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C (\uCC3D\uC744 \uB2EB\uC544\uB3C4 \uBC31\uADF8\uB77C\uC6B4\uB4DC \uC54C\uB78C \uC791\uB3D9 \uC911)",
                ContextMenuStrip = menu,
                Visible = true
            };
            trayIcon.DoubleClick += (s, e) => Program.OpenAppWindow("http://localhost:" + Program.Port + "/");

            alarmTimer = new System.Windows.Forms.Timer { Interval = 5000 };
            alarmTimer.Tick += (s, e) => CheckScheduledAlarms();
            alarmTimer.Start();

            if (startWidgetOnly)
            {
                Program.ShowDesktopWidgetOnUiThread();
            }
            else if (!startMinimized)
            {
                Program.OpenAppWindow("http://localhost:" + Program.Port + "/");
                Program.ShowDesktopWidgetOnUiThread();
            }
        }

        private bool DoesTodoApplyToday(TodoItem todo, DateTime now, string nowDate)
        {
            string rType = string.IsNullOrEmpty(todo.repeatType) ? "none" : todo.repeatType;
            string itemDate = string.IsNullOrEmpty(todo.dueDate) ? nowDate : todo.dueDate;
            string startStr = string.IsNullOrEmpty(todo.repeatStartDate) ? itemDate : todo.repeatStartDate;

            if (rType == "none") return itemDate == nowDate;
            if (rType == "daily") return string.CompareOrdinal(nowDate, startStr) >= 0;
            if (rType == "until_date")
            {
                return string.CompareOrdinal(nowDate, startStr) >= 0 && string.CompareOrdinal(nowDate, itemDate) <= 0;
            }
            if (rType == "weekly")
            {
                if (string.CompareOrdinal(nowDate, startStr) < 0) return false;
                return (int)now.DayOfWeek == todo.repeatDay;
            }
            if (rType == "weekdays")
            {
                if (string.CompareOrdinal(nowDate, startStr) < 0) return false;
                int dow = (int)now.DayOfWeek;
                return dow >= 1 && dow <= 5;
            }
            if (rType == "monthly")
            {
                if (string.CompareOrdinal(nowDate, startStr) < 0) return false;
                if (itemDate.Length >= 10 && nowDate.Length >= 10)
                    return nowDate.Substring(8, 2) == itemDate.Substring(8, 2);
                return false;
            }
            return itemDate == nowDate;
        }

        private void CheckScheduledAlarms()
        {
            try
            {
                AppStateData state = Program.GetCurrentState();
                if (state == null || !state.notifyEnabled || state.todos == null) return;

                DateTime now = DateTime.Now;
                string nowDate = now.ToString("yyyy-MM-dd");
                string nowTime = now.ToString("HH:mm");

                foreach (TodoItem todo in state.todos)
                {
                    if (todo == null || todo.completed || string.IsNullOrEmpty(todo.reminderTime))
                        continue;

                    if (DoesTodoApplyToday(todo, now, nowDate) && todo.reminderTime == nowTime)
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
            get { return Path.Combine(DataDir, "port.txt"); }
        }

        private static void EnsureUninstallRegistered()
        {
            try
            {
                string myPath = Application.ExecutablePath;
                string localAppDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TodoReactApp");
                if (myPath.StartsWith(localAppDir, StringComparison.OrdinalIgnoreCase))
                {
                    using (RegistryKey uninstKey = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\SanghyukTodoApp"))
                    {
                        if (uninstKey != null)
                        {
                            uninstKey.SetValue("DisplayName", "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C v2.0");
                            uninstKey.SetValue("DisplayVersion", "2.0.0");
                            uninstKey.SetValue("Publisher", "\uC0C1\uD601");
                            uninstKey.SetValue("DisplayIcon", myPath + ",0");
                            uninstKey.SetValue("InstallLocation", localAppDir);
                            uninstKey.SetValue("UninstallString", "\"" + myPath + "\" --uninstall");
                            uninstKey.SetValue("QuietUninstallString", "\"" + myPath + "\" --uninstall --quiet");
                            uninstKey.SetValue("EstimatedSize", 5000);
                            uninstKey.SetValue("NoModify", 1);
                            uninstKey.SetValue("NoRepair", 1);
                        }
                    }
                }
            }
            catch { }
        }

        private static void RunUninstaller(bool quiet)
        {
            if (!quiet)
            {
                DialogResult dr = MessageBox.Show(
                    "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C v2.0 \uD504\uB85C\uADF8\uB7A8\uC744 \uCE44\uD4E8\uD130\uC5D0\uC11C \uC644\uC804\uD788 \uC0AD\uC81C\uD558\uC2DC\uACA0\uC2B5\uB2C8\uB2E4\uAE4C?",
                    "\uD504\uB85C\uADF8\uB7A8 \uC0AD\uC81C (Uninstall)",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question
                );
                if (dr != DialogResult.Yes) return;
            }

            // 1. Terminate all running instances except current process
            try
            {
                int myId = Process.GetCurrentProcess().Id;
                string[] pNames = new string[] {
                    "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C",
                    "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C_\uC704\uC82F",
                    "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774",
                    "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774_\uC704\uC82F",
                    "\uC624\uB298\uC758 \uD560 \uC77C",
                    "\uC624\uB298\uC758 \uD560 \uC77C_\uBC84\uC8042",
                    "TodoApp"
                };
                foreach (string pn in pNames)
                {
                    foreach (Process p in Process.GetProcessesByName(pn))
                    {
                        if (p.Id != myId)
                        {
                            try { p.Kill(); p.WaitForExit(1500); } catch { }
                        }
                    }
                }
            }
            catch { }

            // 2. Remove Run Registry (Startup)
            try
            {
                using (RegistryKey runKey = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", true))
                {
                    if (runKey != null)
                        runKey.DeleteValue("TodoReactApp", false);
                }
            }
            catch { }

            // 3. Remove Uninstall Registry
            try
            {
                Registry.CurrentUser.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\SanghyukTodoApp", false);
            }
            catch { }

            // 4. Remove Desktop Shortcuts
            try
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                string[] deskShortcuts = new string[] {
                    Path.Combine(desktop, "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C.lnk"),
                    Path.Combine(desktop, "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C_\uC704\uC82F.lnk"),
                    Path.Combine(desktop, "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774.lnk"),
                    Path.Combine(desktop, "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774_\uC704\uC82F.lnk"),
                    Path.Combine(desktop, "\uC624\uB298\uC758 \uD560 \uC77C.lnk")
                };
                foreach (string sc in deskShortcuts)
                {
                    try { if (File.Exists(sc)) File.Delete(sc); } catch { }
                }
            }
            catch { }

            // 5. Remove Start Menu Shortcuts
            try
            {
                string programs = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
                string[] progShortcuts = new string[] {
                    Path.Combine(programs, "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C.lnk"),
                    Path.Combine(programs, "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C_\uC704\uC82F.lnk"),
                    Path.Combine(programs, "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C \uD504\uB85C\uADF8\uB7A8 \uC0AD\uC81C.lnk"),
                    Path.Combine(programs, "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774.lnk"),
                    Path.Combine(programs, "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774_\uC704\uC82F.lnk"),
                    Path.Combine(programs, "\uC624\uB298\uC758 \uD560 \uC77C.lnk")
                };
                foreach (string sc in progShortcuts)
                {
                    try { if (File.Exists(sc)) File.Delete(sc); } catch { }
                }
            }
            catch { }

            // 6. Delete directory after self-termination
            try
            {
                string baseDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
                string localAppDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TodoReactApp");

                if (baseDir.Equals(localAppDir, StringComparison.OrdinalIgnoreCase) || baseDir.EndsWith("TodoReactApp", StringComparison.OrdinalIgnoreCase))
                {
                    ProcessStartInfo psi = new ProcessStartInfo
                    {
                        FileName = "cmd.exe",
                        Arguments = "/c ping 127.0.0.1 -n 2 > nul & rd /s /q \"" + baseDir + "\"",
                        WindowStyle = ProcessWindowStyle.Hidden,
                        CreateNoWindow = true,
                        UseShellExecute = false
                    };
                    Process.Start(psi);
                }
                else
                {
                    if (Directory.Exists(localAppDir))
                    {
                        try { Directory.Delete(localAppDir, true); } catch { }
                    }
                }
            }
            catch { }

            if (!quiet)
            {
                MessageBox.Show(
                    "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C v2.0\uC774(\uAC00) \uCE44\uD4E8\uD130\uC5D0\uC11C \uC131\uACF5\uC801\uC73C\uB85C \uC0AD\uC81C\uB418\uC5C8\uC2B5\uB2C8\uB2E4.",
                    "\uC0AD\uC81C \uC644\uB8CC",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
            }
        }

        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            if (args != null && Array.IndexOf(args, "--uninstall") >= 0)
            {
                RunUninstaller(Array.IndexOf(args, "--quiet") >= 0);
                return;
            }

            EnsureUninstallRegistered();

            bool startMinimized = false;
            bool startWidgetOnly = false;
            if (args != null)
            {
                foreach (string a in args)
                {
                    if (a == "--background") startMinimized = true;
                    if (a == "--widget" || a == "--widget-only") startWidgetOnly = true;
                }
            }

            Process currentProc = Process.GetCurrentProcess();
            if (currentProc.ProcessName.Contains("\uC704\uC82F")) // "위젯"
            {
                startWidgetOnly = true;
            }

            // Always terminate any obsolete background instance whose executable was renamed to .bak/.old
            try
            {
                Process current = currentProc;
                string[] knownNames = new string[] {
                    current.ProcessName,
                    "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C",
                    "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C_\uC704\uC82F",
                    "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774",
                    "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774_\uC704\uC82F",
                    "\uC624\uB298\uC758 \uD560 \uC77C",
                    "\uC624\uB298\uC758 \uD560 \uC77C_\uBC84\uC8042"
                };
                foreach (string procName in knownNames)
                {
                    foreach (Process p in Process.GetProcessesByName(procName))
                    {
                        if (p.Id != current.Id)
                        {
                            try
                            {
                                p.Kill();
                                p.WaitForExit(1500);
                            }
                            catch { }
                        }
                    }
                }
            }
            catch { }

            bool createdNew;
            using (Mutex mutex = new Mutex(true, "AntigravityTodoReactAppMutexV26_Sanghyuk", out createdNew))
            {
                if (!createdNew)
                {
                    int activePort = 18080;
                    try
                    {
                        if (File.Exists(PortFilePath))
                            int.TryParse(File.ReadAllText(PortFilePath).Trim(), out activePort);
                    }
                    catch { }

                    try
                    {
                        using (WebClient wc = new WebClient())
                        {
                            wc.UploadString("http://localhost:" + activePort + "/api/open-widget", "POST", "");
                        }
                    }
                    catch { }

                    if (!startWidgetOnly)
                    {
                        OpenAppWindow("http://localhost:" + activePort + "/");
                    }
                    return;
                }

                // Terminate older background instances and clean up .old_* files
                try
                {
                    Process current = currentProc;
                    string[] knownNames = new string[] {
                        current.ProcessName,
                        "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C",
                        "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C_\uC704\uC82F",
                        "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774",
                        "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774_\uC704\uC82F",
                        "\uC624\uB298\uC758 \uD560 \uC77C",
                        "\uC624\uB298\uC758 \uD560 \uC77C_\uBC84\uC8042"
                    };
                    foreach (string procName in knownNames)
                    {
                        foreach (Process p in Process.GetProcessesByName(procName))
                        {
                            if (p.Id != current.Id)
                            {
                                try { p.Kill(); p.WaitForExit(2000); } catch { }
                            }
                        }
                    }
                    string baseDir = AppDomain.CurrentDomain.BaseDirectory;
                    foreach (string oldFile in Directory.GetFiles(baseDir, "*.old_*"))
                    {
                        try { File.Delete(oldFile); } catch { }
                    }
                }
                catch { }

                LoadStateFromDisk();
                SetStartupRegistration(true);

                for (int p = 18080; p < 18100; p++)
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

                Application.Run(new TrayAppContext(startMinimized, startWidgetOnly));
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
                        if (cachedState != null && cachedState.todos != null)
                        {
                            int beforeCount = cachedState.todos.Count;
                            cachedState.todos.RemoveAll(t => t != null && (
                                (!string.IsNullOrEmpty(t.title) && (
                                    t.title.Contains("\uC131\uD61C\uCE58\uACFC") ||
                                    t.title.Contains("\uC0C8\uB85C\uC6B4 \uAE30\uB2A5") ||
                                    t.title.Contains("React") ||
                                    t.title.Contains("\uC8FC\uAC04 \uC5C5\uBB34") ||
                                    t.title.Contains("xptmxm")
                                ))
                            ));
                            if (cachedState.todos.Count != beforeCount)
                            {
                                File.WriteAllText(StateFilePath, serializer.Serialize(cachedState), Encoding.UTF8);
                            }
                        }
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
            RefreshWidgetIfOpen();
        }

        public static void MarkTodoCompleted(string todoId)
        {
            ToggleTodoCompleted(todoId, true);
        }

        public static void ToggleTodoCompleted(string todoId, bool completedVal)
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
                            t.completed = completedVal;
                        }
                    }
                    SaveStateToDisk(cachedState);
                }
            }
        }

        public static bool DoesTodoApplyOnDate(TodoItem todo, DateTime targetObj, string targetDate)
        {
            string rType = string.IsNullOrEmpty(todo.repeatType) ? "none" : todo.repeatType;
            string itemDate = string.IsNullOrEmpty(todo.dueDate) ? "" : todo.dueDate;
            string startStr = string.IsNullOrEmpty(todo.repeatStartDate) ? itemDate : todo.repeatStartDate;

            if (rType == "none") return itemDate == targetDate;
            if (rType == "daily") return string.IsNullOrEmpty(startStr) || string.CompareOrdinal(targetDate, startStr) >= 0;
            if (rType == "until_date")
            {
                bool afterStart = string.IsNullOrEmpty(startStr) || string.CompareOrdinal(targetDate, startStr) >= 0;
                bool beforeEnd = string.IsNullOrEmpty(itemDate) || string.CompareOrdinal(targetDate, itemDate) <= 0;
                return afterStart && beforeEnd;
            }
            if (rType == "weekly")
            {
                if (!string.IsNullOrEmpty(startStr) && string.CompareOrdinal(targetDate, startStr) < 0) return false;
                return (int)targetObj.DayOfWeek == todo.repeatDay;
            }
            if (rType == "weekdays")
            {
                if (!string.IsNullOrEmpty(startStr) && string.CompareOrdinal(targetDate, startStr) < 0) return false;
                int dow = (int)targetObj.DayOfWeek;
                return dow >= 1 && dow <= 5;
            }
            if (rType == "monthly")
            {
                if (!string.IsNullOrEmpty(startStr) && string.CompareOrdinal(targetDate, startStr) < 0) return false;
                if (itemDate.Length >= 10 && targetDate.Length >= 10)
                    return targetDate.Substring(8, 2) == itemDate.Substring(8, 2);
                return false;
            }
            return itemDate == targetDate;
        }

        private static DesktopWidgetForm activeWidgetForm;

        public static void ShowDesktopWidgetOnUiThread()
        {
            if (UiInvoker == null) return;
            UiInvoker.BeginInvoke(new Action(() =>
            {
                try
                {
                    if (activeWidgetForm == null || activeWidgetForm.IsDisposed)
                    {
                        activeWidgetForm = new DesktopWidgetForm();
                    }
                    activeWidgetForm.RebuildTodoCards();
                    activeWidgetForm.Show();
                    activeWidgetForm.BringToFront();
                    activeWidgetForm.Activate();
                }
                catch { }
            }));
        }

        public static void RefreshWidgetIfOpen()
        {
            if (UiInvoker == null) return;
            UiInvoker.BeginInvoke(new Action(() =>
            {
                try
                {
                    if (activeWidgetForm != null && !activeWidgetForm.IsDisposed && activeWidgetForm.Visible)
                    {
                        activeWidgetForm.RebuildTodoCards();
                    }
                }
                catch { }
            }));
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

                    if (path == "api/open-widget" && ctx.Request.HttpMethod == "POST")
                    {
                        ShowDesktopWidgetOnUiThread();

                        byte[] okBytes = Encoding.UTF8.GetBytes("{\"ok\":true}");
                        ctx.Response.ContentType = "application/json; charset=utf-8";
                        ctx.Response.ContentLength64 = okBytes.Length;
                        ctx.Response.StatusCode = 200;
                        ctx.Response.OutputStream.Write(okBytes, 0, okBytes.Length);
                        ctx.Response.OutputStream.Close();
                        continue;
                    }

                    if (path == "api/startup")
                    {
                        if (ctx.Request.HttpMethod == "POST")
                        {
                            try
                            {
                                using (StreamReader sr = new StreamReader(ctx.Request.InputStream, Encoding.UTF8))
                                {
                                    string body = sr.ReadToEnd();
                                    Dictionary<string, object> dict = serializer.Deserialize<Dictionary<string, object>>(body);
                                    if (dict != null && dict.ContainsKey("enabled"))
                                    {
                                        bool en = Convert.ToBoolean(dict["enabled"]);
                                        SetStartupRegistration(en);
                                    }
                                }
                            }
                            catch { }
                        }

                        bool isReg = IsStartupRegistered();
                        string jsonOut = "{\"registered\":" + (isReg ? "true" : "false") + "}";
                        byte[] outBytes = Encoding.UTF8.GetBytes(jsonOut);
                        ctx.Response.ContentType = "application/json; charset=utf-8";
                        ctx.Response.ContentLength64 = outBytes.Length;
                        ctx.Response.StatusCode = 200;
                        ctx.Response.OutputStream.Write(outBytes, 0, outBytes.Length);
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
using Microsoft.Win32;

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
            this.Text = "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C v2.0 \uC124\uCE58 \uB9C8\uBC95\uC0AC";
            this.Size = new Size(480, 360);
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.White;
            this.Font = new Font("Malgun Gothic", 9.5f);

            Panel header = new Panel { Dock = DockStyle.Top, Height = 72, BackColor = Color.FromArgb(79, 70, 229) };
            Label title = new Label
            {
                Text = "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C v2.0 (Smart Todo App) \uC124\uCE58",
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

            chkDesktop = new CheckBox { Text = "\uBC14\uD0D5\uD654\uBA74\uC5D0 [\uC0C1\uD601\uC774\uC758 \uD560 \uC77C] \uBC14\uB85C\uAC00\uAE30 \uC544\uC774\uCF58 \uB9CC\uB4E4\uAE30", Checked = true, Location = new Point(24, 154), AutoSize = true };
            chkStartMenu = new CheckBox { Text = "\uC2DC\uC791 \uBA54\uB274 \uD504\uB85C\uADF8\uB7A8 \uD3F4\uB354\uC5D0 \uBC14\uB85C\uAC00\uAE30 \uB4F1\uB85D", Checked = true, Location = new Point(24, 182), AutoSize = true };
            chkRunNow = new CheckBox { Text = "\uC124\uCE58 \uC644\uB8CC \uD6C4 \uBC14\uB85C [\uC0C1\uD601\uC774\uC758 \uD560 \uC77C] \uC2E4\uD589\uD558\uAE30", Checked = true, Location = new Point(24, 210), AutoSize = true };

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
            InstallInternal(false);
        }

        public void PerformSilentInstall()
        {
            InstallInternal(true);
        }

        private void InstallInternal(bool isSilent)
        {
            try
            {
                if (!isSilent)
                {
                    btnInstall.Enabled = false;
                    progressBar.Visible = true;
                    progressBar.Value = 20;
                }

                string appFileName = "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C.exe";
                string widgetFileName = "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C_\uC704\uC82F.exe";
                string[] killNames = new string[] {
                    "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C",
                    "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C_\uC704\uC82F",
                    "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774",
                    "\uBCF4\uD654\uC758 \uBC25\uBC8C\uC774_\uC704\uC82F",
                    "\uC624\uB298\uC758 \uD560 \uC77C",
                    "\uC624\uB298\uC758 \uD560 \uC77C_\uBC84\uC8042"
                };
                foreach (string kName in killNames)
                {
                    foreach (Process p in Process.GetProcessesByName(kName))
                    {
                        try { p.Kill(); p.WaitForExit(2000); } catch { }
                    }
                }

                string installDir = txtPath.Text.Trim();
                if (!Directory.Exists(installDir))
                    Directory.CreateDirectory(installDir);

                string targetExe = Path.Combine(installDir, appFileName);
                string targetWidgetExe = Path.Combine(installDir, widgetFileName);
                string targetIco = Path.Combine(installDir, "app.ico");

                ExtractResource("TodoApp.exe", targetExe);
                ExtractResource("TodoApp.exe", targetWidgetExe);
                ExtractResource("app.ico", targetIco);
                if (!isSilent) progressBar.Value = 70;

                string lnkName = "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C.lnk";
                string widgetLnkName = "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C_\uC704\uC82F.lnk";
                if (chkDesktop.Checked || isSilent)
                {
                    try
                    {
                        string desktopLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), lnkName);
                        CreateShortcut(desktopLink, targetExe, installDir, targetIco);
                    }
                    catch { }
                    try
                    {
                        string desktopWidgetLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), widgetLnkName);
                        CreateShortcut(desktopWidgetLink, targetWidgetExe, installDir, targetIco);
                    }
                    catch { }
                }

                if (chkStartMenu.Checked || isSilent)
                {
                    try
                    {
                        string startMenuLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), lnkName);
                        CreateShortcut(startMenuLink, targetExe, installDir, targetIco);
                    }
                    catch { }
                    try
                    {
                        string startMenuWidgetLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), widgetLnkName);
                        CreateShortcut(startMenuWidgetLink, targetWidgetExe, installDir, targetIco);
                    }
                    catch { }
                    try
                    {
                        string startMenuUninstLink = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C \uD504\uB85C\uADF8\uB7A8 \uC0AD\uC81C.lnk");
                        CreateShortcut(startMenuUninstLink, targetExe, installDir, targetIco, "--uninstall");
                    }
                    catch { }
                }

                // Register in Windows Installed Apps (HKCU)
                try
                {
                    using (RegistryKey uninstKey = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\SanghyukTodoApp"))
                    {
                        if (uninstKey != null)
                        {
                            uninstKey.SetValue("DisplayName", "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C v2.0");
                            uninstKey.SetValue("DisplayVersion", "2.0.0");
                            uninstKey.SetValue("Publisher", "\uC0C1\uD601");
                            uninstKey.SetValue("DisplayIcon", targetExe + ",0");
                            uninstKey.SetValue("InstallLocation", installDir);
                            uninstKey.SetValue("UninstallString", "\"" + targetExe + "\" --uninstall");
                            uninstKey.SetValue("QuietUninstallString", "\"" + targetExe + "\" --uninstall --quiet");
                            uninstKey.SetValue("EstimatedSize", 5000);
                            uninstKey.SetValue("NoModify", 1);
                            uninstKey.SetValue("NoRepair", 1);
                        }
                    }
                }
                catch { }

                if (!isSilent)
                {
                    progressBar.Value = 100;
                    MessageBox.Show("\uC0C1\uD601\uC774\uC758 \uD560 \uC77C v2.0 \uC124\uCE58\uAC00 \uC644\uB8CC\uB418\uC5C8\uC2B5\uB2C8\uB2E4!\n(\uCC3D\uC744 \uB2EB\uC544\uB3C4 \uBC31\uADF8\uB77C\uC6B4\uB4DC\uC5D0\uC11C \uC815\uC911\uC559 \uC54C\uB78C\uCC3D\uC774 \uC791\uB3D9\uD569\uB2C8\uB2E4.)", "\uC124\uCE58 \uC644\uB8CC", MessageBoxButtons.OK, MessageBoxIcon.Information);

                    if (chkRunNow.Checked && File.Exists(targetExe))
                    {
                        Process.Start(new ProcessStartInfo(targetExe) { WorkingDirectory = installDir, UseShellExecute = true });
                    }

                    this.Close();
                }
            }
            catch (Exception ex)
            {
                if (!isSilent)
                {
                    MessageBox.Show("\uC124\uCE58 \uC911 \uC624\uB958\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4:\n" + ex.Message, "\uC624\uB298", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    btnInstall.Enabled = true;
                }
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

        private void CreateShortcut(string shortcutPath, string targetExe, string workDir, string iconPath, string arguments = "")
        {
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            dynamic shell = Activator.CreateInstance(shellType);
            dynamic shortcut = shell.CreateShortcut(shortcutPath);
            shortcut.TargetPath = targetExe;
            shortcut.WorkingDirectory = workDir;
            shortcut.IconLocation = iconPath;
            if (!string.IsNullOrEmpty(arguments))
                shortcut.Arguments = arguments;
            shortcut.Description = "\uC0C1\uD601\uC774\uC758 \uD560 \uC77C - \uC2A4\uB9C8\uD2B8 \uD560 \uC77C \uAD00\uB9AC";
            shortcut.Save();
        }

        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            if (args != null && (Array.IndexOf(args, "/silent") >= 0 || Array.IndexOf(args, "/s") >= 0))
            {
                SetupForm form = new SetupForm();
                form.PerformSilentInstall();
                return;
            }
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
$sanghyukFileName = [char]0xC0C1 + [char]0xD601 + [char]0xC774 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + ".exe"
$sanghyukWidgetFileName = [char]0xC0C1 + [char]0xD601 + [char]0xC774 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + "_" + [char]0xC704 + [char]0xC82F + ".exe"
$v2FileName = [char]0xC624 + [char]0xB298 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + "_" + [char]0xBC84 + [char]0xC804 + "2.exe"
$oldSetupFileName = [char]0xC624 + [char]0xB298 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + "_" + [char]0xC124 + [char]0xCE58 + [char]0xD504 + [char]0xB85C + [char]0xADF8 + [char]0xB7A8 + "(Setup).exe"
$setupFileName = [char]0xC0C1 + [char]0xD601 + [char]0xC774 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + "_" + [char]0xC124 + [char]0xCE58 + [char]0xD504 + [char]0xB85C + [char]0xADF8 + [char]0xB7A8 + "(Setup).exe"
$zipFileName = [char]0xC0C1 + [char]0xD601 + [char]0xC774 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + "_" + [char]0xC124 + [char]0xCE58 + [char]0xD504 + [char]0xB85C + [char]0xADF8 + [char]0xB7A8 + "(Setup).zip"

$releaseDir = Join-Path $workDir "release"
if (!(Test-Path $releaseDir)) { New-Item -ItemType Directory -Path $releaseDir | Out-Null }

# Terminate any running old instances before replacing executables
try {
    $killNames = @(
        ([char]0xC0C1 + [char]0xD601 + [char]0xC774 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C),
        ([char]0xC0C1 + [char]0xD601 + [char]0xC774 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + "_" + [char]0xC704 + [char]0xC82F),
        ([char]0xBCF4 + [char]0xD654 + [char]0xC758 + " " + [char]0xBC25 + [char]0xBC8C + [char]0xC774),
        ([char]0xBCF4 + [char]0xD654 + [char]0xC758 + " " + [char]0xBC25 + [char]0xBC8C + [char]0xC774 + "_" + [char]0xC704 + [char]0xC82F),
        ([char]0xC624 + [char]0xB298 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C),
        ([char]0xC624 + [char]0xB298 + [char]0xC758 + " " + [char]0xD560 + " " + [char]0xC77C + "_" + [char]0xBC84 + [char]0xC804 + "2"),
        "TodoApp"
    )
    foreach ($kn in $killNames) {
        Get-Process -Name $kn -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Milliseconds 400
} catch {}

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

$oldSetupFull = Join-Path $workDir $oldSetupFileName
if (Test-Path $oldSetupFull) {
    try { Remove-Item -Path $oldSetupFull -Force -ErrorAction SilentlyContinue } catch {}
}

Copy-SafeExe $tempTodoAppExe (Join-Path $workDir $sanghyukFileName)
Copy-SafeExe $tempTodoAppExe (Join-Path $workDir $sanghyukWidgetFileName)
Copy-SafeExe $tempSetupExe (Join-Path $workDir $setupFileName)
Copy-SafeExe $tempTodoAppExe (Join-Path $releaseDir $sanghyukFileName)
Copy-SafeExe $tempTodoAppExe (Join-Path $releaseDir $sanghyukWidgetFileName)
Copy-SafeExe $tempSetupExe (Join-Path $releaseDir $setupFileName)

Copy-SafeExe $tempTodoAppExe (Join-Path $workDir $appFileName)
Copy-SafeExe $tempTodoAppExe (Join-Path $workDir $v2FileName)
Copy-SafeExe $tempTodoAppExe (Join-Path $releaseDir $appFileName)

try {
    $localInstallDir = Join-Path $env:LOCALAPPDATA "TodoReactApp"
    if (Test-Path $localInstallDir -ErrorAction SilentlyContinue) {
        try { Copy-SafeExe $tempTodoAppExe (Join-Path $localInstallDir $sanghyukFileName) } catch {}
        try { Copy-SafeExe $tempTodoAppExe (Join-Path $localInstallDir $sanghyukWidgetFileName) } catch {}
        try { Copy-SafeExe $tempTodoAppExe (Join-Path $localInstallDir $appFileName) } catch {}
    }
} catch {}

try {
    $ProgressPreference = "SilentlyContinue"
    Compress-Archive -Path (Join-Path $workDir $setupFileName) -DestinationPath (Join-Path $workDir $zipFileName) -Force -ErrorAction SilentlyContinue
} catch {}

Write-Output "BUILD_SUCCESS"

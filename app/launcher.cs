// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// launcher.cs   @TITLE@.exe, a double-click program for Windows that can carry a code-signing signature, so Windows'
// security box names the publisher instead of "Unknown Publisher". Not shipped yet (0.10.0 ships @TITLE@.cmd alone,
// unsigned): it waits for a Windows code-signing certificate. Built and tried 6 Dec 2026 in the Windows 11 VM with the
// C# compiler every Windows 11 has (.NET Framework 4.8, so C# 5 only), nothing installed:
//   C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /optimize /out:@TITLE@.exe launcher.cs
// It holds no start logic of its own: it runs @TITLE@.cmd beside it (start.cmd, the one place that knows how the agent
// starts) with no console window, and shows a box with what the .cmd printed if it stops with an error. It takes
// Windows' "downloaded from the internet" mark off itself, as the .cmd does off itself, so the box asks once only.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

static class Launcher
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool DeleteFileW(string name);

    [STAThread]
    static int Main()
    {
        string self = Assembly.GetExecutingAssembly().Location;
        string cmd = Path.Combine(Path.GetDirectoryName(self), Path.GetFileNameWithoutExtension(self) + ".cmd");
        string title = Path.GetFileNameWithoutExtension(self);
        if (!File.Exists(cmd))
        {
            MessageBox.Show(title + " couldn't find " + Path.GetFileName(cmd) + " beside it. Unzip the whole folder and try again.",
                title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 2;
        }
        DeleteFileW(@"\\?\" + self + ":Zone.Identifier");   // nothing to do when the mark isn't there

        ProcessStartInfo how = new ProcessStartInfo(
            Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/d /c \"\"" + cmd + "\"\"");
        how.UseShellExecute = false;
        how.CreateNoWindow = true;
        how.RedirectStandardInput = true;    // closed at once, so a `pause` in the .cmd returns instead of waiting unseen
        how.RedirectStandardOutput = true;
        how.WorkingDirectory = Path.GetDirectoryName(self);
        StringBuilder said = new StringBuilder();
        Process run = new Process();
        run.StartInfo = how;
        run.OutputDataReceived += delegate (object sender, DataReceivedEventArgs e)
        {
            if (e.Data != null) lock (said) { said.AppendLine(e.Data); }
        };
        run.Start();
        run.StandardInput.Close();
        run.BeginOutputReadLine();
        // Only the .cmd is waited for: the agent it starts runs on after it, detached.
        if (!run.WaitForExit(60000)) return 0;
        System.Threading.Thread.Sleep(200);  // the last lines of output, read on another thread
        if (run.ExitCode != 0)
        {
            string text;
            lock (said) { text = said.ToString().Replace("Press any key to continue . . .", "").Trim(); }
            MessageBox.Show(text.Length > 0 ? text : title + " stopped with error " + run.ExitCode + ".",
                title, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        return run.ExitCode;
    }
}

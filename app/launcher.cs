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
// No pipes: the .cmd reads from NUL (a `pause` in it returns at once) and writes to a file read afterwards. The first
// version read the .cmd's output through a pipe, which the program the .cmd starts in the background keeps open; the
// launcher then crashed as it ended, in Windows' x64 emulation on an ARM PC (xtajit64se.dll, 0xc0000409, 6 Dec 2026).
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

static class Launcher
{
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool DeleteFileW(string name);

    static void Box(string title, string text)
    {
        MessageBox.Show(text, title, MessageBoxButtons.OK, MessageBoxIcon.Error);
    }

    [STAThread]
    static int Main()
    {
        string title = "Folderhand";
        try
        {
            string self = Assembly.GetExecutingAssembly().Location;
            string dir = Path.GetDirectoryName(self);
            title = Path.GetFileNameWithoutExtension(self);
            string cmd = Path.Combine(dir, title + ".cmd");
            if (!File.Exists(cmd))
            {
                Box(title, title + " couldn't find " + Path.GetFileName(cmd) + " beside it. Unzip the whole folder and try again.");
                return 2;
            }
            DeleteFileW(@"\\?\" + self + ":Zone.Identifier");   // nothing to do when the mark isn't there

            string said = Path.GetTempFileName();
            ProcessStartInfo how = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "cmd.exe"),
                "/d /c \"\"" + cmd + "\" < NUL > \"" + said + "\" 2>&1\"");
            how.UseShellExecute = false;
            how.CreateNoWindow = true;
            how.WorkingDirectory = dir;
            Process run = Process.Start(how);
            // Only the .cmd is waited for: the agent it starts runs on after it, detached.
            bool ended = run.WaitForExit(60000);
            int code = ended ? run.ExitCode : 0;
            string text = "";
            if (code != 0)
            {
                try { text = File.ReadAllText(said).Replace("Press any key to continue . . .", "").Trim(); } catch (IOException) { }
                Box(title, text.Length > 0 ? text : title + " stopped with error " + code + ".");
            }
            try { File.Delete(said); } catch (IOException) { }
            return code;
        }
        catch (Exception e)
        {
            Box(title, title + " couldn't start: " + e.Message);
            return 1;
        }
    }
}

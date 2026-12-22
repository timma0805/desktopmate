# Prints the visible top-level windows (z-order, topmost first) as "hwnd,x,y,w,h;..." whenever they change.
param([int]$ParentPid = 0, [int]$IntervalMs = 120)
$src = @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class WinList {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
  [DllImport("dwmapi.dll", EntryPoint = "DwmGetWindowAttribute")] static extern int DwmGetInt(IntPtr h, int a, out int v, int size);
  public static void Init() { SetProcessDPIAware(); }
  public static string Snapshot(uint skipPid) {
    var sb = new StringBuilder();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h) || IsIconic(h) || GetWindowTextLength(h) == 0) return true;
      int ex = GetWindowLong(h, -20);
      if ((ex & 0x80) != 0 || (ex & 0x20) != 0 || (ex & 0x08000000) != 0) return true; // tool, click-through, no-activate
      int cloaked; if (DwmGetInt(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid); if (pid == skipPid) return true;
      var cn = new StringBuilder(64); GetClassName(h, cn, 64);
      string c = cn.ToString(); if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd") return true;
      RECT r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) return true;
      int w = r.R - r.L, ht = r.B - r.T; if (w < 120 || ht < 60) return true;
      sb.Append(h.ToInt64()).Append(',').Append(r.L).Append(',').Append(r.T).Append(',').Append(w).Append(',').Append(ht).Append(';');
      return true;
    }, IntPtr.Zero);
    return sb.ToString();
  }
}
'@
Add-Type -TypeDefinition $src
[WinList]::Init()
$last = $null; $tick = 0
while ($true) {
  $s = [WinList]::Snapshot([uint32]$ParentPid)
  if ($s -ne $last) { [Console]::Out.WriteLine("W:" + $s); [Console]::Out.Flush(); $last = $s }
  $tick++
  if ($ParentPid -gt 0 -and ($tick % 10) -eq 0) {
    try { [void][System.Diagnostics.Process]::GetProcessById($ParentPid) } catch { exit }
  }
  Start-Sleep -Milliseconds $IntervalMs
}

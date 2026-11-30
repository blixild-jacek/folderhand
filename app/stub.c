// Copyright (c) 2026 Jacek Garbuliński Blixild, blixild.com
// SPDX-License-Identifier: Apache-2.0
// stub.c   the app's program (built by build.sh into FOLDER/TITLE.app/Contents/MacOS/NAME, for both kinds of Mac):
// a compiled program, so the app can be signed with a Developer ID and notarized, and runs as Apple silicon where the
// Mac is. It only finds the app where the person keeps it and hands over to app/app (Contents/Resources/app), which
// does the rest. A downloaded app that macOS opens from where it was unzipped runs from a read-only copy elsewhere (App
// Translocation): the folder beside it is then not there, so the copy's original place is asked of macOS
// (SecTranslocateCreateOriginalPathForURL, in the Security framework; Sparkle asks the same) and passed on as
// FALLBACK_AGENT_APP. Anything it can't work out is left to app/app, which says so on the screen.
#include <CoreFoundation/CoreFoundation.h>
#include <dlfcn.h>
#include <limits.h>
#include <mach-o/dyld.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

// The app's own path: the program's real path, three levels up (Contents/MacOS/NAME).
static int app_path(char *out) {
  char exe[PATH_MAX]; uint32_t n = sizeof exe;
  if (_NSGetExecutablePath(exe, &n) != 0 || !realpath(exe, out)) return 0;
  for (int i = 0; i < 3; i++) { char *s = strrchr(out, '/'); if (!s || s == out) return 0; *s = 0; }
  return 1;
}

// Where a translocated app really is; leaves the path as it is when it isn't translocated or macOS doesn't say.
static void original_path(char *path) {
  void *sec = dlopen("/System/Library/Frameworks/Security.framework/Security", RTLD_LAZY);
  if (!sec) return;
  Boolean (*is)(CFURLRef, bool *, CFErrorRef *) = dlsym(sec, "SecTranslocateIsTranslocatedURL");
  CFURLRef (*orig)(CFURLRef, CFErrorRef *) = dlsym(sec, "SecTranslocateCreateOriginalPathForURL");
  if (!is || !orig) return;
  CFURLRef url = CFURLCreateFromFileSystemRepresentation(NULL, (const UInt8 *)path, strlen(path), true);
  if (!url) return;
  bool translocated = false;
  if (is(url, &translocated, NULL) && translocated) {
    CFURLRef real = orig(url, NULL);
    char buf[PATH_MAX];
    if (real && CFURLGetFileSystemRepresentation(real, true, (UInt8 *)buf, sizeof buf)) {
      size_t len = strlen(buf);
      while (len > 1 && buf[len - 1] == '/') buf[--len] = 0;
      strcpy(path, buf);
    }
    if (real) CFRelease(real);
  }
  CFRelease(url);
}

int main(void) {
  char app[PATH_MAX], script[PATH_MAX + 32];
  if (!app_path(app)) return 1;
  snprintf(script, sizeof script, "%s/Contents/Resources/app", app);   // the script from inside the copy that runs
  original_path(app);
  setenv("FALLBACK_AGENT_APP", app, 1);
  execl("/bin/zsh", "zsh", script, (char *)NULL);
  perror("zsh");
  return 1;
}

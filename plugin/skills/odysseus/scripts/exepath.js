// Windows starts a program from the folder it stands in before it looks on PATH, so an ffprobe.exe lying in a project somebody sent
// would run in place of the real one. With this variable set it looks on PATH alone: Node's own start and cmd.exe both follow it, and so
// does every program started from here. "where" does not, so a script that runs what "where" answers asks it for $PATH:name.
// oops.js loads this first; a module that starts programs and does not load oops.js imports it itself (tools/portable.mjs checks both).
process.env.NoDefaultCurrentDirectoryInExePath = '1';
// Python does the same with modules: "python -c" takes a cv2.py lying in the current folder for the real one. -I closes that, and also leaves out
// what "pip install --user" put in the maker's own folder, so that one is named again (not in a virtual environment, which keeps it out on purpose).
export const pyRun = (code, ...args) => ['-I', '-c', 'import sys, site\nif sys.prefix == sys.base_prefix: site.addsitedir(site.getusersitepackages())\n' + code, ...args];

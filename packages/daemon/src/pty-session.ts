import { spawn } from 'node:child_process'
import path from 'node:path'
import * as pty from 'node-pty'
import { envValue, planLaunch, withoutEnv, type DaemonParsedParams } from '@antumi/protocol/node'
import type { HostedProcess, ProcessEvents } from './session-host'

type Launch = Omit<DaemonParsedParams<'spawn'>, 'cols' | 'rows'>

function killWindowsPtyTree(pid: number, then: () => void): void {
  const root = envValue(process.env, 'SystemRoot', 'win32') ?? 'C:\\Windows'
  let settled = false
  const finish = () => {
    if (!settled) {
      settled = true
      then()
    }
  }
  const killer = spawn(path.win32.join(root, 'System32', 'taskkill.exe'), ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
  killer.once('error', finish)
  killer.once('close', finish)
}

export function startPty({ command, args, cwd, env, unsetEnv }: Launch, cols: number, rows: number, events: ProcessEvents): HostedProcess {
  // Looked up first: node-pty on macOS and Linux reports a missing program only as exit code 1.
  const inherited = withoutEnv(process.env, unsetEnv)
  const launch = planLaunch(command, args, cwd, { ...inherited, ...env, TERM: 'xterm-256color' })
  // On Windows the ConPTY node-pty ships, which keeps wide characters in a TUI's rows where an
  // older system one garbles them.
  const proc = pty.spawn(launch.file, launch.args, { name: 'xterm-256color', cwd, cols, rows, env: launch.env, useConptyDll: process.platform === 'win32' })
  let exited = false
  proc.onData(events.output)
  // ConPTY can close without a status. Report an unknown failure, not a missing exit event.
  proc.onExit(({ exitCode }) => {
    if (exited) return
    exited = true
    events.exit(exitCode ?? -1)
  })
  return {
    get pid() { return exited ? undefined : proc.pid },
    write: (data) => proc.write(data),
    resize: (cols, rows) => proc.resize(cols, rows),
    // node-pty refuses a signal name on Windows, where a child holding the console can keep ConPTY open unless the tree goes too.
    kill: (force) => {
      if (exited) return
      if (process.platform === 'win32') {
        killWindowsPtyTree(proc.pid, () => { if (!exited) proc.kill() })
        return
      }
      if (force) proc.kill('SIGKILL')
      else proc.kill()
    }
  }
}

"""Single-user, loopback and optional paired Wi-Fi Python notebook."""
import json, subprocess, os, queue, shutil, psutil, secrets, threading, time, webbrowser, sys
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import assistant, hardware, projects
ai=assistant.Controller()
PORT = 8765
HOSTS = {f'{h}:{PORT}' for h in ('localhost', '127.0.0.1')}
TOKEN = secrets.token_urlsafe(32)
ROOT = Path(__file__).resolve().parent

WORK = ROOT/'workspace'
lock = threading.Lock()
process = None
job = {}
info = {'mode':'cpu'}
gpu_stats = []

def executable(mode):
    settings=projects.config()
    path=Path(settings.get(mode,'.venv-'+mode))
    if not path.is_absolute():
        path=ROOT/path
    if path.is_dir():
        path=path/('Scripts/python.exe' if os.name=='nt' else 'bin/python')
    if path.is_file():
        return str(path)
    if mode=='cpu' and not (ROOT/'.pocketlab-install').exists():
        return sys.executable
    raise ValueError('Runtime missing. Run the Windows updater and check Setup.log.')

def inventory():
    found={}
    for mode in ('cpu','gpu','cuda','project'):
        try:
            executable(mode)
            found[mode]=True
        except (OSError,ValueError,KeyError,TypeError):
            found[mode]=False
    try:
        found['container']=projects.config().get('container_engine') in ('docker','podman')
    except Exception:
        found['container']=False
    return found

def backend():
    return (info.get('proof') or {}).get('backend',info['mode'])

def stop(proc):
    if proc:
        if getattr(proc,'container',None):
            try:
                subprocess.run([proc.container[0],'rm','-f',proc.container[1]],timeout=12,
                               stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            except (OSError,subprocess.SubprocessError):
                pass
        proc.kill()
        proc.wait()
        proc.stdin.close()
        proc.stdout.close()

def reset(mode=None):
    global process, job, info
    mode=mode or info['mode']
    if mode not in ('cpu','gpu','cuda','project','container'):
        raise ValueError('Unknown runtime')
    if mode=='container':
        label='pocketlab-'+secrets.token_hex(6)
        cmd=projects.container_command(projects.config(),label)
    else:
        cmd=[executable(mode),'-u',str(ROOT/'worker.py'),mode]
    new=subprocess.Popen(cmd,
                         stdin=subprocess.PIPE,stdout=subprocess.PIPE,cwd=ROOT)
    if mode=='container':
        new.container=(cmd[0],label)
    ready=queue.Queue()
    def read():
        ready.put(new.stdout.readline())
    threading.Thread(target=read,daemon=True).start()
    try:
        try:
            first=ready.get(timeout=60)
        except queue.Empty:
            raise ValueError('Runtime startup timed out')
        if not first:
            raise ValueError('Interpreter failed to start. Check the PC console.')
        data=json.loads(first)
        if 'error' in data:
            raise ValueError(data['error'])
    except Exception:
        stop(new)
        raise
    if mode=='container':
        data.update(mode='container',adapter='Container · CPU')
    stop(process)
    process,info,job=new,data,{}

def collect(proc,task,code):
    try:
        proc.stdin.write(json.dumps(code).encode()+b'\n')
        proc.stdin.flush()
        result=json.loads(proc.stdout.readline())
        if 'error' in result:
            raise ValueError()
    except (OSError,ValueError):
        result=dict(text='Python stopped. Restart the runtime.',failed=True,images=[])
    with lock:
        if proc is process:
            info['variables']=result.pop('variables',[])
            info['members']=result.pop('members',{})
        task.update(result,running=False,elapsed=round(time.monotonic()-task['start'],4))

def monitor():
    global gpu_stats
    while True:
        cards=hardware.nvidia()
        gpu_stats=cards if cards else windows_counters()
        time.sleep(2 if cards else 5)

def windows_counters():
    if os.name!='nt':
        return []
    query=r"""$m=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory -ErrorAction Stop
    $e=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction Stop
    $rows=foreach($a in $m){
      $g=$e | Where-Object { $_.Name.Contains($a.Name+'_') } | Group-Object { $_.Name -replace '^pid_\d+_', '' }
      $u=$g | ForEach-Object { ($_.Group | Measure-Object UtilizationPercentage -Sum).Sum } | Measure-Object -Maximum
      [pscustomobject]@{id=$a.Name;used=[double]$a.DedicatedUsage;load=$u.Maximum}
    }
    ConvertTo-Json -InputObject @($rows) -Compress"""
    try:
        output=subprocess.check_output(['powershell.exe','-NoProfile','-NonInteractive','-Command',query],
                timeout=10,creationflags=subprocess.CREATE_NO_WINDOW,stderr=subprocess.DEVNULL)
        return json.loads(output) or []
    except Exception:
        return []

from urllib.parse import unquote
def local(value):
    if not isinstance(value,str) or ':' in value or '\\' in value or '..' in value.split('/'):
        raise ValueError('Invalid workspace path')
    target=(WORK/value).resolve()
    if not target.is_relative_to(WORK) or target.is_reserved():
        raise ValueError('Outside workspace')
    return target

def listing(path):
    directory=local(path)
    entries=[]
    for p in directory.iterdir():
        if p.is_symlink() or not p.resolve().is_relative_to(WORK):
            continue
        entries.append(dict(name=p.name,folder=p.is_dir(),size=p.stat().st_size))
    return {'files':sorted(entries,key=lambda x:(not x['folder'],x['name'].lower()))}

# Notebook saves are confined to one workspace directory. Refuse stale writes.
from hashlib import sha256
import tempfile
book_lock = threading.Lock()
MAX_BOOK = 60_000_000

def books(action, data):
    folder = local('notebooks')
    folder.mkdir(exist_ok=True)
    if action == '/books':
        rows = []
        for p in folder.glob('*.ipynb'):
            if p.is_symlink() or not p.is_file():
                continue
            st = p.stat()
            rows.append(dict(name=p.name, size=st.st_size, modified=st.st_mtime))
        return dict(books=sorted(rows, key=lambda row: -row['modified']))
    name = data.get('name')
    if (not isinstance(name,str) or len(name)>170 or not name.lower().endswith('.ipynb')
            or name.startswith('.') or any(c in '<>:"/\\|?*' or ord(c)<32 for c in name)):
        raise ValueError('Use a simple notebook filename.')
    path = folder/name
    if path.is_symlink() or path.is_reserved() or path.resolve().parent != folder:
        raise ValueError('Invalid notebook path.')
    old = None
    if path.exists():
        if path.stat().st_size > MAX_BOOK:
            raise ValueError('Notebook exceeds 60 MB.')
        old = path.read_bytes()
    revision = sha256(old).hexdigest() if old is not None else None
    if action == '/book':
        if old is None:
            raise ValueError('This notebook is no longer available.')
        return dict(book=json.loads(old),revision=revision)
    if revision != data.get('revision'):
        raise ValueError('File already exists or changed. Reopen it or use Save as.')
    book = data.get('book')
    if not isinstance(book,dict) or book.get('nbformat')!=4 or not isinstance(book.get('cells'),list):
        raise ValueError('Invalid notebook.')
    raw = json.dumps(book,ensure_ascii=False,allow_nan=False).encode()
    if len(raw)>MAX_BOOK:
        raise ValueError('Notebook exceeds 60 MB.')
    with tempfile.NamedTemporaryFile(dir=folder,delete=False) as f:
        tmp = Path(f.name)
        try:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        except Exception:
            f.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        os.replace(tmp,path)
    finally:
        tmp.unlink(missing_ok=True)
    return dict(revision=sha256(raw).hexdigest())

class Handler(BaseHTTPRequestHandler):
    def reply(self, data, status=200, kind='application/json'):
        raw = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(raw)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers()
        self.wfile.write(raw)

    wifi = False

    def do_GET(self):
        if self.wifi:
            if not wireless.authenticate(self):
                return self.reply({},403)
        elif self.headers.get('Host') not in HOSTS:
            return self.reply({},403)
        if self.path == '/progress':
            snapshot = job.copy()
            status = {k:snapshot.get(k) for k in ('id','running','failed','elapsed')}
            proc = process
            status['alive'] = proc is not None and proc.poll() is None
            return self.reply(status)
        if self.path == '/':
            styles=b'\n'.join((ROOT/name).read_bytes() for name in ('studio.css','assistant.css'))
            page=(ROOT/'index.html').read_bytes().replace(b'@TOKEN@', b'phone' if self.wifi else TOKEN.encode())
            return self.reply(page.replace(b'/*@STUDIO@*/',styles),kind='text/html; charset=utf-8')
        if self.path == '/ui.js':
            # Android's transport accepts just one script URL.
            script=b'\n;\n'.join((ROOT/name).read_bytes() for name in ('ui.js','studio.js','assistant.js'))
            return self.reply(script,kind='text/javascript; charset=utf-8')
        self.reply({},404)

    def do_POST(self):
        global job, process, info
        host = self.headers.get('Host')
        if self.wifi:
            if self.path in ('/pair','/logout'):
                if self.headers.get('Content-Length') != '2' or self.rfile.read(2) != b'{}':
                    return self.reply({},400)
            if self.path=='/logout':
                if not wireless.logout(self):
                    return self.reply({},403)
                return self.reply(dict(ok=True))
            auth = wireless.authenticate(self)
            if not auth:
                return self.reply({},403)
            if self.path=='/pair':
                return self.reply(dict(token=auth))
        elif host not in HOSTS or self.headers.get('Origin') != 'http://'+host or self.headers.get('X-Key') != TOKEN:
            return self.reply({},403)
        try:
            size=int(self.headers.get('Content-Length',-1))
            if self.path in ('/workbench-review','/workbench-import') and not self.wifi:
                if not 0<size<=projects.LIMIT:
                    raise ValueError('Select a ZIP up to 32 MiB.')
                try:
                    data=self.rfile.read(size)
                    with book_lock:
                        report=projects.review(data,self.path=='/workbench-import')
                    return self.reply(report)
                except ValueError as err:
                    return self.reply({'error':str(err)[:200]},400)
                except Exception:
                    return self.reply({'error':'Cannot read this Workbench archive. Check its YAML and notebooks.'},400)
            if self.path=='/upload':
                if size<0 or size>2**31:
                    raise ValueError('Maximum upload is 2 GiB')
                target=local(unquote(self.headers['X-Path']))
                with target.open('xb') as out:
                    try:
                        while size:
                            block=self.rfile.read(min(size,1024*1024))
                            if not block:
                                raise ValueError('Incomplete upload')
                            out.write(block)
                            size-=len(block)
                    except Exception:
                        out.close()
                        target.unlink(missing_ok=True)
                        raise
                return self.reply({'ok':True})
            if self.path=='/download':
                path=local(unquote(self.headers['X-Path']))
                with path.open('rb') as src:
                    self.send_response(200)
                    self.send_header('Content-Type','application/octet-stream')
                    self.send_header('Content-Length',str(os.fstat(src.fileno()).st_size))
                    self.end_headers()
                    shutil.copyfileobj(src,self.wfile)
                return
        except FileExistsError:
            return self.reply({'error':'File already exists. Rename it first.'},409)
        except (ValueError,OSError,KeyError) as err:
            return self.reply({'error':str(err)},400)
        try:
            size = int(self.headers['Content-Length'])
            if not 0 < size <= (MAX_BOOK if self.path=='/save-book' else 30000000 if self.path == '/pdf' else 1000000):
                raise ValueError()
            body = json.loads(self.rfile.read(size))
            if not isinstance(body, dict):
                raise ValueError()
        except (ValueError, TypeError):
            return self.reply({'error':'Invalid request or size limit exceeded (1 MB per cell, 30 MB per PDF, 60 MB per notebook)'},400)
        if self.path in ('/books','/book','/save-book'):
            try:
                with book_lock:
                    result=books(self.path,body)
                return self.reply(result)
            except (OSError,ValueError,RecursionError) as error:
                return self.reply({'error':str(error)},400)
        if self.path=='/wireless' and not self.wifi:
            try:
                return self.reply(wireless.control(body))
            except Exception as exc:
                return self.reply({'error':str(exc)},400)
        if self.path.startswith('/ai-'):
            try:
                if self.path=='/ai-start':
                    with lock:
                        result=ai.dispatch(self.path,body,self.wifi,backend() in ('gpu','cuda') and
                                           bool(job.get('running')),gpu_stats)
                else:
                    result=ai.dispatch(self.path,body,self.wifi)
                return self.reply(result)
            except (ValueError,KeyError,TypeError,OSError,AttributeError) as exc:
                return self.reply({'error':str(exc)[:400]},400)
        if self.path=='/environment' and not self.wifi:
            try:
                with lock:
                    if info['mode']=='container':
                        raise ValueError('Use your container image digest to reproduce this runtime.')
                    packages=projects.snapshot(executable(info['mode']),backend())
                return self.reply(packages)
            except (OSError,ValueError,subprocess.SubprocessError) as err:
                return self.reply({'error':str(err)[:300]},400)
        if self.path=='/resources':
            ram=psutil.virtual_memory()
            return self.reply(dict(ram=[ram.total-ram.available,ram.total],gpu=gpu_stats,cpu=cpu_load,monitor='nvidia-smi' if any(g.get('vendor')=='NVIDIA' for g in gpu_stats) else 'System counters'))
        if self.path=='/info':
            ram=psutil.virtual_memory()
            return self.reply(dict(**info,available=inventory(),ram=[ram.total-ram.available,ram.total],gpu=gpu_stats,
                                   running=bool(job.get("running")),alive=process is not None and process.poll() is None))
        if self.path in ('/files','/folder'):
            try:
                path=body.get('path','')
                if self.path=='/folder':
                    local(path).mkdir()
                    return self.reply({'ok':True})
                return self.reply(listing(path))
            except (OSError,ValueError) as exc:
                return self.reply({'error':str(exc)},400)
        if self.path == '/pdf':
            try:
                from notebook_pdf import export
                with lock:
                    pdf = export(body)
            except ImportError:
                return self.reply({'error':'Install requirements.txt and restart PocketLab.'},500)
            except Exception:
                return self.reply({'error':'PDF failed. Check image data or try a smaller notebook.'},400)
            return self.reply(pdf,kind='application/pdf')
        with lock:
            if self.path == '/disconnect':
                stop(process)
                process,job,info=None,{},dict(mode=info['mode'],variables=[])
            elif self.path in ('/reset','/switch','/reconnect'):
                try:
                    if self.path=='/switch' and job.get('running'):
                        raise ValueError('Wait for the current cell to finish before switching.')
                    if ai.generating() and (body.get('mode') or info['mode']) in ('gpu','cuda','project'):
                        raise ValueError('Wait for inference to finish or stop it first.')
                    if self.path != '/reconnect' or process is None or process.poll() is not None:
                        reset(body.get('mode') if self.path=='/switch' else None)
                except (OSError,ValueError,KeyError) as exc:
                    return self.reply({'error':str(exc)},400)
            elif self.path == '/run' and isinstance(body.get('code'),str):
                if process is None or process.poll() is not None:
                    return self.reply({'error':'Use Runtime → Reconnect to start Python.'},409)
                if ai.generating() and backend() in ('gpu','cuda'):
                    return self.reply({'error':'Wait for inference to finish or stop it first.'},409)
                if job.get('running'):
                    return self.reply({'error':'Runtime busy'},409)
                if body.get('expected') and body['expected']!=info['mode']:
                    return self.reply({'error':'Runtime changed on another device. Refresh and retry.'},409)
                job = dict(id=secrets.token_hex(8), running=True, start=time.monotonic())
                threading.Thread(target=collect,args=(process,job,body['code']),daemon=True).start()
            elif self.path != '/status':
                return self.reply({},404)
            result = job.copy()
        self.reply(result)

class PhoneHandler(Handler):
    wifi = True

cpu_load = None
def sample_cpu():
    global cpu_load
    while True:
        cpu_load = psutil.cpu_percent(interval=1)

if __name__ == '__main__':
    from wireless import Wireless
    WORK.mkdir(exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1', PORT), Handler) as server:
        reset()
        wireless = Wireless(PhoneHandler)
        threading.Thread(target=sample_cpu,daemon=True).start()
        threading.Thread(target=monitor,daemon=True).start()
        print('PocketLab   http://127.0.0.1:8765   Ctrl+C to quit', flush=True)
        if '--no-browser' not in sys.argv:
            webbrowser.open('http://127.0.0.1:8765')
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            wireless.stop()
            stop(process)

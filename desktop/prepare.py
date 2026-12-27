"""PocketLab per-user setup. Run using the server's Python 3.11."""
from pathlib import Path
import os,sys,subprocess,struct,json,traceback,datetime

root=Path(__file__).resolve().parent
os.chdir(root)
uv=root/'uv.exe'
env=os.environ.copy()
for k in tuple(env):
    if k.startswith(('UV_','PIP_','PYTHON')) or k in ('VIRTUAL_ENV','CONDA_PREFIX'): env.pop(k)
env.update(PYTHONUTF8='1',UV_NO_PROGRESS='1',UV_HTTP_TIMEOUT='120',UV_HTTP_RETRIES='3')
index='https://pypi.org/simple'
action=sys.argv[1] if len(sys.argv)>1 else 'install'
logfile=root/'Setup.log'
def log(s):
    print(s,flush=True)
    with logfile.open('a',encoding='utf-8') as f: print(s,file=f)
def run(*args):
    p=subprocess.Popen(list(map(str,args)),env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf-8',errors='replace')
    for line in p.stdout: log(line.rstrip())
    if p.wait(): raise RuntimeError('Command failed in '+stage+'. See Setup.log for details.')
def install(py,file,extra):
    cmd=[uv,'pip','install','--no-config','--python',py,'--default-index',index,'--strict','pip>=24','-r',file,*extra]
    if action=='repair': cmd.append('--reinstall')
    run(*cmd,'--dry-run')
    run(*cmd)
    run(uv,'pip','check','--no-config','--python',py)
def runtime_python(folder):
    py=folder/'Scripts'/'python.exe'
    try:
        if py.is_file() and subprocess.run([str(py),'-I','-c',
            'import sys,ssl;sys.exit(0 if sys.version_info[:2]==(3,11) and sys.maxsize>2**32 else 1)'],
            env=env,timeout=20).returncode==0:
            return py
    except (OSError,subprocess.TimeoutExpired):
        pass
    if folder.exists():
        backup=folder.with_name(folder.name+'-backup-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
        folder.rename(backup)
        log('Saved damaged environment in '+str(backup))
    run(uv,'venv','--no-project','--no-config','--python',sys._base_executable,folder)
    return py

server_test='import numpy,matplotlib,reportlab,psutil,qrcode,cryptography,yaml,app,wireless,hardware,assistant,projects'
notebook_test="import numpy,pyarrow,openml,torch,torchvision,matplotlib,scipy,pandas,sklearn;print('NumPy',numpy.__version__,'PyArrow',pyarrow.__version__,'OpenML',openml.__version__,'PyTorch',torch.__version__)"
def merge_defaults(settings):
    for name in ('cpu','gpu','cuda'):
        settings.setdefault(name, '.venv-'+name)
    settings.setdefault('cuda_adapter', 0)
    settings.setdefault('directml_adapter', 0)
    return settings


def save_settings(settings):
    tmp=root/'runtimes.json.new'
    tmp.write_text(json.dumps(settings,indent=2), encoding='utf-8')
    tmp.replace(root/'runtimes.json')


def select_directml(py,config):
    query='import torch_directml as d,json;print(json.dumps([d.device_name(i) for i in range(d.device_count())]))'
    devices=json.loads(subprocess.check_output([str(py),'-c',query],env=env,timeout=60).splitlines()[-1])
    log('DirectML adapters: '+str(devices))
    if devices:
        # On new AMD and hybrid PCs, keep a discrete Radeon in preference to integrated graphics.
        config['directml_adapter']=next((i for i,s in enumerate(devices) if 'radeon rx' in s.lower()),
                                       next((i for i,s in enumerate(devices) if 'radeon' in s.lower()),0))
        save_settings(config)


def other_adapters():
    try:
        cards=subprocess.check_output(['powershell.exe','-NoProfile','-NonInteractive','-Command',
            '(Get-CimInstance Win32_VideoController).Name'],env=env,timeout=12).lower()
        return any(s in cards for s in (b'radeon',b'amd',b'intel'))
    except (OSError,subprocess.SubprocessError):
        return False


def validate(py,mode):
    run(py,'-c',notebook_test+";assert numpy.__version__=='1.26.4' and pyarrow.__version__=='17.0.0'")
    run(py,'worker.py','--check',mode)


def provision(mode,config,backend=None):
    global stage
    stage=mode+' runtime'
    path=Path(config[mode])
    folder=path if path.is_absolute() else root/path
    py=folder/'Scripts/python.exe' if folder.is_dir() or not folder.exists() else folder
    if action=='update' and py.is_file():
        try:
            validate(py,mode)
            log('Reusing '+mode+' runtime.')
            return
        except RuntimeError:
            log('Rechecking required packages for '+mode)
    if folder.resolve()!=(root/('.venv-'+mode)).resolve() or folder.is_symlink():
        log('Custom '+mode+' runtime. Leaving packages unchanged.')
        validate(py,mode)
        return
    py=runtime_python(folder)
    install(py, mode+'.in', ['--torch-backend',backend] if backend else [])
    if mode=='gpu' and action=='install':
        select_directml(py,config)
    validate(py,mode)


def setup():
    global stage
    stage='Checking Python'
    log('\nPocketLab 0.7.1 '+action+' '+datetime.datetime.now().isoformat(timespec='seconds'))
    if sys.version_info[:2]!=(3,11) or struct.calcsize('P')!=8:
        raise RuntimeError('Expected 64-bit Python 3.11.')
    config=merge_defaults(json.loads((root/'runtimes.json').read_text(encoding='utf-8-sig')))
    save_settings(config)
    stage='Server libraries'
    try:
        if action!='update':
            raise RuntimeError()
        run(sys.executable,'-c',server_test)
    except RuntimeError:
        install(sys.executable,'requirements.txt',[])
        run(sys.executable,'-c',server_test)
    sys.path.insert(0,str(root))
    from hardware import cuda_backend,nvidia
    cards=nvidia()
    backend=cuda_backend(cards)
    log('NVIDIA devices: '+str([c['name'] for c in cards]))
    provision('cpu',config,'cpu')
    # A missing driver, package or incompatible adapter must never disable CPU.
    optional=[]
    if cards and not backend:
        log('Driver version not recognised or too old for automatic CUDA setup. Update it and run setup again.')
    if backend:
        optional.append(('cuda',backend))
    if other_adapters() or (root/'.venv-gpu/Scripts/python.exe').exists() or config.get('install_directml'):
        optional.append(('gpu',None))
    for mode, provider in optional:
        try:
            log('Preparing '+mode+' '+str(provider or 'DirectML'))
            provision(mode,config,provider)
        except Exception:
            log(traceback.format_exc())
            log('Optional '+mode+' verification failed. See Setup.log. CPU remains available.')
    log('CPU verified. Use the Runtime panel to select and check accelerators.')

if __name__=='__main__':
    try:
        setup()
    except Exception:
        log(traceback.format_exc())
        log('Setup stopped during '+stage+'. Close PocketLab and run the installer again to retry.')
        sys.exit(1)

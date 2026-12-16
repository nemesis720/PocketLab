"""PocketLab per-user setup. Run using the server's Python 3.11."""
from pathlib import Path
import os,sys,subprocess,urllib.request,struct,json,traceback,datetime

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
def check(url,title):
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'PocketLab-Setup/0.6.5'}),timeout=8) as r:
            r.read(32)
        log('Reached '+title)
    except Exception as e:
        log(title+' did not answer the initial check. '+str(e))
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

server_test='import numpy,matplotlib,reportlab,psutil,qrcode,cryptography,app,wireless'
notebook_test="import numpy,pyarrow,openml,torch,torchvision,matplotlib,scipy,pandas,sklearn;print('NumPy',numpy.__version__,'PyArrow',pyarrow.__version__,'OpenML',openml.__version__,'PyTorch',torch.__version__)"
def check_existing():
    log('Testing existing libraries before downloading anything.')
    run(sys.executable,'-c',server_test)
    for mode in ('cpu','gpu'):
        py=root/('.venv-'+mode)/'Scripts'/'python.exe'
        run(py,'-c',notebook_test+";assert numpy.__version__=='1.26.4' and pyarrow.__version__=='17.0.0'")
        run(py,'worker.py','--check',mode)
    log('Update checks passed. Existing environments kept.')

def setup():
    global stage
    stage='Checking Python'
    log('\nPocketLab setup '+datetime.datetime.now().isoformat(timespec='seconds'))
    if sys.version_info[:2]!=(3,11) or struct.calcsize('P')!=8:
        raise RuntimeError('Expected 64-bit Python 3.11.')
    log('Selected action: '+action)
    if action=='update':
        try:
            check_existing()
            return
        except (RuntimeError,OSError):
            log('One or more checks failed. Checking required packages.')
    log('1/5   Checking package sources and OpenML')
    check(index+'/openml/','PyPI')
    check('https://download.pytorch.org/whl/cpu/torch/','PyTorch CPU')
    check('https://www.openml.org/api/v1/json/data/61','OpenML dataset service (optional)')
    stage='Installing server libraries'
    log('2/5   '+stage)
    install(sys.executable,'requirements.txt',[])
    run(sys.executable,'-c','import numpy,matplotlib,reportlab,psutil,qrcode,cryptography,app,wireless')
    for i,mode in enumerate(('cpu','gpu'),3):
        stage=mode.upper()+' runtime'
        log(str(i)+'/5   Setting up '+stage+' with OpenML')
        folder=root/('.venv-'+mode)
        py=runtime_python(folder)
        install(py,mode+'.in',['--torch-backend','cpu'] if mode=='cpu' else [])
        run(py,'-c',notebook_test)
        if mode=='gpu' and action=='install':
            stage='Checking AMD DirectML'
            run(py,'-c',"""import torch_directml as t,json,pathlib
p=pathlib.Path('runtimes.json')
conf=json.loads(p.read_text())
devices=[t.device_name(i) for i in range(t.device_count())]
print('Available adapters',devices)
for i,name in enumerate(devices):
    if '7600' in name and 'radeon' in name.lower():
        conf['directml_adapter']=i
        temp=p.with_suffix('.new')
        temp.write_text(json.dumps(conf,indent=2))
        temp.replace(p)
        break
""")
        run(py,'worker.py','--check',mode)
    log('5/5   Server, CPU, GPU and OpenML checks passed.')
if __name__=='__main__':
    try: setup()
    except Exception:
        log(traceback.format_exc())
        log('Setup stopped during '+stage+'. Close PocketLab and run the installer again to retry.')
        sys.exit(1)

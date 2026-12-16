import os, json, sys
from pathlib import Path

def summary(ns):
    rows=[]
    for key,value in list(ns.items()):
        if not isinstance(key,str) or key.startswith('_') or type(value).__name__ in ('module','function','type'):
            continue
        try:
            t=type(value)
            preview=''
            if t in (str,int,float,complex,bool,type(None)):
                preview=repr(value[:120] if t is str else value)[:120]
            elif t in (list,dict,set,tuple,bytes):
                preview=f'{len(value)} items'
            elif t.__name__=='device':
                preview=str(value)
            elif t.__module__.split('.')[0] in ('numpy','torch','pandas'):
                preview=str(tuple(value.shape))+' '+str(getattr(value,'dtype',''))+' '+str(getattr(value,'device',''))
            rows.append(dict(name=key[:120],type=t.__name__[:80],preview=preview[:150]))
        except Exception:
            continue
    return rows[:500]

def completions(ns):
    # Inspect module dictionaries only. Never evaluate editor expressions.
    import types
    groups = {}
    for k, obj in list(ns.items()):
        if type(k) is not str or k.startswith('_') or len(k)>60:
            continue
        if type(obj) is types.ModuleType and len(groups)<20:
            groups[k] = sorted(x for x in vars(obj) if type(x) is str and x.isidentifier()
                               and not x.startswith('_') and len(x)<60)[:1800]
    return groups

def install(source):
    import subprocess, shlex
    lines = [s.strip() for s in source.splitlines() if s.strip() and not s.lstrip().startswith('#')]
    for line in lines:
        args = shlex.split(line,comments=True)
        if len(args)<3 or args[:2] not in (['!pip','install'],['%pip','install']):
            raise ValueError('Use a separate cell for !pip install package_name')
        if any(a.split('=')[0] in ('--target','--prefix','--root','--user','--python','-t') for a in args[2:]):
            raise ValueError('Install into the selected runtime without overriding its destination.')
    for line in lines:
        args = shlex.split(line,comments=True)
        print('Installing with',sys.executable)
        p = subprocess.run([sys.executable,'-m','pip','install','--disable-pip-version-check',
                            '--no-input','--progress-bar','off',*args[2:]],stdin=subprocess.DEVNULL,
                            stdout=subprocess.PIPE,stderr=subprocess.STDOUT,errors='replace')
        print(p.stdout[-16000:])
        if p.returncode:
            raise RuntimeError('pip failed with exit code '+str(p.returncode))
    print('Installation completed. Restart Python if an imported package was updated.')

def kernel(mode,check):
    import ast, io, traceback, contextlib, base64, builtins, os
    os.environ['MPLBACKEND'] = 'Agg'
    import matplotlib.pyplot as plt
    builtins.input = lambda *a: (_ for _ in ()).throw(RuntimeError('Use a variable instead of input()'))
    ns = {'__name__': '__main__'}
    plt.show = lambda *a, **kw: None
    device='cpu'
    name='CPU'
    if mode=='gpu':
        import torch, torch_directml as dml
        config=json.loads((Path(__file__).parent/'runtimes.json').read_text())
        index=config.get('directml_adapter',0)
        adapters=[dml.device_name(i) for i in range(dml.device_count())]
        if check:
            print('DirectML adapters',adapters,flush=True)
        if not 0 <= index < len(adapters):
            raise RuntimeError('No matching DirectML adapter')
        name=adapters[index]
        device=dml.device(index)
        a=torch.tensor([2.,3.]).to(device)
        b=a*a
        if b.device.type=='cpu' or b.cpu().tolist()!=[4.,9.]:
            raise RuntimeError('DirectML tensor check failed')
        del a,b
    ns['device']=device
    if check:
        print(name,device,'ready')
        return
    os.chdir(Path(__file__).parent/'workspace')
    def send(data):
        protocol.write(json.dumps(data).encode()+b'\n')
        protocol.flush()
    send(dict(mode=mode,adapter=name,python=sys.executable,version=sys.version.split()[0],variables=summary(ns)))
    for line in commands:
        source = json.loads(line)
        output, images, failed = io.StringIO(), [], False
        with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
            try:
                first = next((s.strip() for s in source.splitlines() if s.strip() and not s.lstrip().startswith('#')), '')
                if first.startswith(('!pip ', '%pip ')):
                    install(source)
                    source = ''
                tree = ast.parse(source, '<cell>')
                last = tree.body.pop() if tree.body and isinstance(tree.body[-1], ast.Expr) else None
                exec(compile(tree, '<cell>', 'exec'), ns)
                if last:
                    value = eval(compile(ast.Expression(last.value), '<cell>', 'eval'), ns)
                    if value is not None:
                        ns['_'] = value
                        if not source.rstrip().endswith(';'):
                            print(repr(value))
                for num in plt.get_fignums()[:5]:
                    buf = io.BytesIO()
                    plt.figure(num).savefig(buf, format='png', dpi=110, bbox_inches='tight')
                    images.append(base64.b64encode(buf.getvalue()).decode())
            except BaseException:
                traceback.print_exc()
                failed = True
            finally:
                plt.close('all')
        s = output.getvalue()
        send(dict(members=completions(ns),variables=summary(ns),text=s[:50000]+('… [truncated]' if len(s)>50000 else ''), images=images, failed=failed))


if __name__=='__main__':
    check='--check' in sys.argv
    if not check:
        protocol=os.fdopen(os.dup(1),'wb')
        commands=os.fdopen(os.dup(0),'rb')
        os.dup2(2,1)
        with open(os.devnull,'rb') as empty:
            os.dup2(empty.fileno(),0)
    try:
        kernel(sys.argv[-1],check)
    except Exception as exc:
        if check:
            raise
        protocol.write(json.dumps({'error':str(exc)[:500]}).encode()+b'\n')
        protocol.flush()

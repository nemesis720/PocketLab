"""Review a Workbench archive without extracting it. Manage opt-in project runtimes."""
import argparse
import io
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT=Path(__file__).resolve().parent
WORK=ROOT/'workspace'
SPEC='.project/spec.yaml'
LIMIT=32*1024*1024
PACKAGE=re.compile(r'[A-Za-z0-9][A-Za-z0-9_.-]*(?:==[a-zA-Z0-9][a-zA-Z0-9_.+!-]*)?')
PIN=re.compile(r'[A-Za-z0-9][A-Za-z0-9_.-]*==[a-zA-Z0-9][a-zA-Z0-9_.+!-]*')
SLUG=re.compile(r'[A-Za-z0-9][A-Za-z0-9_-]{0,39}')


def config():
    return json.loads((ROOT/'runtimes.json').read_text(encoding='utf-8-sig'))


def configure(**data):
    tmp=ROOT/'runtimes.json.new'
    tmp.write_text(json.dumps({**config(),**data},indent=2),encoding='utf8')
    tmp.replace(ROOT/'runtimes.json')


def safe_yaml(raw):
    import yaml
    if len(raw)>256000:
        raise ValueError('Project spec exceeds 256 KB.')
    depth=0
    for num,event in enumerate(yaml.parse(raw,Loader=yaml.SafeLoader)):
        if isinstance(event,yaml.events.CollectionStartEvent):
            depth+=1
        if isinstance(event,yaml.events.CollectionEndEvent):
            depth-=1
        if num>20000 or depth>30 or isinstance(event,yaml.events.AliasEvent):
            raise ValueError('Spec is too complex or contains YAML aliases.')
    return yaml.safe_load(raw)


def mapping(value):
    return value if isinstance(value,dict) else {}


def review(raw,save=False):
    if len(raw)>LIMIT:
        raise ValueError('Use a ZIP up to 32 MiB. Leave datasets and models out.')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        entries={}
        if len(z.infolist())>5000:
            raise ValueError('Too many archive entries.')
        for item in z.infolist():
            name=item.filename
            if (name.startswith('/') or '..' in name.split('/') or '\\' in name or ':' in name or
                any(ord(c)<32 for c in name) or len(name)>500 or name in entries):
                raise ValueError('Unsafe or duplicate archive names.')
            if not item.is_dir():
                entries[name]=item
        specs=[s for s in entries if s==SPEC or s.endswith('/'+SPEC)]
        if len(specs)!=1:
            raise ValueError('Use a ZIP with exactly one .project/spec.yaml.')
        prefix=specs[0][:-len(SPEC)]
        total=0

        def read(name,limit):
            nonlocal total
            item=entries.get(prefix+name)
            if not item:
                return b''
            total+=item.file_size
            if (total>LIMIT or item.file_size>limit or item.flag_bits & 1 or
                (item.external_attr >> 16) & 0o170000 == 0o120000 or
                item.compress_type not in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED)):
                raise ValueError('File too large, encrypted, linked or unsupported.')
            return z.read(item)

        spec=safe_yaml(read(SPEC,256000))
        if not isinstance(spec,dict) or not isinstance(spec.get('meta'),dict):
            raise ValueError('Expected a Workbench spec with a meta section.')
        base=mapping(mapping(spec.get('environment')).get('base'))
        run=mapping(spec.get('execution'))
        name=str(spec['meta'].get('name') or 'Workbench')[:90]
        image=base.get('image') or base.get('name') or 'Unspecified'
        if not isinstance(image,str) or not re.fullmatch(r'[a-zA-Z0-9.:/_-]{1,230}',image):
            image='Review the original spec'
        req=[]
        skipped=0
        for line in read('requirements.txt',256000).decode('utf-8-sig').splitlines():
            line=line.split('#')[0].strip()
            if not line:
                continue
            if PACKAGE.fullmatch(line):
                req.append(line)
            else:
                skipped+=1
        packages=[s for s in map(str.strip,read('apt.txt',128000).decode('utf-8-sig').splitlines())
                  if re.fullmatch(r'[a-z0-9][a-z0-9+.-]{0,119}',s)]
        scripts=[s for s in ('preBuild.bash','postBuild.bash','onStart.bash','preBuild.sh','postBuild.sh',
                              'onStart.sh','Dockerfile','Containerfile','environment.yml','environment.yaml')
                 if prefix+s in entries]
        paths=sorted(k[len(prefix):] for k in entries if k.startswith(prefix) and k.lower().endswith('.ipynb')
                     and '.ipynb_checkpoints/' not in k and not k[len(prefix):].startswith('.'))
        if len(paths)>60:
            raise ValueError('Limit the archive to 60 notebooks.')
        summary=dict(name=name,image=image,requirements=req,skipped=skipped,system_packages=packages,
                     manual_review=scripts,notebooks=paths,execution_fields=[k for k in
                     ('apps','mounts','secrets','resources','environment_variables','gpu','gpus') if k in run])
        if not save:
            return summary
        imported=[]
        for path in paths:
            book=json.loads(read(path,8*1024*1024))
            if not isinstance(book,dict) or book.get('nbformat')!=4 or not isinstance(book.get('cells'),list):
                raise ValueError('Expected a v4 notebook.')
            cells=[]
            for c in book['cells']:
                if c.get('cell_type') not in ('code','markdown'):
                    raise ValueError('Only Markdown and Python notebook cells are supported.')
                src=c.get('source')
                if isinstance(src,list):
                    src=''.join(src)
                if not isinstance(src,str):
                    raise ValueError('Invalid notebook source.')
                cell=dict(source=src,metadata={},cell_type=c['cell_type'])
                if c['cell_type']=='code':
                    cell.update(outputs=[],execution_count=None)
                cells.append(cell)
            imported.append(dict(nbformat=4,nbformat_minor=4,cells=cells,metadata={}))
    dst=WORK/'imports'
    shelf=WORK/'notebooks'
    for target in (dst,shelf):
        if target.resolve().parent!=WORK.resolve() or target.is_symlink():
            raise ValueError('Invalid workspace folder.')
        target.mkdir(exist_ok=True,parents=True)
    folder=Path(tempfile.mkdtemp(prefix='workbench-',dir=dst))
    written=[]
    try:
        for i,(path,book) in enumerate(zip(paths,imported),1):
            stem=re.sub('[^A-Za-z0-9_-]+','-',Path(path).stem)[:60]
            p=shelf/f'{folder.name}-{i}-{stem}.ipynb'
            with p.open('x',encoding='utf8') as f:
                written.append(p)
                json.dump(book,f,ensure_ascii=False)
        summary.update(folder='imports/'+folder.name,saved=[p.name for p in written])
        (folder/'manifest.json').write_text(json.dumps(summary,indent=2),encoding='utf8')
        (folder/'requirements.review.txt').write_text(''.join(s+'\n' for s in req),encoding='utf8')
        return summary
    except Exception:
        for p in written:
            p.unlink(missing_ok=True)
        shutil.rmtree(folder,ignore_errors=True)
        raise


def snapshot(exe,backend):
    query="""import sys, platform, json, importlib.metadata as md
print(json.dumps(dict(python=list(sys.version_info[:2]),system=platform.system(),machine=platform.machine(),
packages=sorted(set(d.metadata['Name']+'=='+d.version for d in md.distributions())))))"""
    result=json.loads(subprocess.check_output([exe,'-I','-c',query],timeout=25))
    if not all(PIN.fullmatch(s) for s in result['packages']):
        raise ValueError('Environment has nonstandard package versions.')
    result.update(backend=backend,format='pocketlab-lock-1')
    return result


def restore(lock,name):
    if not SLUG.fullmatch(name):
        raise ValueError('Use a short alphanumeric project name.')
    data=json.loads(Path(lock).read_text(encoding='utf8'))
    provider=data.get('backend')
    pins=data.get('packages',[])
    if (data.get('format')!='pocketlab-lock-1' or provider not in ('cpu','gpu','cuda')
            or data.get('python')!=list(sys.version_info[:2]) or data.get('system')!=platform.system()
            or data.get('machine')!=platform.machine() or not pins or len(pins)>2000
            or not all(PIN.fullmatch(s) for s in pins)):
        raise ValueError('Use a compatible PocketLab environment lock on the same OS, architecture and Python minor version.')
    folder=ROOT/'environments'/name
    folder.mkdir(parents=True,exist_ok=False)
    uv=str(ROOT/'uv.exe') if os.name=='nt' else shutil.which('uv')
    if not uv:
        raise ValueError('Install uv before restoring.')
    subprocess.run([uv,'venv','--no-config','--no-project','--python',sys.executable,str(folder)],check=True)
    exe=str(folder/('Scripts/python.exe' if os.name=='nt' else 'bin/python'))
    backend=next((p.split('+')[-1] for p in pins if p.startswith('torch==') and '+' in p),'')
    options=['--torch-backend',backend] if backend in ('cpu','cu126','cu128','cu130','cu132') else []
    with tempfile.TemporaryDirectory() as tmp:
        req=Path(tmp)/'versions.txt'
        # OpenML requires this source-only dependency. Keep all other packages wheel-only.
        if 'liac-arff==2.5.0' in pins:
            subprocess.run([uv,'pip','install','--no-config','--python',exe,'--no-deps','liac-arff==2.5.0'],check=True)
        req.write_text('\n'.join(v for v in pins if v!='liac-arff==2.5.0'))
        subprocess.run([uv,'pip','install','--no-config','--python',exe,'--no-deps','--only-binary',':all:',
                        *options,'-r',str(req)],check=True)
    subprocess.run([uv,'pip','check','--python',exe],check=True)
    if snapshot(exe,provider)['packages']!=pins:
        raise ValueError('Restored package list differs. Project was not activated.')
    subprocess.run([exe,str(ROOT/'worker.py'),'--check',provider],check=True)
    configure(project=str(folder),project_backend=provider)
    print('Verified. Select Project in the runtime panel.')


def container_command(settings, label):
    engine=settings.get('container_engine')
    image=settings.get('container_image','')
    if engine not in ('docker','podman') or not re.fullmatch(r'[a-z0-9][a-z0-9._:/-]{0,180}',image):
        raise ValueError('Configure a local container image first.')
    mounts=[]
    for file in ('worker.py','verify.py'):
        mounts+=['-v',f'{ROOT/file}:/opt/pocket/{file}:ro']
    return [engine,'run','--rm','--pull=never','--network=none','--name',label,'-i',*mounts,
            '-v',f'{WORK}:/opt/pocket/workspace','--entrypoint','python',image,
            '-u','/opt/pocket/worker.py','cpu']


if __name__=='__main__':
    parser=argparse.ArgumentParser(description='PocketLab project environments')
    sub=parser.add_subparsers(dest='command',required=True)
    a=sub.add_parser('restore')
    a.add_argument('lock')
    a.add_argument('name')
    a=sub.add_parser('container')
    a.add_argument('engine',choices=['docker','podman'])
    a.add_argument('image')
    a=sub.add_parser('select')
    a.add_argument('name')
    a.add_argument('provider',choices=['cpu','gpu','cuda'])
    args=parser.parse_args()
    if args.command=='restore':
        restore(args.lock,args.name)
    elif args.command=='select':
        if not SLUG.fullmatch(args.name):
            raise ValueError('Invalid environment name')
        folder=ROOT/'environments'/args.name
        py=folder/('Scripts/python.exe' if os.name=='nt' else 'bin/python')
        subprocess.run([str(py),str(ROOT/'worker.py'),'--check',args.provider],check=True)
        configure(project=str(folder),project_backend=args.provider)
    else:
        cfg=dict(container_engine=args.engine,container_image=args.image)
        container_command(cfg,'pocketlab-check')
        subprocess.run([args.engine,'image','inspect',args.image],stdout=subprocess.DEVNULL,check=True)
        configure(**cfg)
        print('Select Container in the runtime panel.')

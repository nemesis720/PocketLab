"""Run from the repository root with python -m unittest discover -s tests -v."""
import base64
import hashlib
import http.client
import io
import json
import os
from pathlib import Path
import shutil
import socket
import ssl
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch
import zipfile

SOURCE=Path(__file__).resolve().parents[1]/'desktop/PocketLab'
sys.path.insert(0,str(SOURCE))
import app, assistant, hardware, projects, wireless


class Hardware(unittest.TestCase):
    def test_telemetry(self):
        g=hardware.parse_smi('0, NVIDIA RTX test, GPU-T1, 573.00, 1024, 8192, 13, 42\n'
                             '1, "NVIDIA Test, 2", GPU-T2, 573.00, N/A, 4096, N/A, N/A\nbad line')
        self.assertEqual(len(g),2)
        self.assertEqual(g[0]['used'],2**30)
        self.assertEqual(g[1]['name'],'NVIDIA Test, 2')
        self.assertIsNone(g[1]['load'])
        self.assertIsNone(g[1]['temp'])
        self.assertEqual(hardware.cuda_backend(g),'cu128')
        self.assertEqual(hardware.cuda_backend([{'driver':'565.0'}]),'cu126')
        self.assertIsNone(hardware.cuda_backend([{'driver':'510.0'}]))
        self.assertIsNone(hardware.cuda_backend([]))

    def test_ai_guard(self):
        control=assistant.Controller()
        for m in ('model:cloud','host.net/library/x','http://outside','a:123/x','a/../b'):
            self.assertFalse(assistant.local_model(m))
        self.assertTrue(assistant.local_model('qwen2.5-coder:0.5b'))
        with self.assertRaises(ValueError):
            control.dispatch('/ai-start',dict(model='a',action='pull'),phone=True)
        with self.assertRaises(ValueError):
            control.dispatch('/ai-delete',dict(model='x'),phone=True)
        with self.assertRaises(ValueError):
            control.dispatch('/ai-start',dict(model='x',prompt='test'),active_gpu=True)
        self.assertEqual(control.dispatch('/ai-start',dict(model='x',prompt='test'),
                         devices=[{'used':7800*2**20,'total':8*2**30}]),{'lowMemory':True})

    def test_local_api_adapters(self):
        from http.server import BaseHTTPRequestHandler,HTTPServer
        class Fake(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200);self.end_headers()
                self.wfile.write(b'{"data":[{"id":"demo"}]}')
            def do_POST(self):
                data=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                if self.path!='/v1/chat/completions' or data['model']!='demo' or 'context42' not in data['messages'][-1]['content']:
                    self.send_error(400);return
                self.send_response(200);self.end_headers()
                self.wfile.write(b'{"choices":[{"message":{"content":"reply"}}],"usage":{"completion_tokens":5}}')
        server=HTTPServer(('127.0.0.1',0),Fake)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        self.addCleanup(server.server_close);self.addCleanup(server.shutdown)
        for provider in ('nim','trt'):
            with patch.dict(os.environ,{'POCKETLAB_'+provider.upper()+'_PORT':str(server.server_port)}):
                j=assistant.Job(provider,'chat','demo',{'prompt':'Explain','context':'context42'})
                j.run()
                self.assertEqual(j.state['text'],'reply',j.state)
                self.assertEqual(j.state['tokens'],5)

    def test_container_is_opt_in(self):
        for engine in ('podman','docker'):
            cmd=projects.container_command({'container_engine':engine,'container_image':'local/lab:1'},'test')
            self.assertEqual(cmd[0],engine)
            self.assertIn('--network=none',cmd)
            self.assertIn('--pull=never',cmd)
        with self.assertRaises(ValueError):
            projects.container_command({'container_engine':'docker','container_image':'--privileged'},'test')


class Sandbox(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name)
        self.work=self.root/'workspace'
        self.work.mkdir()
        for f in SOURCE.iterdir():
            if f.is_file() and f.suffix in ('.py','.js','.css','.json','.html'):
                shutil.copy(f,self.root)
        (self.root/'runtimes.json').write_text(json.dumps(dict(cpu=sys.executable)))
        for module in (projects,app):
            for key,value in [('ROOT',self.root),('WORK',self.work)]:
                ctx=patch.object(module,key,value)
                ctx.start()
                self.addCleanup(ctx.stop)

    def test_notebook_conflict_and_boundary(self):
        payload={'name':'test.ipynb','book':dict(nbformat=4,cells=[])}
        old=app.books('/save-book',payload)
        self.assertEqual(app.books('/book',payload)['revision'],old['revision'])
        with self.assertRaises(ValueError):
            app.books('/save-book',payload)
        with self.assertRaises(ValueError):
            app.local('../outside')

    @staticmethod
    def archive(**more):
        buf=io.BytesIO()
        entries={'.project/spec.yaml':'meta:\n  name: Optics\nenvironment:\n  base:\n    image: sample:1\nexecution:\n  secrets: [KEY]\n',
                 'requirements.txt':'numpy==1.26.4\n-r other.txt\nhttps://user:password@invalid/\n',
                 'onStart.bash':'exit 77','apt.txt':'libgl1\n','.env':'API_KEY=private',
                 'code/Signal.ipynb':json.dumps({'nbformat':4,'cells':[{'cell_type':'code','source':['print(42)'],'outputs':[{'text':'skip me'}]}]})}
        entries.update(more)
        with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as out:
            for name,content in entries.items():
                out.writestr('project/'+name,content)
        return buf.getvalue()

    def test_import_is_review_only_until_confirmed(self):
        raw=self.archive()
        summary=projects.review(raw)
        self.assertEqual(list(self.work.iterdir()),[])
        self.assertEqual(summary['image'],'sample:1')
        self.assertEqual(summary['requirements'],['numpy==1.26.4'])
        self.assertEqual(summary['skipped'],2)
        self.assertNotIn('password',json.dumps(summary))
        first=projects.review(raw,True)
        second=projects.review(raw,True)
        self.assertNotEqual(first['saved'],second['saved'])
        book=json.loads((self.work/'notebooks'/first['saved'][0]).read_text())
        self.assertEqual(book['cells'][0]['outputs'],[])
        self.assertEqual(book['cells'][0]['source'],'print(42)')
        self.assertFalse(list(self.work.rglob('*.bash')))
        self.assertFalse(list(self.work.rglob('.env')))

    def test_import_rejects_invalid_paths_and_aliases(self):
        for obj in ({'../outside.ipynb':'{}'},{'.project/spec.yaml':'meta: &a {name: demo}\nextra: *a'}):
            with self.assertRaises(ValueError):
                projects.review(self.archive(**obj),True)
        self.assertEqual(list(self.work.iterdir()),[])

    def start_kernel(self):
        app.reset('cpu')
        self.addCleanup(lambda:app.stop(app.process))

    def test_worker_state_and_failed_switch(self):
        self.start_kernel()
        proc=app.process
        with self.assertRaises(ValueError):
            app.reset('cuda')
        self.assertIs(proc,app.process)
        task={'start':time.monotonic()}
        app.collect(proc,task,'answer = 6*7\nanswer')
        self.assertEqual(task['text'].strip(),'42')
        app.collect(proc,task,'print(answer+1)')
        self.assertEqual(task['text'].strip(),'43')

    def test_phone_round_trip(self):
        self.start_kernel()
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            port=sock.getsockname()[1]
        # Test-only loopback address. Production uses a selected private LAN interface.
        with patch.dict(os.environ,{'LOCALAPPDATA':str(self.root)}),patch.object(wireless,'PORT',port),\
             patch.object(wireless,'addresses',return_value=['127.0.0.1']):
            w=app.wireless=wireless.Wireless(app.PhoneHandler)
            self.addCleanup(w.stop)
            def create():
                qr=w.control(dict(action='create',ip='127.0.0.1'))
                self.assertTrue(qr['pending'])
                raw=base64.b64decode(qr['image'])
                self.assertTrue(raw.startswith(b'\x89PNG'))
                try:
                    import zxingcpp
                    from PIL import Image
                except ImportError:
                    return w.secret
                fields=zxingcpp.read_barcode(Image.open(io.BytesIO(raw))).text.split('|')
                self.assertEqual(fields[:3],['PL1','127.0.0.1',w.pin])
                return fields[3]
            def rpc(url,auth,body={}):
                ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
                ctx.check_hostname=False
                ctx.load_verify_locations(cafile=str(w.state.parent/'identity.pem'))
                c=http.client.HTTPSConnection('127.0.0.1',port,timeout=5,context=ctx)
                try:
                    c.connect()
                    self.assertEqual(hashlib.sha256(c.sock.getpeercert(True)).hexdigest(),w.pin)
                    c.request('POST',url,json.dumps(body).encode(),{'Authorization':auth})
                    r=c.getresponse()
                    return r.status,json.loads(r.read())
                finally:
                    c.close()
            secret=create()
            self.assertEqual(rpc('/run','Bearer wrong',{'code':'1'})[0],403)
            status,reply=rpc('/pair','Pair '+secret)
            self.assertEqual(status,200)
            auth='Bearer '+reply['token']
            self.assertNotIn(reply['token'],w.state.read_text())
            self.assertEqual(rpc('/pair','Pair '+secret)[0],403)
            self.assertEqual(rpc('/wireless',auth)[0],403)
            status,reply=rpc('/run',auth,dict(code='print(sum(range(10)))',expected='cpu'))
            self.assertEqual(status,200)
            for i in range(40):
                status,result=rpc('/status',auth)
                if not result['running']:
                    break
                time.sleep(.1)
            self.assertEqual(result['id'],reply['id'])
            self.assertEqual(result['text'].strip(),'45')
            expired=create()
            w.until=time.monotonic()-1
            self.assertEqual(rpc('/pair','Pair '+expired)[0],403)
            new='Bearer '+rpc('/pair','Pair '+create())[1]['token']
            self.assertEqual(rpc('/run',auth,{'code':'2'})[0],403)
            self.assertEqual(rpc('/logout',auth)[0],403)
            self.assertEqual(rpc('/info',new)[0],200)
            self.assertEqual(rpc('/logout',new)[0],200)
            self.assertFalse(w.state.exists())
            self.assertIsNone(w.server)
